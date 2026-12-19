"""Pack Retro Diffusion output into the game-ready PNGs that tools/build.js embeds.

  assets/art/raw/rot/<key>.png   3x3 rotation sheet (rd_advanced_animation__rotate, return_spritesheet)
  assets/art/raw/base/<key>.png  single front view (used when there is no rotation sheet, e.g. the Bloom Mother)
  assets/art/raw/head/<key>.png  120x150 headshot
  assets/art/raw/headmask/<key>.png  its cut-out mask (white = character; made once with rembg + GrabCut), for the flat backdrop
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

Every packed image gets the grunge pass from tools/grunge.py (dirt, wear, rust, a duller palette); the raw
Retro Diffusion art stays clean.  --clean skips it.

    python3 tools/art_pack.py [--clean] [--guns]
"""
import os, sys, zlib
from PIL import Image
from grunge import grunge
import muzzle_fx

DIRTY = '--clean' not in sys.argv
def dirty(im, key, kind):  # seeded by key, so every cell of one sprite or gun gets the same dirt
    return grunge(im, zlib.crc32(key.encode()), kind) if DIRTY else im

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RAW = os.path.join(ROOT, 'assets', 'art', 'raw')
OUT = os.path.join(ROOT, 'assets', 'art')
# sheet cell (col,row) for each game view: front=top-middle, diagonals/sides from the left column, back=bottom-middle
CELLS = [(1, 0), (0, 0), (0, 1), (0, 2), (1, 2)]
PAD = 16      # anim.py pads each 128px cell to 160px before animating
GROW = 0.12   # widen the crop so lunges and muzzle flashes are not clipped


def components(m):
    """8-connected labels of a boolean mask (numpy only: spread the smallest index through each blob until stable)."""
    import numpy as np
    big = m.size + 1; lab = np.where(m, np.arange(m.size).reshape(m.shape), big)
    while True:
        p = np.pad(lab, 1, constant_values=big); n = lab.copy()
        for dy in (0, 1, 2):
            for dx in (0, 1, 2): n = np.minimum(n, p[dy:dy + m.shape[0], dx:dx + m.shape[1]])
        n = np.where(m, n, big)
        if (n == lab).all(): return lab, big
        lab = n


def despeckle(im, near=3):
    """Drop the loose specks Retro Diffusion leaves around a figure (stray dots, detached flecks of acid or rotor, bits of
    the next sheet cell): blobs under 2% of the main body's area that are more than `near` px from it. Small parts that
    touch or nearly touch the body (fingers, gun tips, sparks at a muzzle) stay."""
    import numpy as np
    a = np.array(im); m = a[:, :, 3] > 40
    if not m.any(): return im
    lab, big = components(m); ids, cnt = np.unique(lab[m], return_counts=True)
    if len(ids) < 2: return im
    body = lab == ids[cnt.argmax()]
    from PIL import ImageFilter
    reach = np.array(Image.fromarray((body * 255).astype('uint8')).filter(ImageFilter.MaxFilter(2 * near + 1))) > 0
    for i, c in zip(ids, cnt):
        b = lab == i
        if c < cnt.max() * 0.02 and not (b & reach).any(): a[b] = 0
    # also clear faint alpha fringe pixels (alpha <= 40) that are not next to the kept art: they read as dirt on the billboard
    keep = a[:, :, 3] > 40
    near1 = np.array(Image.fromarray((keep * 255).astype('uint8')).filter(ImageFilter.MaxFilter(3))) > 0
    a[~near1] = 0
    return Image.fromarray(a)


