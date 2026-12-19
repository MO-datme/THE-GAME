// ===================================================================
// Procedural sprites (drawn once into canvases) + weapon ASCII art
// ===================================================================
const Sprites = {
  cache: {},
  // mip: world billboards (R.spriteMaterial). The scene is rendered far below screen resolution, so a 128px
  // sprite frame is usually minified 2-6x; with a plain nearest filter every screen pixel then grabs one random
  // texel (a speck of grime, a stray outline pixel) and the figure turns to shimmering garbled noise. Mipmaps
  // average the art down first. Alpha is premultiplied so the averaging doesn't drag transparent black into the
  // edges (spriteMaterial un-premultiplies). Magnification stays nearest, so close-ups keep their crisp pixels.
  tex(cv, mip) {
    const t = new THREE.CanvasTexture(cv);
    t.magFilter = THREE.NearestFilter;
    if (mip) { t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.premultiplyAlpha = true; }
    else { t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
    return t;
  },
  // returns { frames:[tex x6] (front view), views:[...], view(v) -> frames for view v (0 front .. 4 back) }
  // views 5..7 are mirrors of 3..1 (entity sets uFlip). Views 1..4 are built lazily on first use.
  get(key, spr, w, h) {
    if (this.cache[key]) return this.cache[key];
    const S = this, o = { key, spr, w, h, views: [], omni: spr.kind === 'mother' };
    o.view = function (v) { if (this.omni || !(v > 0)) v = 0; return this.views[v] || (this.views[v] = S.buildView(this, v)); };
    o.frames = o.view(0);
    return this.cache[key] = o;
  },
  buildView(o, v) {
    const art = typeof Art !== 'undefined' && Art.sprite(o.key);
    if (art) return Art.frames(o, v, art);
    const spr = o.spr, k = spr.kind, W = v ? 80 : 96, H = Math.round(W * o.h / o.w);
    const frames = [];
    for (let f = 0; f < 6; f++) {
      if (f === 5 && v) { frames.push(o.views[0][5]); continue; } // corpse is single-view
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d');
      if (k === 'humanoid') this.humanoid(g, W, H, spr, f, o.key, v);
      else if (k === 'crawler') this.crawler(g, W, H, spr, f, v);
      else if (k === 'drone') this.drone(g, W, H, spr, f, v);
      else { g.save(); g.scale(W / 64, W / 64); const w64 = 64, h64 = H * 64 / W; this.u = 1;
        if (k === 'turret') this.turret(g, w64, h64, spr, f, v);
        else if (k === 'mother') this.mother(g, w64, h64, spr, f);
        else if (k === 'warden') this.warden(g, w64, h64, spr, f, v);
        g.restore(); }
      if (f !== 5 && (k === 'mother' || k === 'warden' || k === 'turret')) this.shade(g, W, H);
      this.u = 1;
      frames.push(this.tex(cv, true));
    }
    return frames;
  },
  shade(g, W, H) {
    g.save(); g.globalCompositeOperation = 'source-atop';
    const gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.45, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.45)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const gv = g.createLinearGradient(0, 0, 0, H);
    gv.addColorStop(0, 'rgba(255,255,255,0.1)'); gv.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.fillStyle = gv; g.fillRect(0, 0, W, H);
    g.restore();
  },
  ell(g, x, y, rx, ry, col, rot = 0) { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), rot, 0, TAU); g.fill(); },
  rr(g, x, y, w, h, col, r = 3) { g.fillStyle = col; g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill(); },
  limb(g, x1, y1, x2, y2, wdt, col) { g.strokeStyle = col; g.lineWidth = wdt; g.lineCap = 'round'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); },
  // ---- angular, cel-shaded, outlined parts: read cleanly as glyph bands ----
  hx(col, k) { const c = new THREE.Color(col); return '#' + new THREE.Color(Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k)).getHexString(); },
  poly(g, pts, col, o = {}) {
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath();
    g.fillStyle = col; g.fill();
    if (!o.flat) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const w = x1 - x0; g.save(); g.clip();
      g.fillStyle = this.hx(col, 1.42); g.fillRect(x0 - 1, y0 - 1, w * 0.3 + 1, y1 - y0 + 2);
      g.fillStyle = this.hx(col, 0.52); g.fillRect(x1 - w * 0.3, y0 - 1, w * 0.3 + 1, y1 - y0 + 2);
      g.restore();
    }
    if (o.line !== false) { g.strokeStyle = o.stroke || '#060608'; g.lineWidth = o.lw || this.u * 2.1; g.lineJoin = 'miter'; g.stroke(); }
  },
  limbQ(g, x1, y1, x2, y2, w1, w2, col, o) {
    const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    this.poly(g, [[x1 + nx * w1 / 2, y1 + ny * w1 / 2], [x2 + nx * w2 / 2, y2 + ny * w2 / 2], [x2 - nx * w2 / 2, y2 - ny * w2 / 2], [x1 - nx * w1 / 2, y1 - ny * w1 / 2]], col, o);
  },
  blob(g, x, y, r, col, rnd, n = 6) { const pts = []; for (let i = 0; i < n; i++) { const a = i / n * TAU + rnd(); const rr = r * (0.7 + rnd() * 0.5); pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); } this.poly(g, pts, col, { lw: this.u }); },
  rect(g, x, y, w, h, col, o) { this.poly(g, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], col, o); },
  // view: 0 front, 1 front-3/4, 2 side (facing screen-right), 3 back-3/4, 4 back
  humanoid(g, W, H, s, f, key, view = 0) {
    const rnd = mulberry(strHash(key || 'h'));
    const u = this.u = W / 64;
    const cx = W / 2, bulk = s.bulk || 1, hunch = s.hunch || 0, hs = s.head || 1, cr = s.crouch ? 1 : 0;
    const OUT = '#060608';
    if (f === 5) { // corpse: angular heap
      this.poly(g, [[cx - W * 0.46, H - 2], [cx + W * 0.46, H - 3], [cx + W * 0.4, H - 7 * u], [cx - W * 0.4, H - 6 * u]], '#4a0808', { flat: true, line: false });
      this.poly(g, [[cx - W * 0.34, H - 5 * u], [cx + W * 0.12, H - 13 * u * bulk], [cx + W * 0.2, H - 5 * u]], s.coat || s.cloth);
      this.poly(g, [[cx - W * 0.4, H - 4 * u], [cx - W * 0.18, H - 9 * u], [cx - W * 0.12, H - 4 * u]], s.cloth2);
      this.poly(g, [[cx + W * 0.2, H - 6 * u], [cx + W * 0.3, H - 12 * u * hs], [cx + W * 0.38, H - 6 * u]], s.helmet || s.skin);
      this.poly(g, [[cx, H - 4 * u], [cx + 5 * u, H - 7 * u], [cx + 9 * u, H - 3 * u]], '#9a1010', { flat: true });
      return;
    }
    // ---- view geometry: c/sn project the body's lateral/forward axes onto the screen ----
    const th = view * Math.PI / 4, c = Math.cos(th), sn = Math.sin(th), ac = Math.abs(c);
    const back = c < -0.2, prof = ac < 0.45, wk = 0.52 + 0.48 * ac, p2 = sn * sn;
    const as = c > 0.01 ? -1 : 1; // screen side of the near/gun arm ("A"); far arm "B" is -as
    const walk = f === 1 ? 1 : f === 2 ? -1 : 0, atk = f === 3, pain = f === 4;
    const hipY = H * (0.58 + cr * 0.07), shY = H * (0.29 + hunch * 0.15 + cr * 0.08);
    const neck = (s.neck || 1) * H * 0.035;
    const hr = W * 0.125 * hs, headY = shY - neck - hr * 0.9 + hunch * H * 0.07;
    const tw0 = W * 0.18 * bulk, sw0 = tw0 * (s.pads ? 1.35 : 1.15) * (s.armBig ? 1.25 : 1);
    const tw = tw0 * wk, sw = sw0 * wk;
    const lean = pain ? -4 * u : hunch * (4 + 3 * sn) * u;
    const farOn = sn > 0.3;
    g.save(); if (pain) { g.translate(cx, H); g.rotate(-0.14); g.translate(-cx, -H); }
    // ---- legs (thigh / shin with knees, boots); far leg first & darker in side views ----
    const lw = Math.max(5 * u, W * 0.1 * Math.sqrt(bulk));
    const leg = (sd) => {
      const far = farOn && sd !== as, dk = far ? 0.62 : 1, off = far ? -2 * u * sn : 0;
      const fwd = (sd === as ? -1 : 1) * walk * 7 * u;
      const hx = cx + sd * tw0 * 0.45 * ac + off, fx = cx + sd * tw0 * 0.62 * ac - walk * 5 * u * ac + fwd * sn + off, fy = H - 3 * u;
      const kx = (hx + fx) / 2 + sd * (cr * 7 * u + 1 * u) * ac + sn * (2 * u + cr * 6 * u);
      const ky = (hipY + fy) / 2 - cr * 2 * u + (walk * sd > 0 ? -3 * u * ac : 0) + (fwd > 0 ? -3 * u * sn : 0);
      this.limbQ(g, hx, hipY, kx, ky, lw, lw * 0.85, this.hx(s.cloth2, dk));
      this.limbQ(g, kx, ky, fx, fy - 2 * u, lw * 0.85, lw * 0.72, this.hx(s.cloth2, 0.85 * dk));
      const t1 = sd * 2 * u * ac + sn * 3 * u, t2 = sd * 3 * u * ac + sn * 6 * u;
      this.poly(g, [[fx - lw * 0.55 - sn * u, fy - 3 * u], [fx + lw * 0.55 + t1, fy - 3 * u], [fx + lw * 0.7 + t2, fy + 2 * u], [fx - lw * 0.6 - sn * u, fy + 2 * u]], this.hx(s.boots || '#1c1c1e', dk));
    };
    leg(-as); leg(as);
    // ---- coat (tails behind torso; full back panel when seen from behind) ----
    const coatPoly = () => {
      const tb = -sn * 5 * u * (back ? 0 : 1) - walk * 2 * u * sn;
      this.poly(g, [[cx - sw * 0.95 + lean, shY], [cx + sw * 0.95 + lean, shY], [cx + tw0 * 1.35 * wk + tb + sn * 2 * u, H * 0.86], [cx + 2 * u + tb, H * 0.8], [cx - 2 * u + tb, H * 0.8], [cx - tw0 * 1.35 * wk + tb - sn * 3 * u, H * 0.86]], s.coat);
    };
    if (s.coat && !back) coatPoly();
    // ---- arms setup ----
    const aw = Math.max(4 * u, W * 0.085 * (s.armBig ? 1.7 : 1) * Math.sqrt(bulk));
    const shA = shY + 3 * u;
    const shX = sd => cx + lean + sd * (sw0 - aw * 0.35) * ac;
    const armLen = (hipY - shY) * (s.longArms ? 1.45 : 1.05) + (s.armBig ? 8 * u : 0);
    const hand = s.hands || s.skin;
    const armCol = s.sleeves || (s.coat && !s.bareArms ? s.coat : s.skin);
    const armTo = (sx, ex, ey, hx2, hy2, col, dk = 1) => {
      const ac2 = this.hx(s.sleeves || col, dk);
      this.limbQ(g, sx, shA, ex, ey, aw, aw * 0.9, ac2); this.limbQ(g, ex, ey, hx2, hy2, aw * 0.9, aw * 0.75, ac2);
      this.poly(g, [[hx2 - aw * 0.45, hy2 - 1 * u], [hx2 + aw * 0.45, hy2 - 1 * u], [hx2 + aw * 0.4, hy2 + aw * 0.6], [hx2 - aw * 0.4, hy2 + aw * 0.6]], this.hx(hand, dk));
    };
    const clawAt = (x, y, d) => { for (let k = -1; k <= 1; k++) this.poly(g, [[x + k * 2 * u - u, y], [x + k * 3 * u + d * 2 * u, y + 9 * u], [x + k * 2 * u + u, y]], '#e8e8f4', { lw: u * 0.8 }); };
    const gl = (s.gun === 'shotgun' ? 17 : s.gun === 'rifle' ? 19 : 10) * u;
    const gunMode = atk && s.gun ? (c > 0.35 ? 'front' : c < -0.8 ? 'back' : 'side') : null;
    // one arm, sd = screen side, A = near/gun arm
    const arm = (sd) => {
      const A = sd === as, far = farOn && !A, dk = far ? 0.62 : 1, sx = shX(sd) + (far ? -2 * u * sn : 0);
      if (gunMode === 'front') {
        const ox = sn * 6 * u;
        armTo(sx, sx - sd * 2 * u + ox * 0.5, shA + 9 * u, cx + sd * 4 * u + ox, shA + 12 * u, armCol, dk);
      } else if (gunMode === 'side') {
        const reach = 13 * u * sn;
        const hx2 = shX(0) + reach - (A ? 0 : 2 * u), hy2 = shA + (A ? 1 : 3) * u;
        armTo(sx, (sx + hx2) / 2, shA + 5 * u, hx2, hy2, armCol, dk);
        if (A) {
          const gs = Math.min(gl, 13 * u), gy = hy2 - 2.5 * u;
          this.rect(g, hx2 - 3 * u, gy, gs + 3 * u, 4.5 * u, '#2a2e34');
          if (s.gun !== 'pistol') this.rect(g, hx2 - 5 * u, gy + 3 * u, 4 * u, 4 * u, '#22262a', { lw: u });
          const mx = hx2 + gs + 2 * u, my = gy + 2.2 * u;
          this.poly(g, [[mx - 2 * u, my], [mx + 2 * u, my - 6 * u], [mx + 8 * u, my], [mx + 2 * u, my + 6 * u]], '#fff2a0', { flat: true, stroke: '#ffffff' });
        }
      } else if (gunMode === 'back') {
        armTo(sx, sx + sd * 5 * u, shA + 8 * u, cx - sd * sw0 * 0.4, shA + 11 * u, armCol, dk);
      } else if (atk) {
        const ex = sx + sd * 9 * u * ac + 6 * u * sn, ey = shA - 6 * u - 2 * u * sn;
        const hx2 = sx + sd * 7 * u * ac + 13 * u * sn - (far ? 3 * u : 0), hy2 = shA - 18 * u + 4 * u * sn;
        armTo(sx, ex, ey, hx2, hy2, armCol, dk);
        if (s.claws) clawAt(hx2, hy2 - 8 * u, sd * ac + sn);
      } else {
        const swg = walk * 4 * u, fwdA = (A ? 1 : -1) * walk * 7 * u;
        const asym = !A && s.asym ? 10 * u : 0;
        const ex = sx + sd * (3 * u + swg) * ac + fwdA * 0.5 * sn, ey = shA + armLen * 0.5;
        const hx2 = sx + sd * (2 * u + swg * 1.5) * ac + fwdA * sn, hy2 = shA + armLen + asym;
        armTo(sx, ex, ey, hx2, hy2, armCol, dk);
        if (s.claws) clawAt(hx2, hy2 + aw * 0.5, sd * ac + sn);
        if (s.gun && A) { const g2 = (s.gun === 'pistol' ? 8 : 17) * u; this.limbQ(g, hx2, hy2 - 2 * u, hx2 + g2 * 0.7 * sn, hy2 - 2 * u + g2 * (0.95 * ac + 0.4 * sn), 5 * u, 4 * u, '#2a2e34'); }
        if (s.held && !A) this.rect(g, hx2 - 3.5 * u + sd * 2 * u * ac, hy2 - 2 * u, 7 * u, 9 * u, this.hx(s.held, dk));
      }
    };
    // far arm (and both arms when aiming away) sit behind the torso
    if (gunMode === 'back') { arm(-1); arm(1); }
    else if (farOn) arm(-as);
    // backpack peeking out behind in profile
    const pack = (s.gun || s.pads) && !s.coat && !s.sac;
    if (pack && !back && sn > 0.6) this.rect(g, cx + lean - sw - 5 * u * sn, shY + 4 * u, 8 * u, (hipY - shY) * 0.55, this.hx(s.cloth2, 0.75));
    // ---- torso: tapered trapezoid ----
    this.poly(g, [[cx - sw + lean, shY], [cx + sw + lean, shY], [cx + tw * 0.82 + sn * u, hipY + 2 * u], [cx - tw * 0.82 + sn * u, hipY + 2 * u]], s.cloth);
    if (s.apron && !back) this.poly(g, [[cx - tw * 0.6 + lean + sn * tw * 0.4, shY + 6 * u], [cx + tw * 0.6 + lean + sn * tw * 0.4, shY + 6 * u], [cx + tw * 0.75 + sn * tw * 0.6, H * 0.8], [cx - tw * 0.75 + sn * tw * 0.4, H * 0.8]], s.apron);
    if (s.vest) this.poly(g, [[cx - sw * 0.82 + lean, shY + 2 * u], [cx + sw * 0.82 + lean, shY + 2 * u], [cx + tw * 0.72, hipY - 4 * u], [cx - tw * 0.72, hipY - 4 * u]], s.vest);
    if (s.vest && s.armorLines !== false) for (let i = 0; i < 2; i++) this.rect(g, cx - tw * 0.55 + lean, shY + (8 + i * 7) * u, tw * 1.1, 3 * u, this.hx(s.vest, 1.5), { flat: true, lw: u });
    if (s.coat && back) { coatPoly(); this.poly(g, [[cx - 1 * u + lean * 0.5, hipY - 4 * u], [cx + 1 * u + lean * 0.5, hipY - 4 * u], [cx + 1 * u, H * 0.8], [cx - 1 * u, H * 0.8]], OUT, { flat: true, line: false }); }
    if (s.coat && !back && !prof) { const sx = cx + lean + sn * sw * 0.35; this.poly(g, [[sx - 2 * u, shY], [sx + 2 * u, shY], [sx + 1 * u, hipY + 2 * u], [sx - 1 * u, hipY + 2 * u]], OUT, { flat: true, line: false }); }
    if (s.belt) this.rect(g, cx - tw * 0.84, hipY - 3 * u, tw * 1.68, 4 * u, s.belt, { flat: true });
    else this.rect(g, cx - tw * 0.84, hipY - 2 * u, tw * 1.68, 3 * u, this.hx(s.cloth2, 0.6), { flat: true });
    if (pack && back) {
      this.rect(g, cx - tw * 0.62 + lean, shY + 4 * u, tw * 1.24, (hipY - shY) * 0.55, this.hx(s.cloth2, 0.8));
      this.rect(g, cx - tw * 0.4 + lean, shY + 6 * u, tw * 0.8, 3 * u, this.hx(s.cloth2, 1.4), { flat: true, lw: u });
    }
    if (s.sac && !back) { const sx = cx + lean + sn * tw0 * 0.45, sw2 = wk * 0.6 + 0.4; this.poly(g, [[sx - tw0 * 0.7 * sw2, shY + 3 * u], [sx + tw0 * 0.7 * sw2, shY + 3 * u], [sx + tw0 * 0.85 * sw2 + sn * 3 * u, shY + tw0 * 0.9], [sx + sn * 3 * u, shY + tw0 * 1.4], [sx - tw0 * 0.85 * sw2, shY + tw0 * 0.9]], s.sac); }
    if (s.tumors) for (let i = 0; i < 5; i++) this.blob(g, cx + (rnd() - 0.5) * tw * 1.8 + lean, shY + rnd() * (hipY - shY), (2.5 + rnd() * 3.5) * u * bulk, s.tumors, rnd);
    if (s.spots) for (let i = 0; i < 7; i++) this.rect(g, cx + (rnd() - 0.5) * tw * 1.8 + lean, shY + rnd() * (hipY - shY), 2 * u, 2 * u, s.spots, { flat: true, line: false });
    if (s.ribs && !back) for (let i = 0; i < 4; i++) this.rect(g, cx - tw * 0.5 + lean + sn * tw * 0.3, shY + (6 + i * 5) * u, tw, 1.6 * u, s.ribs, { flat: true, line: false });
    if (back && (s.spikes || s.tumors)) for (let i = 0; i < 4; i++) this.poly(g, [[cx + lean - 2 * u, shY + (5 + i * 6) * u], [cx + lean, shY + (2 + i * 6) * u], [cx + lean + 2 * u, shY + (5 + i * 6) * u]], s.spikes || s.tumors, { lw: u }); // spine ridge
    if (s.pads) for (const sd of [-1, 1]) this.poly(g, [[cx + sd * (sw + 3 * u) + lean, shY + 7 * u], [cx + sd * (sw - 9 * u * wk) + lean, shY - 3 * u], [cx + sd * (sw + 1 * u) + lean, shY - 4 * u], [cx + sd * (sw + 5 * u) + lean, shY + 1 * u]], this.hx(s.pads, farOn && sd !== as ? 0.7 : 1));
    if (s.spikes) for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) { const bx = cx + sd * (sw - k * 5 * u * wk) + lean; this.poly(g, [[bx - 2 * u, shY + 1 * u], [bx + sd * 2 * u, shY - 9 * u - k * 2 * u], [bx + 2 * u, shY + 1 * u]], s.spikes, { lw: u }); }
    // ---- near arm(s) in front of torso ----
    if (gunMode !== 'back') { if (farOn) arm(as); else { arm(-1); arm(1); } }
    if (gunMode === 'front') { // gun foreshortened toward the viewer, flash at the muzzle
      const ox = sn * 6 * u;
      this.rect(g, cx - 3.5 * u + ox, shA + 6 * u - gl * 0.4, 7 * u, gl, '#2a2e34');
    }
    // ---- neck & head ----
    const hx0 = cx + lean + sn * hr * 0.12;
    const fo = sn * hr * 0.5, fw = 0.4 + 0.6 * ac, fx = a => hx0 + fo + a * hr * fw;
    this.rect(g, hx0 - hr * 0.42, headY + hr * 0.6, hr * 0.84, shY - headY - hr * 0.5, this.hx(s.skin, 0.75), { lw: u });
    if (s.collar) this.poly(g, [[hx0 - hr * 1.1, shY + 1 * u], [hx0 + hr * 1.1, shY + 1 * u], [hx0 + hr * 0.8, shY - 5 * u], [hx0 - hr * 0.8, shY - 5 * u]], s.collar);
    const hoodPts = (ox) => [[hx0 + ox - hr * 1.45, shY + 2 * u], [hx0 + ox - hr * 1.3, headY - hr * 0.6], [hx0 + ox, headY - hr * 1.5], [hx0 + ox + hr * 1.3, headY - hr * 0.6], [hx0 + ox + hr * 1.45, shY + 2 * u]];
    if (s.hood) this.poly(g, hoodPts(-sn * hr * 0.35), s.hood);
    const shape = s.headShape || ['box', 'wedge', 'skull', 'long'][Math.floor(rnd() * 4)];
    let head;
    if (shape === 'box') head = [[-0.85, -0.95], [0.85, -0.95], [0.95, 0.35], [0.55, 1.0], [-0.55, 1.0], [-0.95, 0.35]];
    else if (shape === 'wedge') head = [[-0.9, -0.8], [-0.4, -1.1], [0.4, -1.1], [0.9, -0.8], [0.75, 0.3], [0, 1.15], [-0.75, 0.3]];
    else if (shape === 'skull') head = [[-1.05, -0.6], [-0.6, -1.15], [0.6, -1.15], [1.05, -0.6], [0.8, 0.4], [0.4, 0.95], [-0.4, 0.95], [-0.8, 0.4]];
    else if (shape === 'dome') head = [[-1.1, 0.1], [-0.9, -0.85], [0, -1.25], [0.9, -0.85], [1.1, 0.1], [0.75, 0.95], [-0.75, 0.95]];
    else head = [[-0.7, -1.3], [0.7, -1.3], [0.85, 0.2], [0.45, 1.15], [-0.45, 1.15], [-0.85, 0.2]];
    // in profile the jaw/chin pushes toward the facing side
    this.poly(g, head.map(([a, b]) => [hx0 + a * hr + (b > 0.2 && !back ? sn * hr * 0.12 * (a > 0 ? 1 : -0.3) : 0), headY + b * hr]), s.skin);
    if (s.hair && !s.mohawk) {
      let hp;
      if (back) hp = [[-1.02, 0.7], [-1.08, -0.6], [-0.6, -1.22], [0.6, -1.22], [1.08, -0.6], [1.02, 0.7], [0, 0.88]];
      else if (prof) hp = [[-0.98, 0.55], [-1.06, -0.6], [-0.45, -1.28], [0.5, -1.22], [0.98, -0.82], [0.35, -0.62], [-0.15, -0.3], [-0.3, 0.55]];
      else hp = [[-1.0, -0.1], [-0.95, -1.05], [0.2, -1.35], [1.0, -1.0], [1.0, -0.1], [0.4, -0.6], [-0.5, -0.55]].map(([a, b]) => [a + sn * 0.12, b]);
      this.poly(g, hp.map(([a, b]) => [hx0 + a * hr, headY + b * hr]), s.hair);
    }
    if (s.hood && back) this.poly(g, [[hx0 - hr * 1.45, shY + 2 * u], [hx0 - hr * 1.3, headY - hr * 0.6], [hx0, headY - hr * 1.5], [hx0 + hr * 1.3, headY - hr * 0.6], [hx0 + hr * 1.45, shY + 2 * u], [hx0, shY + 4 * u]], s.hood);
    if (s.mohawk) for (let k = -2; k <= 2; k++) this.poly(g, [[hx0 + k * hr * 0.22 - hr * 0.12, headY - hr * 0.8], [hx0 + k * hr * 0.3 * (0.7 + 0.3 * sn) - sn * hr * 0.15, headY - hr * (2.0 - Math.abs(k) * 0.25)], [hx0 + k * hr * 0.22 + hr * 0.12, headY - hr * 0.8]], s.mohawk, { lw: u });
    if (s.scarf) this.poly(g, [[hx0 - hr * 1.2, headY + hr * 0.3], [hx0 + hr * 1.2, headY + hr * 0.3], [hx0 + hr * 1.3, headY + hr * 1.5], [hx0 - hr * 1.3, headY + hr * 1.5]], s.scarf);
    if (s.hat) { this.rect(g, hx0 - hr * 1.5 + sn * hr * 0.25, headY - hr * 0.85, hr * 3, 3 * u, s.hat); this.rect(g, hx0 - hr * 0.9, headY - hr * 1.75, hr * 1.8, hr * 0.95, s.hat); }
    if (s.helmet) {
      if (back) this.poly(g, [[hx0 - hr * 1.15, headY + hr * 0.65], [hx0 - hr * 1.15, headY - hr * 0.9], [hx0 - hr * 0.4, headY - hr * 1.3], [hx0 + hr * 0.4, headY - hr * 1.3], [hx0 + hr * 1.15, headY - hr * 0.9], [hx0 + hr * 1.15, headY + hr * 0.65]], s.helmet);
      else this.poly(g, [[hx0 - hr * 1.15, headY + hr * (0.1 + sn * 0.5)], [hx0 - hr * 1.0, headY - hr * 0.95], [hx0 - hr * 0.4, headY - hr * 1.3], [hx0 + hr * 0.4, headY - hr * 1.3], [hx0 + hr * 1.0, headY - hr * 0.95], [hx0 + hr * 1.15, headY + hr * 0.1], [hx0 + hr * 0.8, headY - hr * 0.1], [hx0 - hr * (0.8 - sn * 0.6), headY - hr * 0.1]], s.helmet);
    }
    if (s.crown) for (let i = -2; i <= 2; i++) this.poly(g, [[hx0 + i * hr * 0.42 - 2 * u, headY - hr * 0.8], [hx0 + i * hr * 0.6, headY - hr * 1.9], [hx0 + i * hr * 0.42 + 2 * u, headY - hr * 0.8]], s.crown, { lw: u });
    if (!back) {
      // ---- face: features slide toward the facing side and foreshorten ----
      if (prof) this.poly(g, [[hx0 + hr * 0.78, headY - hr * 0.2], [hx0 + hr * 1.18, headY + hr * 0.28], [hx0 + hr * 0.82, headY + hr * 0.4]], this.hx(s.skin, 0.9), { lw: u });
      if (s.visor) this.rect(g, fx(-0.9), headY - hr * 0.25, hr * 1.8 * fw + sn * hr * 0.15, hr * 0.45, s.visor, { flat: true });
      else if (s.goggles) {
        if (prof) this.rect(g, hx0 + hr * 0.25, headY - hr * 0.3, hr * 0.62, hr * 0.5, s.goggles, { flat: true });
        else { this.rect(g, fx(-0.85), headY - hr * 0.3, hr * 0.7 * fw, hr * 0.5, s.goggles, { flat: true }); this.rect(g, fx(0.15), headY - hr * 0.3, hr * 0.7 * fw, hr * 0.5, s.goggles, { flat: true }); }
      } else if (s.eyes) {
        const ey = headY - hr * 0.05, ew = hr * (s.eyeW || 0.36), eh = Math.max(1.6 * u, hr * 0.16);
        if (prof) this.rect(g, hx0 + hr * 0.38, ey, ew * 0.7, eh, s.eyes, { flat: true, line: false });
        else { this.rect(g, fx(-0.55), ey, ew * fw, eh, s.eyes, { flat: true, line: false }); this.rect(g, fx(0.55) - ew * fw, ey, ew * fw, eh, s.eyes, { flat: true, line: false }); }
        if (s.eye3) this.rect(g, fx(0) - ew * 0.4 * fw, ey - hr * 0.45, ew * 0.8 * fw, eh, s.eyes, { flat: true, line: false });
      }
      if (s.mask) this.poly(g, [[fx(-0.85), headY + hr * 0.25], [fx(0.85) + sn * hr * 0.2, headY + hr * 0.25], [fx(0.5) + sn * hr * 0.15, headY + hr * 1.0], [fx(-0.5), headY + hr * 1.0]], s.mask);
      if (s.mouth) {
        const mo = atk ? 0.75 : 0.35;
        this.poly(g, [[fx(-0.6), headY + hr * 0.35], [fx(0.6), headY + hr * 0.35], [fx(0.35), headY + hr * (0.35 + mo)], [fx(-0.35), headY + hr * (0.35 + mo)]], '#1a0006', { flat: true });
        for (let k = -2; k <= 2; k++) this.poly(g, [[fx(k * 0.22) - u, headY + hr * 0.35], [fx(k * 0.22), headY + hr * 0.55], [fx(k * 0.22) + u, headY + hr * 0.35]], '#f0e8d0', { flat: true, line: false });
      }
      if (s.beard) this.poly(g, [[fx(-0.85), headY + hr * 0.3], [fx(0.85) + sn * hr * 0.15, headY + hr * 0.3], [fx(0.5) + sn * hr * 0.15, headY + hr * 1.35], [fx(0) + sn * hr * 0.1, headY + hr * 1.6], [fx(-0.5), headY + hr * 1.35]], s.beard);
    } else if (!s.hood && !s.helmet && !s.hair) {
      // bare back of the head: dark nape line + ear nubs
      this.rect(g, hx0 - hr * 0.5, headY + hr * 0.55, hr, hr * 0.14, this.hx(s.skin, 0.55), { flat: true, line: false });
      if (ac > 0.8) for (const sd of [-1, 1]) this.rect(g, hx0 + sd * hr * 0.95 - hr * 0.12, headY - hr * 0.05, hr * 0.24, hr * 0.4, this.hx(s.skin, 0.8), { lw: u });
    }
    if (gunMode === 'front') { // muzzle flash reads in front of the face
      const ox = sn * 6 * u, my = shA - gl * 0.4;
      this.poly(g, [[cx + ox, my - 10 * u - gl * 0.1], [cx + 7 * u + ox, my], [cx + ox, my + gl * 0.1 + 2 * u], [cx - 7 * u + ox, my]], '#fff2a0', { flat: true, stroke: '#ffffff' });
    }
    g.restore();
  },
  crawler(g, W, H, s, f, view = 0) {
    const u = this.u = W / 64, cx = W / 2, cy = H * 0.62;
    if (f === 5) { this.poly(g, [[cx - W * 0.4, H - 2], [cx + W * 0.4, H - 2], [cx + W * 0.3, H - 6 * u], [cx - W * 0.3, H - 6 * u]], '#4a0808', { flat: true, line: false }); this.poly(g, [[cx - W * 0.25, H - 4 * u], [cx, H - 11 * u], [cx + W * 0.25, H - 4 * u]], s.dark); return; }
    const th = view * Math.PI / 4, c = Math.cos(th), sn = Math.sin(th), ac = Math.abs(c), p2 = sn * sn, back = c < -0.2;
    const ph = f === 1 ? 1 : f === 2 ? -1 : 0, atk = f === 3;
    const lerp = (a, b) => a + (b - a) * p2;
    const legs = (pass) => {
      for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) {
        const far = sn > 0.3 && sd < 0; if ((pass === 'near') !== (sn > 0.3 && !far)) continue;
        const L = (1 - i) * 8 * u, k = (i % 2 ? 1 : -1) * ph * 4 * u * sd, dk = far ? 0.65 : 1, off = far ? -3 * u * sn : 0;
        const ax = cx + sd * 7 * u * ac + L * sn + off, ay = lerp(cy - 4 * u + i * 5 * u, cy - 1 * u);
        const kx = ax + sd * (10 + i * 2) * u * ac + L * 0.4 * sn + k * sn * 0.5, ky = ay - 9 * u + k * 0.5;
        const fxx = cx + sd * (27 + i * 2) * u * ac + L * 1.9 * sn + k * sn + off, fy = H - 2 + k * ac;
        this.limbQ(g, ax, ay, kx, ky, 3.4 * u, 2.6 * u, this.hx(s.dark, dk), { lw: u });
        this.limbQ(g, kx, ky, fxx, fy, 2.6 * u, 1.2 * u, this.hx(s.dark, 1.3 * dk), { lw: u });
      }
    };
    const seg = () => {
      const order = back ? [0, 1, 2] : [2, 1, 0];
      for (const i of order) {
        const x = cx - sn * (i * 9 * u - 5 * u), y = lerp(cy + i * 4 * u, cy + i * 1.5 * u), w = W * (0.24 - i * 0.03) * (0.5 + 0.5 * ac) + 3 * u * sn;
        this.poly(g, [[x - w, y], [x - w * 0.6, y - 7 * u], [x + w * 0.6, y - 7 * u], [x + w, y], [x + w * 0.5, y + 6 * u], [x - w * 0.5, y + 6 * u]], i % 2 ? this.hx(s.skin, 0.8) : s.skin);
      }
      if (back) for (let i = 0; i < 3; i++) this.rect(g, cx - 1.5 * u, cy - 5 * u + i * 5 * u, 3 * u, 3 * u, this.hx(s.skin, 1.5), { flat: true, line: false }); // dorsal plates
    };
    const hw = 0.65 + 0.35 * ac, hx = cx + sn * W * 0.24 + (atk ? sn * 3 * u : 0), hy = lerp(cy - H * 0.2 - (atk ? 4 * u : 0), cy - H * 0.06 - (atk ? 2 * u : 0));
    const head = () => {
      this.poly(g, [[hx - W * 0.15 * hw, hy], [hx - W * 0.08 * hw, hy - H * 0.14], [hx + W * 0.08 * hw, hy - H * 0.14], [hx + W * 0.15 * hw + sn * 2 * u, hy], [hx + W * 0.06 * hw, hy + H * 0.12], [hx - W * 0.06 * hw, hy + H * 0.12]], s.skin);
      if (back) return;
      const fo = sn * W * 0.06, fw = 0.4 + 0.6 * ac;
      for (const [ex, ey] of [[-4, 0], [4, 0], [-2, -5], [2, -5]]) this.rect(g, hx + fo + ex * u * fw - 1.5 * u, hy + ey * u - 1.5 * u, 3 * u, 3 * u, s.eyes, { flat: true, line: false });
      const op = atk ? 5 * u : 2 * u;
      for (const sd of [-1, 1]) this.poly(g, [[hx + fo + sd * 3 * u * fw, hy + H * 0.1], [hx + fo + sd * (5 * u + op) * fw + sn * 5 * u, hy + H * 0.2], [hx + fo + sd * 1 * u * fw + sn * 2 * u, hy + H * 0.16]], this.hx('#e8e0c8', sd < 0 && sn > 0.3 ? 0.7 : 1), { lw: u });
    };
    legs('far');
    if (back) { head(); seg(); } else { seg(); head(); }
    legs('near');
  },
  drone(g, W, H, s, f, view = 0) {
    const u = this.u = W / 64, cx = W / 2, cy = H * 0.5;
    if (f === 5) { this.poly(g, [[cx - W * 0.35, H - 2], [cx + W * 0.35, H - 2], [cx + W * 0.2, H - 10 * u], [cx - W * 0.25, H - 8 * u]], '#303438'); this.rect(g, cx + 4 * u, H - 9 * u, 5 * u, 4 * u, '#ff6020', { flat: true }); return; }
    const th = view * Math.PI / 4, c = Math.cos(th), sn = Math.sin(th), ac = Math.abs(c), back = c < -0.2, k = 0.7 + 0.3 * ac;
    const sp = f % 2 ? 1.5 * u : -1.5 * u;
    for (const sd of [-1, 1]) { this.rect(g, cx + sd * W * 0.12 * k - (sd < 0 ? W * 0.32 * k : 0), cy - 10 * u, W * 0.32 * k, 3 * u, '#505860'); this.rect(g, cx + sd * W * 0.4 * k - 9 * u, cy - 13 * u + sp * sd, 18 * u, 2 * u, '#c0c8d0', { flat: true }); }
    const r = W * 0.26;
    this.poly(g, [[cx - r * k, cy], [cx - r * 0.5 * k, cy - r * 0.85], [cx + r * 0.5 * k, cy - r * 0.85], [cx + r * k + sn * 2 * u, cy], [cx + r * 0.5 * k, cy + r * 0.85], [cx - r * 0.5 * k, cy + r * 0.85]], s.body);
    this.rect(g, cx - W * 0.32 * k, cy - 2 * u, W * 0.64 * k, 5 * u, '#3a424a');
    if (!back) {
      const lx = cx + sn * r * 0.55 * k, lw = 0.55 + 0.45 * ac;
      this.poly(g, [[lx - 6 * u * lw, cy + 2 * u], [lx, cy - 4 * u], [lx + 6 * u * lw, cy + 2 * u], [lx, cy + 8 * u]], '#101418');
      this.rect(g, lx - 2.5 * u * lw, cy, 5 * u * lw, 4 * u, f === 3 ? '#ffffff' : s.light, { flat: true, line: false });
    } else {
      this.rect(g, cx - 6 * u, cy + 1 * u, 12 * u, 9 * u, '#181c20');
      this.rect(g, cx - 4 * u, cy + 3 * u, 8 * u, 5 * u, f % 2 ? '#ff9040' : '#ff6020', { flat: true, line: false }); // thruster glow
      for (let i = 0; i < 3; i++) this.rect(g, cx - r * 0.4, cy - 9 * u + i * 2.5 * u, r * 0.8, 1 * u, '#20262c', { flat: true, line: false });
    }
    for (const sd of [-1, 1]) this.limbQ(g, cx + sd * 8 * u * k, cy + 12 * u, cx + sd * 12 * u * k - sn * 2 * u, H - 2, 2 * u, 1.5 * u, '#404850', { lw: u });
  },
  turret(g, W, H, s, f, view = 0) {
    const cx = W / 2;
    if (f === 5) { this.rr(g, cx - 18, H - 12, 36, 12, '#303438'); this.ell(g, cx, H - 14, 10, 4, '#ff6020'); return; }
    const th = view * Math.PI / 4, c = Math.cos(th), sn = Math.sin(th), ac = Math.abs(c), back = c < -0.2, prof = ac < 0.45, k = 0.6 + 0.4 * ac;
    this.rr(g, cx - 16, H - 16, 32, 16, '#30343a', 2);
    this.rr(g, cx - 4, H * 0.45, 8, H * 0.4, '#404850');
    if (prof) this.rr(g, cx + 6 * k, H * 0.28, 24, 7, '#202428', 2);
    this.rr(g, cx - 20 * k, H * 0.18, 40 * k, H * 0.3, s.body, 5);
    if (!back) {
      const lx = cx + sn * 12 * k, lw = 0.5 + 0.5 * ac;
      this.rr(g, lx - 7 * lw, H * 0.25, 14 * lw, H * 0.12, '#101418', 2);
      this.ell(g, lx, H * 0.31, 4 * lw, 4, s.light);
    } else {
      for (let i = 0; i < 4; i++) this.rr(g, cx - 13 * k, H * 0.21 + i * 4, 26 * k, 2, '#1a1e22', 1);
      this.ell(g, cx, H * 0.42, 2.5, 2.5, '#ff6020');
    }
    if (!prof) { this.rr(g, cx - 16 * k - 6, H * 0.28, 6, 8, '#202428'); this.rr(g, cx + 16 * k, H * 0.28, 6, 8, '#202428'); }
    if (f === 3 && view !== 4) {
      if (prof) this.ell(g, cx + 6 * k + 28, H * 0.31, 7, 7, '#fff2a0');
      else { this.ell(g, cx - 16 * k - 3, H * 0.25, 7, 7, '#fff2a0'); this.ell(g, cx + 16 * k + 3, H * 0.25, 7, 7, '#fff2a0'); }
    }
  },
  mother(g, W, H, s, f) {
    const cx = W / 2, rnd = mulberry(77);
    if (f === 5) { this.ell(g, cx, H - 8, W * 0.48, 10, '#2a0a18'); this.ell(g, cx, H - 14, W * 0.38, 12, '#4a2a50'); for (let i = 0; i < 6; i++) this.ell(g, cx + (rnd() - .5) * W * 0.6, H - 14, 3, 2, '#203010'); return; }
    const pulse = f === 1 ? 2 : f === 2 ? -2 : 0;
    for (let i = 0; i < 7; i++) { const a = -Math.PI * 0.95 + i * 0.32; const len = W * 0.45 + rnd() * 10; this.limb(g, cx, H * 0.55, cx + Math.cos(a) * len + pulse * (i % 2 ? 1 : -1), H * 0.55 + Math.sin(a) * len * 0.8, 6 - (i % 3), '#5a3a60'); }
    this.ell(g, cx, H * 0.65, W * 0.42 + pulse, H * 0.33, '#6a3a70');
    this.ell(g, cx, H * 0.5, W * 0.3, H * 0.28 + pulse, '#7a4a80');
    for (let i = 0; i < 14; i++) this.ell(g, cx + (rnd() - .5) * W * 0.7, H * 0.35 + rnd() * H * 0.5, 2 + rnd() * 5, 2 + rnd() * 5, rnd() > .5 ? '#3a6a20' : '#8a5a90');
    for (let i = 0; i < 9; i++) { const ex = cx + (rnd() - .5) * W * 0.5, ey = H * 0.32 + rnd() * H * 0.3; this.ell(g, ex, ey, 3, 3, '#e8ff60'); this.ell(g, ex, ey, 1.2, 1.6, '#101000'); }
    this.ell(g, cx, H * 0.66, W * 0.13, H * (f === 3 ? 0.12 : 0.06), '#200008');
    if (f === 3) this.ell(g, cx, H * 0.66, W * 0.06, H * 0.05, '#c8ff30');
  },
  warden(g, W, H, s, f, view = 0) {
    const cx = W / 2;
    if (f === 5) { this.rr(g, cx - W * 0.4, H - 22, W * 0.8, 22, '#2a3038', 4); this.ell(g, cx, H - 24, 12, 6, '#ff6020'); this.ell(g, cx - 14, H - 20, 5, 4, '#ffd040'); return; }
    const th = view * Math.PI / 4, c = Math.cos(th), sn = Math.sin(th), ac = Math.abs(c), back = c < -0.1, farOn = sn > 0.3;
    const k = 0.62 + 0.38 * ac, fo = sn * W * 0.15, fw = 0.45 + 0.55 * ac;
    const st = f === 1 ? 3 : f === 2 ? -3 : 0;
    g.save(); g.translate(cx, 0); g.scale(k, 1); g.translate(-cx, 0);
    const legX = sd => cx + sd * W * 0.24 * (0.5 + 0.5 * ac) - W * 0.08;
    for (const sd of [-1, 1]) { const sx = st * sd * (ac + sn * 1.5); this.rr(g, legX(sd), H * 0.62, W * 0.16, H * 0.38, farOn && sd < 0 ? '#2c3237' : '#40484f', 3); this.rr(g, legX(sd) - W * 0.04 + sx + sn * 4, H - 6, W * 0.24, 6, '#20242a'); }
    // arms: cannon (left) and rocket pod (right); in side views the pod is on the far side
    const cannon = () => { const x = cx - W * 0.5 * (1 - sn * 0.55); this.rr(g, x, H * 0.24, W * 0.14, H * 0.38, '#5a646e', 4); this.rr(g, x + W * 0.02 + sn * 6, H * 0.56, W * 0.1, H * 0.12, '#202428', 2); };
    const pod = (dark) => { const x = cx + W * 0.36 * (1 - sn * 0.5); this.rr(g, x, H * 0.22, W * 0.15, H * 0.22, dark ? '#3a4249' : '#5a646e', 4); if (!back || view === 3) for (let i = 0; i < 3; i++) this.ell(g, x + W * 0.075 + sn * 3, H * 0.26 + i * H * 0.06, 3, 3, '#ff6020'); };
    if (farOn) pod(true);
    if (back && !farOn) cannon();
    this.rr(g, cx - W * 0.36, H * 0.2, W * 0.72, H * 0.46, '#dce2e8', 8);
    this.rr(g, cx - W * 0.3, H * 0.58, W * 0.6, 6, '#30e0ff', 2);
    if (!back) {
      this.rr(g, cx - W * 0.16 * fw + fo, H * 0.26, W * 0.32 * fw, H * 0.16, '#102028', 5);
      this.ell(g, cx + fo + sn * 2, H * 0.33, W * 0.07 * fw, H * 0.055, '#d8b090'); // Kade's face behind glass
      this.rr(g, cx - W * 0.16 * fw + fo, H * 0.26, W * 0.32 * fw, 3, '#60f0ff', 1);
      this.ell(g, cx + fo * 0.6, H * 0.47, 6 * fw, 6, '#ff3030');
    } else {
      this.rr(g, cx - W * 0.22, H * 0.25, W * 0.44, H * 0.24, '#2a3038', 5); // reactor housing
      this.ell(g, cx, H * 0.37, W * 0.1, H * 0.075, '#30e0ff'); this.ell(g, cx, H * 0.37, W * 0.05, H * 0.038, '#e8ffff');
      for (let i = 0; i < 3; i++) this.rr(g, cx - W * 0.26, H * 0.51 + i * 3, W * 0.52, 1.5, '#8a929a', 1);
    }
    if (!(back && !farOn)) cannon();
    if (!farOn) pod(false);
    if (f === 3) { if (view !== 4) this.ell(g, cx - W * 0.43 * (1 - sn * 0.55) + sn * 10, H * 0.7, 10, 10, '#fff2a0'); this.ell(g, cx + W * 0.435 * (1 - sn * 0.5), H * 0.2, 8, 8, '#ffb040'); }
    g.restore();
  },
  // ---------- small billboard icons for pickups & props ----------
  icon(key) {
    if (this.cache['i_' + key]) return this.cache['i_' + key];
    const wi = key.startsWith('w_') && typeof Art !== 'undefined' && Art.icon(key.slice(2));
    if (wi) { const c = document.createElement('canvas'); c.width = wi.naturalWidth; c.height = wi.naturalHeight; c.getContext('2d').drawImage(wi, 0, 0); return this.cache['i_' + key] = this.tex(c, true); }
    const ia = typeof Art !== 'undefined' && Art.item(key);
    if (ia) { const c = document.createElement('canvas'); c.width = ia.naturalWidth; c.height = ia.naturalHeight; c.getContext('2d').drawImage(ia, 0, 0); const t = this.tex(c, true); t.aspect = c.width / c.height; return this.cache['i_' + key] = t; }
    if (key.startsWith('w_')) key = 'weapon';
    const W = 32, H = 32;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const box = (col, mark) => { this.rr(g, 4, 12, 24, 18, col, 2); this.rr(g, 4, 12, 24, 4, 'rgba(255,255,255,.35)', 1); if (mark) this.rr(g, 12, 18, 8, 8, mark, 1); };
    switch (key) {
      case 'medkit': this.rr(g, 3, 10, 26, 20, '#e8e8e8', 3); g.fillStyle = '#e02020'; g.fillRect(13, 13, 6, 14); g.fillRect(9, 17, 14, 6); break;
      case 'stim': this.limb(g, 8, 26, 24, 10, 5, '#d0e8ff'); this.limb(g, 22, 12, 28, 6, 2, '#ffffff'); this.limb(g, 10, 24, 14, 20, 5, '#40ff90'); break;
      case 'antitox': this.rr(g, 10, 8, 12, 22, '#3a8a30', 3); this.rr(g, 12, 4, 8, 5, '#d0d0d0', 1); this.rr(g, 12, 16, 8, 6, '#c8ff40', 1); break;
      case 'battery': this.rr(g, 9, 8, 14, 22, '#30a0e0', 2); this.rr(g, 13, 4, 6, 4, '#c0c0c0'); g.fillStyle = '#ffffff'; g.fillRect(14, 14, 4, 10); break;
      case 'bullets': box('#8a7020', '#ffd060'); break;
      case 'shells': box('#8a3020', '#ff7040'); break;
      case 'cells': box('#205a80', '#40e0ff'); break;
      case 'grenades': box('#3a5a20', '#a0ff40'); break;
      case 'gel': this.ell(g, 16, 20, 11, 10, '#5a8a20'); this.ell(g, 16, 18, 6, 5, '#c8ff40'); break;
      case 'acid': this.rr(g, 10, 8, 12, 20, '#4a7a50', 3); this.rr(g, 11, 4, 10, 5, '#505050', 1); this.rr(g, 12, 16, 8, 10, '#d0ff30', 2); break;
      case 'goo': this.ell(g, 16, 18, 12, 11, '#8a2a70'); this.ell(g, 14, 16, 6, 5, '#ff90e0'); break;
      case 'spores': this.ell(g, 10, 12, 6, 6, '#d8c070'); this.ell(g, 22, 12, 6, 6, '#d8c070'); this.ell(g, 16, 20, 6, 6, '#e8d080'); this.rr(g, 14, 22, 4, 8, '#6a4a30'); break;
      case 'creds': this.ell(g, 16, 18, 11, 11, '#c09020'); this.ell(g, 16, 18, 7, 7, '#ffe070'); g.fillStyle = '#806010'; g.fillRect(14, 12, 4, 12); break;
      case 'key': this.rr(g, 5, 10, 22, 14, '#e0e8f0', 2); this.rr(g, 5, 14, 22, 4, '#202428'); this.rr(g, 20, 19, 5, 3, '#ff4040'); break;
      case 'weapon': this.rr(g, 2, 14, 26, 7, '#7a8490', 2); this.rr(g, 8, 19, 6, 10, '#3a3a3a', 1); this.rr(g, 2, 12, 10, 3, '#40e0ff'); break;
      case 'armor': g.fillStyle = '#5a7090'; g.beginPath(); g.moveTo(6, 6); g.lineTo(12, 8); g.lineTo(20, 8); g.lineTo(26, 6); g.lineTo(28, 28); g.lineTo(4, 28); g.closePath(); g.fill(); this.rr(g, 10, 14, 12, 8, '#8ab0d0', 2); break;
      case 'helmet': this.ell(g, 16, 20, 11, 9, '#6a7a8a'); this.rr(g, 6, 20, 20, 4, '#40e0ff', 1); break;
      case 'crate': box('#7a6030'); g.strokeStyle = '#3a2810'; g.lineWidth = 2; g.strokeRect(5, 13, 22, 16); break;
      case 'medcrate': this.rr(g, 2, 8, 28, 22, '#d8dce0', 2); g.fillStyle = '#30c0e0'; g.fillRect(12, 12, 8, 14); g.fillRect(8, 16, 16, 6); break;
      case 'drone': this.ell(g, 16, 18, 10, 7, '#e0c040'); this.ell(g, 16, 18, 4, 4, '#ff4040'); this.limb(g, 4, 10, 28, 10, 2, '#a0a0a0'); break;
      case 'sample': this.rr(g, 12, 6, 8, 22, '#d0e0f0', 3); this.rr(g, 13, 12, 6, 14, '#c040ff', 2); break;
      case 'stone': this.ell(g, 16, 20, 10, 8, '#6a5a8a'); this.ell(g, 14, 18, 3, 2, '#e0c0ff'); break;
      case 'book': this.rr(g, 6, 8, 20, 22, '#6a2020', 2); this.rr(g, 9, 11, 14, 3, '#ffd040'); break;
      case 'spike': this.rr(g, 13, 4, 6, 24, '#40e0ff', 2); this.rr(g, 11, 22, 10, 6, '#303840', 2); break;
      case 'barrel': this.rr(g, 7, 4, 18, 27, '#3a6a20', 3); this.rr(g, 7, 9, 18, 3, '#2a4a10'); this.rr(g, 7, 22, 18, 3, '#2a4a10'); this.ell(g, 16, 16, 4, 4, '#d0ff40'); break;
      case 'barrelR': this.rr(g, 7, 4, 18, 27, '#8a2a20', 3); this.rr(g, 7, 9, 18, 3, '#5a1a10'); this.rr(g, 7, 22, 18, 3, '#5a1a10'); this.ell(g, 16, 16, 4, 4, '#ffd040'); break;
      case 'trash': this.ell(g, 12, 24, 10, 8, '#202428'); this.ell(g, 22, 25, 8, 6, '#2a2e34'); this.ell(g, 17, 18, 7, 6, '#26292e'); break;
      case 'pod': this.ell(g, 16, 22, 10, 10, '#5a2f62'); this.ell(g, 16, 18, 5, 6, '#a8ff3c'); this.ell(g, 9, 28, 6, 3, '#3a2440'); break;
      case 'body': this.ell(g, 16, 28, 14, 3, '#4a0808'); this.ell(g, 14, 25, 10, 4, '#3a3a40'); this.ell(g, 25, 25, 4, 3, '#a08070'); break;
      case 'lamp': this.rr(g, 14, 6, 4, 26, '#303438'); this.ell(g, 16, 6, 8, 5, '#fff0b0'); break;
      case 'plant': this.ell(g, 16, 26, 8, 5, '#5a3020'); for (let i = 0; i < 6; i++) this.limb(g, 16, 24, 6 + i * 4, 6 + (i % 2) * 6, 3, '#3a8a40'); break;
      case 'terminal': this.rr(g, 6, 4, 20, 26, '#30343a', 2); this.rr(g, 9, 7, 14, 10, '#40ff80', 1); break;
      case 'fire': this.ell(g, 16, 22, 10, 9, '#ff6020'); this.ell(g, 16, 18, 6, 9, '#ffc040'); this.ell(g, 16, 16, 3, 5, '#ffffc0'); this.rr(g, 6, 26, 20, 6, '#3a3a3a', 2); break;
      default: box('#808080');
    }
    // sit the drawing on the bottom edge (the billboard's bottom is the floor); several icons had 2-8 px of air under them
    { const d = g.getImageData(0, 0, W, H).data; let yb = H; while (yb > 1 && ![...Array(W).keys()].some(x => d[((yb - 1) * W + x) * 4 + 3] > 40)) yb--;
      if (yb < H) { const im = g.getImageData(0, 0, W, yb); g.clearRect(0, 0, W, H); g.putImageData(im, 0, H - yb); } }
    const t = this.tex(cv, true);
    return this.cache['i_' + key] = t;
  }
};

