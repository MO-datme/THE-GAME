"""Firing frames for the 2D first-person guns, drawn over the idle art (used by tools/art_pack.py).

Each weapon gets four frames after its idle card: kick + full effect, half effect, recover, settle. The gun is the idle
drawing moved and tilted, so the clip joins the idle frame at both ends. The effect is drawn along the barrel (found
from the art) in a style that matches what the gun shoots:

  flame  powder guns: a forward flame tongue with side petals, sparks, then a smoke wisp
  wide   shotguns: a broader, shorter flame with pellet sparks
  spark  rivet driver: a small hot flash and a spray of sparks
  plasma an energy orb on the muzzle, then a ring that opens and fades
  rail   a beam to the card edge with a tight ring, then a thinning trail
  arc    jagged lightning forks that change every frame
  spit   bio guns: a wet splat with flung droplets that fall
  boom   grenade launcher: a stubby flame and a big smoke ring
  spores spore mortar: a puff of glowing spores and dust from the pod cluster

Everything is drawn at half size on a hard-edged palette and doubled (pixel art; the game shader drops alpha < 0.5).
Seeded with crc32 so repacking gives the same pixels.
"""
import math, random, zlib
from PIL import Image, ImageDraw

# style, size (px at full scale), kick (px), tilt (deg), palette (hot core -> outer rim)
YEL = [(255, 255, 240), (255, 236, 150), (255, 176, 60), (214, 96, 30)]
CYAN = [(240, 255, 255), (150, 250, 255), (40, 200, 240), (20, 110, 170)]
VIOLET = [(250, 240, 255), (220, 170, 255), (160, 80, 255), (90, 40, 170)]
SPEC = {
    'pistol':      ('flame', 34, 8, 3.0, YEL),
    'revolver':    ('flame', 46, 12, 5.0, YEL),
    'smg':         ('flame', 28, 5, 1.2, YEL),
    'nail':        ('spark', 24, 5, 1.0, [(255, 255, 235), (255, 230, 160), (255, 150, 50), (170, 80, 30)]),
    'shotgun':     ('wide', 52, 14, 4.5, YEL),
    'autoshotgun': ('wide', 44, 10, 3.0, YEL),
    'rail':        ('rail', 26, 12, 3.5, CYAN),
    'plasma':      ('plasma', 24, 5, 1.0, CYAN),
    'arc':         ('arc', 46, 3, 0.4, VIOLET),
    'launcher':    ('boom', 40, 14, 4.0, YEL),
    'bio':         ('spit', 26, 6, 1.5, [(240, 255, 200), (190, 255, 80), (110, 210, 40), (50, 120, 30)]),
    'spitgland':   ('spit', 22, 6, 2.0, [(245, 255, 190), (210, 255, 60), (130, 220, 30), (60, 120, 20)]),
    'hivelash':    ('spit', 18, 3, 0.6, [(250, 255, 200), (220, 255, 90), (150, 220, 50), (80, 130, 30)]),
    'gutburst':    ('spit', 34, 11, 3.5, [(255, 225, 245), (250, 140, 220), (200, 60, 170), (110, 30, 90)]),
    'sporemortar': ('spores', 44, 12, 3.0, [(255, 252, 210), (250, 230, 120), (210, 180, 70), (120, 100, 50)]),
}
SMOKE = [(150, 146, 140), (112, 108, 104), (84, 80, 78)]
# where the shot leaves the art, when the furthest-up-left pixel is wrong (idle-card pixels, 240px card)
MUZZLE = {'sporemortar': (88, 112)}
AXIS = {'sporemortar': (-0.94, -0.34)}   # barrel direction, where the art has no barrel to read it from


def find_muzzle(im, k):
    """Guns point up-left toward the screen centre: the muzzle is the opaque pixel furthest along that direction.
    The barrel direction is from the art just behind the muzzle to the muzzle."""
    a = im.getchannel('A').load(); W, H = im.size
    if k in MUZZLE: mx, my = MUZZLE[k]
    else:
        best = None
        for y in range(H):
            for x in range(W):
                if a[x, y] > 100 and (best is None or x + 1.3 * y < best): best, mx, my = x + 1.3 * y, x, y
    sx = sy = n = 0
    for y in range(max(0, my - 4), min(H, my + 44)):
        for x in range(max(0, mx - 4), min(W, mx + 44)):
            if a[x, y] > 100 and 12 < math.hypot(x - mx, y - my) < 40: sx += x; sy += y; n += 1
    dx, dy = AXIS.get(k) or ((mx - sx / n, my - sy / n) if n else (-1, -1.1))
    L = math.hypot(dx, dy) or 1
    return mx, my, dx / L, dy / L


