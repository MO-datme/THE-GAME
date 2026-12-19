"""Procedural 2D reload pieces for the sprite guns (no API calls: everything is cut from gun_<id>.png or hand-pixelled).

For every gun with a reload, cuts the idle cell of assets/art/gun_<id>.png into parts and draws the extra props:

  assets/art/gunrp_<id>.png  a strip of 5 cells, each CW wide and CW+XT tall, in the idle cell's own coordinates
                             (cell 0 is the idle cell plus XT empty rows below, so every part lines up when unmoved):
     0 body   the idle frame with the moving parts cut out (an off-hand's hole is smeared shut along the gun axis)
     1 mag    the magazine / cell / drum / cylinder cut from the art (smeared up its own axis so it can slide out of
              the well without showing a cut end), or a drawn one
     2 hand   the off-hand: cut from the art (its forearm smeared down XT more px), or the SMG's gloved hand for one-handed guns
     3 obj    the thing the hand brings in (a shell, speedloader, grenade, pod...) when it is not the mag itself
     4 fx     loose bits (spent brass, goo drops)
  src/37_rl2d_data.js        RL2D_DATA: anchor points and stage timings for src/36_viewmodel.js (Reload2D)

    python3 tools/reload_pack.py [--debug DIR]
"""
import os, sys, json, math
from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ART = os.path.join(ROOT, 'assets', 'art')
XT = 120          # extra rows under every cell: room for a forearm that rises into view
EXT = 64          # GUN_EXT in tools/art_pack.py

