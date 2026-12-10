"""Build the bundled atlas from Natural Earth coastlines and Terrarium elevations.
Optional tooling: python -m pip install numpy pillow scipy
Run from repository root. The browser only needs the finished WebP.
"""
import io
import json
import math
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter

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
for polygon in country["geometry"]["coordinates"]:
    for idx, ring in enumerate(polygon):
        draw.polygon([(x-left, y-top) for x,y in (xy(*v[:2]) for v in ring)], fill=255 if idx == 0 else 0)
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
dy,dx=np.gradient(gaussian_filter(height,.8))
relief=np.clip((dy+dx)*1.5,-39,34)
rng=np.random.default_rng(14)
grain=rng.normal(0,2,size=land.shape)
dist=distance_transform_edt(~land)
inland=distance_transform_edt(land)
out=np.empty((*land.shape,3))
for k in range(3):
    sea=np.interp(dist,[0,5,16,42,150],[[92,137,126][k],[169,196,170][k],[184,210,191][k],[159,197,185][k],[153,192,182][k]])
    ripple=np.where((dist>4)&(dist<60),np.maximum(0,np.cos(dist*.59))**14*9,0)
    forest=np.interp(height,[0,100,550,1300,1900],[[214,207,151][k],[187,190,133][k],[145,162,110][k],[126,144,101][k],[181,171,121][k]])
    contour=np.where((height>80)&(np.mod(height,100)<5),-7,0)
    out[:,:,k]=np.where(land,forest+relief+contour-np.where(inland<1.5,32,0),sea+ripple)+grain
Image.fromarray(np.uint8(out.clip(0,255))).save("public/assets/samoa-relief.webp",quality=90)
def lat(y):return math.degrees(math.atan(math.sinh(math.pi*(1-2*y/WORLD))))
with open("src/bounds.json","w") as f:
    json.dump([[lat(bottom),left/WORLD*360-180],[lat(top),right/WORLD*360-180]],f)

# Render the same coastline and elevation grid in nine alternative map styles.
# Each palette lists ocean, lowlands, highlands and ink.
styles = [
    ("lagoon", "#a2e6e7", "#e3f5c4", "#137566", "#327975"),
    ("contours", "#f1f7fb", "#ffffff", "#f4f7ed", "#576f5e"),
    ("volcanic", "#252d38", "#533f48", "#ffad60", "#ffce88"),
    ("blueprint", "#113054", "#24527a", "#4386aa", "#c3efff"),
    ("forest", "#dcf1ed", "#c4dfab", "#185937", "#446d48"),
    ("cut-paper", "#86b4d4", "#fff4cf", "#b66360", "#49446a"),
    ("graphite", "#ffffff", "#e5e5e5", "#888888", "#303030"),
    ("depth-rings", "#2d689f", "#f4f4de", "#b2ceb0", "#467b91"),
    ("night", "#101c33", "#204457", "#447585", "#79ece1"),
]
from PIL import ImageColor
rows, cols = np.indices(land.shape)
elevation = gaussian_filter(np.maximum(height, 0), 1)
slope = np.hypot(*np.gradient(elevation))
for name, water, low, high, ink in styles:
    water, low, high, ink = [np.array(ImageColor.getrgb(c)) for c in (water, low, high, ink)]
    level = np.clip(elevation / 1500, 0, 1) ** .65
    shade = relief * .6
    ocean = np.broadcast_to(water, (*land.shape, 3)).copy()
    if name in ("cut-paper", "forest"):
        level = np.floor(level * 6) / 6
        shade = relief * (.08 if name == "cut-paper" else .8)
    terrain = low + level[..., None] * (high - low) + shade[..., None]
    if name in ("contours", "blueprint", "night"):
        step = 100 if name == "contours" else 150
        line = np.abs((elevation + step/2) % step - step/2) < np.clip(slope*.65, 1, step*.22)
        terrain[(elevation > 20) & line] = ink
    if name == "graphite":
        terrain -= (25 * ((rows+cols) % 5 == 0) * (elevation > 120))[..., None]
    if name == "blueprint":
        ocean[(rows % 60 == 0) | (cols % 60 == 0)] += 20
    if name in ("depth-rings", "lagoon"):
        shelf = np.exp(-dist / 25)
        if name == "depth-rings":
            shelf = np.ceil(shelf * 8) / 8
        ocean = water + shelf[..., None] * (np.array([223, 250, 241]) - water)
    terrain[inland <= 1.5] = ink
    frame = np.where(land[..., None], terrain, ocean)
    Image.fromarray(frame.clip(0,255).astype("uint8")).save(
        f"public/assets/map-{name}.webp", quality=90
    )