class Pen:
    """Half-scale drawing surface centred on the muzzle; coordinates are full-scale offsets along (u = barrel, v = across)."""
    def __init__(self, size, mx, my, ux, uy):
        self.h = size // 2; self.im = Image.new('RGBA', (self.h, self.h)); self.d = ImageDraw.Draw(self.im)
        self.ox, self.oy, self.ux, self.uy = mx / 2, my / 2, ux, uy

    def p(self, u, v):
        return (self.ox + (self.ux * u - self.uy * v) / 2, self.oy + (self.uy * u + self.ux * v) / 2)

    def poly(self, pts, col): self.d.polygon([self.p(u, v) for u, v in pts], fill=col + (255,))

    def disc(self, u, v, r, col):
        x, y = self.p(u, v); r /= 2; self.d.ellipse((x - r, y - r, x + r, y + r), fill=col + (255,))

    def ring(self, u, v, r, w, col):
        x, y = self.p(u, v); r /= 2; self.d.ellipse((x - r, y - r, x + r, y + r), outline=col + (255,), width=max(1, round(w / 2)))

    def line(self, pts, col, w=2): self.d.line([self.p(u, v) for u, v in pts], fill=col + (255,), width=max(1, round(w / 2)))

    def dot(self, u, v, col, s=1):
        x, y = self.p(u, v); x, y = int(x), int(y); self.d.rectangle((x, y, x + s - 1, y + s - 1), fill=col + (255,))

    def out(self, size): return self.im.resize((size, size), Image.NEAREST)


def tongue(P, L, W, pal, petals=True, rnd=None):
    """A muzzle flash: a long forward spike and splayed side spikes around a hot core, nested hot to cool.
    W sets how wide the spikes fan out (shotguns fan wider)."""
    rays = [(0, 1.0, 0.2)] + ([(a * sg, l, w) for a, l, w in ((0.5 + 0.25 * W, 0.62, 0.16), (1.25 + 0.2 * W, 0.34, 0.14)) for sg in (-1, 1)] if petals else [])
    for s, col in zip((1.0, 0.76, 0.52, 0.3), (pal[3], pal[2], pal[1], pal[0])):
        for a, l, w in rays:
            ca, sa = math.cos(a), math.sin(a); ll, ww = L * l * s, L * w * (0.5 + 0.5 * s)
            P.poly([(-sa * ww, ca * ww), (ca * ll * 0.45 - sa * ww * 0.8, sa * ll * 0.45 + ca * ww * 0.8), (ca * ll, sa * ll),
                    (ca * ll * 0.45 + sa * ww * 0.8, sa * ll * 0.45 - ca * ww * 0.8), (sa * ww, -ca * ww)], col)
        P.disc(L * 0.06, 0, L * 0.2 * s, col)


def smoke(P, rnd, n, spread, r, drift, shade=0):
    """Grey puffs drifting up the screen; the outer ring of each is a checker dither so it reads as thin smoke."""
    for _ in range(n):
        u = rnd.uniform(-0.2, 1) * spread; v = rnd.uniform(-0.5, 0.5) * spread; rr = rnd.uniform(0.5, 1) * r
        x, y = P.p(u, v); y -= drift / 2; x -= drift / 4; c = SMOKE[min(2, shade + rnd.randrange(2))]
        R = rr / 2
        for yy in range(int(y - R), int(y + R) + 1):
            for xx in range(int(x - R), int(x + R) + 1):
                d = math.hypot(xx - x, yy - y) / max(R, 0.5)
                if d < 0.6 or (d < 1 and (xx + yy) % 2 == 0): P.im.putpixel((xx, yy), c + (255,)) if 0 <= xx < P.h and 0 <= yy < P.h else None