# ---- per-weapon cut table (cell pixel coordinates of the idle frame) ----
# kind: mag | cells | revolver | shells | heavy | organic
# axis: muzzle -> rear direction; mag.dir: the way the mag leaves the gun (cell px, y down)
# poly: cut outline; pred: which pixels inside it move (all | dark | bright | notgun | red)
# hand: 'cut' (poly of the off-hand + forearm in the art; hg = where its fist holds things) or 'draw' (one-handed art:
#       the SMG card's gloved left hand is borrowed)
CFG = {
  'pistol':  dict(kind='mag', axis=(42, 30), roll=0.25,
                  mag=dict(poly=[(126, 176), (138, 172), (152, 177), (156, 200), (134, 201), (126, 190)], pred='bright', ext=46, dir=(0.28, 1)),
                  hand='draw', rack=(146, 114)),
  'arc':     dict(kind='cells', axis=(50, 40), roll=0.25, glow=(0.55, 0.3, 1.0),
                  mag=dict(poly=[(126, 176), (140, 172), (152, 177), (156, 200), (134, 201), (125, 190)], pred='bright', ext=46, dir=(0.3, 1)),
                  hand='draw'),
  'revolver': dict(kind='revolver', axis=(70, 45), roll=0.22,
                  mag=dict(poly=[(104, 100), (114, 93), (126, 92), (137, 101), (139, 124), (133, 141), (119, 143), (106, 130)], pred='all', ext=0, dir=(-0.6, 0.8)),
                  hand='draw'),
  'smg':     dict(kind='mag', axis=(70, 30), roll=0.22,
                  hand='cut', hpoly=[(134, 128), (151, 125), (156, 148), (159, 160), (160, 280), (110, 280), (111, 176), (117, 156), (130, 150)], hpred='notgun', handmag=True, dir=(0.15, 1)),
  'nail':    dict(kind='mag', axis=(90, 60), roll=0.2,
                  hand='cut', hpoly=[(88, 122), (104, 115), (127, 120), (132, 140), (127, 156), (140, 166), (142, 200), (142, 280), (82, 280), (84, 200), (90, 168), (85, 148)], hpred='notgun', handmag=True, dir=(-0.2, 1)),
  'autoshotgun': dict(kind='mag', axis=(110, 80), roll=0.2,
                  hand='cut', hpoly=[(90, 128), (108, 118), (132, 120), (152, 134), (162, 160), (152, 190), (130, 199), (127, 280), (80, 280), (80, 190), (87, 160)], hpred='red', handmag=True, dir=(-0.1, 1)),
  'rail':    dict(kind='cells', axis=(90, 100), roll=0.2, glow=(0.3, 0.9, 1.0),
                  mag=dict(draw='cell', seat=(141, 160), dir=(-0.2, 1), col=(64, 224, 255)),
                  hand='draw'),
  'plasma':  dict(hg=(100, 128), kind='cells', axis=(110, 95), roll=0.2, glow=(0.3, 1.0, 0.9),
                  mag=dict(poly=[(152, 107), (171, 105), (180, 118), (180, 143), (160, 146), (152, 130)], pred='all', ext=0, dir=(-0.35, -1)),
                  hand='cut', hpoly=[(82, 122), (98, 124), (110, 140), (122, 160), (128, 185), (126, 205), (125, 280), (62, 280), (64, 205), (76, 190), (82, 160)], hpred='dark'),
  'shotgun': dict(hg=(112, 132), kind='shells', axis=(80, 70), roll=0.28, port=(140, 150),
                  hand='cut', hpoly=[(96, 116), (110, 118), (122, 133), (132, 150), (136, 168), (129, 185), (119, 215), (116, 280), (40, 280), (42, 215), (62, 195), (88, 172), (94, 150), (93, 130)], hpred='dark'),
  'launcher': dict(hg=(135, 163), kind='heavy', axis=(120, 60), roll=-0.2, port=(110, 150),
                  hand='cut', hpoly=[(110, 165), (125, 158), (150, 157), (161, 168), (164, 200), (164, 280), (108, 280), (108, 200)], hpred='dark'),
  'bio':     dict(hg=(116, 138), kind='organic', axis=(90, 50), roll=0.15, port=(106, 122), pod=((90, 220, 60), (190, 255, 90)),
                  hand='cut', hpoly=[(99, 140), (108, 133), (128, 132), (136, 140), (139, 200), (142, 280), (97, 280), (96, 200), (97, 160)], hpred='all'),
  'spitgland': dict(hg=(116, 138), kind='organic', axis=(90, 50), roll=0.15, port=(106, 122), pod=((120, 200, 40), (210, 255, 80)),
                  hand='cut', hpoly=[(99, 140), (108, 133), (128, 132), (136, 140), (139, 200), (142, 280), (97, 280), (96, 200), (97, 160)], hpred='all'),
  'gutburst': dict(hg=(102, 118), kind='organic', axis=(100, 60), roll=0.15, port=(104, 132), pod=((200, 80, 160), (255, 150, 220)),
                  hand='cut', hpoly=[(84, 120), (96, 113), (112, 112), (122, 125), (127, 160), (126, 190), (141, 205), (144, 280), (95, 280), (92, 200), (84, 160)], hpred='notgun', inpaint=False),
  'hivelash': dict(hg=(116, 138), kind='organic', axis=(100, 60), roll=0.15, port=(112, 120), pod=((130, 190, 30), (215, 255, 70)),
                  hand='cut', hpoly=[(99, 140), (108, 133), (128, 132), (136, 140), (139, 200), (142, 280), (97, 280), (96, 200), (97, 160)], hpred='all'),
  'sporemortar': dict(kind='organic', axis=(60, 60), roll=0.12, port=(122, 108), pod=((200, 190, 80), (255, 245, 150)),
                  hand='draw'),
}
# stage timings, as fractions of the reload: these follow Audio2.RELOADS in src/20_audio.js (and the 1.1 s bio_reload
# sample for the rsnd guns), so the art and the clicks land together
TIMES = {
  'pistol': dict(out=0.1, inn=0.55, rack=0.86), 'mag': dict(out=0.08, inn=0.5, rack=0.82),
  'cells': dict(out=0.06, inn=0.48, rack=0.7), 'revolver': dict(open=0.06, eject=0.2, s=[0.42, 0.52, 0.62], close=0.86),
  'shells': dict(bolt=0.05, pump=0.86), 'heavy': dict(out=0.08, inn=0.45, rack=0.82), 'organic': dict(out=0.06, inn=0.45, rack=0.82),
}

def lum(p): return 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2]
def sat(p): mx, mn = max(p[:3]), min(p[:3]); return 0 if mx == 0 else (mx - mn) / mx
def PRED(name):
  return {
    'all': lambda p: True,
    'dark': lambda p: lum(p) < 92 or (p[0] > p[2] + 25 and lum(p) < 120),          # gloves, sleeves, rust
    'bright': lambda p: lum(p) > 70,
    'cyan': lambda p: True,
    'notgun': lambda p: not (lum(p) > 120 and sat(p) < 0.28) and not (p[2] > p[0] + 50 and p[1] > p[0] + 40),
    'red': lambda p: (p[0] > p[1] + 40) or lum(p) < 80,
  }[name]

def inside(poly, x, y):
  c = False; n = len(poly)
  for i in range(n):
    x1, y1 = poly[i]; x2, y2 = poly[(i + 1) % n]
    if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
  return c

