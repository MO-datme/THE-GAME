"""Pack Retro Diffusion output into the game-ready PNGs that tools/build.js embeds.

  assets/art/raw/rot/<key>.png   3x3 rotation sheet (rd_advanced_animation__rotate, return_spritesheet)
  assets/art/raw/base/<key>.png  single front view (used when there is no rotation sheet, e.g. the Bloom Mother)
  assets/art/raw/head/<key>.png  120x150 headshot
  assets/art/raw/icon/<weapon>.png  side-view weapon icon (cropped to icon_<weapon>.png)
  assets/art/raw/wpn/fps_<weapon>.png   first-person weapon sprite (rd_core__fps_weapon, 192px)
  assets/art/raw/wpn/fire_<weapon>.png  firing clip of it padded to 240px (rd_advanced_animation__attack sheet, 3x2)
                                 -> gun_<weapon>.png, 2 cells [idle, firing] cropped with one box
  assets/art/raw/anim/<key>_<front|side>_<walk|attack>.png  animation sheets (rd_advanced_animation__walking/idle/attack,
                                 return_spritesheet) made from the front / side rotation cell padded by PAD px on each side

Writes assets/art/spr_<key>.png, a horizontal strip of 5 equal cells in game view order
(always 5 cells: 0 front, 1 front-3/4, 2 side, 3 back-3/4, 4 back; every view faces screen-right, the game
mirrors 5..7), cropped to the union of the opaque pixels so all views keep one scale and
baseline. Headshots are copied to assets/art/head_<key>.png.

When animation sheets exist, also writes assets/art/anim_<key>.png: 6 cells cropped with the same box
(front walk A, front walk B, front attack, side walk A, side walk B, side attack). Walk A/B are the two
widest-stride frames half a cycle apart; attack is the frame that differs most from the start pose.

    python3 tools/art_pack.py
"""
import os, shutil
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RAW = os.path.join(ROOT, 'assets', 'art', 'raw')
OUT = os.path.join(ROOT, 'assets', 'art')
# sheet cell (col,row) for each game view: front=top-middle, diagonals/sides from the left column, back=bottom-middle
CELLS = [(1, 0), (0, 0), (0, 1), (0, 2), (1, 2)]
PAD = 16      # anim.py pads each 128px cell to 160px before animating
GROW = 0.12   # widen the crop so lunges and muzzle flashes are not clipped