def effect(style, S, pal, f, rnd):
    """Draw frame f (0 = full, 1 = half, 2 = fading, 3 = last wisps) into a Pen-ready callback."""
    def go(P):
        if style in ('flame', 'wide'):
            wide = style == 'wide'
            if f == 0:
                tongue(P, S * 1.6, 1.0 if wide else 0.0, pal)
                for _ in range(10 if wide else 5):
                    a = rnd.uniform(-0.6, 0.6) * (1.6 if wide else 1); r = rnd.uniform(0.7, 1.4) * S
                    P.dot(math.cos(a) * r, math.sin(a) * r, pal[rnd.randrange(2)], 1 + (rnd.random() < 0.4))
            elif f == 1:
                smoke(P, rnd, 4, S * 0.5, S * 0.28, S * 0.08)
                tongue(P, S * 0.85, 1.0 if wide else 0.0, pal[1:] + [pal[3]], petals=wide)
                for _ in range(4 if wide else 2):
                    a = rnd.uniform(-0.5, 0.5); r = rnd.uniform(1.3, 1.9) * S; P.dot(math.cos(a) * r, math.sin(a) * r, pal[2])
            elif f == 2: smoke(P, rnd, 5, S * 0.6, S * 0.3, S * 0.25)
            else: smoke(P, rnd, 3, S * 0.6, S * 0.22, S * 0.45, 1)
        elif style == 'spark':
            if f == 0:
                P.disc(0, 0, S * 0.7, pal[2]); P.disc(0, 0, S * 0.45, pal[1]); P.disc(0, 0, S * 0.25, pal[0])
            if f < 2:
                for _ in range(9 - 4 * f):
                    a = rnd.uniform(-0.9, 0.9); r0 = rnd.uniform(0.3, 0.8) * S * (1 + f); r1 = r0 + rnd.uniform(0.3, 0.7) * S
                    P.line([(math.cos(a) * r0, math.sin(a) * r0), (math.cos(a) * r1, math.sin(a) * r1)], pal[rnd.randrange(3)], 2)
            else: smoke(P, rnd, 2, S * 0.5, S * 0.3, S * 0.3 * f, 1)
        elif style == 'plasma':
            if f == 0:
                P.disc(S * 0.2, 0, S * 1.2, pal[3]); P.disc(S * 0.2, 0, S * 0.9, pal[2]); P.disc(S * 0.2, 0, S * 0.6, pal[1]); P.disc(S * 0.2, 0, S * 0.35, pal[0])
                P.poly([(S * 0.4, -S * 0.12), (S * 1.6, 0), (S * 0.4, S * 0.12)], pal[1])
            elif f == 1:
                P.ring(S * 0.3, 0, S * 1.6, S * 0.22, pal[2]); P.disc(S * 0.3, 0, S * 0.4, pal[1])
            elif f == 2: P.ring(S * 0.4, 0, S * 2.1, S * 0.12, pal[3])
            if f >= 1:
                for _ in range(6 - f):
                    a = rnd.uniform(0, math.tau); r = S * rnd.uniform(0.5, 1.2) * (0.6 + f * 0.5); P.dot(S * 0.3 + math.cos(a) * r, math.sin(a) * r, pal[rnd.randrange(1, 3)])
        elif style == 'rail':
            if f < 2:
                w = (S * 0.5, S * 0.25)[f]; L = 400
                P.line([(0, 0), (L, 0)], pal[2], w * 1.6); P.line([(0, 0), (L, 0)], pal[1], w); P.line([(0, 0), (L, 0)], pal[0], max(2, w * 0.4))
                P.ring(S * 0.2, 0, S * (1.3 + f * 0.9), S * (0.3 - f * 0.12), pal[1 + f])
                if f == 0: P.disc(0, 0, S * 0.7, pal[0])
            for _ in range((3, 6, 5, 2)[f]):
                u = rnd.uniform(0, 3) * S; P.dot(u, rnd.uniform(-0.6, 0.6) * S * (1 + f * 0.5), pal[rnd.randrange(1, 4)])
        elif style == 'arc':
            for b in range((3, 2, 1, 0)[f]):
                u, v = 0.0, 0.0; pts = [(0, 0)]; ang = rnd.uniform(-0.55, 0.55)
                for _ in range(6):
                    u += S * 0.22; v = math.tan(ang) * u + rnd.uniform(-0.18, 0.18) * S; pts.append((u, v))
                P.line(pts, pal[2], 6); P.line(pts, pal[0], 2)
                br = pts[rnd.randrange(2, 5)]; P.line([br, (br[0] + S * 0.25, br[1] + rnd.choice((-1, 1)) * S * 0.2)], pal[1], 2)
            if f < 2: P.disc(0, 0, S * (0.5 - f * 0.2), pal[1]); P.disc(0, 0, S * (0.28 - f * 0.1), pal[0])
            else:
                for _ in range(3): P.dot(rnd.uniform(0, 0.6) * S, rnd.uniform(-0.3, 0.3) * S, pal[1])
        elif style == 'spit':
            if f == 0:
                P.disc(S * 0.15, 0, S * 0.95, pal[3]); P.disc(S * 0.2, 0, S * 0.7, pal[2]); P.disc(S * 0.25, -S * 0.05, S * 0.4, pal[1])
                P.poly([(S * 0.2, -S * 0.3), (S * 1.3, -S * 0.05), (S * 1.4, S * 0.1), (S * 0.2, S * 0.3)], pal[2])
                P.disc(S * 1.35, 0, S * 0.32, pal[1]); P.dot(S * 0.15, -S * 0.15, pal[0], 2)
            for _ in range((6, 8, 6, 3)[f]):
                u = rnd.uniform(0.3, 1.0) * S * (1 + f * 0.8); v = rnd.uniform(-0.5, 0.5) * S * (1 + f * 0.4)
                fall = f * f * S * 0.12   # droplets drop under the barrel as they fly (screen-down is +v for up-left guns)
                P.disc(u, v + fall, rnd.uniform(0.12, 0.3) * S * (1 - f * 0.15), pal[rnd.randrange(1, 4)])
            if f == 1: P.disc(S * 0.5, 0, S * 0.45, pal[2]); P.disc(S * 0.55, 0, S * 0.22, pal[1])
        elif style == 'boom':
            if f == 0:
                smoke(P, rnd, 5, S * 0.8, S * 0.35, 0)
                tongue(P, S * 1.2, 1.4, pal)
            elif f == 1:
                smoke(P, rnd, 7, S * 0.9, S * 0.45, S * 0.1); P.disc(S * 0.2, 0, S * 0.35, pal[2]); P.disc(S * 0.2, 0, S * 0.18, pal[1])
            elif f == 2: smoke(P, rnd, 7, S * 1.1, S * 0.45, S * 0.35)
            else: smoke(P, rnd, 5, S * 1.2, S * 0.35, S * 0.6, 1)
        elif style == 'spores':
            n = (26, 22, 14, 6)[f]; R = S * (0.6, 1.0, 1.4, 1.7)[f]
            if f < 3: smoke(P, rnd, 4 + f, R * 0.8, S * 0.35, f * S * 0.2, 1)
            if f == 0:
                for _ in range(5): P.disc(rnd.uniform(0, 0.9) * S, rnd.uniform(-0.35, 0.35) * S, rnd.uniform(0.25, 0.45) * S, pal[3])
                P.disc(S * 0.3, 0, S * 0.4, pal[2]); P.disc(S * 0.3, 0, S * 0.22, pal[0])
            for _ in range(n):
                a = rnd.uniform(-1.2, 1.2); r = rnd.uniform(0.2, 1) * R
                P.dot(math.cos(a) * r + S * 0.2, math.sin(a) * r - f * S * 0.15, pal[rnd.randrange(0, 3)], 2 if rnd.random() < 0.5 else 1)
    return go


