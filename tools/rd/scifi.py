"""Sci-fi weapon pass: redraw every first-person gun as sci-fi (img2img from the current art, so the hand pose,
framing and the arm's exit at the bottom-right corner stay the same), then generate a reload clip for each gun.
Firing clips are not generated: tools/art_pack.py builds them from the idle art, so they join it seamlessly.

Run from tools/rd/.   python3 scifi.py cost      -> free dry run (check_cost) of the whole batch
                      python3 scifi.py idle      -> new idle art      -> /tmp/rdout/scifi/fps_<k>.png
                      python3 scifi.py reload    -> reload clips      -> /tmp/rdout/scifi/reload_<k>.png
Keep what you like by copying into assets/art/raw/wpn/ (fps_<k>.png, reload_<k>.png), then
python3 tools/art_pack.py && node tools/build.js.  BUDGET caps the total spend of one run."""
import sys, os, io, base64
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
from rd import gen, cost

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, 'assets', 'art', 'raw', 'wpn')
O = '/tmp/rdout/scifi'; os.makedirs(O, exist_ok=True); os.makedirs('/tmp/rdout', exist_ok=True)
BUDGET = float(os.environ.get('RD_BUDGET', '5.0'))
MELEE = {'pipe', 'katana', 'baton'}
STYLE = "sleek near-future sci-fi design, matte white and gunmetal armour plating, glowing cyan energy lines and status lights, clean hard-surface panels"
W = {
 'pipe': "an improvised sci-fi shock club built from a conduit pipe, taped grip, exposed glowing cyan wiring",
 'katana': "a mono-molecular sci-fi blade, pale ceramic edge, cyan glowing core line, black wrapped hilt",
 'baton': "a sci-fi riot stun maul, dark armoured head, crackling blue arc emitters",
 'pistol': "a compact sci-fi smart pistol, angular slide, cyan sight and side light strip",
 'revolver': "a heavy sci-fi magnum revolver with a glowing six-chamber energy cylinder, long armoured barrel",
 'smg': "a compact sci-fi bullpup submachine gun, yellow hazard accents, glowing ammo counter",
 'nail': "an industrial sci-fi rivet driver rifle, orange warning plates, drum magazine with glowing indicator",
 'shotgun': "a sci-fi breaching shotgun, chunky armoured receiver, heat-sink fins, orange shell window",
 'autoshotgun': "a sci-fi automatic riot shotgun, black armour, red glowing drum magazine",
 'rail': "a long sci-fi rail rifle with exposed glowing cyan magnetic coils along the barrel",
 'plasma': "a corporate sci-fi plasma rifle, white shell, teal panels, glowing cyan energy cells",
 'arc': "a sci-fi tesla arc projector, twin prongs, purple glowing coils",
 'launcher': "a chunky sci-fi grenade launcher, olive armour, revolving cylinder with glowing rounds",
 'bio': "a living bio-engineered sci-fi gun of purple flesh and chitin, green glowing pustules",
}
TWO = {'smg', 'nail', 'shotgun', 'autoshotgun', 'rail', 'plasma', 'arc', 'launcher', 'bio'}
RELOAD = {'revolver': "swings the cylinder out, ejects the spent rounds, loads fresh glowing rounds, snaps it shut and aims again",
          'shotgun': "tilts the gun and thumbs fresh shells into the loading port one by one, racks it and aims again",
          'autoshotgun': "drops the drum magazine, slaps in a new glowing drum, racks the bolt and aims again",
          'launcher': "opens the cylinder, loads fresh grenades, closes it and aims again",
          'bio': "the living gun pulses and swallows a fresh glowing acid sac, then settles back to aim"}
GUNS = [k for k in W if k not in MELEE]


def b64(im):
    b = io.BytesIO(); im.convert('RGB').save(b, 'PNG'); return base64.b64encode(b.getvalue()).decode()


def on_bg(im, col=(24, 26, 36)):
    bg = Image.new('RGBA', im.size, col + (255,)); bg.alpha_composite(im.convert('RGBA')); return bg


def idle_job(k):
    hands = "black gloved hands holding" if k in TWO else "a black gloved right hand gripping" if k in MELEE else "a black gloved right hand holding"
    return dict(prompt=f"first person view of {hands} {W[k]}, {STYLE}", prompt_style='rd_core__fps_weapon', width=192, height=192,
                num_images=1, remove_bg=True, input_image=b64(on_bg(Image.open(f'{SRC}/fps_{k}.png'))), strength=0.6)


def reload_job(k):
    src = f'{O}/fps_{k}.png' if os.path.exists(f'{O}/fps_{k}.png') else f'{SRC}/fps_{k}.png'
    im = Image.open(src).convert('RGBA'); c = Image.new('RGBA', (240, 240)); c.paste(im, (24, 24))
    act = RELOAD.get(k, "ejects the glowing power cell, inserts a fresh one, racks the gun and returns to aim")
    return dict(prompt=f"first person reload: the hand {act}; same gun, same framing, ends in the starting pose", prompt_style='rd_advanced_animation__custom_action',
                width=240, height=240, num_images=1, input_image=b64(on_bg(c)), return_spritesheet=True, remove_bg=True)


def run(kind):
    keys = list(W) if kind == 'idle' else GUNS; job = idle_job if kind == 'idle' else reload_job
    total = sum(cost(job(k)) or 0 for k in keys)
    print(f'{kind}: {len(keys)} calls, estimated ${total:.2f} (budget ${BUDGET:.2f})', flush=True)
    if total > BUDGET: sys.exit('over budget; set RD_BUDGET or trim the list')
    def one(k):
        path = f'{O}/{"fps" if kind == "idle" else "reload"}_{k}.png'
        if os.path.exists(path): return 0
        try: imgs, c = gen(job(k), f'scifi_{kind}_{k}'); open(path, 'wb').write(imgs[0]); print('ok', k, c, flush=True); return c
        except Exception as e: print('FAIL', k, e, flush=True); return 0
    with ThreadPoolExecutor(4) as ex: print('spent', round(sum(ex.map(one, keys)), 2))


if __name__ == '__main__':
    a = sys.argv[1] if len(sys.argv) > 1 else 'cost'
    if a == 'cost':
        for kind in ('idle', 'reload'):
            ks = list(W) if kind == 'idle' else GUNS; j = idle_job if kind == 'idle' else reload_job
            print(kind, round(sum(cost(j(k)) or 0 for k in ks), 2))
    else: run(a)
