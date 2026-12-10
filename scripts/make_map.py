"""Build the bundled atlas from Natural Earth coastlines and Terrarium elevations.
Optional tooling: python -m pip install numpy pillow scipy
Run from repository root. The browser only needs the finished map artwork.
"""
import io
import json
import math
from pathlib import Path
from kingdom_svg import render_kingdom_map
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter

Z = 10
WORLD = 256 * 2**Z
def xy(lon, lat):
    return (WORLD * (lon + 180) / 360,
            WORLD * (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2)

left, top = map(int, xy(-172.94, -13.31))
right, bottom = map(int, xy(-171.27, -14.28))
size = right-left, bottom-top
url = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_10m_admin_0_countries.geojson"
with urlopen(url, timeout=90) as response:
    country = next(f for f in json.load(response)["features"] if f["properties"]["ADM0_A3"] == "WSM")
mask = Image.new("L", size)
draw = ImageDraw.Draw(mask)
coastline = []
for polygon in country["geometry"]["coordinates"]:
    for idx, ring in enumerate(polygon):
        points = [(x-left, y-top) for x,y in (xy(*v[:2]) for v in ring)]
        coastline.append(points)
        draw.polygon(points, fill=255 if idx == 0 else 0)
land = np.asarray(mask) > 0
tiles = [(x,y) for x in range(left//256,right//256+1) for y in range(top//256,bottom//256+1)]
mosaic = Image.new("RGB", size)
def tile(pos):
    x,y=pos
    with urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png",timeout=40) as r:
        return pos, Image.open(io.BytesIO(r.read())).convert("RGB")
with ThreadPoolExecutor(max_workers=5) as pool:
    for (x,y), im in pool.map(tile,tiles):
        mosaic.paste(im,(256*x-left,256*y-top))
rgb=np.array(mosaic,dtype=float)
height=rgb[:,:,0]*256+rgb[:,:,1]+rgb[:,:,2]/256-32768
elevation = gaussian_filter(np.maximum(height, 0), 1.1)
ocean_source = np.array(Image.open("scripts/ocean-source.webp").convert("RGB"))
render_kingdom_map(Path("public/assets/map-kingdom-hexes-dry.svg"), ocean_source, land, elevation, coastline)