def fire_frames(idle, k, default=('flame', 34, 8, 3.0, YEL)):
    style, S, kick, tilt, pal = SPEC.get(k, default)
    mx, my, ux, uy = find_muzzle(idle, k)
    out = []
    for f, (kk, rot) in enumerate(((1.0, 1.0), (0.66, 0.62), (0.33, 0.3), (0.1, 0.08))):
        kx, ky = kick * kk * 0.6, kick * kk   # recoil pushes down-right (toward the wrist), tilting the muzzle up
        fr = idle.rotate(-tilt * rot, resample=Image.NEAREST, center=(idle.width, idle.height), translate=(kx, ky))
        # the muzzle moves with the card: rotate it about the same corner, then translate
        t = math.radians(tilt * rot); cx, cy = idle.width, idle.height
        px = cx + (mx - cx) * math.cos(t) - (my - cy) * math.sin(t) + kx
        py = cy + (mx - cx) * math.sin(t) + (my - cy) * math.cos(t) + ky
        rnd = random.Random(zlib.crc32(f'{k}:{f}'.encode()))
        layer = Image.new('RGBA', fr.size)
        P = Pen(fr.width - fr.width % 2, px, py, ux, uy); effect(style, S, pal, f, rnd)(P)
        layer.alpha_composite(P.out(fr.width - fr.width % 2))
        if style in ('flame', 'wide', 'boom') and f >= 1:   # smoke sits behind the gun, flame in front
            under = layer; under.alpha_composite(fr); fr = under
        else: fr.alpha_composite(layer)
        out.append(fr)
    return out


