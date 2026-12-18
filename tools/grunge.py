"""Grunge pass for packed art: dirt, wear and a dirtier palette, done in code (no Retro Diffusion).

grunge(im, seed, kind) returns a new RGBA image. kind:
  'gun'    first-person weapons: yellowed paint, grime in the crevices, rust streaks, chips and scratches
  'sprite' world NPC / enemy sprites: duller cloth, grime blotches, mud rising from the feet
  'head'   headshots: muted colour and a touch of grime (the game's CRT filter adds the grain)
The noise is seeded and tied to pixel positions, so cells that share an origin (the views and frames of one
sprite, the idle and reload frames of one gun) get the same dirt. Glowing parts (bright, saturated pixels)
are mostly spared so lights, visors and energy cells still read.
"""
import numpy as np
from PIL import Image

AMT = {  # desaturate, bright-paint yellowing, grime depth, speckle rate, mud, rust, grain
    'gun': dict(desat=0.32, yellow=0.24, grime=0.62, speck=0.05, mud=0.0, rust=1.0, grain=0.0),
    'sprite': dict(desat=0.30, yellow=0.20, grime=0.5, speck=0.04, mud=0.5, rust=0.35, grain=0.0),
    'head': dict(desat=0.22, yellow=0.10, grime=0.22, speck=0.012, mud=0.0, rust=0.0, grain=0.0),
}
COLORS = {'gun': 96, 'sprite': 64, 'head': 96}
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
    keep = np.where(glow, 0.35, 1.0)[..., None]     # how much of the effect a pixel takes

    # 1. duller, dirtier palette: desaturate, and age bright paint toward a yellowed off-white
    rgb = rgb + (lum[..., None] - rgb) * p['desat'] * keep
    bright = np.clip((lum - 140) / 90, 0, 1)[..., None] * (~glow)[..., None]
    rgb = rgb * (1 - bright * p['yellow'] * 2.2 * (1 - PAINT))

    # 2. grime: two octaves of blotchy noise, pushed toward brown-black, deeper in already-dark crevices
    n = 0.65 * _noise(rng, h, w, 7, 7) + 0.35 * _noise(rng, h, w, 3, 3)
    n = np.clip((n - 0.38) * 2.4, 0, 1)
    dark = 1 - np.clip(lum / 255, 0, 1) * 0.2
    g = (n * dark * p['grime'])[..., None] * keep
    rgb = rgb * (1 - g) + DIRT * g * 0.6

    # 3. rust streaks running down from the top of metal parts (vertical stretched noise)
    if p['rust']:
        r = _noise(rng, h, w, 9, 2)
        r = np.clip((r - 0.54) * 3.2, 0, 1) * (~glow) * (lum > 60) * ((mx - mn) < 60)   # greys and metals, not skin or cloth
        r = (r * p['rust'])[..., None]
        rgb = rgb * (1 - r * 0.65) + RUST * r * 0.65

    # 4. mud rising from the feet: the bottom third of the figure darkens toward brown, broken up by noise
    if p['mud']:
        ys = np.where(m.any(1))[0]; top, bot = ys[0], ys[-1] + 1
        t = np.clip((np.arange(h) - (bot - (bot - top) * 0.32)) / ((bot - top) * 0.32 + 1e-6), 0, 1)[:, None]
        mud = t * (0.55 + 0.45 * _noise(rng, h, w, 3, 3))
        mud = (mud * p['mud'])[..., None] * keep
        rgb = rgb * (1 - mud) + DIRT * mud * 0.8

    # 5. flecks of dirt and bright chips / scratches in the paint
    if p['speck']:
        s = rng.random((h, w))
        fleck = (s < p['speck']) & ~glow
        rgb[fleck] *= 0.62
        chip = (s > 1 - p['speck'] * 0.45) & ~glow & (lum > 70)
        rgb[chip] = rgb[chip] * 0.55 + np.array([200, 192, 176], np.float32) * 0.45

    # 6. grain (headshots)
    if p['grain']:
        rgb += (rng.standard_normal((h, w, 1)) * 255 * p['grain']).astype(np.float32)

    out = np.where(m[..., None], np.clip(rgb, 0, 255), a[..., :3]).astype(np.uint8)
    # back to a limited palette: keeps the pixel-art look and keeps the PNGs (embedded in the build) small
    res = Image.fromarray(np.dstack([out, alpha]), 'RGBA')
    return res.quantize(COLORS[kind], method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).convert('RGBA')