// ---------------- Weapon ASCII art (first-person view model) ----------------
// Legend: M█ m▓ n▒ metal | A█ a▓ accent | G█ g▒ glow | S█ s▓ glove | W█ w▓ wood | T▀ L▄ P▌ Q▐ metal | t▀ l▄ glove
const WART = {
  pistol: ["           LMML           ", "           QnnP           ", "          LMnnML          ", "          QMMMMP          ", "         LMmmmmML         ", "         QMMAAMMP         ", "        lSSMMMMSSl        ", "       SSSSSmmSSSSSS      ", "      SSSSSSSSSSSSSSS     ", "     sSSSSSSSSSSSSSSSs    ", "    ssSSSSSSSSSSSSSSSss   "],
  revolver: ["           LMML           ", "           QnnP           ", "           QnnP           ", "         LMMMMMML         ", "        QMnMnMnMMP        ", "        QMMnMnMnMP        ", "         TMMMMMMT         ", "        lSSAAAASSl        ", "       SSSSSaaSSSSSS      ", "      SSSSSSSSSSSSSSS     ", "     sSSSSSSSSSSSSSSSs    ", "    ssSSSSSSSSSSSSSSSss   "],
  smg: ["            LML            ", "            QnP            ", "          LMMMMML          ", "          QMnnnMP          ", "         LMMMMMMML         ", "         QMAAAAAMP   LL    ", "        lSMMMMMMMSl QAAP   ", "       SSSSmmmmmSSSSAAP    ", "      SSSSSSSSSSSSSSSS     ", "     sSSSSSSSSSSSSSSSSs    ", "    ssSSSSSSSSSSSSSSSSss   "],
  shotgun: ["          LMMMMML          ", "          QnMMMnP          ", "          QnMMMnP          ", "         QMnMMMnMP         ", "         QMMMMMMMP         ", "        LWWWWWWWWWL        ", "       QWwwwwwwwwwWP       ", "      lSWWWWWWWWWWWSl      ", "     SSSSWWWWWWWWWSSSS     ", "    SSSSSSwwwwwwwSSSSSS    ", "   sSSSSSSSSSSSSSSSSSSSs   ", "  ssSSSSSSSSSSSSSSSSSSSss  "],
  rifle: ["            LGL            ", "            QgP            ", "           QMgMP           ", "           QMgMP           ", "          QMMgMMP          ", "          QAMgMAP          ", "         QMMAgAMMP         ", "         QMMMMMMMP         ", "        lSMMmmmMMSl        ", "       SSSSMMMMMSSSSS      ", "      SSSSSSSmSSSSSSSS     ", "     sSSSSSSSSSSSSSSSSs    ", "    ssSSSSSSSSSSSSSSSSss   "],
  energy: ["           LMMML           ", "          QMGGGMP          ", "          QnMMMnP          ", "         QMGGGGGMP         ", "         QnMMMMMnP         ", "        QMGGGGGGGMP        ", "        QMMAAAAAMMP        ", "       lSMMMMMMMMMSl       ", "      SSSSmmmmmmmSSSS      ", "     SSSSSSSSSSSSSSSSS     ", "    sSSSSSSSSSSSSSSSSSs    ", "   ssSSSSSSSSSSSSSSSSSss   "],
  arc: ["        G    g    G        ", "        QP   G   QP        ", "        QMP  g  QMP        ", "         QMP   QMP         ", "          QMMMMMP          ", "         QMAAAAAMP         ", "         QMGGGGGMP         ", "        lSMMMMMMMSl        ", "       SSSSmmmmmSSSS       ", "      SSSSSSSSSSSSSSS      ", "     sSSSSSSSSSSSSSSSs     ", "    ssSSSSSSSSSSSSSSSss    "],
  launcher: ["         LMMMMMMML         ", "        QMn     nMP        ", "        QMn     nMP        ", "        QMMnnnnnMMP        ", "       QMMMMMMMMMMMP       ", "       QMAAAAAAAAAMP       ", "       QMMMMMMMMMMMP       ", "      lSMMmmmmmmmMMSl      ", "     SSSSSMMMMMMMSSSSS     ", "    SSSSSSSSSSSSSSSSSSS    ", "   sSSSSSSSSSSSSSSSSSSSs   ", "  ssSSSSSSSSSSSSSSSSSSSss  "],
  bio: ["          LAAAL            ", "         QAgGgAP           ", "         QAaaaAP  LGL      ", "        QAAMAMAAP GGG      ", "        QAMGGGMAPQgGgP     ", "       QAAMGGGMAAAAP       ", "       QAMMMMMMMAP         ", "      lSAAMMMMMAASl        ", "     SSSSAAAAAAASSSS       ", "    SSSSSSSSSSSSSSSSS      ", "   sSSSSSSSSSSSSSSSSSs     ", "  ssSSSSSSSSSSSSSSSSSss    "],
  nail: ["            LML            ", "            QnP            ", "           LMMML           ", "         LAAMMMAAL         ", "        QAaaMnMaaAP        ", "        QAaaMMMaaAP        ", "         TAAMMMAAT         ", "        lSSMMMMMSSl        ", "       SSSSSmmmSSSSSS      ", "      SSSSSSSSSSSSSSSS     ", "     sSSSSSSSSSSSSSSSSs    ", "    ssSSSSSSSSSSSSSSSSss   "],
  club: ["                    LM     ", "                   LMm     ", "                  LMm      ", "                 LMm       ", "                LMm        ", "               LMm         ", "              LAa          ", "             LAa           ", "           lSSSl           ", "          SSSSSSS          ", "         SSSSSSSSS         ", "        sSSSSSSSSSs        "],
  blade: ["                      LG   ", "                     LMg   ", "                    LMg    ", "                   LMg     ", "                  LMg      ", "                 LMg       ", "                LMg        ", "               LMg         ", "             LAAAAL        ", "              lSSl         ", "             SSSSSS        ", "            SSSSSSSS       ", "           sSSSSSSSSs      "],
  baton: ["                   LGL     ", "                  QGgP     ", "                 LMMP      ", "                LMmP       ", "               LMmP        ", "              LMmP         ", "             LAaP          ", "            lSSSl          ", "           SSSSSSS         ", "          SSSSSSSSS        ", "         sSSSSSSSSSs       "]
};
const FLASH_ART = ["  g  G  g  ", "   GGGGG   ", " gGGGGGGGg ", "   GGGGG   ", "  g  G  g  "];
