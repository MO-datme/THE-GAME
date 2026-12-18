import sys, io, os, base64
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, '/tmp/rdtools')
from rd import gen, cost
from PIL import Image
O = '/tmp/rdout/anim'; os.makedirs(O, exist_ok=True)
CELL = {'front': (1, 0), 'side': (0, 1)}
ACT = {  # key: (walk prompt, attack prompt) ; None skips
 'shambler': ('slow lurching shambling walk', 'lunging forward and clawing with both arms'),
 'skitter': ('fast scuttling crawl, legs skittering', 'rearing up and biting'),
 'spitter': ('hunched shuffling walk', 'jerking head forward and spitting glowing green acid'),
 'brute': ('heavy stomping walk', 'slamming both huge fists down'),
 'stalker': ('fast crouched prowling walk', 'leaping slash with claws'),
 'howler': ('lurching walk', 'screaming with mouth wide open, sound wave'),
 'punk': ('swaggering walk holding pistol', 'aiming and firing the pistol with muzzle flash'),
 'gunner': ('heavy walk holding shotgun', 'firing the shotgun with big muzzle flash'),
 'trooper': ('marching walk holding rifle', 'aiming and firing the rifle with cyan muzzle flash'),
 'drone': ('hovering bob, rotors spinning', 'firing a laser from its eye'),
 'turret': (None, 'firing twin barrels with muzzle flash'),
 'warden': ('heavy mech stomping walk', 'firing the arm cannon with orange muzzle flash'),
 'mother': ('pulsing breathing, tentacles writhing', 'opening the maw wide and spewing glowing green bile'),
}
def b64(im):
    b = io.BytesIO(); im.save(b, 'PNG'); return base64.b64encode(b.getvalue()).decode()
def frame(k, view):
    if k == 'mother':
        im = Image.open(f'/tmp/rdout/base/{k}.png').convert('RGBA')
    else:
        sh = Image.open(f'/tmp/rdout/rot/{k}.png').convert('RGBA'); cw = sh.width // 3; x, y = CELL[view]
        im = sh.crop((x * cw, y * cw, x * cw + cw, y * cw + cw))
    S = min(256, (int(im.width * 1.25) + 7) // 8 * 8)
    c = Image.new('RGBA', (S, S)); c.paste(im, ((S - im.width) // 2, (S - im.height) // 2)); return c
def jobs(keys):
    out = []
    for k in keys:
        w, a = ACT[k]
        for view in (['front'] if k in ('mother',) else ['front', 'side']):
            for act, pr, style, fd in (('walk', w, 'rd_advanced_animation__walking' if k not in ('drone', 'mother') else 'rd_advanced_animation__idle', 8), ('attack', a, 'rd_advanced_animation__attack', 6)):
                if not pr: continue
                f = frame(k, view)
                out.append((f'{k}_{view}_{act}', dict(prompt=pr, prompt_style=style, width=f.width, height=f.height, num_images=1, frames_duration=fd, input_image=b64(f), return_spritesheet=True, remove_bg=True)))
    return out
J = jobs([a for a in sys.argv[1:] if not a.startswith('--')] or list(ACT))
if '--dry' in sys.argv:
    print(len(J), round(sum(cost(p) for _, p in J), 2)); sys.exit()
def run(j):
    tag, p = j; path = f'{O}/{tag}.png'
    if os.path.exists(path): return 0
    try:
        imgs, c = gen(p, tag); open(path, 'wb').write(imgs[0]); print('ok', tag, c, flush=True); return c
    except Exception as e:
        print('FAIL', tag, e, flush=True); return 0
with ThreadPoolExecutor(4) as ex: print('total', round(sum(ex.map(run, J)), 2))
