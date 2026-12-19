"""Pack the Retro Diffusion particle + critter art (assets/art/raw/pfx, made by tools/rd/pfx.py) for the game.

  assets/art/pfx_atlas.png   8x8 cells of 32px. Each row is one look (Fx.TILE in src/46_fx.js):
                             animated rows hold 8 frames of an rd_animation__vfx sheet, played over the particle's life;
                             still rows hold 4 variants of two kinds. Colours are kept but each row is levelled to a
                             mean brightness of 0.5, because the shader tints by luminance (particle colour * 2).
  assets/art/crit_rat.png    8 cells of 64px: side walk 0..5 (facing right), front, back. Bottom-centred.
  assets/art/crit_roach.png  6 cells of 64px: top-down walk, head up. Both strips go through tools/grunge.py ('item').
python3 tools/pfx_pack.py && node tools/build.js"""
import os, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from grunge import grunge   # the critters get the same grime as the NPC sprites (one seed per strip, so frames match)

ROOT = os.path.join(os.path.dirname(__file__), '..')
RAW = os.path.join(ROOT, 'assets/art/raw/pfx')
OUT = os.path.join(ROOT, 'assets/art')
C = 32
ANIM = ['smoke', 'fire', 'spark', 'blood', 'steam', 'splash']   # rows 0..5
STILL = [('debris', 'glass'), ('gib', 'drop')]                  # rows 6, 7: 4 variants each


def frames(path, n=4):
    im = Image.open(path).convert('RGBA'); s = im.width // n
    return [im.crop((x * s, y * s, x * s + s, y * s + s)) for y in range(im.height // s) for x in range(n)]


def union(fs):
    bb = [f.getbbox() for f in fs if f.getbbox()]
    return (min(b[0] for b in bb), min(b[1] for b in bb), max(b[2] for b in bb), max(b[3] for b in bb))


def fit(im, box, size, bottom=False, pad=1):
    """crop to box, scale (keeping pixels hard-edged) so the longer side fills size-2*pad, centre (or sit on the bottom)"""
    im = im.crop(box); w, h = im.size; k = (size - 2 * pad) / max(w, h)
    nw, nh = max(1, round(w * k)), max(1, round(h * k))
    im = im.resize((nw, nh), Image.LANCZOS if k < 1 else Image.NEAREST)
    a = im.getchannel('A').point(lambda v: 255 if v > 110 else 0); im.putalpha(a)
    out = Image.new('RGBA', (size, size)); out.paste(im, ((size - nw) // 2, size - pad - nh if bottom else (size - nh) // 2))
    return out


def level(cells):
    """scale RGB so the opaque pixels of the row average 0.5 luminance (the shader multiplies by 2)"""
    tot = n = 0
    for c in cells:
        for r, g, b, a in c.getdata():
            if a: tot += 0.3 * r + 0.59 * g + 0.11 * b; n += 1
    k = 127.5 / (tot / max(1, n))
    for c in cells:
        px = [(min(255, round(r * k)), min(255, round(g * k)), min(255, round(b * k)), a) for r, g, b, a in c.getdata()]
        c.putdata(px)
    return cells


def drop_dark(im, lim=45):
    im = im.copy(); im.putdata([(r, g, b, a if 0.3 * r + 0.59 * g + 0.11 * b > lim else 0) for r, g, b, a in im.getdata()]); return im


def clean_specks(im):
    """RD's background removal leaves white / grey flecks around thin antennae: drop near-grey bright pixels"""
    px = []
    for r, g, b, a in im.getdata():
        if a and min(r, g, b) > 150 and max(r, g, b) - min(r, g, b) < 40: a = 0
        px.append((r, g, b, a))
    im.putdata(px); return im


def atlas():
    A = Image.new('RGBA', (C * 8, C * 8))
    for row, k in enumerate(ANIM):
        fs = frames(f'{RAW}/vfx_{k}.png')
        pick = [fs[round(i * (len(fs) - 1) / 7)] for i in range(8)]
        if k == 'steam': pick = [drop_dark(f) for f in pick]   # the steam puffs came with thick black halos
        box = union(pick)
        for i, c in enumerate(level([fit(f, box, C) for f in pick])): A.paste(c, (i * C, row * C))
    for r, pair in enumerate(STILL):
        cells = []
        for k in pair:
            vs = [Image.open(f'{RAW}/still_{k}{s}.png').convert('RGBA') for s in ('', '_1', '_2', '_3')]
            cells += level([fit(v, v.getbbox(), C) for v in vs])
        for i, c in enumerate(cells): A.paste(c, (i * C, (6 + r) * C))
    A.save(f'{OUT}/pfx_atlas.png')


def critters():
    S = 64
    walk = frames(f'{RAW}/rat.png', 3)[:6]; box = union(walk)
    side = [fit(f, box, S, bottom=True) for f in walk]
    fb = [Image.open(f'{RAW}/rat_{v}.png').convert('RGBA') for v in ('front', 'back')]
    fb = [fit(im, im.getbbox(), S, bottom=True) for im in fb]
    R = Image.new('RGBA', (S * 8, S))
    for i, c in enumerate(side + fb): R.paste(c, (i * S, 0))
    R = grunge(R, 71, 'item'); R.save(f'{OUT}/crit_rat.png')
    print('rat side aspect w/h', round((box[2] - box[0]) / (box[3] - box[1]), 2))
    rw = [clean_specks(f) for f in frames(f'{RAW}/roach.png', 3)[:6]]; box = union(rw)
    Q = Image.new('RGBA', (S * 6, S))
    for i, f in enumerate(rw): Q.paste(fit(f, box, S), (i * S, 0))
    Q = grunge(Q, 72, 'item'); Q.save(f'{OUT}/crit_roach.png')


if __name__ == '__main__':
    atlas(); critters(); print('packed pfx_atlas, crit_rat, crit_roach')