# ---------------------------------------------------------------------------------------------------------------------
# Retro Diffusion firing effects (preferred when present). tools/rd: rd_advanced_animation__attack was run on each gun
# cropped square with room up-left for the effect (raw/wpn/fx_<k>.png, a 3x2 sheet; fx_<k>.json has the crop: bb = gun
# bbox in the fps art, S2 = square side). RD redraws the gun too, so only the effect is kept: every pixel outside the
# (dilated) gun silhouette. It is mapped back onto the idle card and follows the same kick as the gun.

def _rd_effects(k, raw):
    import json, os
    import numpy as np
    from PIL import ImageFilter
    sp, mp = os.path.join(raw, f'fx_{k}.png'), os.path.join(raw, f'fx_{k}.json')
    if not (os.path.exists(sp) and os.path.exists(mp)): return None
    meta = json.load(open(mp)); sh = Image.open(sp).convert('RGBA'); cw, ch = sh.width // 3, sh.height // 2
    S2, bb = meta['S2'], meta['bb']; gw, gh = bb[2] - bb[0], bb[3] - bb[1]
    # the gun's silhouette in the RD input frame (S2 square, gun at bottom-right), grown so a redrawn edge isn't kept
    fps = Image.open(os.path.join(raw, f'fps_{k}.png')).convert('RGBA').crop(bb)
    gun = Image.new('L', (S2, S2)); gun.paste(fps.getchannel('A').point(lambda a: 255 if a > 40 else 0), (S2 - gw, S2 - gh))
    gun = np.array(gun.filter(ImageFilter.MaxFilter(7))) > 0
    fx = []
    for i in range(6):
        c = sh.crop((i % 3 * cw, i // 3 * ch, i % 3 * cw + cw, i // 3 * ch + ch)).resize((S2, S2), Image.NEAREST)
        a = np.array(c); keep = (a[:, :, 3] > 40) & ~gun
        # drop blobs RD leaves that aren't the effect: mostly-black shapes (shadow remnants) and bits by the hand
        from art_pack import components
        lab, big = components(keep); lum = a[:, :, :3].astype(int).sum(2) / 3
        for l in np.unique(lab[keep]):
            b = lab == l; ys = np.nonzero(b)[0]
            if lum[b].mean() < 48 or ys.min() > S2 * 0.55: keep &= ~b
        a[~keep] = 0; a[keep, 3] = 255
        hot = int((keep & (lum > 170)).sum())
        fx.append((Image.fromarray(a), int(keep.sum()), hot))
    # the shot starts on the hottest frame (the flash) and plays on in RD's order, wrapping past the end
    peak = max(range(6), key=lambda i: fx[i][2])
    order = [i % 6 for i in range(peak, peak + 6) if fx[i % 6][1] > 0][:4]
    order = (order + [order[-1]] * 4)[:4]
    off = (bb[0] - (S2 - gw) + 24, bb[1] - (S2 - gh) + 24)   # where the S2 square sits on the idle card
    return [(fx[i][0], off) for i in order], [fx[i][1] for i in order]


def rd_fire_frames(idle, k, raw):
    got = _rd_effects(k, raw)
    if not got: return None
    eff, counts = got
    _, _, kick, tilt, _ = SPEC.get(k, ('flame', 30, 8, 3.0, YEL))
    out = []
    for f, ((e, off), (kk, rot)) in enumerate(zip(eff, ((1.0, 1.0), (0.66, 0.62), (0.33, 0.3), (0.1, 0.08)))):
        if f == 3 and counts[3] > counts[0] * 0.5: e = Image.new('RGBA', e.size)   # last frame: settle clean if nothing fades
        layer = Image.new('RGBA', idle.size); layer.paste(e, off, e)
        both = idle.copy(); both.alpha_composite(layer)
        out.append(both.rotate(-tilt * rot, resample=Image.NEAREST, center=(idle.width, idle.height), translate=(kick * kk * 0.6, kick * kk)))
    return out