def cut(src, poly, pred, dil=True, ybot=200, ymin=0):
  """pixels inside poly that pass pred; below ybot (the forearm, under the gun) everything inside poly goes"""
  W, H = src.size; px = src.load(); m = set()
  for y in range(ymin, H):
    for x in range(W):
      p = px[x, y]
      if p[3] >= 128 and inside(poly, x + .5, y + .5) and (y >= ybot or pred(p)): m.add((x, y))
  if dil:   # take the dark outline pixels that hug the cut part, so the hole doesn't keep a floating outline
    add = set()
    for (x, y) in m:
      for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        q = (x + dx, y + dy)
        if q not in m and 0 <= q[0] < W and 0 <= q[1] < H and px[q][3] >= 128 and lum(px[q]) < 40 and inside(poly, q[0] + .5, q[1] + .5): add.add(q)
    m |= add
  return m

def norm(v): l = math.hypot(*v) or 1; return (v[0] / l, v[1] / l)

def blank(W, H): return Image.new('RGBA', (W, H), (0, 0, 0, 0))

def smear_down(im, cols_from):
  """forearm: copy the bottom row down into the XT extra rows"""
  px = im.load(); W, H = im.size
  for x in range(W):
    p = px[x, cols_from - 1]
    if p[3]:
      for y in range(cols_from, H): px[x, y] = p

def inpaint_axis(body, hole, axis, maxd=16):
  """fill pixels where the off-hand covered the gun: look both ways along the gun axis for gun pixels and stretch them across"""
  px = body.load(); W, H = body.size; ax = norm(axis); fill = {}
  for (x, y) in hole:
    hits = []
    for s in (1, -1):
      for d in range(1, maxd):
        qx, qy = int(round(x + ax[0] * d * s)), int(round(y + ax[1] * d * s))
        if not (0 <= qx < W and 0 <= qy < H): break
        if (qx, qy) in hole: continue
        p = px[qx, qy]
        if p[3] < 128: break
        hits.append((d, p)); break
    if len(hits) == 2:
      fill[(x, y)] = min(hits)[1]
  for k, p in fill.items(): px[k] = p

def bbox(m):
  xs = [p[0] for p in m]; ys = [p[1] for p in m]
  return min(xs), min(ys), max(xs), max(ys)

# ---------------------------------------------------------------- drawing helpers (hand-pixelled props)
OUT = (10, 10, 13, 255)

def put(px, x, y, c, W, H):
  if 0 <= x < W and 0 <= y < H: px[x, y] = c

