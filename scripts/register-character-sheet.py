"""Register a 3x3 transparent ImageGen sheet. Usage: python script.py source.png output.webp"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

BODY_SHOTS = {"build", "coast-map", "cuff", "dance", "welcome-wave"}
SPECIAL_EFFECTS = {"ink-wash", "woodcut", "paper-cut", "tide", "linelight",
                   "night-sail", "charcoal", "postage", "ribbon", "wayfinder"}


def track_ear(actors, centers):
    """Pin the near ear across expressions without undoing the drawn rotations."""
    sift = cv2.SIFT_create(nfeatures=600)
    matcher = cv2.BFMatcher(cv2.NORM_L2)
    reference = actors[0]
    pivot = np.array([reference.width*.27, reference.height*.59, 1])
    anchors = [tuple(pivot[:2])]
    for index, actor in enumerate(actors):
        pixels = np.asarray(actor)
        gray = cv2.cvtColor(pixels[:,:,:3], cv2.COLOR_RGB2GRAY)
        gray[pixels[:,:,3] < 20] = 245
        points, features = sift.detectAndCompute(gray, (pixels[:,:,3] > 40).astype("uint8"))
        if features is None or len(features) < 16:
            return centers
        if index == 0:
            reference_points, reference_features = points, features
            continue
        pairs = [pair[0] for pair in matcher.knnMatch(reference_features, features, k=2)
                 if len(pair) == 2 and pair[0].distance < .73*pair[1].distance]
        if len(pairs) < 16:
            return centers
        before = np.float32([reference_points[p.queryIdx].pt for p in pairs])
        after = np.float32([points[p.trainIdx].pt for p in pairs])
        transform, support = cv2.estimateAffinePartial2D(before, after, ransacReprojThreshold=4)
        if transform is None or np.sum(support) < 16:
            return centers
        anchor = transform @ pivot
        # A large out-of-plane turn may hide the ear. For that shot fall back
        # to silhouette centers as a unit instead of jumping between anchors.
        offset = (anchor - centers[index]) - (pivot[:2] - centers[0])
        if np.linalg.norm(offset) > .095*max(actor.size):
            return centers
        anchors.append(tuple(anchor))
    return anchors


def seams(projection):
    length = len(projection)
    result = [0]
    for third in (1, 2):
        center = round(length * third / 3)
        radius = round(length * .09)
        positions = np.arange(center - radius, center + radius + 1)
        # Cut through an empty gutter. In wide gutters prefer the grid line.
        cost = projection[positions] + np.abs(positions - center) / length
        result.append(int(positions[np.argmin(cost)]))
    return result + [length]


def isolate_actors(image):
    """When silhouettes interlock across a gutter, follow their alpha contours."""
    alpha = image[:, :, 3]
    _, labels, stats, centers = cv2.connectedComponentsWithStats(
        (alpha > 20).astype("uint8"))
    order = (np.argsort(stats[1:, cv2.CC_STAT_AREA])[::-1] + 1).tolist()
    if len(order) < 9 or stats[order[8], 4] < .38 * stats[order[0], 4]:
        return None
    height, width = alpha.shape
    primary = np.array(order[:9])
    indices = ((centers[primary, 1]*3/height).astype(int)*3 +
               (centers[primary, 0]*3/width).astype(int))
    if sorted(indices) != list(range(9)):
        return None
    actors = []
    for owner in primary[np.argsort(indices)]:
        keep = [owner]
        for component in order[9:]:
            if stats[component, 4] < max(6, stats[owner, 4]*.0003):
                continue
            nearest = primary[np.argmin(((centers[component]-centers[primary])**2).sum(axis=1))]
            if nearest == owner:
                keep.append(component)
        mask = cv2.dilate(np.isin(labels, keep).astype("uint8"), np.ones((3,3), np.uint8))
        x, y, w, h = cv2.boundingRect(mask)
        actor = image[y:y+h, x:x+w].copy()
        actor[:, :, 3] *= mask[y:y+h, x:x+w]
        actors.append(actor)
    return actors


def register_emblem(image, target):
    # The reveal grows around a fixed point. Centering each fragment would
    # make a speck of ribbon jump to the middle of the finished sail.
    height, width = image.shape[:2]
    frames = []
    for index in range(9):
        col, row = index % 3, index // 3
        tile = image[round(row*height/3):round((row+1)*height/3),
                     round(col*width/3):round((col+1)*width/3)].copy()
        frames.append(Image.fromarray(tile))
    boxes = [frame.getchannel("A").getbbox() for frame in frames]
    bounds = (min(b[0] for b in boxes), min(b[1] for b in boxes),
              max(b[2] for b in boxes), max(b[3] for b in boxes))
    w, h = bounds[2] - bounds[0], bounds[3] - bounds[1]
    scale = 350/max(w,h)
    size = (round(w*scale), round(h*scale))
    atlas = Image.new("RGBA", (1152,1152))
    for i, frame in enumerate(frames):
        frame = frame.crop(bounds).resize(size, Image.Resampling.LANCZOS)
        atlas.paste(frame, (384*(i%3)+(384-size[0])//2, 384*(i//3)+(384-size[1])//2))
    atlas.save(target, quality=94, method=5)


def register(source, target):
    image = np.asarray(Image.open(source).convert("RGBA")).copy()
    target.parent.mkdir(parents=True,exist_ok=True)
    if target.stem in {"ribbon", "wayfinder"}:
        register_emblem(image, target)
        return
    tiles = isolate_actors(image)
    isolated = tiles is not None
    if not isolated:
        mask = image[:, :, 3] > 40
        ys = seams(mask.sum(axis=1))
        tiles = []
        for top, bottom in zip(ys, ys[1:]):
            xs = seams(mask[top:bottom].sum(axis=0))
            tiles.extend(image[top:bottom, left:right].copy() for left,right in zip(xs,xs[1:]))
    actors, anchors = [], []
    shot = source.stem.removeprefix("cs-").removesuffix("-output")
    for tile in tiles:
        # Keep isolated sequins and ink accents. Exclude neighboring poses
        # peeking into a gutter and any tiny flecks at the outer edge.
        n, labels, stats, centers = cv2.connectedComponentsWithStats(
            (tile[:, :, 3] > 20).astype("uint8"))
        main = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
        if not isolated:
            size = stats[main, cv2.CC_STAT_AREA]
            h, w = labels.shape
            keep = []
            for i in range(1, n):
                x, y, bw, bh, area = stats[i]
                touches = x < 2 or y < 2 or x + bw >= w-1 or y + bh >= h-1
                if i == main or (area > max(6, size*.0003) and not touches):
                    keep.append(i)
            keep_mask = np.isin(labels, keep).astype("uint8")
            # Preserve the antialiased fringe surrounding the alpha threshold.
            tile[:, :, 3] *= cv2.dilate(keep_mask, np.ones((3,3), np.uint8))
        pic = Image.fromarray(tile)
        box = pic.getchannel("A").getbbox()
        actors.append(pic.crop(box))
        # Median ink position is stable against strands of hair, a lifted
        # eyebrow and small moving highlights. Full figures use the floor.
        yy, xx = np.nonzero(labels == main)
        anchor_y = yy.max() if shot in BODY_SHOTS else np.median(yy)
        anchors.append((float(np.median(xx))-box[0], float(anchor_y)-box[1]))
    if shot not in BODY_SHOTS | SPECIAL_EFFECTS:
        anchors = track_ear(actors, anchors)
    cell = 384
    left = max(x for x, y in anchors)
    top = max(y for x, y in anchors)
    right = max(pic.width-x for pic,(x,y) in zip(actors,anchors))
    bottom = max(pic.height-y for pic,(x,y) in zip(actors,anchors))
    scale = cell * .92 / max(left+right, top+bottom)
    anchor = ((cell+(left-right)*scale)/2, (cell+(top-bottom)*scale)/2)
    sheet = Image.new("RGBA", (cell*3, cell*3))
    for i,(pic,(x,y)) in enumerate(zip(actors,anchors)):
        pic = pic.resize((max(1,round(pic.width*scale)), max(1,round(pic.height*scale))), Image.Resampling.LANCZOS)
        slot = Image.new("RGBA",(cell,cell))
        pos = (round(anchor[0]-x*scale), round(anchor[1]-y*scale))
        assert min(pos)>=0 and pos[0]+pic.width<=cell and pos[1]+pic.height<=cell
        slot.alpha_composite(pic, pos)
        sheet.paste(slot, (i%3*cell, i//3*cell))
    sheet.save(target, quality=93, method=5, exact=True)


if __name__ == "__main__":
    register(Path(sys.argv[1]), Path(sys.argv[2]))
