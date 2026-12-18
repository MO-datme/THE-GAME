"""Bio-mutant weapon pass: first-person art, reload clips and pickup/shop icons for the living weapons.

Run from tools/rd/.   python3 biowpn.py cost | idle | reload | icon     -> /tmp/rdout/biowpn/<kind>_<k>.png
Idle art is img2img from the Bloom Spitter (guns) or the Mono-Edge Blade (claw), so the hand pose and framing
match the rest of the arsenal. Reloads animate a tight crop of the idle art (whole-canvas reloads morph the gun).
Keep what you like: fps_<k>.png and reload_<k>.png into assets/art/raw/wpn/, icon_<k>.png -> assets/art/raw/icon/<k>.png."""
import sys, os, io, base64
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
from rd import gen, cost

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, 'assets', 'art', 'raw', 'wpn')
O = '/tmp/rdout/biowpn'; os.makedirs(O, exist_ok=True)
BUDGET = float(os.environ.get('RD_BUDGET', '4'))
W = {
 'spitgland': ("a living sci-fi pistol made from a pulsing green acid gland, chitin grip, dripping acid nozzle, glowing lime veins", 'bio'),
 'gutburst': ("a grotesque living shotgun made of purple intestines and bone, swollen pink goo sacs, wide fleshy muzzle dripping slime", 'bio'),
 'hivelash': ("a living insect-hive submachine gun, amber chitin plates, honeycomb drum full of glowing green acid, twitching feelers", 'bio'),
 'sporemortar': ("a huge fungal spore launcher, bulbous mushroom cap barrel, glowing yellow spore pods, roots wrapped around the arm", 'bio'),
 'chitinclaw': ("a mutant chitin claw blade growing out of the forearm, serrated purple bone talons, dripping green acid", 'katana'),
}
RELOAD = {
 'spitgland': "squeezes the gland, it swells and refills with glowing acid",
 'gutburst': "pushes a fresh pink goo sac into the fleshy chamber, it squelches shut",
 'hivelash': "twists the honeycomb drum, it refills with glowing acid",
 'sporemortar': "a fresh glowing spore pod grows into the barrel",
}


def b64(im):
    b = io.BytesIO(); im.convert('RGB').save(b, 'PNG'); return base64.b64encode(b.getvalue()).decode()
def on_bg(im, col=(24, 26, 36)):
    bg = Image.new('RGBA', im.size, col + (255,)); bg.alpha_composite(im.convert('RGBA')); return bg


def idle_job(k):
    desc, base = W[k]
    hands = "a black gloved right hand with" if base == 'katana' else "black gloved hands holding"
    return dict(prompt=f"first person view of {hands} {desc}, organic bio-weapon, gritty dark cyberpunk", prompt_style='rd_core__fps_weapon',
                width=192, height=192, num_images=1, remove_bg=True, input_image=b64(on_bg(Image.open(f'{SRC}/fps_{base}.png'))), strength=0.78)


def reload_job(k):
    im = Image.open(f'{O}/fps_{k}.png').convert('RGBA'); c = im.crop(im.getbbox())
    S = ((max(c.size) + 7) // 8) * 8; cv = Image.new('RGBA', (S, S)); cv.paste(c, (S - c.width, S - c.height))
    return dict(prompt=f"first person view, the gloved hand reloads the living gun: lowers it slightly, {RELOAD[k]}, raises it back to the same pose; gun shape unchanged, no firing",
                prompt_style='rd_advanced_animation__custom_action', width=S, height=S, num_images=1, input_image=b64(on_bg(cv)),
                return_spritesheet=True, remove_bg=True, frames_duration=8), S


def icon_job(k):
    return dict(prompt=f"side view of {W[k][0]}, game item icon", prompt_style='rd_core__default', width=128, height=64, num_images=1, remove_bg=True)


def run(kind):
    keys = list(W) if kind != 'reload' else list(RELOAD)
    job = {'idle': idle_job, 'icon': icon_job, 'reload': lambda k: reload_job(k)[0]}[kind]
    total = sum(cost(job(k)) or 0 for k in keys); print(f'{kind}: {len(keys)} calls, ${total:.2f} (budget ${BUDGET})', flush=True)
    if total > BUDGET: sys.exit('over budget')
    def one(k):
        path = f'{O}/{"fps" if kind == "idle" else kind}_{k}.png'
        if os.path.exists(path): return 0
        try:
            if kind == 'reload':
                p, S = reload_job(k); imgs, c = gen(p, f'bio_reload_{k}')
                sh = Image.open(io.BytesIO(imgs[0])).convert('RGBA'); out = Image.new('RGBA', (960, 480)); o = 24 + 192 - S
                for i in range(8): out.paste(sh.crop(((i % 4) * S, (i // 4) * S, (i % 4) * S + S, (i // 4) * S + S)), ((i % 4) * 240 + o, (i // 4) * 240 + o))
                out.save(path)
            else:
                imgs, c = gen(job(k), f'bio_{kind}_{k}'); open(path, 'wb').write(imgs[0])
            print('ok', k, c, flush=True); return c
        except Exception as e: print('FAIL', k, e, flush=True); return 0
    with ThreadPoolExecutor(4) as ex: print('spent', round(sum(ex.map(one, keys)), 2))


if __name__ == '__main__':
    a = sys.argv[1] if len(sys.argv) > 1 else 'cost'
    if a == 'cost': print('idle', sum(cost(idle_job(k)) for k in W), 'icon', sum(cost(icon_job(k)) for k in W))
    else: run(a)
