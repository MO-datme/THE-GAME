"""Pack Retro Diffusion output into the game-ready PNGs that tools/build.js embeds.

  assets/art/raw/rot/<key>.png   3x3 rotation sheet (rd_advanced_animation__rotate, return_spritesheet)
  assets/art/raw/base/<key>.png  single front view (used when there is no rotation sheet, e.g. the Bloom Mother)
  assets/art/raw/head/<key>.png  120x150 headshot

Writes assets/art/spr_<key>.png, a horizontal strip of 5 equal cells in game view order
(always 5 cells: 0 front, 1 front-3/4, 2 side, 3 back-3/4, 4 back; every view faces screen-right, the game
mirrors 5..7), cropped to the union of the opaque pixels so all views keep one scale and
baseline. Headshots are copied to assets/art/head_<key>.png.

    python3 tools/art_pack.py
"""
import os, shutil
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RAW = os.path.join(ROOT, 'assets', 'art', 'raw')
OUT = os.path.join(ROOT, 'assets', 'art')
# sheet cell (col,row) for each game view: front=top-middle, diagonals/sides from the left column, back=bottom-middle
CELLS = [(1, 0), (0, 0), (0, 1), (0, 2), (1, 2)]


def strip(cells):
    box = None
    for c in cells:
        b = c.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox()
        if b: box = b if not box else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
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
        strip(cells).save(os.path.join(OUT, f'spr_{k}.png'), optimize=True); n += 1
    for f in sorted(os.listdir(os.path.join(RAW, 'head'))):
        shutil.copy(os.path.join(RAW, 'head', f), os.path.join(OUT, f'head_{f}'))
    print('packed', n, 'sprites,', len(os.listdir(os.path.join(RAW, 'head'))), 'headshots')


if __name__ == '__main__':
    main()
