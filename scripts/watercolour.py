"""Bake the illustrated map offline: python scripts/watercolour.py (numpy, Pillow, scipy)."""

import io
import json
import math
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "public/assets/watercolour"
CACHE = Path(tempfile.gettempdir()) / "malaga-watercolour-sources"
COAST = (
    "https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/"
    "8ce2700661a28ee944350e2b329bbabb58d2ff83/releaseData/gbOpen/WSM/ADM0/"
    "geoBoundaries-WSM-ADM0.geojson"
)
WORLD = 256 * 2**12
TILE = 512  # Two source pixels per Leaflet pixel at maximum zoom (11).


def projected(lon, lat):
    return (
        WORLD * (lon + 180) / 360,
        WORLD * (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2,
    )


def fetch(url, name):
    path = CACHE / name
    if not path.exists():
        for attempt in range(3):
            try:
                with urlopen(url, timeout=35) as response:
                    path.write_bytes(response.read())
                break
            except OSError:
                if attempt == 2:
                    raise
                time.sleep(attempt + 1)
    return path.read_bytes()


def blend(a, b, amount):
    return a + (b - a) * np.clip(amount, 0, 1)[..., None]


def noise(x, y, spacing, seed):
    # Smooth pigment variation addressed in world pixels, continuous across tile edges.
    x, y = x / spacing, y / spacing
    ix, iy = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    fx, fy = x - ix, y - iy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)

    def corner(dx, dy):
        cx, cy = ix + dx, iy + dy
        n = (cx * 374761393 + cy * 668265263 + seed * 1447) & 0xFFFFFFFF
        n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
        return ((n ^ (n >> 16)) / 2147483648 - 1).astype(np.float32)

    a, b, c, d = corner(0, 0), corner(1, 0), corner(0, 1), corner(1, 1)
    return (
        a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy
    ).astype(np.float32)


def relief_tile(x, y, height, coast, relief, broad):
    wash = noise(x, y, 185, 4) + 0.55 * noise(x, y, 68, 13) + 0.22 * noise(x, y, 23, 2)
    grain = noise(x, y, 3.2, 5)
    broken = noise(x, y, 32, 8)

    # Mix elevation washes and two scales of directional relief. All ridges follow the DEM.
    stipple = noise(x, y, 12, 1)
    land = blend(np.array([140, 178, 65]), np.array([53, 132, 54]), height / 310)
    land = blend(land, np.array([100, 143, 47]), (height - 550) / 620)
    land = blend(land, np.array([166, 116, 52]), (height - 1040) / 530)
    light = np.tanh(relief * 0.13 + broad * 0.09 + 0.16 * wash)
    land = blend(land, np.array([31, 85, 47]), np.maximum(0, -light) * 0.92)
    land = blend(land, np.array([213, 197, 82]), np.maximum(0, light) * 0.9)
    land += (7 * wash + 5 * stipple + 2.6 * grain)[..., None]
    beach = np.exp(-np.maximum(coast, 0) / (4.6 + 1.6 * broken)) * (
        0.83 + 0.12 * stipple
    )
    land = blend(land, np.array([237, 222, 148]), beach)
    return Image.fromarray(np.uint8(np.clip(land, 0, 255)))


def shore_layer(x, y, coast, painted):
    # True alpha lets every ocean shine through the same single relief atlas.
    # Broad underwater colour, a shallower reef shelf and a broken outer edge
    # read very differently from a solid outline at the archipelago overview.
    if np.all(coast < -250):
        return Image.new("RGBA", painted.size)
    d = np.maximum(0, -coast)
    large = noise(x, y, 115, 88) + 0.42 * noise(x, y, 42, 21)
    small = noise(x, y, 9, 16) + 0.34 * noise(x, y, 3, 71)
    shelf = 13 + 6.7 * large + 2.6 * small
    proximity = np.exp(-d / (25 + 11 * large))
    reef = np.exp(-(((d - shelf * 0.63) / (6.5 + 2.1 * large)) ** 2))
    wave = np.exp(-(((d - shelf * 1.22) / (2.4 + 0.6 * large)) ** 2))
    broken = np.clip(0.49 + large * 0.5 + small * 0.9, 0, 1)
    foam = wave * broken
    backwash = np.exp(-(((d - 2.1) / 2.6) ** 2)) * (0.48 + 0.23 * small)
    alpha = 0.74 * proximity + 0.21 * reef + 0.51 * foam + 0.22 * backwash
    colour = blend(
        np.array([17, 148, 157]),
        np.array([127, 225, 199]),
        0.82 * proximity + 0.36 * reef,
    )
    colour = blend(colour, np.array([246, 251, 229]), 0.83 * foam + 0.94 * backwash)
    colour += (3.6 * small)[..., None]
    coverage = np.clip(coast + 0.5, 0, 1)
    colour = blend(colour, np.asarray(painted), coverage)
    alpha = np.clip(alpha + coverage, 0, 1)
    return Image.fromarray(np.uint8(np.dstack((np.clip(colour, 0, 255), 255 * alpha))))


