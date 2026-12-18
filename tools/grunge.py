"""Grunge pass for packed art: dirt, wear and a dirtier palette, done in code (no Retro Diffusion).

grunge(im, seed, kind) returns a new RGBA image. kind:
  'gun'    first-person weapons: yellowed paint, grime in the crevices, rust streaks, chips and scratches
  'sprite' world NPC / enemy sprites: dingy cloth, fine grime, stains, grimy edges, rust on metal, mud to the knees
  'item'   pickups and props: grime, stains, rust, grimy edges
  'head'   headshots: muted colour and a touch of grime (the game's CRT filter adds the grain)
The noise is seeded and tied to pixel positions, so cells that share an origin (the views and frames of one
sprite, the idle and reload frames of one gun) get the same dirt. Glowing parts (bright, saturated pixels)
are mostly spared so lights, visors and energy cells still read.
"""
import numpy as np
from PIL import Image

AMT = {  # desaturate, bright-paint yellowing, grime depth, speckle rate, mud, rust, grain
    'gun': dict(desat=0.32, yellow=0.24, grime=0.62, speck=0.05, mud=0.0, rust=1.0, grain=0.0),
    'sprite': dict(desat=0.50, yellow=0.42, grime=0.74, speck=0.055, lift=0.5, mud=0.85, rust=0.5, grain=0.0, cell=4, stain=0.72, edge=0.45, dim=0.16, glowkeep=0.75, gamma=1.18, face='band'),
    'item': dict(desat=0.25, yellow=0.25, grime=0.55, speck=0.04, lift=0.4, mud=0.0, rust=0.5, grain=0.0, cell=4, stain=0.45, edge=0.3, dim=0.08, glowkeep=0.5),
    'head': dict(desat=0.42, yellow=0.28, grime=0.5, speck=0.04, mud=0.0, rust=0.0, grain=0.0, cell=6, stain=0.45, edge=0.0, dim=0.1, glowkeep=0.6, gamma=1.12, face='oval'),
}
COLORS = {'gun': 96, 'sprite': 64, 'head': 96, 'item': 48}
DIRT = np.array([58, 46, 32], np.float32)      # brown-black grime
RUST = np.array([132, 64, 28], np.float32)
PAINT = np.array([0.88, 0.84, 0.74], np.float32)  # what bright paint turns into (aged, nicotine-yellow)


def _noise(rng, h, w, cell_y, cell_x):
    """Blocky value noise: a random grid upsampled bilinearly, so blotches have soft but pixel-sized edges."""
    gy, gx = h // cell_y + 2, w // cell_x + 2
    g = Image.fromarray((rng.random((gy, gx)) * 255).astype(np.uint8))
    g = g.resize((gx * cell_x, gy * cell_y), Image.BILINEAR).crop((0, 0, w, h))
    return np.asarray(g, np.float32) / 255