def ellipse_fill(px, cx, cy, rx, ry, fn, W, H):
  for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
    for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
      d = ((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2
      if d <= 1: c = fn(x, y, d)
      else: continue
      if c: put(px, x, y, c, W, H)

def outline(im):
  """1px dark outline around every opaque blob (the art's style)"""
  px = im.load(); W, H = im.size; o = []
  for y in range(H):
    for x in range(W):
      if px[x, y][3] == 0:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
          qx, qy = x + dx, y + dy
          if 0 <= qx < W and 0 <= qy < H and px[qx, qy][3] > 0 and px[qx, qy] != OUT: o.append((x, y)); break
  for p in o: px[p] = OUT

def draw_shell(im, x, y):
  """shotgun shell standing up, its base at (x, y)"""
  px = im.load(); W, H = im.size
  for yy in range(y - 18, y):
    for xx in range(x - 4, x + 4):
      u = (xx - x + 4) / 8; brass = yy >= y - 6
      if brass: c = (230, 196, 96, 255) if u < 0.3 else (190, 150, 60, 255) if u < 0.7 else (130, 96, 34, 255)
      else: c = (232, 72, 64, 255) if u < 0.3 else (176, 34, 30, 255) if u < 0.75 else (110, 18, 18, 255)
      if yy == y - 7: c = (90, 60, 24, 255)
      put(px, xx, yy, c, W, H)
  outline(im)

def draw_round(px, cx, cy, W, H):
  """a cartridge seen from behind: brass rim + primer"""
  def f(x, y, d):
    if d < 0.2: return (120, 110, 100, 255)
    return (236, 204, 110, 255) if (x < cx and y < cy) else (196, 156, 64, 255) if d < 0.75 else (120, 86, 30, 255)
  ellipse_fill(px, cx, cy, 3.6, 3.6, f, W, H)

def draw_speedloader(im, cx, cy):
  px = im.load(); W, H = im.size
  ellipse_fill(px, cx, cy, 11, 11, lambda x, y, d: (40, 40, 48, 255) if d > 0.55 else (62, 62, 72, 255), W, H)
  for i in range(6):
    a = i * math.pi / 3 + 0.3
    draw_round(px, cx + math.cos(a) * 7, cy + math.sin(a) * 7, W, H)
  ellipse_fill(px, cx, cy, 2.5, 2.5, lambda x, y, d: (90, 90, 100, 255), W, H)
  outline(im)

def draw_casings(im, cx, cy):
  """six spent cases lying loose around (cx, cy)"""
  px = im.load(); W, H = im.size
  import random; R = random.Random(5)
  for i in range(6):
    x0 = cx + R.randint(-12, 12); y0 = cy + R.randint(-10, 10); horiz = R.random() < 0.5
    for k in range(9):
      for j in range(3):
        xx, yy = (x0 + k, y0 + j) if horiz else (x0 + j, y0 + k)
        put(px, xx, yy, (236, 200, 100, 255) if j == 0 else (180, 140, 56, 255) if j == 1 else (110, 80, 28, 255), W, H)
  outline(im)

def draw_grenade(im, x, y):
  """40mm round standing up, base at (x, y)"""
  px = im.load(); W, H = im.size
  for yy in range(y - 26, y):
    for xx in range(x - 7, x + 7):
      u = (xx - x + 7) / 14; top = yy < y - 14
      if top and ((xx - x) ** 2 / 49 + (yy - (y - 14)) ** 2 / 144) > 1: continue
      if top: c = (120, 230, 210, 255) if u < 0.3 else (40, 170, 170, 255) if u < 0.7 else (20, 100, 110, 255)
      else: c = (200, 170, 90, 255) if u < 0.3 else (150, 120, 60, 255) if u < 0.7 else (90, 70, 30, 255)
      if yy in (y - 14, y - 4): c = (40, 36, 30, 255)
      put(px, xx, yy, c, W, H)
  outline(im)

def draw_pod(im, cx, cy, dark, light, r=10):
  """a wet organic pod / gland: lumpy blob, veins, specular glint"""
  px = im.load(); W, H = im.size
  import random; R = random.Random(int(cx * 7 + cy))
  mid = tuple((a + b) // 2 for a, b in zip(dark, light))
  shadow = tuple(int(a * 0.55) for a in dark)
  def f(x, y, d):
    u = (x - cx + r) / (2 * r); v = (y - cy + r) / (2 * r)
    c = light if (u + v) < 0.7 else mid if (u + v) < 1.15 else dark if (u + v) < 1.5 else shadow
    if R.random() < 0.06: c = shadow
    return c + (255,)
  ellipse_fill(px, cx, cy, r, r * 0.9, f, W, H)
  ellipse_fill(px, cx + r * 0.4, cy - r * 0.6, r * 0.5, r * 0.45, f, W, H)
  for k in range(3):   # veins
    a = R.random() * 6.28; x, y = cx, cy
    for s in range(int(r)):
      a += R.uniform(-0.5, 0.5); x += math.cos(a); y += math.sin(a)
      if px[int(x), int(y)][3]: px[int(x), int(y)] = shadow + (255,)
  put(px, int(cx - r * 0.45), int(cy - r * 0.4), (255, 255, 240, 255), W, H)
  put(px, int(cx - r * 0.45) + 1, int(cy - r * 0.4), (255, 255, 240, 255), W, H)
  outline(im)

def draw_cell(im, sx, sy, col):
  """power cell standing up, its bottom at (sx, sy); it reaches 34px up so it can slide out of a well"""
  px = im.load(); W, H = im.size
  for y in range(sy - 34, sy):
    for x in range(sx - 6, sx + 6):
      u = (x - sx + 6) / 12; v = (sy - y)
      c = (150, 156, 166, 255) if u < 0.25 else (96, 100, 112, 255) if u < 0.7 else (54, 56, 66, 255)
      if v <= 3: c = (40, 40, 48, 255) if v < 3 else (120, 120, 130, 255)
      elif 8 <= v <= 20 and 0.2 < u < 0.8: c = tuple(min(255, int(k * (1.25 if u < 0.45 else 0.85))) for k in col) + (255,)
      put(px, x, y, c, W, H)
  outline(im)

def draw_drops(im, cx, cy, col):
  px = im.load(); W, H = im.size
  import random; R = random.Random(9)
  for i in range(5):
    x0 = cx + R.randint(-10, 10); y0 = cy + R.randint(-6, 14); n = R.randint(2, 4)
    for k in range(n + 2):
      for j in range(2 + (k > 1)):
        put(px, x0 + j - (k > 1), y0 + k, tuple(col) + (255,) if j == 0 else tuple(int(c * 0.7) for c in col) + (255,), W, H)
  outline(im)

# ---------------------------------------------------------------- build
def build(wid, cfg, dbg=None):
  src = Image.open(os.path.join(ART, 'gun_%s.png' % wid)).convert('RGBA')
  CW = src.size[1]; cell = src.crop((0, 0, CW, CW)); W, H = CW, CW + XT
  body = blank(W, H); body.paste(cell, (0, 0))
  # the idle art's arm already reaches the bottom of the cell: carry the smear on through the extra rows
  smear_down(body, CW)
  mag = blank(W, H); hand = blank(W, H); obj = blank(W, H); fx = blank(W, H)
  meta = dict(kind=cfg['kind'], axis=norm(cfg['axis']), roll=cfg.get('roll', 0.3), cw=CW, ch=H, ext=EXT)
  bpx = body.load(); cpx = cell.load()
  # ---- magazine / cell / cylinder cut from the art
  if 'mag' in cfg and cfg['mag'].get('draw') == 'cell':
    M = cfg['mag']; d = norm(M['dir']); sx, sy = M['seat']
    draw_cell(mag, sx, sy, M['col'])
    meta['mag'] = dict(box=[sx - 6, sy - 34, sx + 6, sy], dir=d, seat=[sx, sy], c=[sx, sy - 6])
  elif 'mag' in cfg:
    M = cfg['mag']; m = cut(cell, M['poly'], PRED(M['pred'])); d = norm(M['dir'])
    mpx = mag.load()
    # smear back up the well (drawn first, so the real pixels sit on top)
    for k in range(M.get('ext', 0), 0, -1):
      for (x, y) in m:
        q = (int(round(x - d[0] * k)), int(round(y - d[1] * k)))
        if 0 <= q[0] < W and 0 <= q[1] < H: mpx[q] = cpx[x, y]
    for (x, y) in m: mpx[x, y] = cpx[x, y]; bpx[x, y] = (0, 0, 0, 0)
    # the empty well keeps a dark lip where the mag left
    x0, y0, x1, y1 = bbox(m)
    meta['mag'] = dict(box=[x0, y0, x1, y1], dir=d, seat=[(x0 + x1) / 2 + d[0] * (y1 - y0) / 2, (y0 + y1) / 2 + d[1] * (y1 - y0) / 2],
                       c=[(x0 + x1) / 2, (y0 + y1) / 2])
  # ---- off-hand
  if cfg.get('hand') == 'cut':
    pr = PRED(cfg.get('hpred', 'dark'))
    hm = cut(cell, cfg['hpoly'], pr)
    # the forearm continues past the cell bottom: everything at the bottom edge inside the poly goes with the hand
    hpx = hand.load()
    for (x, y) in hm: hpx[x, y] = cpx[x, y]; bpx[x, y] = (0, 0, 0, 0)
    # the body's arm smear under the cut forearm goes with it too
    for x in range(W):
      if (x, CW - 1) in hm:
        for y in range(CW, H): hpx[x, y] = bpx[x, y]; bpx[x, y] = (0, 0, 0, 0)
    if cfg.get('inpaint', True): inpaint_axis(body, hm, cfg['axis'])
    # crumbs: small islands of the body left near the cut (outline bits, specks) go with the hand
    near = lambda x, y: any(inside(cfg['hpoly'], x + dx, y + dy) for dx, dy in ((0, 0), (4, 0), (-4, 0), (0, 4), (0, -4)))
    seen = set()
    for y0 in range(CW):
      for x0 in range(W):
        if (x0, y0) in seen or bpx[x0, y0][3] < 128: continue
        comp, st = [], [(x0, y0)]; seen.add((x0, y0))
        while st:
          x, y = st.pop(); comp.append((x, y))
          for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            q = (x + dx, y + dy)
            if 0 <= q[0] < W and 0 <= q[1] < CW and q not in seen and bpx[q][3] >= 128: seen.add(q); st.append(q)
        if len(comp) < 120 and all(near(x, y) for x, y in comp):
          for q in comp: hpx[q] = bpx[q]; bpx[q] = (0, 0, 0, 0)
    # thin threads: body pixels inside the poly's 3px border with at most 2 body neighbours
    for it in range(3):
      kill = [(x, y) for y in range(CW) for x in range(W) if bpx[x, y][3] >= 128 and near(x, y) and not inside(cfg['hpoly'], x + .5, y + .5)
              and sum(1 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)) if 0 <= x + dx < W and 0 <= y + dy < CW and bpx[x + dx, y + dy][3] >= 128) <= 1]
      for q in kill: hpx[q] = bpx[q]; bpx[q] = (0, 0, 0, 0)
    x0, y0, x1, y1 = bbox([p for p in hm if p[1] < CW - EXT])
    meta['hand'] = dict(cut=True, box=[x0, y0, x1, y1], grip=list(cfg.get('hg', ((x0 + x1) / 2, y0 + 6))))
    if cfg.get('handmag'):
      meta['hand']['mag'] = True; meta['magdir'] = norm(cfg['dir'])
  else:
    # one-handed art: borrow the gloved left hand (fist + forearm, without its magazine) from the SMG card
    hsrc = Image.open(os.path.join(ART, 'gun_smg.png')).convert('RGBA'); hc = hsrc.crop((0, 0, hsrc.size[1], hsrc.size[1]))
    hm = cut(hc, CFG['smg']['hpoly'], PRED('notgun'), ymin=150)
    hpx = hand.load(); spx = hc.load()
    for (x, y) in hm: hpx[x, y] = spx[x, y]
    for x in range(W):
      if (x, CW - 1) in hm:
        for y in range(CW, H): hpx[x, y] = spx[x, CW - 1]
    x0, y0, x1, y1 = bbox(hm)
    meta['hand'] = dict(cut=False, box=[x0, y0, x1, y1], grip=[138, 152])
  # ---- props the hand brings in
  k = cfg['kind']
  if k == 'shells':
    draw_shell(obj, 140, 176); meta['obj'] = dict(att=[140, 176], top=[140, 158])
  elif k == 'revolver':
    draw_speedloader(obj, 140, 168); meta['obj'] = dict(att=[140, 178], top=[140, 168])
    draw_casings(fx, 120, 120); meta['fx'] = dict(c=[120, 120])
  elif k == 'heavy':
    draw_grenade(obj, 140, 176); meta['obj'] = dict(att=[140, 176], top=[140, 150])
  elif k == 'organic':
    dark, light = cfg['pod']; draw_pod(obj, 140, 164, dark, light, r=13); meta['obj'] = dict(att=[140, 178], top=[140, 158])
    draw_drops(fx, 120, 120, light); meta['fx'] = dict(c=[120, 124])
    meta['glow'] = [c / 255 for c in light]
  if 'port' in cfg: meta['port'] = list(cfg['port'])
  if 'rack' in cfg: meta['rack'] = list(cfg['rack'])
  if 'glow' in cfg: meta['glow'] = list(cfg['glow'])
  meta['t'] = TIMES['pistol' if wid == 'pistol' else k]
  strip = blank(W * 5, H)
  for i, im in enumerate([body, mag, hand, obj, fx]): strip.paste(im, (i * W, 0))
  strip.save(os.path.join(ART, 'gunrp_%s.png' % wid), optimize=True)
  if dbg:
    bg = Image.new('RGBA', strip.size, (70, 110, 70, 255)); bg.alpha_composite(strip); bg.save(os.path.join(dbg, 'rp_%s.png' % wid))
  return meta

if __name__ == '__main__':
  dbg = sys.argv[sys.argv.index('--debug') + 1] if '--debug' in sys.argv else None
  only = [a for a in sys.argv[1:] if a in CFG]
  data = {}
  outjs = os.path.join(ROOT, 'src', '37_rl2d_data.js')
  if only and os.path.exists(outjs):
    data = json.loads(open(outjs).read().split('=', 1)[1].strip().rstrip(';'))
  for wid, cfg in CFG.items():
    if only and wid not in only: continue
    data[wid] = build(wid, cfg, dbg); print('packed', wid)
  def rnd(o):
    if isinstance(o, float): return round(o, 3)
    if isinstance(o, list) or isinstance(o, tuple): return [rnd(v) for v in o]
    if isinstance(o, dict): return {k: rnd(v) for k, v in o.items()}
    return o
  with open(outjs, 'w') as f:
    f.write('// generated by tools/reload_pack.py: anchors and stage timings for the 2D procedural reloads (VM.rl2d)\nconst RL2D_DATA = ' + json.dumps(rnd(data), separators=(',', ':')) + ';\n')
