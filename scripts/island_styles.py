"""Render offline, land-only cartography on the original atlas's pixel grid."""
import io
import math
import tempfile
import zipfile
from pathlib import Path
from urllib.request import urlopen

from game_styles import game_styles
from kingdom_svg import render_kingdom_maps

import certifi
import numpy as np
import rasterio
import shapefile
from PIL import Image, ImageColor, ImageDraw
from rasterio.enums import Resampling
from rasterio.transform import from_bounds
from rasterio.warp import reproject
from scipy.ndimage import gaussian_filter, distance_transform_edt
from scipy.spatial import Delaunay

CACHE = Path(tempfile.gettempdir()) / "malaga-map-inputs"
OSM = "https://download.geofabrik.de/australia-oceania/samoa-260101-free.shp.zip"


def source_raster(url, size, resampling):
    """Read a public COG overview, keeping its WGS84 bounds for reprojection."""
    cache = CACHE / (url.rsplit("/", 1)[1] + f"-{size}.npz")
    if cache.exists():
        with np.load(cache) as data:
            return data["pixels"], data["bounds"]
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_CURL_CA_BUNDLE=certifi.where(),
                      GDAL_HTTP_MAX_RETRY="3", GDAL_HTTP_TIMEOUT="60"):
        with rasterio.open(url) as src:
            pixels = src.read(out_shape=(src.count, size, size), resampling=resampling)
            bounds = tuple(src.bounds)
    np.savez_compressed(cache, pixels=pixels, bounds=bounds)
    return pixels, bounds


def worldcover(shape, transform):
    rgbnir = np.zeros((4, *shape), dtype=np.uint16)
    classes = np.zeros(shape, dtype=np.uint8)

    def project(url, size, output, resampling):
        pixels, bounds = source_raster(url, size, resampling)
        reproject(pixels, output, src_crs="EPSG:4326", src_transform=from_bounds(*bounds, size, size),
                  dst_crs="EPSG:3857", dst_transform=transform, src_nodata=0, dst_nodata=0,
                  init_dest_nodata=False, resampling=resampling)

    for lat in ("S14", "S15"):
        for lon in ("W172", "W173"):
            project(f"https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/{lat}/"
                    f"ESA_WorldCover_10m_2021_v200_{lat}{lon}_S2RGBNIR.tif",
                    1000, rgbnir, Resampling.bilinear)
    project("https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/"
            "ESA_WorldCover_10m_2021_v200_S15W174_Map.tif", 3000, classes[None], Resampling.nearest)
    return rgbnir, classes


