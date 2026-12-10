"""Flat overworld artwork, drawn on the atlas grid and clipped by the shared coastline."""
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageColor, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter, maximum_filter
from scipy.spatial import cKDTree


def colours(swatches):
    return np.array([ImageColor.getrgb("#" + swatch) for swatch in swatches.split()], dtype=np.uint8)


def game_styles(land, elevation, cover, lines):
    h, w = land.shape
    y, x = np.indices(land.shape)
    inland = distance_transform_edt(land)
    height = gaussian_filter(elevation, 6)
    forest = gaussian_filter((cover == 10).astype(float), 4)
    river = lines["stream"] > .32
    road = lines["major"] > .32
    sand = inland < 4

    def plate(level, swatches):
        return colours(swatches)[level]

    def empty(colour):
        return Image.new("RGB", (w, h), colour)

    def sites(spacing, seed):
        rng = np.random.default_rng(seed)
        for row in range(spacing//2, h, spacing):
            for col in range(spacing//2, w, spacing):
                i, j = (np.array([col, row]) + rng.integers(-spacing//3, spacing//3+1, 2))
                if 0 <= i < w and 0 <= j < h and inland[j, i] > 5:
                    yield int(i), int(j), rng

    def strategy():
        im = empty("#84b840")
        pen = ImageDraw.Draw(im)
        palette = colours("edcc68 b5cd4a 91c448 67ab48 458d51 288473")
        radius = 12
        for row, j in enumerate(np.arange(-radius, h+radius, radius*1.5)):
            for i in np.arange(-radius, w+2*radius, radius*math.sqrt(3)) + (row%2)*radius*.866:
                a, b = int(np.clip(i, 0, w-1)), int(np.clip(j, 0, h-1))
                idx = np.digitize(height[b,a] + 65*math.sin(i*.04), [30,100,220,480,850])
                vertices = [(i+radius*math.cos(math.radians(k)), j+radius*math.sin(math.radians(k))) for k in range(30,390,60)]
                pen.polygon(vertices, fill=tuple(palette[idx]), outline=tuple((palette[idx]*.90).astype(int)))
                if idx >= 3 and (a+b)%3 == 0:
                    for off in (-3, 2):
                        pen.polygon([(i+off-2,j+2),(i+off,j-4),(i+off+2,j+2)], fill="#216d4b")
        result = np.array(im)
        result[river] = (85,191,196)
        return result

    def pixel():
        tiles = {i: Image.open(Path(__file__).parent/"tiles"/"tiny-town"/f"{i}.png").convert("RGBA")
                 for i in (1,2,5,17,28)}
        im = empty("#86c668")
        for i,j,rng in sites(16,81):
            tile = tiles[rng.choice([5,17,28] if forest[j,i] > .65 else [1,1,2])]
            im.paste(tile,(i-8,j-8),tile)
        result = np.array(im)
        result[sand] = (246,208,124)
        result[road] = (230,166,95)
        return result

    def caldera():
        level = np.digitize(height, [65,170,340,550,850,1150])
        frame = plate(level,"ffcd74 ff9461 ee554b b63453 702d58 41294e 282541")
        fissure = (height > 300) & (np.mod(height,185) < 10)
        frame[fissure] = (255,164,66)
        return frame

    def parcels():
        points = [(i,j) for i,j,_ in sites(33,4)]
        cells = cKDTree(points).query(np.stack((x,y),axis=-1))[1]
        palette = "ffe17b f7bf45 e89637 b7ca45 89b64a f8d557"
        frame = plate(cells % 6,palette)
        rows = np.where(cells%2 == 0, (x+y)%8, (x-2*y)%12) == 0
        frame[rows] = (frame[rows]*.83).astype(np.uint8)
        frame[cells != np.roll(cells,1,axis=1)] = (118,134,63)
        frame[road] = (255,239,187)
        return frame

    def canopy():
        im = Image.fromarray(plate(np.digitize(forest,[.3,.65]),"b7dc78 69be71 278f68"))
        pen = ImageDraw.Draw(im)
        hues = ["#198665","#38a963","#55c56c","#75d568","#1e9f82"]
        for i,j,rng in sites(12,63):
            if forest[j,i] < .36:
                continue
            r = int(rng.integers(6,12))
            pen.ellipse((i-r,j-r,i+r,j+r), fill=rng.choice(hues), outline="#227f61",width=1)
            pen.arc((i-r+3,j-r+3,i+r-3,j+r-3),190,266,fill="#9ddd80",width=2)
        frame = np.array(im)
        frame[river] = (111,227,212)
        frame[sand] = (242,214,135)
        return frame

    def glass():
        points = [(i,j) for i,j,_ in sites(22,16)]
        dist, near = cKDTree(points).query(np.stack((x,y),axis=-1),k=2)
        frame = plate(near[:,:,0]%7,"15aa9a 12bab3 72dc8e 3fb58a eeba48 58cec3 99db62")
        frame[dist[:,:,1]-dist[:,:,0] < 1.25] = (32,91,91)
        return frame

    def blossom():
        im = Image.fromarray(plate(np.digitize(height,[90,350,850]),"ffd782 ff9f83 fa797c df5e85"))
        pen = ImageDraw.Draw(im)
        for i,j,rng in sites(24,12):
            if rng.random() < .45:
                pen.ellipse((i-5,j-2,i+5,j+2),fill="#9a4767")
                continue
            for k in range(5):
                a = k*2*math.pi/5
                u,v = i+4*math.cos(a),j+4*math.sin(a)
                pen.ellipse((u-3,v-3,u+3,v+3), fill="#fff2c4")
            pen.ellipse((i-2,j-2,i+2,j+2), fill="#dc9340")
        return np.asarray(im)

    def circuit():
        frame = plate(np.digitize(height,[100,360,760]),"28376a 303375 433189 583a98")
        frame[((x%23 == 0) & (y%23 == 0))] = (181,126,250)
        frame[river] = (121,112,237)
        frame[maximum_filter(road,size=3)] = (48,140,174)
        frame[road] = (111,255,227)
        frame[inland < 2.5] = (211,118,247)
        return frame

    def quilt():
        row,col = y//22,x//22
        pattern = (3*col + 5*row + row*col) % 7
        u,v = x%22-11,y%22-11
        motif = np.choose(pattern%3,[abs(u)+abs(v)<8, abs(u-v)<3, u*u+v*v<34])
        frame = plate((pattern + 2*motif)%7,"ec6849 ffbe54 e89b39 b7d55b 5bb495 21867e f4d378")
        frame[((x%22==0)&(y%6<3)) | ((y%22==0)&(x%6<3))] = (255,232,174)
        return frame

    def trail():
        frame = plate(np.digitize(forest,[.32,.76]),"ffe3a0 f5ce81 ebbb68")
        im = Image.fromarray(frame)
        pen = ImageDraw.Draw(im)
        for i,j,rng in sites(26,28):
            if height[j,i] > 540:
                pen.line([(i-7,j+3),(i-2,j-5),(i+1,j),(i+4,j-3),(i+8,j+3)],fill="#996338",width=2)
            elif forest[j,i] > .65:
                pen.arc((i-6,j-2,i,j+5),180,355,fill="#7c9050",width=2)
                pen.arc((i-1,j-3,i+6,j+4),180,355,fill="#7c9050",width=2)
        frame = np.array(im)
        frame[river] = (82,169,168)
        frame[(maximum_filter(road,size=2)) & ((x//5+y//6)%3 != 0)] = (176,73,47)
        frame[inland < 2] = (167,109,58)
        return frame

    return {"kingdom-hexes": strategy, "pixel-grove": pixel, "lava-kingdom": caldera,
            "harvest-fields": parcels, "rainforest-crowns": canopy, "jewel-mosaic": glass,
            "flower-festival": blossom, "neon-routes": circuit, "patchwork": quilt, "treasure-trail": trail}
