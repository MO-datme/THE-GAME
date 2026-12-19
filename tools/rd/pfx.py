"""Particle + critter pass: Retro Diffusion art for Fx particles (smoke, fire, sparks, steam, blood, splashes...),
the rat billboard (4-direction walk) and the cockroach (top-down walk, laid flat on the floor).

Run from tools/rd/ (needs /tmp/rdtools = copy of tools/rd/*.py).
  python3 pfx.py cost            -> free dry run
  python3 pfx.py vfx [keys]      -> /tmp/rdout/pfx/vfx_<k>.png      animated sheets (rd_animation__vfx)
  python3 pfx.py still [keys]    -> /tmp/rdout/pfx/still_<k>.png    4 variants each (rd_core__default)
  python3 pfx.py critter         -> /tmp/rdout/pfx/rat.png, roach_base.png, roach.png
Keep what you like in assets/art/raw/pfx/, then python3 tools/art_pack.py --pfx && node tools/build.js.
RD_BUDGET caps the spend of one run."""
import sys, os, io, base64
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, '/tmp/rdtools')
from rd import gen, cost

O = '/tmp/rdout/pfx'
BUDGET = float(os.environ.get('RD_BUDGET', '3.0'))
S = "dark gritty cyberpunk, pixel art game effect, black background"
VFX = {   # key = Fx.K particle kind it textures (src/46_fx.js); the frames play over the particle's life
 'smoke': "a thick puff of dirty grey smoke billowing out and slowly dissipating",
 'fire': "a small burst of orange and yellow fire flames flaring and dying out",
 'spark': "one tiny bright white-hot spark glint twinkling, four-point star flare, small centered",
 'steam': "a round soft fluffy white steam cloud puff, seen from the front, swirling and thinning out",
 'blood': "a splash of dark red blood droplets spraying out",
 'ember': "a single glowing orange ember flickering and fading",
 'splash': "a raindrop hitting a puddle, small water splash crown and ripple, seen from the side",
 'neon': "a small glowing neon pink and cyan energy spark flickering",
 'spore': "a puff of glowing green toxic spores drifting and fading",
}
STILL = {
 'debris': "small chunks of broken grey concrete rubble and rusty metal bits, single small object",
 'glass': "a small sharp shard of broken glass, glinting",
 'gib': "a small chunk of bloody red flesh gore",
 'drop': "a single falling water raindrop, glossy blue-white",
}


def vfx_job(k): return dict(prompt=f"{VFX[k]}, {S}", prompt_style='rd_animation__vfx', width=48, height=48, num_images=1, return_spritesheet=True)
def still_job(k): return dict(prompt=f"{STILL[k]}, game sprite, {S}", prompt_style='rd_core__default', width=32, height=32, num_images=4, remove_bg=True)
RAT = dict(prompt="side view of a mangy grey-brown sewer rat on all four legs, facing right, long pink tail, small animal, grimy dark cyberpunk", prompt_style='rd_core__default', width=64, height=64, num_images=1, remove_bg=True)
RAT_FB = {'rat_front': "front view of a mangy grey-brown sewer rat on all four legs looking at the viewer, small animal, grimy",
          'rat_back': "back view of a mangy grey-brown sewer rat on all four legs walking away, pink tail, small animal, grimy"}
ROACH = dict(prompt="a single dark brown cockroach, top-down view, long antennae, six legs, glossy shell, grimy", prompt_style='rd_plus__topdown_asset', width=64, height=64, num_images=1, remove_bg=True)


def b64(path):
    return base64.b64encode(open(path, 'rb').read()).decode()


def one(name, job):
    path = f'{O}/{name}.png'
    if os.path.exists(path): return 0
    try:
        imgs, c = gen(job, 'pfx_' + name)
        for i, im in enumerate(imgs): open(path if i == 0 else f'{O}/{name}_{i}.png', 'wb').write(im)
        print('ok', name, c, flush=True); return c or 0
    except Exception as e: print('FAIL', name, e, flush=True); return 0


def batch(jobs):
    total = sum(cost(j) or 0 for _, j in jobs)
    print(f'{len(jobs)} calls, estimated ${total:.2f} (budget ${BUDGET:.2f})', flush=True)
    if total > BUDGET: sys.exit('over budget; set RD_BUDGET or trim the list')
    with ThreadPoolExecutor(2) as ex: print('spent', round(sum(ex.map(lambda a: one(*a), jobs)), 2))


if __name__ == '__main__':
    os.makedirs(O, exist_ok=True)
    cmd, keys = (sys.argv[1] if len(sys.argv) > 1 else 'cost'), sys.argv[2:]
    if cmd == 'vfx': batch([('vfx_' + k, vfx_job(k)) for k in keys or VFX])
    elif cmd == 'still': batch([('still_' + k, still_job(k)) for k in keys or STILL])
    elif cmd == 'critter':
        batch([('rat_base', RAT), ('roach_base', ROACH)] + [(k, dict(RAT, prompt=p)) for k, p in RAT_FB.items()])
        if os.path.exists(f'{O}/rat_base.png'):   # side-view scurry cycle
            batch([('rat', dict(prompt="rat scurrying forward on all four legs, quick small steps, tail swaying", prompt_style='rd_advanced_animation__walking',
                                width=64, height=64, num_images=1, frames_duration=6, input_image=b64(f'{O}/rat_base.png'), return_spritesheet=True, remove_bg=True))])
        base = f'{O}/roach_base.png'
        if os.path.exists(base):   # walk cycle of the top-down roach, legs scuttling, body pointing up the cell
            batch([('roach', dict(prompt="cockroach scuttling forward, legs moving fast, antennae twitching, top-down view", prompt_style='rd_advanced_animation__walking',
                                  width=64, height=64, num_images=1, frames_duration=6, input_image=b64(base), return_spritesheet=True, remove_bg=True))])
    else:
        jobs = [('vfx_' + k, vfx_job(k)) for k in VFX] + [('still_' + k, still_job(k)) for k in STILL] + [('rat', RAT), ('roach_base', ROACH)]
        print('whole pass: $%.2f (+ roach walk ~$0.14)' % sum(cost(j) or 0 for _, j in jobs))