def grunge(im, seed=0, kind='sprite'):
    p = AMT[kind]
    a = np.asarray(im.convert('RGBA')).copy()
    h, w = a.shape[:2]
    rgb, alpha = a[..., :3].astype(np.float32), a[..., 3]
    m = alpha > 40
    if not m.any(): return im.copy()
    rng = np.random.default_rng(seed & 0xffffffff)
    mx, mn = rgb.max(2), rgb.min(2)
    lum = rgb @ np.array([0.299, 0.587, 0.114], np.float32)
    glow = ((mx - mn) > 80) & (mx > 190)           # lights, visors, energy cells, neon
    keep = np.where(glow, p.get('glowkeep', 0.35), 1.0)[..., None]   # how much of the effect a pixel takes
    # (on sprites most bright saturated pixels are cloth, skin or paint, not lights, so they take more of it)
    # faces stay readable: the dirt (grime, rust, stains, flecks, edge grime) mostly skips them; the dark grade still applies
    face = np.zeros((h, w), np.float32)
    if p.get('face') == 'band':      # sprite: the head is the top ~18% of the figure
        ys = np.where(m.any(1))[0]; top, H = ys[0], ys[-1] + 1 - ys[0]
        face[:] = np.clip((top + H * 0.2 - np.arange(h)) / (H * 0.06 + 1e-6), 0, 1)[:, None]
    elif p.get('face') == 'oval':    # headshot: an oval around the centre of the frame
        yy, xx = np.mgrid[0:h, 0:w]
        d = ((xx - w * 0.5) / (w * 0.3)) ** 2 + ((yy - h * 0.44) / (h * 0.3)) ** 2
        face = np.clip((1.35 - d) / 0.5, 0, 1).astype(np.float32)
    dk = keep * (1 - face * 0.85)[..., None]

    # 1. duller, dirtier palette: desaturate, and age bright paint toward a yellowed off-white
    rgb = rgb + (lum[..., None] - rgb) * p['desat'] * keep
    bright = np.clip((lum - 140) / 90, 0, 1)[..., None] * (~glow)[..., None]
    rgb = rgb * (1 - bright * p['yellow'] * 2.2 * (1 - PAINT))

    # 2. grime: two octaves of blotchy noise, pushed toward brown-black, deeper in already-dark crevices
    c = p.get('cell', 7)
    n = 0.65 * _noise(rng, h, w, c, c) + 0.35 * _noise(rng, h, w, 3, 3)
    n = np.clip((n - 0.38) * 2.4, 0, 1)
    dark = 1 - np.clip(lum / 255, 0, 1) * p.get('lift', 0.2)   # lift: how much pale surfaces are spared
    g = (n * dark * p['grime'])[..., None] * dk
    rgb = rgb * (1 - g) + DIRT * g * 0.6

    # 3. rust streaks running down from the top of metal parts (vertical stretched noise)
    if p['rust']:
        r = _noise(rng, h, w, 9, 2)
        r = np.clip((r - 0.54) * 3.2, 0, 1) * (~glow) * (lum > 60) * ((mx - mn) < 60)   # greys and metals, not skin or cloth
        r = (r * p['rust'])[..., None] * (1 - face * 0.85)[..., None]
        rgb = rgb * (1 - r * 0.65) + RUST * r * 0.65

    # 4. mud rising from the feet: the bottom third of the figure darkens toward brown, broken up by noise
    if p['mud']:
        ys = np.where(m.any(1))[0]; top, bot = ys[0], ys[-1] + 1
        t = np.clip((np.arange(h) - (bot - (bot - top) * 0.45)) / ((bot - top) * 0.45 + 1e-6), 0, 1)[:, None] ** 0.7
        mud = t * (0.55 + 0.45 * _noise(rng, h, w, 3, 3))
        mud = (mud * p['mud'])[..., None] * keep
        rgb = rgb * (1 - mud) + DIRT * mud * 0.8

    # 5. flecks of dirt and bright chips / scratches in the paint
    if p['speck']:
        s = rng.random((h, w))
        fleck = (s < p['speck']) & ~glow & (face < 0.5)
        rgb[fleck] *= 0.62
        chip = (s > 1 - p['speck'] * 0.45) & ~glow & (lum > 70) & (face < 0.5)
        rgb[chip] = rgb[chip] * 0.55 + np.array([200, 192, 176], np.float32) * 0.45

    # 6. stains: distinct dark wet patches (oil, blood, sewage) with a sickly brown-green tint
    if p.get('stain'):
        st = _noise(rng, h, w, 5, 5) * 0.7 + _noise(rng, h, w, 2, 2) * 0.3
        st = (np.clip((st - 0.6) * 4, 0, 1) * p['stain'])[..., None] * dk
        rgb = rgb * (1 - st * 0.6) + np.array([46, 44, 26], np.float32) * st * 0.6

    # 7. grime packed into folds and outlines: pixels near the silhouette edge darken
    if p.get('edge'):
        e = np.zeros((h, w), np.float32); mm = m.astype(np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (0, 2), (0, -2), (2, 0), (-2, 0)):
            e += 1 - np.roll(np.roll(mm, dy, 0), dx, 1)
        e = (np.clip(e / 3, 0, 1) * p['edge'])[..., None] * dk
        rgb = rgb * (1 - e * 0.7) + DIRT * e * 0.7

    # 8. overall dimming, so nothing reads as freshly laundered
    if p.get('dim'): rgb = rgb * (1 - p['dim'] * keep * (1 - face * 0.4)[..., None])
    # grimdark grade: crush the shadows (gamma) and pull them toward a cold olive-grey
    if p.get('gamma'):
        v = np.clip(rgb / 255, 0, 1); dk = (1 - v.mean(2, keepdims=True)) * 0.18 * keep
        rgb = 255 * v ** (1 + (p['gamma'] - 1) * keep * (1 - face * 0.5)[..., None])   # faces: half the crush
        rgb = rgb * (1 - dk) + np.array([34, 38, 34], np.float32) * dk

    # 9. grain (headshots)
    if p['grain']:
        rgb += (rng.standard_normal((h, w, 1)) * 255 * p['grain']).astype(np.float32)

    out = np.where(m[..., None], np.clip(rgb, 0, 255), a[..., :3]).astype(np.uint8)
    # back to a limited palette: keeps the pixel-art look and keeps the PNGs (embedded in the build) small
    res = Image.fromarray(np.dstack([out, alpha]), 'RGBA')
    return res.quantize(COLORS[kind], method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).convert('RGBA')


# ---------------- headshot backdrops: one assigned colour per character, each with its own kind of grit ----------------
GRITS = ['concrete', 'drips', 'scratches', 'peeling', 'rust', 'tiles', 'weave', 'soot']


