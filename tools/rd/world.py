"""World pass: seamless surface textures for walls / floors / ceilings, and item + prop sprites that replace the
procedural placeholders drawn by Sprites.icon.

Run from tools/rd/.   python3 world.py cost        -> free dry run of the whole batch
                      python3 world.py tex [keys]  -> /tmp/rdout/world/tex/<k>.png   (64x64, rd_tile__single_tile)
                      python3 world.py item [keys] -> /tmp/rdout/world/item/<k>.png  (64x64, rd_core__default, bg removed)
Keep what you like by copying into assets/art/raw/tex/ and assets/art/raw/item/, then
python3 tools/art_pack.py && node tools/build.js.  RD_BUDGET caps the spend of one run."""
import sys, os
from concurrent.futures import ThreadPoolExecutor
from rd import gen, cost

O = '/tmp/rdout/world'
BUDGET = float(os.environ.get('RD_BUDGET', '3.0'))
G = "grimy, stained, worn, dark gritty cyberpunk slum, seamless tileable texture, top-down flat"
TEX = {   # key = R.textures name (src/10_render.js)
 'concrete': "cracked grey concrete wall panels with rust stains, water streaks and grime",
 'brick': "dark red brick wall with crumbling mortar, soot and graffiti residue",
 'metal': "riveted dark steel wall plates, scratched paint, rust streaks and bolts",
 'tech': "dark industrial tech wall panel, cables, vents and small control boxes",
 'helix': "clean pale grey corporate wall panels with thin seams, slight smudges",
 'sewer': "slimy green-grey sewer brick wall, moss and dripping sludge stains",
 'bloom': "purple fleshy fungal growth covering a wall, spores, mould and veins",
 'bldA': "grimy grey apartment block facade, small dark windows, AC units",
 'bldB': "blue-grey concrete tower facade, dark window grid, stains",
 'bldC': "mauve concrete building facade, dark windows, balconies, grime",
 'door': "heavy steel industrial door, scratched grey paint, hazard stripe at the bottom",
 'doorLocked': "heavy rusted steel security door, red hazard stripes, dents",
 'asphalt': "cracked wet dark asphalt road with faded paint and oil stains",
 'sidewalk': "cracked grey pavement slabs with chewing gum, dirt and puddle stains",
 'tile': "dirty cracked checkered floor tiles, grimy grout, stains",
 'grate': "rusty steel floor grate over darkness",
 'wood': "old dark wooden floorboards, scuffed and stained",
 'crate': "weathered wooden shipping crate side, stencil marks, dirt",
 'water': "dark murky polluted water surface with oily sheen",
 'sludge': "toxic green sludge with bubbles and scum",
 'ceil': "grimy grey ceiling panels, stains and water damage",
 'ceilDark': "dark industrial ceiling with pipes, ducts and grime",
 'carpet': "dirty worn dark red carpet with stains and cigarette burns",
 'hazard': "worn yellow and black hazard stripes on dented steel, scratched",
}
ITEM = {  # key = Sprites.icon name (src/35_sprites.js)
 'medkit': "a battered white first aid kit with a red cross", 'stim': "a sci-fi stim injector syringe with green fluid",
 'antitox': "a green antitoxin bottle with a metal cap", 'battery': "a blue glowing power cell battery",
 'bullets': "a small dented box of pistol ammo with brass rounds", 'shells': "a red box of shotgun shells",
 'cells': "a blue glowing energy cell ammo pack", 'grenades': "an olive green ammo crate of grenades",
 'gel': "a jar of glowing green bio gel", 'acid': "a cracked glass vial of bubbling yellow-green acid with a corroded metal cap",
 'goo': "a wet translucent pink-purple sac of sticky goo with veins", 'spores': "a cluster of three pale yellow fungal spore pods in a rusty clip", 'creds': "a stack of gold credit chips",
 'key': "a white keycard with a red stripe", 'armor': "a scuffed grey-blue armoured vest",
 'helmet': "a scratched tactical helmet with a cyan visor", 'crate': "a small dirty wooden supply crate",
 'medcrate': "a white medical supply crate with a cyan cross", 'drone': "a small broken yellow drone with a red eye",
 'sample': "a glass vial with glowing purple sample", 'stone': "a purple crystal stone glowing faintly",
 'book': "an old red ledger book", 'spike': "a cyan glowing data spike chip",
 'barrel': "a rusty green toxic waste barrel", 'barrelR': "a rusty red explosive fuel barrel",
 'trash': "a pile of black trash bags and garbage", 'pod': "a purple fungal spore pod with glowing green core",
 'body': "a dead body lying on the ground in a pool of blood, dark clothes", 'lamp': "a tall rusty street lamp post with a warm light",
 'plant': "a scraggly potted plant in a cracked pot", 'terminal': "a grimy computer terminal with a green screen",
 'fire': "a burning trash fire in an oil drum, flames",
}


def tex_job(k): return dict(prompt=f"{TEX[k]}, {G}", prompt_style='rd_tile__single_tile', width=64, height=64, num_images=1)
def item_job(k): return dict(prompt=f"{ITEM[k]}, game item sprite, grimy worn, dark cyberpunk", prompt_style='rd_core__default', width=64, height=64, num_images=1, remove_bg=True)


def run(kind, keys):
    table, job = (TEX, tex_job) if kind == 'tex' else (ITEM, item_job)
    keys = keys or list(table); d = f'{O}/{kind}'; os.makedirs(d, exist_ok=True)
    total = sum(cost(job(k)) or 0 for k in keys)
    print(f'{kind}: {len(keys)} calls, estimated ${total:.2f} (budget ${BUDGET:.2f})', flush=True)
    if total > BUDGET: sys.exit('over budget; set RD_BUDGET or trim the list')
    def one(k):
        path = f'{d}/{k}.png'
        if os.path.exists(path): return 0
        try: imgs, c = gen(job(k), f'world_{kind}_{k}'); open(path, 'wb').write(imgs[0]); print('ok', k, c, flush=True); return c
        except Exception as e: print('FAIL', k, e, flush=True); return 0
    with ThreadPoolExecutor(4) as ex: print('spent', round(sum(ex.map(one, keys)), 2))


if __name__ == '__main__':
    a = sys.argv[1:] or ['cost']
    if a[0] == 'cost':
        for kind, t, j in (('tex', TEX, tex_job), ('item', ITEM, item_job)): print(kind, round(sum(cost(j(k)) or 0 for k in t), 2))
    else: run(a[0], a[1:])
