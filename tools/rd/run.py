import sys, io, os, base64, json
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, '/tmp/rdtools')
from rd import gen, cost
from manifest import CHARS, PLAYER, OMNI, BIG
from PIL import Image
O = '/tmp/rdout'
only = [a for a in sys.argv[1:] if not a.startswith('--')]
DRY = '--dry' in sys.argv
spent = []
def b64img(im):
    b = io.BytesIO(); im.save(b, 'PNG'); return base64.b64encode(b.getvalue()).decode()
def on_dark(path):
    s = Image.open(path).convert('RGBA'); c = Image.new('RGBA', s.size, (24, 26, 36, 255)); c.alpha_composite(s); return c.convert('RGB')
NONHUMAN = {'skitter', 'drone', 'turret', 'warden', 'mother'}
def base_payload(k):
    st, desc, _, _ = CHARS[k]; sz = BIG.get(k, 128)
    if k in NONHUMAN: p = f"full view game sprite of {desc}, front view facing the viewer, gritty neon cyberpunk"
    else: p = f"full body game character sprite of {desc}, standing facing the viewer, neutral pose, arms at sides, gritty neon cyberpunk"
    return dict(prompt=p, prompt_style=st, width=sz, height=sz, num_images=1, remove_bg=True)
def run(payload, tag, out):
    if os.path.exists(out): return
    if DRY: spent.append(cost(payload)); return
    imgs, c = gen(payload, tag); spent.append(c)
    open(out, 'wb').write(imgs[0]); print('ok', tag, c, flush=True)
def char(k):
    try:
        st, desc, hdesc, scene = CHARS[k]
        b = f'{O}/base/{k}.png'
        if not os.path.exists(b) and DRY: spent.append(cost(base_payload(k))); spent.append(0.1); spent.append(0.1 if hdesc else 0); return
        run(base_payload(k), k + ':base', b)
        if k not in OMNI:
            sz = BIG.get(k, 128)
            run(dict(prompt=desc.split(',')[0], prompt_style='rd_advanced_animation__rotate', width=sz, height=sz, num_images=1,
                     input_image=b64img(Image.open(b).convert('RGBA')), remove_bg=True, return_spritesheet=True), k + ':rot', f'{O}/rot/{k}.png')
        if hdesc:
            run(dict(prompt=f"head and shoulders portrait of {hdesc}, {scene} background, neon cyberpunk, teal and magenta rim light, rain",
                     prompt_style='rd_core__scifi', width=120, height=150, num_images=1, reference_images=[b64img(on_dark(b))]), k + ':head', f'{O}/head/{k}.png')
    except Exception as e:
        print('FAIL', k, e, flush=True)
def player(k):
    try:
        run(dict(prompt=f"head and shoulders portrait of {PLAYER[k]}, rainy canal at night background, neon cyberpunk, teal and magenta rim light",
                 prompt_style='rd_core__scifi', width=120, height=150, num_images=1), k + ':head', f'{O}/head/{k}.png')
    except Exception as e:
        print('FAIL', k, e, flush=True)
keys = [k for k in CHARS if not only or k in only]
pk = [k for k in PLAYER if not only or k in only]
with ThreadPoolExecutor(4) as ex:
    list(ex.map(char, keys)); list(ex.map(player, pk))
print('total', round(sum(x or 0 for x in spent), 2))
