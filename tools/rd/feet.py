"""Regenerate characters whose base art (and so every rotation view) has the feet cut off by the canvas edge.

For each key: a new full-body base (the old base as a reference image, so the look is kept), num_images=3,
keeping the candidate whose feet clear the bottom edge; then a new rotation sheet from it.  Characters with
animation sheets (the gunner) also get new walk/attack sheets from the new views (anim.py does that part).

    python3 tools/rd/feet.py [--dry] key ...      (needs /tmp/rdtools and /tmp/rdout like run.py)
Writes /tmp/rdout/feet/<key>_cand<i>.png, /tmp/rdout/base/<key>.png, /tmp/rdout/rot/<key>.png.
"""
import sys, io, os, base64
import numpy as np
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, '/tmp/rdtools')
from rd import gen, cost
from manifest import CHARS
from PIL import Image
O = '/tmp/rdout'; RAW = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'art', 'raw')
for d in ('feet', 'base', 'rot'): os.makedirs(f'{O}/{d}', exist_ok=True)
DRY = '--dry' in sys.argv
keys = [a for a in sys.argv[1:] if not a.startswith('--')]


def b64(im):
    b = io.BytesIO(); im.save(b, 'PNG'); return base64.b64encode(b.getvalue()).decode()


def on_dark(im):
    c = Image.new('RGBA', im.size, (24, 26, 36, 255)); c.alpha_composite(im); return c.convert('RGB')


def score(im):
    """Feet clear of the bottom edge (bottom 3 rows empty), and tall: a full figure that fills the cell."""
    a = np.array(im.convert('RGBA'))[:, :, 3] > 40
    if a[-3:].any() or a[:2].any() or a[:, :2].any() or a[:, -2:].any(): return -1
    ys = np.where(a.any(1))[0]
    return ys.max() - ys.min() if len(ys) else -1


def base_payload(k):
    st, desc, _, _ = CHARS[k]; old = Image.open(f'{RAW}/base/{k}.png').convert('RGBA')
    p = (f"full body game character sprite of {desc}, standing facing the viewer, neutral pose, arms at sides, "
         "whole figure from the top of the head down to the boots, feet fully visible with a little empty space below them, gritty neon cyberpunk")
    return dict(prompt=p, prompt_style=st, width=128, height=128, num_images=3, remove_bg=True, reference_images=[b64(on_dark(old))])


def one(k):
    try:
        bp = base_payload(k)
        if DRY: return cost(bp) + 0.1
        spent = 0; best, bs = None, -1
        if not os.path.exists(f'{O}/base/{k}.png'):
            imgs, c = gen(bp, k + ':feetbase'); spent += c
            for i, b in enumerate(imgs):
                p = f'{O}/feet/{k}_cand{i}.png'; open(p, 'wb').write(b); s = score(Image.open(p))
                print(k, 'cand', i, 'score', s, flush=True)
                if s > bs: best, bs = p, s
            if bs < 0: print('NOFIT', k, flush=True); return spent
            Image.open(best).save(f'{O}/base/{k}.png')
        if not os.path.exists(f'{O}/rot/{k}.png'):
            imgs, c = gen(dict(prompt=CHARS[k][1].split(',')[0], prompt_style='rd_advanced_animation__rotate', width=128, height=128, num_images=1,
                               input_image=b64(Image.open(f'{O}/base/{k}.png').convert('RGBA')), remove_bg=True, return_spritesheet=True), k + ':feetrot')
            spent += c; open(f'{O}/rot/{k}.png', 'wb').write(imgs[0])
        print('ok', k, spent, flush=True); return spent
    except Exception as e:
        print('FAIL', k, e, flush=True); return 0


with ThreadPoolExecutor(4) as ex: print('total', round(sum(ex.map(one, keys)), 2))
