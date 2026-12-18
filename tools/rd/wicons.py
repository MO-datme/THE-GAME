import sys, os
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, '/tmp/rdtools')
from rd import gen
from wmanifest import W
O = '/tmp/rdout/wpn'
def run(k):
    path = f'{O}/icon_{k}.png'
    if os.path.exists(path): return 0
    try:
        imgs, c = gen(dict(prompt=f"side view of {W[k]}, game item icon", prompt_style='rd_core__default', width=128, height=64, num_images=1, remove_bg=True), 'icon_' + k)
        open(path, 'wb').write(imgs[0]); print('ok', k, flush=True); return c
    except Exception as e: print('FAIL', k, e, flush=True); return 0
import shutil; shutil.copy(f'{O}/pistol_icon.png', f'{O}/icon_pistol.png')
with ThreadPoolExecutor(4) as ex: print('total', round(sum(ex.map(run, W)), 2))