def build():
    CACHE.mkdir(exist_ok=True)
    DEST.mkdir(parents=True, exist_ok=True)
    shore_dir = DEST / "shore"
    shore_dir.mkdir(exist_ok=True)
    (south, west), (north, east) = json.loads((ROOT / "src/bounds.json").read_text())
    left, top = map(round, projected(west, north))
    right, bottom = map(round, projected(east, south))
    # Snap the detailed tiles to Leaflet's world grid; crop the overview to the exact atlas bounds.
    x0, y0 = left // TILE * TILE, top // TILE * TILE
    w, h = math.ceil((right - x0) / TILE) * TILE, math.ceil((bottom - y0) / TILE) * TILE
    mask = Image.new("L", (w, h))
    draw = ImageDraw.Draw(mask)
    geometry = json.loads(fetch(COAST, "gbOpen-8ce2700.geojson"))["features"][0][
        "geometry"
    ]
    for polygon in geometry["coordinates"]:
        for i, ring in enumerate(polygon):
            pts = [projected(*v[:2]) for v in ring]
            draw.polygon([(x - x0, y - y0) for x, y in pts], fill=255 if i == 0 else 0)
    land = np.asarray(mask) > 0
    height = np.zeros((h, w), dtype=np.float32)

    def decode(pos):
        x, y = pos
        tx, ty = (x + x0) // 256, (y + y0) // 256
        key = f"12-{tx}-{ty}.png"
        data = fetch(
            f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/{tx}/{ty}.png",
            key,
        )
        rgb = np.asarray(Image.open(io.BytesIO(data)).convert("RGB"), dtype=np.float32)
        return (
            x,
            y,
            np.maximum(
                0, rgb[:, :, 0] * 256 + rgb[:, :, 1] + rgb[:, :, 2] / 256 - 32768
            ),
        )

    tiles = [
        (x, y)
        for y in range(0, h, 256)
        for x in range(0, w, 256)
        if land[max(0, y - 32) : y + 288, max(0, x - 32) : x + 288].any()
    ]
    with ThreadPoolExecutor(max_workers=8) as workers:
        for x, y, z in workers.map(decode, tiles):
            height[y : y + 256, x : x + 256] = z
    coast = distance_transform_edt(land).astype(np.float32)
    coast -= distance_transform_edt(~land).astype(np.float32)

    def slope(scale):
        z = gaussian_filter(height, scale)
        dy, dx = np.gradient(z)
        return 0.72 * dx + 0.7 * dy

    fine, broad = slope(1.5), slope(9)
    shore_overview = Image.new("RGBA", (w // 4, h // 4))
    for j in range(0, h, TILE):
        for i in range(0, w, TILE):
            yy, xx = np.ogrid[y0 + j : y0 + j + TILE, x0 + i : x0 + i + TILE]
            part = np.s_[j : j + TILE, i : i + TILE]
            tile = relief_tile(
                xx, yy, height[part], coast[part], fine[part], broad[part]
            )
            shore = shore_layer(xx, yy, coast[part], tile)
            shore.save(
                shore_dir / f"{(i+x0)//TILE}-{(j+y0)//TILE}.webp", quality=89, method=6
            )
            shore_overview.paste(
                shore.resize((TILE // 4, TILE // 4), Image.Resampling.LANCZOS),
                (i // 4, j // 4),
            )
    crop = ((left - x0) // 4, (top - y0) // 4, (right - x0) // 4, (bottom - y0) // 4)
    shore_overview.crop(crop).save(shore_dir / "overview.webp", quality=92, method=6)
    print(
        f"Rendered {(w//TILE)*(h//TILE)} detail tiles from {len(tiles)} elevation tiles."
    )


if __name__ == "__main__":
    build()
