"""Write the Kingdom hex artwork as individually addressable, coastline-clipped tiles."""
import base64
import io
import math

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter


def path_data(points):
    return "M" + " ".join(f"{x:.2f},{y:.2f}" for x, y in points)


def ocean_image(original, land):
    # Extend the existing water colours just under the vector coastline. This avoids
    # revealing any of the original relief through antialiasing at a curved edge.
    nearest_sea = distance_transform_edt(land, return_distances=False, return_indices=True)
    sea = original.copy()
    sea[land] = original[nearest_sea[0][land], nearest_sea[1][land]]
    buf = io.BytesIO()
    Image.fromarray(sea).save(buf, format="WEBP", lossless=True, method=4)
    return base64.b64encode(buf.getvalue()).decode("ascii")


def tile_elements(land, elevation):
    """Use the original raster renderer's radius, stagger, colour thresholds and grove rule."""
    h, w = land.shape
    height = gaussian_filter(elevation, 6)
    radius = 12
    palette = ["edcc68", "b5cd4a", "91c448", "67ab48", "458d51", "288473"]
    borders = ["".join(f"{int(channel*.90):02x}" for channel in bytes.fromhex(colour)) for colour in palette]
    for row, y in enumerate(np.arange(-radius, h + radius, radius * 1.5)):
        centers = np.arange(-radius, w + 2 * radius, radius * math.sqrt(3)) + (row % 2) * radius * .866
        for col, x in enumerate(centers):
            if not land[max(0, int(y)-13):min(h, int(y)+14), max(0, int(x)-13):min(w, int(x)+14)].any():
                continue
            a, b = int(np.clip(x, 0, w-1)), int(np.clip(y, 0, h-1))
            idx = np.digitize(height[b, a] + 65 * math.sin(x*.04), [30, 100, 220, 480, 850])
            points = [(x + radius*math.cos(math.radians(k)), y + radius*math.sin(math.radians(k)))
                      for k in range(30, 390, 60)]
            coords = " ".join(f"{px:.2f},{py:.2f}" for px, py in points)
            tile = (f'<g id="hex-{row}-{col}"><polygon points="{coords}" '
                    f'fill="#{palette[idx]}" stroke="#{borders[idx]}" stroke-width="1"/>')
            if idx >= 3 and (a+b) % 3 == 0:
                trees = [path_data([(x+off-2, y+2), (x+off, y-4), (x+off+2, y+2)]) + "Z" for off in (-3, 2)]
                tile += f'<path d="{" ".join(trees)}" fill="#216d4b"/>'
            yield tile + "</g>"


def render_kingdom_maps(directory, original, land, elevation, coastline, streams):
    h, w = land.shape
    outline = " ".join(path_data(ring) + "Z" for ring in coastline)
    background = ocean_image(original, land)
    tiles = "\n".join(tile_elements(land, elevation))
    shared = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">
<defs><clipPath id="kingdom-land"><path d="{outline}" clip-rule="evenodd"/></clipPath></defs>
<image width="{w}" height="{h}" href="data:image/webp;base64,{background}"/>
<g clip-path="url(#kingdom-land)">
<g id="kingdom-tiles">
{tiles}
</g>'''
    waterways = [f'<path d="{path_data(points)}" stroke-width="{width:g}"/>' for points, width in streams]
    rivers = ('<g id="kingdom-rivers" fill="none" stroke="#55bfc4" stroke-linejoin="round" stroke-linecap="round">\n'
              + "\n".join(waterways) + "\n</g>")
    for suffix, river_layer in [("", rivers), ("-dry", "")]:
        dest = directory / f"map-kingdom-hexes{suffix}.svg"
        dest.write_text(shared + "\n" + river_layer + "\n</g>\n</svg>\n", encoding="utf8", newline="\n")
        print(f"Rendered {dest.name} ({dest.stat().st_size//1024} KiB)", flush=True)