def sheet_frames(path):
    sh = Image.open(path).convert('RGBA'); n = 8 if 'walk' in path else 6
    cols = round((sh.width / sh.height) * 2) if n == 8 else 3
    cw, ch = sh.width // cols, sh.height // 2
    return [sh.crop((i % cols * cw, i // cols * ch, i % cols * cw + cw, i // cols * ch + ch)) for i in range(n)]


def stride(f):  # width of the opaque pixels in the bottom quarter (legs apart)
    q = f.crop((0, f.height * 3 // 4, f.width, f.height)).getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox()
    return q[2] - q[0] if q else 0


def diff(a, b):
    from PIL import ImageChops
    return sum(ImageChops.difference(a, b).convert('L').point(lambda v: 255 if v > 40 else 0).histogram()[255:])


def pick(frames, kind):
    if kind == 'walk':
        h = len(frames) // 2
        best = max(range(len(frames)), key=lambda i: stride(frames[i]))
        return [frames[best], frames[(best + h) % len(frames)]]
    # most changed frame whose effect (muzzle flash, acid, unremoved backdrop) doesn't swamp the body
    a0 = area(frames[0])
    ok = [f for f in frames[1:] if area(f) <= a0 * 1.45 and white(f) <= 0.2] or [min(frames[1:], key=area)]
    return [max(ok, key=lambda f: diff(f, frames[0]))]


def area(f):
    return f.getchannel('A').point(lambda a: 255 if a > 40 else 0).histogram()[255]


def white(f):  # share of opaque pixels that are near-white or flat backdrop grey
    px = [p for p in (f.get_flattened_data() if hasattr(f, "get_flattened_data") else f.getdata()) if p[3] > 40]
    return sum(1 for r, g, b, _ in px if (min(r, g, b) > 215) or (abs(r - g) < 6 and abs(g - b) < 6 and 120 < r < 200)) / max(1, len(px))


def union(cells):
    box = None
    for c in cells:
        b = c.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox()
        if b: box = b if not box else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    return box


def strip(cells, box=None):
    box = box or union(cells)
    cells = [c.crop(box) for c in cells]
    w, h = cells[0].size
    s = Image.new('RGBA', (w * len(cells), h))
    for i, c in enumerate(cells): s.paste(c, (i * w, 0))
    return s


def main():
    n = 0
    for f in sorted(os.listdir(os.path.join(RAW, 'base'))):
        k = f[:-4]
        rot = os.path.join(RAW, 'rot', f)
        if os.path.exists(rot):
            sh = Image.open(rot).convert('RGBA'); cw, ch = sh.width // 3, sh.height // 3
            cells = [sh.crop((x * cw, y * ch, x * cw + cw, y * ch + ch)) for x, y in CELLS]
        else:
            cells = [Image.open(os.path.join(RAW, 'base', f)).convert('RGBA')] * 5  # single view: same cell for every angle
        box = union(cells)
        anim = {v: {a: os.path.join(RAW, 'anim', f'{k}_{v}_{a}.png') for a in ('walk', 'attack')} for v in ('front', 'side')}
        if any(os.path.exists(p) for d in anim.values() for p in d.values()):
            g = int((box[2] - box[0]) * GROW)
            box = (max(0, box[0] - g), box[1], min(cells[0].width, box[2] + g), box[3])
            pbox = (box[0] + PAD, box[1] + PAD, box[2] + PAD, box[3] + PAD)
            out = []
            for vi, v in ((0, 'front'), (2, 'side')):
                base = Image.new('RGBA', (cells[0].width + 2 * PAD, cells[0].height + 2 * PAD)); base.paste(cells[vi], (PAD, PAD))
                w = pick(sheet_frames(anim[v]['walk']), 'walk') if os.path.exists(anim[v]['walk']) else [base, base]
                a = pick(sheet_frames(anim[v]['attack']), 'attack') if os.path.exists(anim[v]['attack']) else [base]
                if v == 'side' and not os.path.exists(anim['side']['attack']) and os.path.exists(anim['front']['attack']): out += out[:3]; continue
                out += w + a
            strip(out, pbox).save(os.path.join(OUT, f'anim_{k}.png'), optimize=True)
        strip(cells, box).save(os.path.join(OUT, f'spr_{k}.png'), optimize=True); n += 1
    for f in sorted(os.listdir(os.path.join(RAW, 'head'))):
        shutil.copy(os.path.join(RAW, 'head', f), os.path.join(OUT, f'head_{f}'))
    icons = os.path.join(RAW, 'icon')
    for f in sorted(os.listdir(icons)) if os.path.isdir(icons) else []:   # weapon icons (pickups, shop)
        im = Image.open(os.path.join(icons, f)).convert('RGBA'); b = im.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox()
        (im.crop(b) if b else im).save(os.path.join(OUT, f'icon_{f}'), optimize=True)
    wd = os.path.join(RAW, 'wpn')
    for f in sorted(os.listdir(wd)) if os.path.isdir(wd) else []:
        if not f.startswith('fps_'): continue
        k = f[4:-4]; fire = os.path.join(wd, f'fire_{k}.png')
        im = Image.open(os.path.join(wd, f)).convert('RGBA'); idle = Image.new('RGBA', (im.width + 48, im.height + 48)); idle.paste(im, (24, 24))
        # idle = the still sprite at the clip's padding; firing = the clip frame with the biggest flash
        cells = [idle, max(sheet_frames(fire), key=area)] if os.path.exists(fire) else [idle, idle]
        strip(cells).save(os.path.join(OUT, f'gun_{k}.png'), optimize=True)
    print('packed', n, 'sprites,', len(os.listdir(os.path.join(RAW, 'head'))), 'headshots')


if __name__ == '__main__':
    main()
