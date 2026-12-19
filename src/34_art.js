// ===================================================================
// Art: Retro Diffusion pixel-art sprites and headshots (embedded by tools/build.js as ART_DATA).
//   spr_<id>  a strip of 5 view cells (0 front, 1 front-3/4, 2 side, 3 back-3/4, 4 back), all facing
//             screen-right; the entity mirrors views 5..7 with uFlip like the procedural sprites.
//   head_<id> a 120x150 headshot for dialogue / comms ID cards.
// Sprites and Portrait use these when present and fall back to the procedural drawings otherwise.
// The 6 animation frames (idle, walk A, walk B, attack, pain, corpse) are derived from each view,
// except where anim_<id> (6 cells: front walk A/B/attack, side walk A/B/attack) supplies generated ones.
// ===================================================================
const Art = {
  img: {}, ready: null,
  on: !/[?&]art=0\b/.test(typeof location !== 'undefined' ? location.search : ''),   // ?art=0 shows the procedural art for comparison
  // muzzle points [x, y] (fractions of the cell) for generated attack frames that lack a flash: [front, side]
  MUZZLE: { trooper: [[0.69, 0.31], [0.92, 0.36]] },
  ALIAS: { rook2: 'rook', hush2: 'hush', okoro2: 'okoro' },
  load() {
    const D = typeof ART_DATA !== 'undefined' ? ART_DATA : {}, ps = [];
    for (const k in D) {
      const im = new Image(); im.src = 'data:image/png;base64,' + D[k]; this.img[k] = im;
      ps.push(im.decode ? im.decode().catch(() => {}) : new Promise(r => { im.onload = im.onerror = r; }));
    }
    return this.ready = Promise.all(ps).then(() => this.recolor());
  },
  // Spit Gland and Gutburst were generated from the same purple flesh-gun as the Bloom Spitter and read as one
  // weapon: re-hue their purple flesh (hands, skin and slime keep their colours) so each has its own look.
  RECOLOR: { spitgland: { to: 62, sat: 1.7 }, gutburst: { to: 354, sat: 1.8 } },
  recolor() {
    const tasks = [];
    for (const id in this.RECOLOR) for (const pre of ['gun_', 'gunrp_', 'icon_']) {
      const im = this.img[pre + id]; if (!this.ok(im)) continue;
      const { to, sat } = this.RECOLOR[id];
      const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
      for (let i = 0; i < a.length; i += 4) {
        if (!a[i + 3]) continue;
        const r = a[i] / 255, gg = a[i + 1] / 255, b = a[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, dl = mx - mn;
        if (dl < 0.06) continue;
        const sv = dl / (1 - Math.abs(2 * l - 1) || 1);
        let h = mx === r ? ((gg - b) / dl) % 6 : mx === gg ? (b - r) / dl + 2 : (r - gg) / dl + 4; h = (h * 60 + 360) % 360;
        if (h < 250 || h > 340 || sv < 0.12) continue;     // only the purple-magenta flesh
        const nh = (to + (h - 290) * 0.5 + 360) % 360, ns = Math.min(1, sv * sat);
        const C = (1 - Math.abs(2 * l - 1)) * ns, X = C * (1 - Math.abs((nh / 60) % 2 - 1)), m = l - C / 2;
        const [r1, g1, b1] = nh < 60 ? [C, X, 0] : nh < 120 ? [X, C, 0] : nh < 180 ? [0, C, X] : nh < 240 ? [0, X, C] : nh < 300 ? [X, 0, C] : [C, 0, X];
        a[i] = (r1 + m) * 255; a[i + 1] = (g1 + m) * 255; a[i + 2] = (b1 + m) * 255;
      }
      g.putImageData(d, 0, 0);
      const out = new Image(); out.src = c.toDataURL(); this.img[pre + id] = out;
      tasks.push(out.decode ? out.decode().catch(() => {}) : new Promise(r => { out.onload = out.onerror = r; }));
    }
    return Promise.all(tasks);
  },
  id(key) { let k = String(key || ''); if (k.startsWith('npc_')) k = k.slice(4);
    // street walkers wear one of the generated crowd archetypes (crowd_<n>), when that art is packed
    const D = k.startsWith('walker_') && typeof NPC_DEFS !== 'undefined' && NPC_DEFS[k];
    if (D && D.art && this.img['spr_' + D.art]) return D.art;
    return this.ALIAS[k] || k; },
  ok(im) { return !!(im && im.complete && im.naturalWidth > 0); },
  sprite(key) { if (!this.on) return null; const im = this.img['spr_' + this.id(key)]; return this.ok(im) ? im : null; },
  gun(id) { if (!this.on) return null; const im = this.img['gun_' + id]; return this.ok(im) ? im : null; },
  gunReload(id) { if (!this.on) return null; const im = this.img['gunr_' + id]; return this.ok(im) ? im : null; },   // optional reload frames strip
  gunParts(id) { if (!this.on) return null; const im = this.img['gunrp_' + id]; return this.ok(im) ? im : null; },   // procedural reload parts (tools/reload_pack.py)
  item(key) { if (!this.on) return null; const im = this.img['item_' + key]; return this.ok(im) ? im : null; },   // pickup / prop sprite
  icon(id) { if (!this.on) return null; const im = this.img['icon_' + id]; return this.ok(im) ? im : null; },
  headCache: {},
  // 240x300 portrait canvas: the generated headshot, or a crop of the sprite's head if there is none
  head(key) {
    if (!this.on) return null;
    const id = this.id(key);
    if (this.headCache[id] !== undefined) return this.headCache[id];
    const P = document.createElement('canvas'); P.width = 240; P.height = 300;
    const g = P.getContext('2d'); g.imageSmoothingEnabled = false;
    const h = this.img['head_' + id], s = this.sprite(id);
    if (this.ok(h)) g.drawImage(h, 0, 0, 240, 300);
    else if (s) {
      const { cw, ch } = this.cells(s), sh = Math.min(ch, cw * 1.25 * 0.85), sw = sh * 0.8;
      const bg = g.createLinearGradient(0, 0, 0, 300); bg.addColorStop(0, '#16202a'); bg.addColorStop(1, '#05080c'); g.fillStyle = bg; g.fillRect(0, 0, 240, 300);
      g.drawImage(s, (cw - sw) / 2, 0, sw, sh, 0, 12, 240, 288);
    } else return this.headCache[id] = null;
    this.crt(P);
    return this.headCache[id] = P;
  },
  // bake the "old CRT monitor" look into a portrait: washed-out phosphor colour, lifted blacks,
  // RGB fringing, a soft glow, an aperture-grille mask and a darkened, curved-feeling edge.
  // Moving parts (scanlines, rolling bar, flicker) are drawn live by Portrait.card (o.crt).
  crt(P) {
    const W = P.width, H = P.height, g = P.getContext('2d');
    const src = document.createElement('canvas'); src.width = W; src.height = H; src.getContext('2d').drawImage(P, 0, 0);
    const d = g.getImageData(0, 0, W, H), a = d.data, b = src.getContext('2d').getImageData(0, 0, W, H).data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, iL = (y * W + Math.max(0, x - 2)) * 4, iR = (y * W + Math.min(W - 1, x + 2)) * 4;
      let r = b[iL], gg = b[i + 1], bb = b[iR + 2];                       // chromatic fringe: red from the left, blue from the right
      const l = r * 0.3 + gg * 0.59 + bb * 0.11;
      r = l + (r - l) * 0.62; gg = l + (gg - l) * 0.62; bb = l + (bb - l) * 0.62;   // washed out
      r = 26 + r * 0.8; gg = 30 + gg * 0.82; bb = 34 + bb * 0.8;          // lifted, slightly cyan-green blacks
      const m = x % 3;                                                     // aperture grille
      r *= m === 0 ? 1.06 : 0.94; gg *= m === 1 ? 1.06 : 0.94; bb *= m === 2 ? 1.06 : 0.94;
      const nx = x / W * 2 - 1, ny = y / H * 2 - 1, v = 1 - 0.38 * Math.pow(Math.min(1, (nx * nx * 0.8 + ny * ny * 0.7)), 1.6);   // tube vignette
      a[i] = Math.min(255, r * v); a[i + 1] = Math.min(255, gg * v); a[i + 2] = Math.min(255, bb * v); a[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    // phosphor glow
    const q = document.createElement('canvas'); q.width = W / 4; q.height = H / 4; const qg = q.getContext('2d');
    qg.drawImage(P, 0, 0, q.width, q.height);
    g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.28; g.imageSmoothingEnabled = true; g.drawImage(q, 0, 0, W, H); g.restore();
    P.crt = true;
  },
  // opaque pixel box [x0, y0, x1, y1] of view cell cv, in cell pixels (cached per image and cell)
  opaqueBox(im, cv, cw, ch) {
    const c = im._ob || (im._ob = []); if (c[cv]) return c[cv];
    const k = document.createElement('canvas'); k.width = cw; k.height = ch; const g = k.getContext('2d'); g.drawImage(im, cv * cw, 0, cw, ch, 0, 0, cw, ch);
    const d = g.getImageData(0, 0, cw, ch).data; let x0 = cw, y0 = ch, x1 = 0, y1 = 0;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (d[(y * cw + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1; }
    return c[cv] = x1 > x0 ? [x0, y0, x1, y1] : [0, 0, cw, ch];
  },
  cells(im) { return { n: 5, cw: Math.floor(im.naturalWidth / 5), ch: im.naturalHeight }; },   // tools/art_pack.py always writes 5 cells
  // frames for view v of Sprites object o -> [6 textures]
  frames(o, v, im) {
    const { n, cw, ch } = this.cells(im), cv = Math.min(v || 0, n - 1);
    const W = 128, H = Math.round(W * o.h / o.w), spr = o.spr || {};
    const s = Math.min(W * 0.98 / cw, H * 0.985 / ch), dw = cw * s, dh = ch * s, x0 = (W - dw) / 2, y0 = H - dh;
    const th = (v || 0) * Math.PI / 4, fwd = Math.sin(th), front = Math.cos(th);
    const gun = spr.gun || spr.kind === 'drone' || spr.kind === 'turret' || spr.kind === 'warden';
    const out = [];
    // real generated walk/attack frames for the front (v0) and side (v2) views, when present
    const an = this.on && (v === 0 || v === 2) && this.img['anim_' + this.id(o.key)], anOk = this.ok(an), ab = v === 2 ? 3 : 0;
    const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = false; return [c, g]; };
    // feet on the floor: the billboard's bottom edge is the floor, so drop each cell by its transparent rows under the
    // lowest opaque pixel (the generated cells carry 0-10 px of air below the feet, some walk cells far more)
    const drop = (img, cell) => (ch - this.opaqueBox(img, cell, cw, ch)[3]) * s;
    const yv = y0 + drop(im, cv);
    const blit = (g) => g.drawImage(im, cv * cw, 0, cw, ch, x0, yv, dw, dh);
    // the walk shear, attack swell and pain recoil below move the art; keep its opaque pixels inside the canvas
    // (the texture is the billboard, so anything past its edge is cut off): scale the move down about the feet
    // and slide it back in when it would spill. Uses the cell's opaque box, not the cell, so most frames are untouched.
    const ob = this.opaqueBox(im, cv, cw, ch), bx = [x0 + ob[0] * s, yv + ob[1] * s, x0 + ob[2] * s, yv + ob[3] * s];
    const contain = (g) => {
      const m = g.getTransform(), pts = [[bx[0], bx[1]], [bx[2], bx[1]], [bx[0], bx[3]], [bx[2], bx[3]]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
      const M = 1;   // keep a pixel of air so a texel never sits on the texture's edge
      if (l >= M && r <= W - M && t >= M && b <= H) return;
      const k = Math.min(1, (W - 2 * M) / (r - l), (H - M) / (b - t)), ax = W / 2, ay = b;   // shrink about the lowest point (the feet)
      const nl = ax + (l - ax) * k, nr = ax + (r - ax) * k, nt = ay + (t - ay) * k, nb = b;
      const dx = nl < M ? M - nl : nr > W - M ? W - M - nr : 0, dy = nb > H ? H - nb : nt < M ? M - nt : 0;
      g.setTransform(new DOMMatrix().translate(dx + ax, dy + ay).scale(k).translate(-ax, -ay).multiply(m));
    };
    const flash = (g, mx, my, r) => {
      mx = Math.max(r + 1, Math.min(W - r - 1, mx)); my = Math.max(r * 1.2, Math.min(H - r * 1.2, my));   // keep the whole flash on the texture
      g.fillStyle = '#fff2a0'; g.beginPath(); g.moveTo(mx - r, my); g.lineTo(mx, my - r * 1.2); g.lineTo(mx + r, my); g.lineTo(mx, my + r * 1.2); g.closePath(); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(mx, my, r * 0.4, 0, Math.PI * 2); g.fill();
    };
    // last word on the feet: slide the finished frame down so its lowest opaque row is the canvas's bottom row
    // (the pain recoil and walk shear turn the art about a point, and contain() works on the turned bounding box,
    // so a foot could end up a few pixels up)
    const settle = (c, g) => {
      const d = g.getImageData(0, 0, W, H).data; let yb = H;
      const rowOpaque = y => { for (let x = 0, i = y * W * 4 + 3; x < W; x++, i += 4) if (d[i] > 40) return true; return false; };
      while (yb > 1 && !rowOpaque(yb - 1)) yb--;
      if (yb < H) { const im = g.getImageData(0, 0, W, yb); g.clearRect(0, 0, W, H); g.putImageData(im, 0, H - yb); }
    };
    const tint = (g, col) => { g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = col; g.fillRect(0, 0, W, H); g.restore(); };
    for (let f = 0; f < 6; f++) {
      if (f === 5 && v) { out.push(o.views[0][5]); continue; }
      const [c, g] = mk();
      g.save();
      if (anOk && f >= 1 && f <= 3) { const ya = y0 + drop(an, ab + f - 1); g.drawImage(an, (ab + f - 1) * cw, 0, cw, ch, x0, ya, dw, dh); g.restore();
        const mz = f === 3 && (this.MUZZLE[this.id(o.key)] || [])[v === 2 ? 1 : 0];   // generated attack frames that came out without a flash
        if (mz) flash(g, x0 + dw * mz[0], ya + dh * mz[1], W * 0.07);
        settle(c, g); out.push(Sprites.tex(c, true)); continue; }
      if (f === 1 || f === 2) { // walk: shear from the feet + a small bob
        const k = (f === 1 ? 1 : -1) * 0.045;
        g.translate(W / 2, H); g.transform(1, 0, -k, 0.975, 0, 0); g.translate(-W / 2, -H); contain(g); blit(g);
      } else if (f === 3) { // attack: lunge toward the facing side, swell slightly
        g.translate(W / 2 + fwd * W * 0.04, H); g.scale(1.05, 1.03); g.transform(1, 0, -fwd * 0.06, 1, 0, 0); g.translate(-W / 2, -H); contain(g); blit(g);
      } else if (f === 4) { // pain: recoil backwards
        g.translate(W / 2, H); g.rotate(-0.12 - fwd * 0.05); g.translate(-W / 2, -H); contain(g); blit(g);
      } else if (f === 5) { // corpse: the front view laid flat on a pool of blood (or oil)
        const sc = Math.min(W * 0.96 / dh, (H * 0.6) / dw);
        g.fillStyle = spr.kind === 'drone' || spr.kind === 'turret' || spr.kind === 'warden' ? 'rgba(20,20,24,0.8)' : 'rgba(90,6,10,0.9)';
        g.beginPath(); g.ellipse(W / 2, H - 3, W * 0.47, Math.max(3, H * 0.05), 0, 0, Math.PI * 2); g.fill();
        // only the opaque part of the front cell is laid down, so the body lies on the pool: drawing the whole cell put
        // its transparent side margin under the body once it was turned flat, and the corpse hovered above the blood
        const o0 = this.opaqueBox(im, 0, cw, ch), ow = o0[2] - o0[0], oh = o0[3] - o0[1], k = sc * s;
        if (spr.kind === 'humanoid') { const tw = ow * k, tl = oh * k; g.translate(W / 2, H - tw / 2 - 1); g.rotate(-Math.PI / 2); g.drawImage(im, o0[0], o0[1], ow, oh, -tw / 2, -tl / 2, tw, tl); }
        else { const sh = oh * s * 0.42; g.drawImage(im, o0[0], o0[1], ow, oh, x0 + o0[0] * s, H - sh - 1, ow * s, sh); } // creatures and machines: crumpled flat
      } else blit(g);
      g.restore();
      if (f === 4) tint(g, 'rgba(255,40,40,0.38)');
      if (f === 5) tint(g, 'rgba(10,0,4,0.35)');
      if (f === 3) {
        tint(g, 'rgba(255,255,255,0.12)');
        if (gun && front > -0.3) { // muzzle flash at the weapon side (not on views from behind, where it sat on the back)
          flash(g, W / 2 + (Math.abs(front) > 0.6 ? -dw * 0.12 : dw * 0.46 * Math.sign(fwd || 1)), yv + dh * 0.45, W * 0.09);
        }
      }
      if (f !== 5) settle(c, g);
      out.push(Sprites.tex(c, true));
    }
    return out;
  }
};
Art.load().then(() => { Art.loaded = true; if (typeof R !== 'undefined' && R.applyArtTextures) R.applyArtTextures(); });