def backdrop(w, h, col, seed, grits=None):
    """A flat colour wall with grit. grits: list of GRITS names (default: two picked from the seed).
    Returns an RGB uint8 array (h, w, 3)."""
    rng = np.random.default_rng(seed & 0xffffffff)
    if grits is None: grits = list(rng.choice(GRITS, 2, replace=False))
    c = np.array(col, np.float32)
    img = np.ones((h, w, 3), np.float32) * c
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    shade = lambda m, k, tint=DIRT: (m[..., None] * k)

    def mix(img, m, to, k):
        m = np.clip(m, 0, 1)[..., None] * k
        return img * (1 - m) + np.array(to, np.float32) * m

    for g in grits:
        if g == 'concrete':      # pitted render: fine pits and mottled patches
            img = mix(img, (_noise(rng, h, w, 9, 9) - 0.5) * 2, (20, 20, 22), 0.35)
            img = mix(img, (rng.random((h, w)) < 0.06).astype(np.float32), (15, 15, 18), 0.5)
            img = mix(img, (rng.random((h, w)) < 0.03).astype(np.float32), c * 1.5 + 20, 0.35)
        elif g == 'drips':       # water stains running down from the top edge
            x0 = rng.integers(0, w, rng.integers(6, 12))
            m = np.zeros((h, w), np.float32)
            for x in x0:
                L = rng.uniform(0.3, 0.95) * h; wd = rng.integers(1, 4)
                col_ = np.clip(1 - yy[:, x:x + wd] / L, 0, 1) ** 0.6
                m[:, x:x + wd] = np.maximum(m[:, x:x + wd], col_)
            m = np.maximum(m, np.clip(1 - yy / (h * 0.12), 0, 1) * 0.6)
            img = mix(img, m * (0.6 + 0.4 * _noise(rng, h, w, 4, 2)), (30, 26, 18), 0.55)
        elif g == 'scratches':   # knife scratches: thin pale diagonals with dark lips
            m = np.zeros((h, w), np.float32); d = np.zeros((h, w), np.float32)
            for _ in range(rng.integers(14, 26)):
                x, y = rng.uniform(0, w), rng.uniform(0, h); a = rng.uniform(-1.2, -0.3) if rng.random() < 0.7 else rng.uniform(0.3, 1.2)
                L = rng.uniform(8, 40)
                for t in np.linspace(0, L, int(L * 2)):
                    px, py = int(x + np.cos(a) * t), int(y + np.sin(a) * t)
                    if 0 <= px < w and 0 <= py < h:
                        m[py, px] = 1
                        if py + 1 < h: d[py + 1, px] = 1
            img = mix(img, d, (12, 12, 14), 0.5); img = mix(img, m, c * 1.6 + 30, 0.55)
        elif g == 'peeling':     # flaking paint showing dark primer, with pale lifted edges
            n = _noise(rng, h, w, 11, 11) * 0.7 + _noise(rng, h, w, 4, 4) * 0.3
            hole = (n > 0.62).astype(np.float32)
            edge = ((n > 0.57) & (n <= 0.62)).astype(np.float32)
            img = mix(img, hole, (36, 32, 30), 0.85); img = mix(img, edge, c * 1.4 + 25, 0.6)
        elif g == 'rust':        # rust bloom spreading from bolts and seams
            n = _noise(rng, h, w, 8, 8) * 0.6 + _noise(rng, h, w, 3, 3) * 0.4
            img = mix(img, (n - 0.55) * 3, (118, 60, 26), 0.7)
            img = mix(img, (n - 0.75) * 4, (60, 28, 14), 0.6)
        elif g == 'tiles':       # grimy tiles: dark grout lines, uneven tile shade
            s = int(rng.integers(12, 20))
            grout = ((xx % s) < 1) | ((yy % s) < 1)
            tshade = rng.random((h // s + 2, w // s + 2))[(yy // s).astype(int), (xx // s).astype(int)]
            img = img * (0.82 + 0.3 * tshade[..., None])
            img = mix(img, grout.astype(np.float32), (14, 14, 12), 0.75)
            img = mix(img, (_noise(rng, h, w, 6, 6) - 0.5) * 2, (30, 28, 20), 0.3)
        elif g == 'weave':       # stained sackcloth / canvas: cross weave plus big stains
            wv = ((xx + (yy // 2) % 2) % 3 < 1) | ((yy + (xx // 2) % 2) % 3 < 1)
            img = mix(img, wv.astype(np.float32), (18, 18, 20), 0.22)
            img = mix(img, (_noise(rng, h, w, 14, 14) - 0.6) * 3, (40, 34, 18), 0.6)
        elif g == 'soot':        # soot and burn: dark smoke rising from the bottom, smudges
            m = np.clip((yy - h * 0.35) / (h * 0.65), 0, 1) * (0.5 + 0.5 * _noise(rng, h, w, 10, 6))
            img = mix(img, m, (8, 8, 8), 0.7)
            img = mix(img, (_noise(rng, h, w, 5, 5) - 0.7) * 3, (6, 6, 6), 0.5)
    # common: a soft vignette so the figure sits forward
    v = ((xx - w / 2) / (w * 0.75)) ** 2 + ((yy - h * 0.45) / (h * 0.75)) ** 2
    img = img * (1 - np.clip(v, 0, 1)[..., None] * 0.3)
    return np.clip(img, 0, 255).astype(np.uint8)