def osm_lines(pixel_bounds, world):
    """Rasterize separate major roads, streets and streams at double resolution."""
    left, top, right, bottom = pixel_bounds
    size = right-left, bottom-top
    filename = CACHE / OSM.rsplit("/", 1)[1]
    if not filename.exists():
        with urlopen(OSM, timeout=90) as response:
            filename.write_bytes(response.read())
    streams = []
    masks = {key: Image.new("L", (2*size[0], 2*size[1])) for key in ("major", "street", "stream")}
    pens = {key: ImageDraw.Draw(image) for key, image in masks.items()}
    with zipfile.ZipFile(filename) as archive:
        for layer in ("roads", "waterways"):
            prefix = f"gis_osm_{layer}_free_1"
            with shapefile.Reader(shp=io.BytesIO(archive.read(prefix+".shp")),
                                  dbf=io.BytesIO(archive.read(prefix+".dbf"))) as features:
                for feature in features.iterShapeRecords():
                    kind = feature.record["fclass"]
                    if layer == "waterways":
                        key, width = "stream", 3 if kind == "river" else 2
                    elif kind in ("primary", "secondary", "trunk", "tertiary"):
                        key, width = "major", 4
                    elif kind in ("residential", "unclassified", "living_street", "service"):
                        key, width = "street", 2
                    else:
                        continue
                    parts = list(feature.shape.parts) + [len(feature.shape.points)]
                    for start, end in zip(parts, parts[1:]):
                        points = [(2*(world*(lon+180)/360-left),
                                   2*(world*(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2-top))
                                  for lon, lat in feature.shape.points[start:end]]
                        if len(points) > 1:
                            pens[key].line(points, fill=255, width=width)
                            if key == "stream":
                                streams.append(([(x/2, y/2) for x, y in points], width/2))
    return {key: np.asarray(image.resize(size, Image.Resampling.LANCZOS))/255
            for key, image in masks.items()}, streams


def rgb(colour):
    return np.array(ImageColor.getrgb(colour), dtype=float)


def ramp(value, stops, colours):
    palette = np.array([rgb(colour) for colour in colours])
    return np.stack([np.interp(value, stops, channel) for channel in palette.T], axis=-1)


def ink(image, colour, alpha):
    return image + (rgb(colour)-image)*alpha[..., None]


def render_islands(styles, base_file, land, height, relief, pixel_bounds, world, coastline):
    CACHE.mkdir(exist_ok=True)
    original = np.array(Image.open(base_file).convert("RGB"))
    h, w = land.shape
    metres = 2*math.pi*6378137/world
    left, top, right, bottom = pixel_bounds
    transform = from_bounds((left-world/2)*metres, (world/2-bottom)*metres,
                            (right-world/2)*metres, (world/2-top)*metres, w, h)
    bands, cover = worldcover((h, w), transform)
    lines, streams = osm_lines(pixel_bounds, world)
    major, street, stream = lines["major"], lines["street"], lines["stream"]
    elev = gaussian_filter(np.maximum(height, 0), 1.1)
    dy, dx = np.gradient(elev)
    slope = np.hypot(dx, dy)
    y, x = np.indices(land.shape)
    rng = np.random.default_rng(612)
    grain = rng.normal(0, 1.6, land.shape)
    shade = relief[..., None]
    forest = cover == 10
    built = cover == 50

    def contours(interval, width):
        gap = abs((elev + interval/2) % interval - interval/2)
        return np.clip(width + .6 - gap/np.maximum(slope, .5), 0, 1) * (elev > 12)

    def satellite(channels):
        composite = np.moveaxis(bands[list(channels)], 0, -1).astype(float)
        valid = land & (bands[3] > 120) & (cover != 80)
        # The source products have more detailed coastlines than the retained atlas.
        nearest = distance_transform_edt(~valid, return_distances=False, return_indices=True)
        composite = composite[tuple(nearest)]
        lo, hi = np.percentile(composite[valid], [1, 99], axis=0)
        return 18 + 224*np.clip((composite-lo)/(hi-lo), 0, 1)**.76

    def thematic_cover():
        classes = {10:"#24593d", 20:"#a7b974", 30:"#d6df95", 40:"#edbc66", 50:"#c76d61",
                   60:"#dbcdb7", 70:"#f7fafa", 80:"#6ab8c8", 90:"#49aaa3", 95:"#24776e", 100:"#beb6a5"}
        palette = np.tile(rgb("#9ea97d"), (256, 1))
        for key, colour in classes.items():
            palette[key] = rgb(colour)
        return palette[cover] + shade*.22

    def roads(night):
        if night:
            frame = ramp(elev, [0, 700, 1800], ["#1b2336","#334354","#4f6171"]) + shade*.18
            frame = ink(frame, "#a7784c", gaussian_filter(built.astype(float), 2)*.65)
            frame = ink(frame, "#f7b656", gaussian_filter(major, 2)*.7)
            frame = ink(frame, "#a9aaba", street*.78)
            return ink(frame, "#ffe59a", major)
        frame = np.where(forest[...,None], rgb("#c6dfaf"), rgb("#f3e9ce")) + shade*.18
        frame = ink(frame, "#dfc7b8", built.astype(float)*.9)
        frame = ink(frame, "#7eafbd", stream*.8)
        frame = ink(frame, "#ae9079", street*.9)
        frame = ink(frame, "#ae6945", np.clip(gaussian_filter(major,.9)*2,0,1))
        return ink(frame, "#ffe5a1", major)

    def rivers():
        frame = ramp(elev,[0,400,1600],["#d5eee3","#9bc4bb","#425f78"])+shade*.45
        frame = ink(frame,"#87ced6",gaussian_filter(stream,2.5))
        frame = ink(frame,"#f3ffef",contours(180,.55)*.45)
        return ink(frame,"#116b90",stream)

    def terraces():
        levels = np.digitize(elev,[70,180,340,550,810,1110,1450])
        palette = ["#f9e4b8","#ead29b","#c9d19d","#a8c18e","#7fa78b","#5a8882","#426c78","#344e69"]
        frame = np.array([rgb(c) for c in palette])[levels]
        shadow = levels > np.roll(levels, 2, axis=0)
        return frame - shadow[...,None]*23

    def survey():
        frame = ramp(elev,[0,1600],["#fff0cb","#e2cfac"]) + shade*.13
        frame = ink(frame,"#ad8665",contours(60,.55)*.9)
        frame = ink(frame,"#894e36",contours(300,1))
        return ink(frame,"#357e98",stream)

    def engraving():
        frame = np.clip(236 + relief*.75 - slope*.27 + grain, 132, 250)
        paper = np.stack((frame, frame-3, frame-10), axis=-1)
        plate = Image.fromarray(paper.astype("uint8"))
        pen = ImageDraw.Draw(plate)
        # Hachures follow the measured downhill gradient, with length set by slope.
        for row in range(3,h,5):
            for col in range(3,w,5):
                j = row+rng.integers(-2,2)
                i = col+rng.integers(-2,2)
                if not land[j,i] or slope[j,i] < 2:
                    continue
                length = min(6,1.7+slope[j,i]*.16)
                vx, vy = dx[j,i]/slope[j,i], dy[j,i]/slope[j,i]
                pen.line((i,j,i-vx*length,j-vy*length), fill="#585448")
        return ink(np.asarray(plate).astype(float),"#625741",contours(240,.75)*.8)

    def facets():
        grid_y, grid_x = np.mgrid[-20:h+40:18, -20:w+40:18]
        vertices = np.column_stack((grid_x.ravel(),grid_y.ravel())).astype(float)
        vertices += rng.uniform(-6,6,vertices.shape)
        triangles = Delaunay(vertices).simplices
        plate = Image.new("RGB",(w,h))
        pen = ImageDraw.Draw(plate)
        tint = ramp(elev,[0,300,900,1800],["#edb074","#d78269","#976586","#564c76"])
        for triangle in vertices[triangles]:
            i,j = np.rint(triangle.mean(axis=0)).astype(int)
            i,j = np.clip(i,0,w-1),np.clip(j,0,h-1)
            colour = np.clip(tint[j,i]+relief[j,i]*.8+rng.uniform(-9,9),0,255).astype(int)
            pen.polygon([tuple(v) for v in triangle],fill=tuple(colour))
        return np.asarray(plate)

    renderers = {"satellite": lambda: satellite((0,1,2)), "infrared": lambda: satellite((3,0,1)),
                 "land-cover": thematic_cover, "road-atlas": lambda: roads(False), "river-valleys": rivers,
                 "summit-steps": terraces, "survey": survey, "engraved": engraving,
                 "night-roads": lambda: roads(True), "facets": facets}
    renderers.update(game_styles(land, elev, cover, lines))
    render_kingdom_maps(base_file.parent, original, land, elev, coastline, streams)
    for style in styles:
        file = style["file"]
        if file in ("map-kingdom-hexes", "map-kingdom-hexes-dry"):
            continue
        terrain = renderers[file.removeprefix("map-")]()
        frame = original.copy()
        frame[land] = np.clip(terrain[land],0,255).astype(np.uint8)
        dest = base_file.parent / (file+".webp")
        Image.fromarray(frame).save(dest, lossless=True, method=4)
        # Check the decoded output, including the shallow reef rings along both coasts.
        assert np.array_equal(np.asarray(Image.open(dest))[~land],original[~land]), dest
        print(f"Rendered {style['name']} ({dest.stat().st_size//1024} KiB)",flush=True)
