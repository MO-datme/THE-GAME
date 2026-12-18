import sys, os, io, base64
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, '/tmp/rdtools')
from rd import gen
from PIL import Image
O = '/tmp/rdout/wpn'
GUNS = ['pistol', 'revolver', 'smg', 'nail', 'shotgun', 'autoshotgun', 'rail', 'plasma', 'arc', 'launcher', 'bio']
FX = {'plasma': 'cyan plasma bolt', 'rail': 'cyan rail beam flash', 'arc': 'purple lightning arc', 'bio': 'green acid spray', 'launcher': 'smoky grenade launch flash', 'nail': 'sparks and a nail'}
def b64(im):
    b = io.BytesIO(); im.save(b, 'PNG'); return base64.b64encode(b.getvalue()).decode()
def run(k):
    path = f'{O}/fire_{k}.png'
    if os.path.exists(path): return 0
    im = Image.open(f'{O}/fps_{k}.png').convert('RGBA'); c = Image.new('RGBA', (240, 240)); c.paste(im, (24, 24))
    try:
        imgs, cost = gen(dict(prompt=f"firing the weapon, recoil kick, bright {FX.get(k, 'muzzle flash')} at the barrel", prompt_style='rd_advanced_animation__attack', width=240, height=240, num_images=1,
                              frames_duration=6, input_image=b64(c), return_spritesheet=True, remove_bg=True), 'fire_' + k)
        open(path, 'wb').write(imgs[0]); print('ok', k, flush=True); return cost
    except Exception as e: print('FAIL', k, e, flush=True); return 0
with ThreadPoolExecutor(4) as ex: print('total', round(sum(ex.map(run, GUNS)), 2))