def sheet_frames(path):
    sh = Image.open(path).convert('RGBA'); n = 8 if 'walk' in path else 6
    cols = round((sh.width / sh.height) * 2) if n == 8 else 3
    cw, ch = sh.width // cols, sh.height // 2
    return [despeckle(sh.crop((i % cols * cw, i // cols * ch, i % cols * cw + cw, i // cols * ch + ch))) for i in range(n)]


MELEE = {'pipe', 'katana', 'baton', 'chitinclaw'}
# muzzle flash colours (core, glow) per weapon; default is a hot yellow-white
FLASH = {'plasma': ((210, 255, 255), (40, 220, 255)), 'rail': ((230, 255, 255), (60, 200, 255)), 'arc': ((240, 220, 255), (170, 80, 255)),
         'bio': ((220, 255, 180), (90, 230, 60)), 'spitgland': ((230, 255, 160), (120, 255, 40)), 'hivelash': ((240, 255, 170), (150, 255, 60)),
         'gutburst': ((255, 200, 240), (220, 80, 200)), 'sporemortar': ((255, 250, 190), (220, 200, 80)), 'nail': ((255, 250, 220), (255, 150, 40))}


def muzzle(im):
    """Guns point up-left toward the screen centre: the muzzle is the opaque pixel furthest along that direction."""
    a = im.getchannel('A').load(); best, bp = None, (0, 0)
    for y in range(im.height):
        for x in range(im.width):
            if a[x, y] > 100 and (best is None or x + 1.3 * y < best): best, bp = x + 1.3 * y, (x, y)
    return bp


def burst(size, col, glow, r, seed):
    """A pixel-art starburst: jagged rays plus a hot core, drawn at 1/2 scale then doubled so it reads as pixel art."""
    import math, random
    from PIL import ImageDraw
    rnd = random.Random(seed); h = size // 2; im = Image.new('RGBA', (h, h)); d = ImageDraw.Draw(im); c = h / 2; rr = r / 2
    for i in range(9):
        t = i / 9 * math.tau + rnd.uniform(-0.25, 0.25); L = rr * rnd.uniform(0.55, 1.0); w = rr * 0.22
        pts = [(c + math.cos(t) * L, c + math.sin(t) * L), (c + math.cos(t + 1.5708) * w, c + math.sin(t + 1.5708) * w), (c + math.cos(t - 1.5708) * w, c + math.sin(t - 1.5708) * w)]
        d.polygon(pts, fill=glow + (255,))
    d.ellipse((c - rr * 0.32, c - rr * 0.32, c + rr * 0.32, c + rr * 0.32), fill=col + (255,))
    d.ellipse((c - rr * 0.14, c - rr * 0.14, c + rr * 0.14, c + rr * 0.14), fill=(255, 255, 255, 255))
    return im.resize((size, size), Image.NEAREST)


def fire_frames(idle, k):
    """Firing clip from the idle art: kick + full flash, half flash, recover, settle. Every frame is the same drawing,
    only moved, so it joins the idle frame seamlessly at both ends."""
    mx, my = muzzle(idle); col, glow = FLASH.get(k, ((255, 250, 210), (255, 170, 60)))
    out = []
    for kick, rot, fl in ((9, 2.5, 1.0), (6, 1.6, 0.55), (3, 0.8, 0), (1, 0.25, 0)):
        f = idle.rotate(-rot, resample=Image.NEAREST, center=(idle.width, idle.height), translate=(kick * 0.6, kick))
        if fl:
            r = int(15 * fl) * 2; b = burst(r * 2, col, glow, r, hash(k) & 0xffff)
            f.alpha_composite(b, (max(0, int(mx + kick * 0.6 - r)), max(0, int(my + kick - r))))
        out.append(f)
    return out


def grid_frames(path):
    """Split an animation sheet whose layout is read from its shape: 4x2 (8 frames), 3x2 (6), or a single row of squares."""
    sh = Image.open(path).convert('RGBA'); r = sh.width / sh.height
    cols, rows = (4, 2) if abs(r - 2) < 0.2 else (3, 2) if abs(r - 1.5) < 0.2 else (max(1, round(r)), 1)
    cw, ch = sh.width // cols, sh.height // rows
    return [sh.crop((i % cols * cw, i // cols * ch, i % cols * cw + cw, i // cols * ch + ch)) for i in range(cols * rows)]


def stride(f):  # width of the opaque pixels in the bottom quarter (legs apart)
    q = f.crop((0, f.height * 3 // 4, f.width, f.height)).getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox()
    return q[2] - q[0] if q else 0


def diff(a, b):
    from PIL import ImageChops
    return sum(ImageChops.difference(a, b).convert('L').point(lambda v: 255 if v > 40 else 0).histogram()[255:])


GUN_EXT = 64   # px the gun arm is extended past the art's bottom / right edge (kept off-screen by the view model)


def extend_arm(c, edge):
    """The fps art cuts the arm at its canvas edge: smear the last column right and the last row down by GUN_EXT px."""
    out = Image.new('RGBA', (edge + 1 + GUN_EXT, edge + 1 + GUN_EXT)); out.paste(c.crop((0, 0, edge + 1, edge + 1)), (0, 0))
    px = out.load(); W = H = edge + 1 + GUN_EXT
    for y in range(edge + 1):
        p = px[edge, y]
        if p[3] > 40:
            for x in range(edge + 1, W): px[x, y] = p
    for x in range(W):
        p = px[x, edge]
        if p[3] > 40:
            for y in range(edge + 1, H): px[x, y] = p
    return out


def outside(f, box, slack=3):  # opaque pixels of f that fall outside box (beyond a few stray ones)
    m = f.getchannel('A').point(lambda a: 255 if a > 40 else 0)
    inner = Image.new('L', f.size); inner.paste(m.crop(box), box[:2])
    n = m.histogram()[255] - inner.histogram()[255]
    return n if n > slack else 0


def pick(frames, kind, box=None):
    fits = (lambda f: not outside(f, box)) if box else (lambda f: True)
    if kind == 'walk':
        h = len(frames) // 2
        pairs = [(i, (i + h) % len(frames)) for i in range(h)]
        a0, w0 = area(frames[0]), white(frames[0]); good = [p for p in pairs if all(fits(frames[i]) and not broken(frames[i], a0, w0) for i in p)]
        best = max(good, key=lambda p: stride(frames[p[0]]) + stride(frames[p[1]])) if good else min(pairs, key=lambda p: outside(frames[p[0]], box) + outside(frames[p[1]], box))
        return [frames[best[0]], frames[best[1]]]
    # most changed frame whose effect (muzzle flash, acid, unremoved backdrop) doesn't swamp the body, and that fits the box
    a0 = area(frames[0])
    w0 = white(frames[0]); ok = [f for f in frames[1:] if area(f) <= a0 * 1.45 and not broken(f, a0, w0)]
    fit = [f for f in ok if fits(f)]
    if not ok: return None   # nothing usable: the game falls back to its own lunge of the still view
    return [max(fit, key=lambda f: diff(f, frames[0]))] if fit else [min(ok, key=lambda f: outside(f, box))]


def holes(f):
    """Share of the figure's outline that is see-through: transparent pixels walled in by opaque ones (a smoke ring,
    torn-out torso), relative to the opaque area. Clean frames are near 0."""
    import numpy as np
    m = np.array(f.getchannel('A')) > 40
    lab, big = components(~np.pad(m, 1))
    outside = lab == lab[0, 0]
    return float((~outside & ~np.pad(m, 1)).sum()) / max(1, m.sum())


def broken(f, a0, w0=0.05):
    """A generated frame that came out wrong: a body with parts missing (much smaller than the start pose), mostly
    white or backdrop grey, or full of see-through holes."""
    return area(f) < a0 * 0.7 or white(f) > w0 + 0.15 or holes(f) > 0.03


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


# each headshot's backdrop colour, by key (characters not listed get a hue from their name)
HEAD_BG = {
 'okoro': (52, 92, 70), 'rook': (96, 78, 46), 'vance': (128, 100, 24), 'hush': (66, 44, 88), 'pixel': (124, 50, 84),
 'noodle': (120, 70, 36), 'beggar': (80, 70, 52), 'lem2': (60, 74, 46), 'grinder': (110, 52, 30), 'patch': (112, 36, 40),
 'wen': (92, 30, 34), 'tally': (40, 60, 104), 'saint': (70, 96, 20), 'preacher': (46, 52, 40), 'drunk': (84, 66, 40),
 'marrow': (44, 86, 92), 'elder': (78, 40, 84), 'bloomkin': (58, 46, 80), 'kade': (34, 48, 62), 'fenn': (70, 56, 46),
 'aubade': (118, 104, 70), 'pharmacist': (40, 96, 74), 'resident1': (96, 70, 110), 'resident2': (78, 96, 76),
 'resident3': (108, 92, 64), 'gardener': (54, 84, 38), 'citizenA': (34, 86, 90), 'citizenB': (110, 40, 56),
 'shambler': (60, 70, 34), 'skitter': (96, 44, 44), 'spitter': (82, 90, 30), 'brute': (100, 40, 26), 'stalker': (36, 52, 70),
 'howler': (96, 46, 90), 'punk': (40, 100, 44), 'gunner': (70, 44, 74), 'trooper': (56, 72, 88), 'drone': (100, 90, 40),
 'turret': (100, 34, 30), 'warden': (40, 70, 96), 'mother': (90, 60, 30),
 'crowd_0': (118, 66, 28), 'crowd_1': (30, 84, 96), 'crowd_2': (86, 72, 48), 'crowd_3': (60, 84, 100), 'crowd_4': (112, 40, 96),
 'crowd_5': (110, 100, 30), 'crowd_6': (76, 46, 110), 'crowd_7': (74, 64, 92),
 'bg_cop': (40, 48, 70), 'bg_medic': (100, 36, 36), 'bg_runner': (30, 80, 84), 'bg_fighter': (90, 64, 40),
}


def flat_bg(im, f):
    """Headshot on its own backdrop: raw/headmask/<key>.png (white = character) cuts the figure out of its painted
    scene and puts it on the character's assigned colour (HEAD_BG), textured with its own grit (grunge.backdrop picks
    two grit kinds from the name). A dark 1px rim keeps the cut edge crisp. No mask -> unchanged."""
    mp = os.path.join(RAW, 'headmask', f)
    if not os.path.exists(mp): return im
    import colorsys
    from PIL import ImageChops, ImageFilter
    from grunge import backdrop
    k = f[:-4]; seed = zlib.crc32(('bg:' + k).encode())
    col = HEAD_BG.get(k) or tuple(int(c * 255) for c in colorsys.hsv_to_rgb((seed % 360) / 360, 0.5, 0.42))
    col = tuple(min(255, int(c * 1.55)) for c in col)   # the grime pass darkens it again later
    m = Image.open(mp).convert('L').resize(im.size, Image.NEAREST)
    out = Image.fromarray(backdrop(im.width, im.height, col, seed)).convert('RGBA')
    rim = ImageChops.subtract(m.filter(ImageFilter.MaxFilter(3)), m)
    out.paste((14, 14, 16, 255), (0, 0), rim)
    out.paste(im, (0, 0), m)
    return out


def pack_guns():
    """gun_<weapon>.png: the idle card plus its firing frames (tools/muzzle_fx.py). `--guns` packs only these."""
    wd = os.path.join(RAW, 'wpn')
    for f in sorted(os.listdir(wd)) if os.path.isdir(wd) else []:
        if not f.startswith('fps_'): continue
        k = f[4:-4]; fire = os.path.join(wd, f'fire_{k}.png')
        im = Image.open(os.path.join(wd, f)).convert('RGBA'); idle = Image.new('RGBA', (im.width + 48, im.height + 48)); idle.paste(im, (24, 24))
        idle = dirty(idle, k, 'gun')   # before the fire frames, which are built from it
        # idle = the still sprite at the clip's padding; firing = the clip frame with the biggest flash
        # fireseq_<k> (full firing clip) -> idle + every clip frame that differs from idle, played once per shot;
        # otherwise the older fire_<k> -> idle + the single frame with the biggest flash
        seq, rel = os.path.join(wd, f'fireseq_{k}.png'), os.path.join(wd, f'reload_{k}.png')
        if os.path.exists(seq): cells = [idle] + [c for c in grid_frames(seq) if diff(c, idle) > 30]
        elif k not in MELEE: cells = [idle] + (muzzle_fx.rd_fire_frames(idle, k, wd) or muzzle_fx.fire_frames(idle, k))   # RD effect, else drawn   # built from the idle art itself, so it can't drift
        else: cells = [idle, idle]
        edge = 24 + im.width - 1                                   # last row / column of the generated art
        box = (0, 0, edge + 1 + GUN_EXT, edge + 1 + GUN_EXT)
        strip([extend_arm(c, edge) for c in cells], box).save(os.path.join(OUT, f'gun_{k}.png'), optimize=True)
        # the generated reload clips (raw/wpn/reload_<k>.png) morphed the guns instead of reloading them, so they are no
        # longer packed: tools/reload_pack.py cuts the idle card into parts for a procedural reload (gunrp_<k>)


def main():
    n = 0
    for f in sorted(os.listdir(os.path.join(RAW, 'base'))):
        k = f[:-4]
        rot = os.path.join(RAW, 'rot', f)
        if os.path.exists(rot):
            sh = Image.open(rot).convert('RGBA'); cw, ch = sh.width // 3, sh.height // 3
            cells = [despeckle(sh.crop((x * cw, y * ch, x * cw + cw, y * ch + ch))) for x, y in CELLS]
        else:
            cells = [despeckle(Image.open(os.path.join(RAW, 'base', f)).convert('RGBA'))] * 5  # single view: same cell for every angle
        cells = [dirty(c, k, 'sprite') for c in cells]
        box = union(cells)
        anim = {v: {a: os.path.join(RAW, 'anim', f'{k}_{v}_{a}.png') for a in ('walk', 'attack')} for v in ('front', 'side')}
        if any(os.path.exists(p) for d in anim.values() for p in d.values()):
            g = int((box[2] - box[0]) * GROW)
            box = (box[0] - g, box[1], box[2] + g, box[3])
            pbox = (box[0] + PAD, box[1] + PAD, box[2] + PAD, box[3] + PAD)
            out = []
            for vi, v in ((0, 'front'), (2, 'side')):
                base = Image.new('RGBA', (cells[0].width + 2 * PAD, cells[0].height + 2 * PAD)); base.paste(cells[vi], (PAD, PAD))
                w = pick(sheet_frames(anim[v]['walk']), 'walk', pbox) if os.path.exists(anim[v]['walk']) else [base, base]
                a = (pick(sheet_frames(anim[v]['attack']), 'attack', pbox) if os.path.exists(anim[v]['attack']) else None) or [base]
                if os.path.exists(anim[v]['attack']) and a[0] is base: print('  no clean attack frame:', k, v)
                if v == 'side' and not os.path.exists(anim['side']['attack']) and os.path.exists(anim['front']['attack']): out += out[:3]; continue
                out += [dirty(c, k, 'sprite') for c in w + a]
            # never clip a chosen frame: if one still spills past the box, grow the box (and the static strip with it)
            if any(outside(f, pbox) for f in out):
                u = union(out); pbox = (min(pbox[0], u[0]), min(pbox[1], u[1]), max(pbox[2], u[2]), max(pbox[3], u[3]))
                box = (pbox[0] - PAD, pbox[1] - PAD, pbox[2] - PAD, pbox[3] - PAD)
            strip(out, pbox).save(os.path.join(OUT, f'anim_{k}.png'), optimize=True)
        strip(cells, box).save(os.path.join(OUT, f'spr_{k}.png'), optimize=True); n += 1
    for f in sorted(os.listdir(os.path.join(RAW, 'head'))):
        dirty(flat_bg(Image.open(os.path.join(RAW, 'head', f)).convert('RGBA'), f), f, 'head').save(os.path.join(OUT, f'head_{f}'), optimize=True)
    # world surface textures (64px seamless tiles) -> tex_<name>.png; the game paints them over its procedural
    # canvases and keeps the procedural lights (src/10_render.js applyArtTextures). Not grunged: noise would break the seams.
    td = os.path.join(RAW, 'tex')
    for f in sorted(os.listdir(td)) if os.path.isdir(td) else []:
        im = Image.open(os.path.join(td, f)).convert('RGB')
        if f == 'carpet.png': im = im.point(lambda v: int(v * 0.72))   # came out too bright and saturated
        im.save(os.path.join(OUT, f'tex_{f}'), optimize=True)
    # item pickups and props -> item_<name>.png, cropped to their pixels, grunged (the corpse is turned to lie down)
    idir = os.path.join(RAW, 'item')
    for f in sorted(os.listdir(idir)) if os.path.isdir(idir) else []:
        im = Image.open(os.path.join(idir, f)).convert('RGBA')
        if f == 'body.png': im = im.rotate(90, expand=True)
        b = im.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox()
        dirty(im.crop(b) if b else im, f, 'item').save(os.path.join(OUT, f'item_{f}'), optimize=True)
    icons = os.path.join(RAW, 'icon')
    for f in sorted(os.listdir(icons)) if os.path.isdir(icons) else []:   # weapon icons (pickups, shop)
        im = Image.open(os.path.join(icons, f)).convert('RGBA'); b = im.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox()
        (im.crop(b) if b else im).save(os.path.join(OUT, f'icon_{f}'), optimize=True)
    pack_guns()
    print('packed', n, 'sprites,', len(os.listdir(os.path.join(RAW, 'head'))), 'headshots')
    import subprocess
    subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'reload_pack.py')], check=True)


if __name__ == '__main__':
    pack_guns() if '--guns' in sys.argv else main()
