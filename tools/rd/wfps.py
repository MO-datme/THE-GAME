import sys, os, io, base64
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, '/tmp/rdtools')
from rd import gen
from wmanifest import W
from PIL import Image
O = '/tmp/rdout/wpn'
src = Image.open(f'{O}/pistol_fps.png').convert('RGBA'); bg = Image.new('RGBA', src.size, (24, 26, 36, 255)); bg.alpha_composite(src)
b = io.BytesIO(); bg.convert('RGB').save(b, 'PNG'); REF = base64.b64encode(b.getvalue()).decode()
MELEE = {'pipe', 'katana', 'baton'}
TWO = {'smg', 'nail', 'shotgun', 'autoshotgun', 'rail', 'plasma', 'arc', 'launcher', 'bio'}
def run(k):
    path = f'{O}/fps_{k}.png'
    if os.path.exists(path): return 0
    if k in MELEE: pr = f"first person view of a black gloved right hand gripping {W[k]}, raised and ready to swing"
    elif k in TWO: pr = f"first person view of black gloved hands holding {W[k]}, aiming forward, held at the bottom right of the screen"
    else: pr = f"first person view of a black gloved right hand holding {W[k]}, aiming forward"
    try:
        imgs, c = gen(dict(prompt=pr, prompt_style='rd_core__fps_weapon', width=192, height=192, num_images=1, remove_bg=True, reference_images=[REF]), 'fps_' + k)
        open(path, 'wb').write(imgs[0]); print('ok', k, flush=True); return c
    except Exception as e: print('FAIL', k, e, flush=True); return 0
import shutil; shutil.copy(f'{O}/pistol_fps.png', f'{O}/fps_pistol.png')
with ThreadPoolExecutor(4) as ex: print('total', round(sum(ex.map(run, W)), 2))
