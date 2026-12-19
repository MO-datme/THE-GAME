// ===================================================================
// HD overlay: a full-resolution 2D canvas stacked above the WebGL canvas.
// Everything that is not the player's point of view (HUD, target ID, menus, dialogue,
// portraits, cinematics) draws here with vector shapes and real type. The ASCII glyph
// look is reserved for the 3D world.
// UI.* keeps the old layout grid (R.ucols x R.urows cells) as its coordinate system so
// layout code and mouse hit-tests (UI.inRect / UI.button) keep working; the primitives
// draw crisp vector panels, lines, bars and type at devicePixelRatio.
// ===================================================================
const FONT_SANS = '"Rajdhani","Bahnschrift","Segoe UI","Inter","Helvetica Neue",Arial,sans-serif';
const FONT_DISP = '"Bahnschrift","Rajdhani","Inter Display","Inter","Segoe UI","Helvetica Neue",Arial,sans-serif';
const FONT_MONO = '"JetBrains Mono","Cascadia Mono","SF Mono",Consolas,Menlo,"DejaVu Sans Mono","Liberation Mono",monospace';
const HD_FAMS = [FONT_SANS, FONT_MONO, FONT_DISP];

const HD = {
  cv: null, g: null, W: 1280, H: 720, dpr: 1, cw: 10, ch: 18, fs: 14, u: 1, t: 0,
  _css: new Map(), _font: new Map(), _ls: 'letterSpacing' in CanvasRenderingContext2D.prototype,
  init() {
    if (this.cv) return;
    const cv = this.cv = document.createElement('canvas'); cv.id = 'hd';
    cv.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:1;display:block;cursor:default';
    const c = document.getElementById('c');
    if (c && c.parentNode) c.parentNode.insertBefore(cv, c.nextSibling); else document.body.appendChild(cv);
    this.g = cv.getContext('2d');
  },
  resize() {
    this.init();
    const W = window.innerWidth || 1280, H = window.innerHeight || 720, dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.W = W; this.H = H; this.dpr = dpr;
    this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr);
    this.cw = W / R.ucols; this.ch = H / R.urows;
    this.fs = Math.max(11, Math.min(this.ch * 0.8, this.cw * 1.5));
    this.u = clamp(Math.min(W / 1280, H / 720), 0.7, 3);
    this._font.clear();
  },
  // start of frame: clear and reset state
  begin(dt) {
    const g = this.g; if (!g) return;
    this.t += dt || 0;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.shadowBlur = 0; g.shadowColor = 'transparent';
    g.clearRect(0, 0, this.W, this.H);
    g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineCap = 'butt';
  },
  // 0xRRGGBB (+alpha) -> cached css colour string
  css(c, a = 1) {
    if (typeof c === 'string') return c;
    a = a < 0 ? 0 : a > 1 ? 1 : a;
    const ab = Math.round(a * 255), k = (c >>> 0) * 256 + ab;
    let s = this._css.get(k);
    if (!s) { s = `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${(ab / 255).toFixed(3)})`; if (this._css.size > 6000) this._css.clear(); this._css.set(k, s); }
    return s;
  },
  font(px, w = 600, fam = 0) {
    px = Math.max(6, Math.round(px * 2) / 2);
    const k = px * 10000 + w * 10 + fam;
    let s = this._font.get(k);
    if (!s) { s = `${w} ${px}px ${HD_FAMS[fam]}`; this._font.set(k, s); }
    return s;
  },
  spacing(px) { if (this._ls) { const s = px ? px.toFixed(1) + 'px' : '0px'; if (this.g.letterSpacing !== s) this.g.letterSpacing = s; } },
  // text: size px, colour, alpha, align, weight, family (0 sans 1 mono 2 display), maxW, letter-spacing px, outline
  txt(s, x, y, size, col, a = 1, align = 'left', w = 600, fam = 0, maxW = 0, sp = 0, outline = true) {
    const g = this.g; if (!s && s !== 0) return 0;
    s = String(s);
    g.font = this.font(size, w, fam); g.textAlign = align;
    if (sp) this.spacing(sp);
    if (outline) { g.lineWidth = Math.max(2, size * 0.2); g.strokeStyle = this.css(0x000000, 0.55 * a); if (maxW > 0) g.strokeText(s, x, y, maxW); else g.strokeText(s, x, y); }
    g.fillStyle = this.css(col, a);
    if (maxW > 0) g.fillText(s, x, y, maxW); else g.fillText(s, x, y);
    if (sp) this.spacing(0);
    return 1;
  },
  measure(s, size, w = 600, fam = 0, sp = 0) { const g = this.g; g.font = this.font(size, w, fam); if (sp) this.spacing(sp); const m = g.measureText(String(s)).width; if (sp) this.spacing(0); return m; },
  // word wrap to a pixel width
  wrap(s, maxW, size, w = 500, fam = 0) {
    const g = this.g; g.font = this.font(size, w, fam);
    const out = [];
    for (const para of String(s).split('\n')) {
      const words = para.split(' '); let cur = '';
      for (const wd of words) { const t = cur ? cur + ' ' + wd : wd; if (!cur || g.measureText(t).width <= maxW) cur = t; else { out.push(cur); cur = wd; } }
      out.push(cur);
    }
    return out;
  },
  rr(x, y, w, h, r) { const g = this.g; g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); else g.rect(x, y, w, h); },
  // plate outline: rounded corners, with one corner cut on a long bevel ('tl' | 'tr' | 'bl' | 'br')
  plateP(x, y, w, h, r, cut = 0, at = 'tr') {
    const g = this.g, c = k => at === k ? Math.max(r, cut) : r, ch = k => at === k && cut > 0;
    g.beginPath();
    g.moveTo(x + c('tl'), y);
    g.lineTo(x + w - c('tr'), y); if (ch('tr')) g.lineTo(x + w, y + cut); else g.arcTo(x + w, y, x + w, y + r, r);
    g.lineTo(x + w, y + h - c('br')); if (ch('br')) g.lineTo(x + w - cut, y + h); else g.arcTo(x + w, y + h, x + w - r, y + h, r);
    g.lineTo(x + c('bl'), y + h); if (ch('bl')) g.lineTo(x, y + h - cut); else g.arcTo(x, y + h, x, y + h - r, r);
    g.lineTo(x, y + c('tl')); if (ch('tl')) g.lineTo(x + cut, y); else g.arcTo(x, y, x + r, y, r);
    g.closePath();
  },
  // HUD plate: soft rounded body with a bevelled cut corner, depth gradient, inner bevel line, fine scanlines,
  // a glowing accent strip along the top, rivets, and an optional label tab
  plate(x, y, w, h, col, bg = 0x03080a, bga = 0.66, o = {}) {
    const g = this.g, u = this.u, r = o.r ?? 11 * u, cut = o.cut ?? 16 * u, at = o.at || 'tr';
    g.save();
    this.plateP(x, y, w, h, r, cut, at);
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, this.css(mulCol(bg, 2.6), bga * 0.8)); gr.addColorStop(0.45, this.css(bg, bga)); gr.addColorStop(1, this.css(0, Math.min(1, bga + 0.12)));
    g.fillStyle = gr; g.fill();
    g.clip();
    const sh = g.createLinearGradient(0, y, 0, y + h * 0.5); sh.addColorStop(0, this.css(col, 0.13)); sh.addColorStop(1, this.css(col, 0));
    g.fillStyle = sh; g.fillRect(x, y, w, h * 0.5);
    g.fillStyle = this.css(0x000000, 0.16); for (let yy = y + 1; yy < y + h; yy += Math.max(2, 3 * u)) g.fillRect(x, yy, w, Math.max(1, u * 0.7));   // scanlines
    const vg = g.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.3, x + w / 2, y + h / 2, Math.max(w, h) * 0.7);
    vg.addColorStop(0, this.css(0, 0)); vg.addColorStop(1, this.css(0, 0.35)); g.fillStyle = vg; g.fillRect(x, y, w, h);   // vignette
    g.restore();
    // inner bevel + outer edge
    g.lineWidth = Math.max(1, u); g.strokeStyle = this.css(0xffffff, 0.07); this.plateP(x + 3 * u, y + 3 * u, w - 6 * u, h - 6 * u, Math.max(2, r - 3 * u), Math.max(0, cut - 2 * u), at); g.stroke();
    g.lineWidth = Math.max(1.2, 1.3 * u); g.strokeStyle = this.css(col, o.edge ?? 0.42); this.plateP(x + 0.5, y + 0.5, w - 1, h - 1, r, cut, at); g.stroke();
    // glowing accent strip along the top edge (fades toward the cut corner)
    const ax0 = x + r + 4 * u, ax1 = x + w - Math.max(r, cut) - 6 * u, ag = g.createLinearGradient(ax0, 0, ax1, 0);
    ag.addColorStop(0, this.css(col, 0)); ag.addColorStop(0.25, this.css(col, 0.95)); ag.addColorStop(1, this.css(col, 0.15));
    g.fillStyle = ag; this.rr(ax0, y - 1.5 * u, ax1 - ax0, 3 * u, 1.5 * u); g.fill();
    g.save(); g.shadowColor = this.css(col, 0.8); g.shadowBlur = 8 * u; g.fillStyle = this.css(col, 0.5); g.fillRect(ax0 + (ax1 - ax0) * 0.25, y - 0.5 * u, (ax1 - ax0) * 0.4, 1); g.restore();
    // rivets in the two rounded corners away from the cut
    const rv = (xx, yy) => { this.circle(xx, yy, 1.9 * u, 0x000000, 0.6); this.circle(xx, yy, 1.3 * u, col, 0.45); this.circle(xx - 0.4 * u, yy - 0.4 * u, 0.5 * u, 0xffffff, 0.5); };
    if (o.rivets !== false) { rv(x + 6 * u, y + h - 6 * u); rv(at === 'tl' ? x + w - 6 * u : x + 6 * u, y + 6 * u); if (at !== 'br') rv(x + w - 6 * u, y + h - 6 * u); }
    // label tab hanging off the top edge
    if (o.label) {
      const fs = 8.5 * u, tw = this.measure(o.label, fs, 800, 0, 2 * u) + 16 * u, tx = o.labelRight ? x + w - Math.max(r, cut) - tw - 8 * u : x + r + 8 * u, ty = y - 9 * u;
      this.plateP(tx, ty, tw, 12 * u, 6 * u, 0, 'tr'); g.fillStyle = this.css(0x02060a, 0.92); g.fill(); g.lineWidth = 1; g.strokeStyle = this.css(col, 0.7); g.stroke();
      this.txt(o.label, tx + tw / 2, ty + 6.5 * u, fs, col, 1, 'center', 800, 0, 0, 2 * u, false);
    }
  },
  // glass panel: translucent fill, faint top sheen, hairline border, bright corner brackets
  panel(x, y, w, h, col = 0x40e0ff, bg = 0x05080d, bga = 0.86, o = {}) {
    const g = this.g, u = this.u, r = o.r ?? 5 * u;
    this.rr(x, y, w, h, r); g.fillStyle = this.css(bg, bga); g.fill();
    if (o.sheen !== false) {
      const gr = g.createLinearGradient(0, y, 0, y + Math.min(h, 90 * u));
      gr.addColorStop(0, this.css(col, 0.10 * Math.min(1, bga + 0.2))); gr.addColorStop(1, this.css(col, 0));
      g.fillStyle = gr; this.rr(x, y, w, h, r); g.fill();
    }
    g.lineWidth = 1; g.strokeStyle = this.css(col, o.edge ?? 0.32); this.rr(x + 0.5, y + 0.5, w - 1, h - 1, r); g.stroke();
    if (o.corners !== false) this.brackets(x, y, w, h, Math.min(16 * u, w * 0.25, h * 0.35), col, o.ca ?? 0.95, Math.max(1.5, 1.6 * u));
  },
  brackets(x, y, w, h, L, col, a = 1, lw = 1.5) {
    const g = this.g; g.strokeStyle = this.css(col, a); g.lineWidth = lw; g.lineCap = 'square';
    g.beginPath();
    g.moveTo(x, y + L); g.lineTo(x, y); g.lineTo(x + L, y);
    g.moveTo(x + w - L, y); g.lineTo(x + w, y); g.lineTo(x + w, y + L);
    g.moveTo(x + w, y + h - L); g.lineTo(x + w, y + h); g.lineTo(x + w - L, y + h);
    g.moveTo(x + L, y + h); g.lineTo(x, y + h); g.lineTo(x, y + h - L);
    g.stroke(); g.lineCap = 'butt';
  },
  // full-width dark band with feathered top/bottom edges: a legibility backdrop for centred titles over the 3D view
  band(y0, y1, a = 0.6, col = 0x000000) {
    const g = this.g, f = Math.min(60 * this.u, (y1 - y0) * 0.35);
    const gr = g.createLinearGradient(0, y0 - f, 0, y1 + f);
    const t = f / (y1 - y0 + 2 * f);
    gr.addColorStop(0, this.css(col, 0)); gr.addColorStop(t, this.css(col, a)); gr.addColorStop(1 - t, this.css(col, a)); gr.addColorStop(1, this.css(col, 0));
    g.fillStyle = gr; g.fillRect(0, y0 - f, this.W, y1 - y0 + 2 * f);
  },
  // soft dark ellipse behind centred text (legibility over the busy 3D view without a hard box)
  halo(x, y, rx, ry, a = 0.6) {
    const g = this.g; g.save(); g.translate(x, y); g.scale(1, ry / rx);
    const rg = g.createRadialGradient(0, 0, rx * 0.2, 0, 0, rx); rg.addColorStop(0, this.css(0, a)); rg.addColorStop(0.6, this.css(0, a * 0.7)); rg.addColorStop(1, this.css(0, 0));
    g.fillStyle = rg; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore();
  },
  line(x0, y0, x1, y1, col, a = 1, lw = 1) { const g = this.g; g.strokeStyle = this.css(col, a); g.lineWidth = lw; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); },
  rect(x, y, w, h, col, a = 1) { const g = this.g; g.fillStyle = this.css(col, a); g.fillRect(x, y, w, h); },
  circle(x, y, r, col, a = 1, stroke = 0) { const g = this.g; g.beginPath(); g.arc(x, y, Math.max(0.3, r), 0, TAU); if (stroke) { g.lineWidth = stroke; g.strokeStyle = this.css(col, a); g.stroke(); } else { g.fillStyle = this.css(col, a); g.fill(); } },
  // filled triangle pointing along angle a (0 = right, PI/2 = down)
  tri(x, y, s, ang, col, a = 1) {
    const g = this.g, c = Math.cos(ang), sn = Math.sin(ang);
    g.beginPath(); g.moveTo(x + c * s, y + sn * s); g.lineTo(x - c * s * 0.6 - sn * s * 0.75, y - sn * s * 0.6 + c * s * 0.75); g.lineTo(x - c * s * 0.6 + sn * s * 0.75, y - sn * s * 0.6 - c * s * 0.75); g.closePath();
    g.fillStyle = this.css(col, a); g.fill();
  },
  // real bar: track + gradient fill + optional segment gaps + bright leading edge
  bar(x, y, w, h, frac, col, track = 0x16202a, seg = 0, a = 1) {
    const g = this.g, r = h / 2; frac = clamp(frac || 0, 0, 1);
    g.save(); this.rr(x, y, w, h, r); g.fillStyle = this.css(track, 0.85 * a); g.fill(); g.clip();
    g.fillStyle = this.css(0x000000, 0.35 * a); g.fillRect(x, y, w, Math.max(1, h * 0.35));   // inset shadow
    const fw = w * frac;
    if (fw > 0.3) {
      const gr = g.createLinearGradient(x, 0, x + w, 0);
      gr.addColorStop(0, this.css(mulCol(col, 0.55), a)); gr.addColorStop(1, this.css(col, a));
      g.fillStyle = gr; this.rr(x, y, fw, h, r); g.fill();
      g.fillStyle = this.css(0xffffff, 0.22 * a); this.rr(x + r * 0.5, y + h * 0.12, Math.max(0, fw - r), Math.max(1, h * 0.28), h * 0.14); g.fill();
      if (h > 4) { g.fillStyle = this.css(0xffffff, 0.08 * a); for (let k = x - h + ((Game.t || 0) * 18 * this.u) % (h * 2); k < x + fw; k += h * 2) { g.beginPath(); g.moveTo(k, y + h); g.lineTo(k + h, y); g.lineTo(k + h * 1.6, y); g.lineTo(k + h * 0.6, y + h); g.fill(); } }   // moving hatching
      g.fillStyle = this.css(0xffffff, 0.8 * a); g.fillRect(x + fw - 1.2, y, 1.2, h);
    }
    if (seg > 1) { g.fillStyle = this.css(0x000000, 0.5 * a); const st = w / seg; for (let i = 1; i < seg; i++) g.fillRect(Math.round(x + i * st), y, 1, h); }
    g.restore();
    g.lineWidth = 1; g.strokeStyle = this.css(col, 0.32 * a); this.rr(x - 0.5, y - 0.5, w + 1, h + 1, r + 0.5); g.stroke();
  },
  // key cap: rounded box with the key name
  key(x, y, label, col = 0xe8f4f8, size = 0, a = 1) {
    size = size || this.fs * 0.85;
    const w = Math.max(size * 1.7, this.measure(label, size, 700, 1) + size * 0.9), h = size * 1.55;
    this.rr(x, y - h / 2, w, h, 3 * this.u); this.g.fillStyle = this.css(col, 0.92 * a); this.g.fill();
    this.txt(label, x + w / 2, y + 0.5, size, 0x05070c, a, 'center', 700, 1, 0, 0, false);
    return w;
  },
  // draws a single legacy glyph as a vector shape inside cell box X,Y,w,h
  glyph(ch, X, Y, w, h, col, a = 1) {
    const g = this.g;
    const sh = SHAPE_GLYPHS[ch];
    if (sh !== undefined) {
      const cx = X + w / 2, cy = Y + h / 2, m = Math.min(w, h);
      g.fillStyle = this.css(col, a * (sh.a || 1));
      switch (sh.k) {
        case 'r': g.fillRect(X + w * sh.x, Y + h * sh.y, w * sh.w + 0.6, h * sh.h + 0.6); return;
        case 'sq': g.fillRect(cx - m * 0.28, cy - m * 0.28, m * 0.56, m * 0.56); return;
        case 'dot': g.beginPath(); g.arc(cx, cy, Math.max(1, m * sh.r), 0, TAU); g.fill(); return;
        case 'ring': g.beginPath(); g.arc(cx, cy - h * 0.15, m * 0.2, 0, TAU); g.lineWidth = 1.2; g.strokeStyle = this.css(col, a); g.stroke(); return;
        case 'tri': this.tri(cx, cy, m * 0.42, sh.ang, col, a); return;
        case 'box': {
          const t = Math.max(1, Math.round(m * 0.1)), c = sh.c;
          if (c & 1) g.fillRect(X, cy - t / 2, w / 2 + t / 2, t);      // left
          if (c & 2) g.fillRect(cx - t / 2, cy - t / 2, w / 2 + t / 2 + 0.6, t);  // right
          if (c & 4) g.fillRect(cx - t / 2, Y, t, h / 2 + t / 2);      // up
          if (c & 8) g.fillRect(cx - t / 2, cy - t / 2, t, h / 2 + t / 2 + 0.6);  // down
          return;
        }
      }
    }
    g.font = this.font(this.fs, 600, 0); g.textAlign = 'center';
    g.fillStyle = this.css(col, a); g.fillText(ch, X + w / 2, Y + h * 0.54);
  }
};
// legacy art glyphs -> vector shapes (box drawing, blocks, bullets, arrows)
const SHAPE_GLYPHS = (() => {
  const S = {};
  const R_ = (x, y, w, h, a = 1) => ({ k: 'r', x, y, w, h, a });
  S['█'] = R_(0, 0, 1, 1); S['▓'] = R_(0, 0, 1, 1, 0.72); S['▒'] = R_(0, 0, 1, 1, 0.45); S['░'] = R_(0, 0, 1, 1, 0.22);
  S['▀'] = R_(0, 0, 1, 0.5); S['▄'] = R_(0, 0.5, 1, 0.5); S['▌'] = R_(0.08, 0.18, 0.55, 0.64); S['▐'] = R_(0.5, 0, 0.5, 1);
  S['■'] = { k: 'sq' }; S['•'] = { k: 'dot', r: 0.2 }; S['·'] = { k: 'dot', r: 0.09 }; S['°'] = { k: 'ring' };
  S['▲'] = { k: 'tri', ang: -Math.PI / 2 }; S['▼'] = { k: 'tri', ang: Math.PI / 2 }; S['◄'] = { k: 'tri', ang: Math.PI }; S['►'] = { k: 'tri', ang: 0 };
  const B = { '─': 3, '═': 3, '│': 12, '║': 12, '┌': 10, '╔': 10, '┐': 9, '╗': 9, '└': 6, '╚': 6, '┘': 5, '╝': 5, '├': 14, '┤': 13, '┬': 11, '┴': 7, '┼': 15 };
  for (const k in B) S[k] = { k: 'box', c: B[k] };
  return S;
})();
const LINE_ONLY = /^[─═]+$/;
const INLINE_GLYPH = '·•°';
const SPACED = /^\S( {1,3}\S)+$/;

// ===================================================================
// UI: immediate-mode layout grid API (cell coordinates), drawn in HD
// ===================================================================
const UI = {
  hover: false,
  clear(dt) { HD.begin(dt); this.hover = false; },
  put(x, y, ch, fg = 0xffffff, bg = null, bga = 1) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= R.ucols || y >= R.urows) return;
    const cw = HD.cw, chh = HD.ch, X = x * cw, Y = y * chh;
    if (bg !== null) { HD.g.fillStyle = HD.css(bg, bga); HD.g.fillRect(X, Y, cw + 0.5, chh + 0.5); }
    if (ch === ' ' || ch === undefined) return;
    HD.glyph(ch, X, Y, cw, chh, fg, 1);
  },
  // text run on the layout grid: plain text as real type, art glyphs as vector shapes
  text(x, y, s, fg = 0xffffff, bg = null, bga = 1, o) {
    s = String(s); const n = s.length;
    if (!n) return 0;
    x = Math.floor(x); y = Math.floor(y);
    if (y < 0 || y >= R.urows) return n;
    const cw = HD.cw, chh = HD.ch, Y = y * chh;
    if (bg !== null) { HD.g.fillStyle = HD.css(bg, bga); HD.g.fillRect(x * cw, Y, n * cw, chh); }
    if (LINE_ONLY.test(s)) { HD.rect(x * cw, Y + chh / 2 - 0.5, n * cw, 1, fg, 0.9); return n; }
    let i = 0, run = -1;
    const flush = end => {
      if (run < 0) return;
      let a = run; while (a < end && s[a] === ' ') a++;
      if (a < end) HD.txt(s.slice(a, end), (x + a) * cw, Y + chh * 0.54, HD.fs, fg, 1, 'left', o && o.w || 600, o && o.fam || 0, (end - a) * cw + cw * 0.6, 0, bg === null);
      run = -1;
    };
    const inl = /[A-Za-z0-9]/.test(s);
    for (; i < n; i++) {
      const c = s[i];
      if (SHAPE_GLYPHS[c] !== undefined && !(inl && INLINE_GLYPH.includes(c))) { flush(i); HD.glyph(c, (x + i) * cw, Y, cw, chh, fg, 1); }
      else if (run < 0) run = i;
    }
    flush(n);
    return n;
  },
  center(y, s, fg = 0xffffff, bg = null, bga = 1, cx = R.ucols / 2) {
    s = String(s); if (!s.trim()) return;
    y = Math.floor(y); const chh = HD.ch, Y = y * chh, X = cx * HD.cw;
    if (LINE_ONLY.test(s)) { const w = s.length * HD.cw; const gr = HD.g.createLinearGradient(X - w / 2, 0, X + w / 2, 0); gr.addColorStop(0, HD.css(fg, 0)); gr.addColorStop(0.5, HD.css(fg, 1)); gr.addColorStop(1, HD.css(fg, 0)); HD.g.fillStyle = gr; HD.g.fillRect(X - w / 2, Y + chh / 2 - 0.5, w, 1.2); return; }
    // '[KEY] action' prompts: a real key cap followed by the label
    const km = /^\[([A-Z0-9 ]{1,8})\]\s+(.+)$/.exec(s);
    if (km) {
      const ks = HD.fs * 0.8, kw = Math.max(ks * 1.7, HD.measure(km[1], ks, 700, 1) + ks * 0.9), gap = HD.fs * 0.5, tw = HD.measure(km[2], HD.fs, 600);
      const x0 = X - (kw + gap + tw) / 2, ym = Y + chh * 0.54;
      HD.key(x0, ym, km[1], fg, ks); HD.txt(km[2], x0 + kw + gap, ym, HD.fs, fg, 1, 'left', 600, 0, 0, 0, true);
      return;
    }
    let sp = 0, size = HD.fs, wt = 600;
    if (SPACED.test(s)) { s = s.replace(/ {2,}/g, '\u0001').replace(/ /g, '').replace(/\u0001/g, ' '); sp = size * 0.32; wt = 700; }
    const w = HD.measure(s, size, wt, 0, sp);
    if (bg !== null) { HD.rr(X - w / 2 - HD.cw, Y + 1, w + HD.cw * 2, chh - 2, 3 * HD.u); HD.g.fillStyle = HD.css(bg, bga); HD.g.fill(); }
    if (SHAPE_GLYPHS[s[0]] !== undefined && /[■•·▲▼◄►]/.test(s)) { this.text(Math.round(cx - s.length / 2), y, s, fg, null); return; }
    HD.txt(s, X + sp / 2, Y + chh * 0.54, size, fg, 1, 'center', wt, 0, 0, sp, bg === null);
  },
  fill(x, y, w, h, bg, bga = 1) { HD.g.fillStyle = HD.css(bg, bga); HD.g.fillRect(x * HD.cw, y * HD.ch, w * HD.cw, h * HD.ch); },
  tint(x, y, w, h, bg, bga = 1) { this.fill(Math.max(0, x), Math.max(0, y), w, h, bg, clamp(bga, 0, 1)); },
  // panel spanning the cell rect; the border runs through the outer cells like the old box-drawing frame
  box(x, y, w, h, fg = 0x40e0ff, bg = 0x05070c, bga = 0.92, title = null, dbl = true) {
    x = Math.floor(x); y = Math.floor(y);
    const cw = HD.cw, chh = HD.ch, X = (x + 0.5) * cw, Y = (y + 0.5) * chh, W = (w - 1) * cw, H = (h - 1) * chh;
    HD.panel(X, Y, W, H, fg, bg, Math.min(0.94, bga), { corners: true, edge: dbl ? 0.4 : 0.28 });
    if (title) {
      const t = String(title).toUpperCase(), size = HD.fs * 0.92, sp = size * 0.14;
      const tw = HD.measure(t, size, 700, 0, sp), tx = (x + 2) * cw, pad = size * 0.55;
      HD.rr(tx - pad, Y - chh * 0.42, tw + pad * 2, chh * 0.84, 2 * HD.u); HD.g.fillStyle = HD.css(fg, 0.9); HD.g.fill();
      HD.txt(t, tx, Y + 0.5, size, 0x04070b, 1, 'left', 700, 0, 0, sp, false);
    }
  },
  hline(x, y, w, fg = 0x2a6a80, ch = '─') { HD.rect(x * HD.cw, Math.floor(y) * HD.ch + HD.ch / 2 - 0.5, w * HD.cw, 1, fg, 0.9); },
  bar(x, y, w, frac, fg, bgc = 0x202428, chOn = '█', chOff = '░') {
    const chh = HD.ch, h = Math.max(4, chh * 0.42);
    HD.bar(x * HD.cw + 1, Math.floor(y) * chh + (chh - h) / 2, w * HD.cw - 2, h, frac, fg, bgc, chOn === '■' || chOn === '▌' ? w : 0);
  },
  mouseCell() { return [Math.floor(Input.mx / window.innerWidth * R.ucols), Math.floor(Input.my / window.innerHeight * R.urows)]; },
  inRect(x, y, w, h) { const [mx, my] = this.mouseCell(); return !Input.locked && mx >= x && mx < x + w && my >= y && my < y + h; },
  // immediate mode button: returns true when clicked
  button(x, y, w, label, opts = {}) {
    const hov = this.inRect(x, y, w, 1) && !opts.disabled;
    const sel = opts.selected || hov;
    if (hov) this.hover = true;
    const cw = HD.cw, chh = HD.ch, X = x * cw, Y = Math.floor(y) * chh + 1, W = w * cw, H = chh - 2, g = HD.g;
    const hl = opts.hl || 0x40e0ff;
    if (sel && !opts.disabled) {
      const gr = g.createLinearGradient(X, 0, X + W, 0); gr.addColorStop(0, HD.css(hl, 0.95)); gr.addColorStop(1, HD.css(hl, 0.55));
      HD.rr(X, Y, W, H, 3 * HD.u); g.fillStyle = gr; g.fill();
      g.fillStyle = HD.css(0xffffff, 0.85); g.fillRect(X, Y + 2, 2, H - 4);
    } else {
      HD.rr(X, Y, W, H, 3 * HD.u); g.fillStyle = HD.css(opts.bg ?? 0x0b1018, 0.62); g.fill();
      g.lineWidth = 1; g.strokeStyle = HD.css(hl, sel ? 0.5 : 0.14); HD.rr(X + 0.5, Y + 0.5, W - 1, H - 1, 3 * HD.u); g.stroke();
    }
    const fg = opts.disabled ? 0x56606a : sel ? 0x04070b : (opts.fg || 0xd8f6ff);
    const rs = opts.right ? String(opts.right) : '';
    const rw = rs ? HD.measure(rs, HD.fs * 0.9, 600, 0) + cw : 0;
    // a label written with leading spaces (' BACK', ' X') was centred by hand on the old grid: centre it for real
    const lab = String(label).replace(/^\s+/, ''), mid = !rs && /^\s/.test(String(label));
    // optional second column (opts.col2 = { text, at: cell offset }) so tabular rows line up in a proportional face
    const c2 = opts.col2, c2x = c2 ? X + c2.at * cw : 0;
    HD.txt(lab, mid ? X + W / 2 : X + cw, Y + H / 2 + 0.5, HD.fs, fg, 1, mid ? 'center' : 'left', sel ? 700 : 600, 0, Math.max(10, (c2 ? c2x - X - cw * 0.6 : W) - cw * 1.6 - (c2 ? 0 : rw)), mid ? 1 : 0, false);
    if (c2) HD.txt(c2.text, c2x, Y + H / 2 + 0.5, HD.fs * 0.92, fg, sel ? 1 : 0.8, 'left', 500, 0, Math.max(10, X + W - rw - cw * 0.8 - c2x), 0, false);
    if (rs) HD.txt(rs, X + W - cw * 0.7, Y + H / 2 + 0.5, HD.fs * 0.9, sel ? 0x04070b : (opts.rfg || 0x9aa8b0), 1, 'right', 600, 0, 0, 0, false);
    if (hov && Input.clicked[0]) { Audio2.ui('click'); return true; }
    return false;
  },
  // inline keycap at a cell, returns width in cells
  keycap(x, y, label, col = 0xe8f4f8) {
    const s = ' ' + label + ' ';
    HD.key(x * HD.cw, Math.floor(y) * HD.ch + HD.ch / 2, label, col, HD.fs * 0.8);
    return s.length;
  }
};

// ===================================================================
// Portrait: HD head-and-shoulders "ID photo" re-rendered from an entity's procedural sprite
// at high resolution (the same vector drawing code the world sprite uses, at 5x the size).
// ===================================================================
const Portrait = {
  cache: {},
  PW: 240, PH: 300,
  // sprite descriptor -> high-res crop canvas (cached)
  forSprite(key, spr, w, h) {
    if (!spr) return null;
    const ck = 'S:' + key; if (this.cache[ck] !== undefined) return this.cache[ck];
    let out = typeof Art !== 'undefined' ? Art.head(key) : null;
    if (out) return this.cache[ck] = out;
    if (spr.kind === 'humanoid' && typeof Bust !== 'undefined') { try { out = Bust.paint(spr, key); } catch (e) { console.error(e); out = null; } if (out) return this.cache[ck] = out; }
    try {
      const W = 480, H = Math.round(W * h / w);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d', { willReadFrequently: true }), k = spr.kind;
      const S = Sprites; S.u = 1;
      if (k === 'humanoid') S.humanoid(g, W, H, spr, 0, key, 0);
      else if (k === 'crawler') S.crawler(g, W, H, spr, 0, 0);
      else if (k === 'drone') S.drone(g, W, H, spr, 0, 0);
      else { g.save(); g.scale(W / 64, W / 64); const h64 = H * 64 / W; if (k === 'turret') S.turret(g, 64, h64, spr, 0, 0); else if (k === 'mother') S.mother(g, 64, h64, spr, 0); else if (k === 'warden') S.warden(g, 64, h64, spr, 0, 0); g.restore(); S.shade(g, W, H); }
      S.u = 1;
      // silhouette bounds
      const d = g.getImageData(0, 0, W, H).data; let top = H, x0 = W, x1 = 0;
      for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (d[(y * W + x) * 4 + 3] > 60) { if (y < top) top = y; if (x < x0) x0 = x; if (x > x1) x1 = x; }
      if (top >= H) top = 0;
      const human = k === 'humanoid';
      const ch = human ? Math.min(H - top, (H - top) * 0.5) : (H - top), cwid = ch * this.PW / this.PH, cx = human ? W / 2 : (x0 + x1) / 2;
      const P = document.createElement('canvas'); P.width = this.PW; P.height = this.PH;
      const pg = P.getContext('2d'); pg.imageSmoothingEnabled = true; pg.imageSmoothingQuality = 'high';
      pg.drawImage(cv, cx - cwid / 2, top - ch * 0.07, cwid, ch, 0, 0, this.PW, this.PH);
      out = P;
    } catch (e) { console.error(e); out = null; }
    return this.cache[ck] = out;
  },
  forEnt(ent) { const s = ent && ent.spr; return s ? this.forSprite(s.key, s.spr, s.w, s.h) : null; },
  forNpc(id) { const D = typeof NPC_DEFS !== 'undefined' && NPC_DEFS[id]; return D ? this.forSprite('npc_' + id, D.spr, 0.6 * (D.scale || 1), 0.82 * (D.scale || 1)) : null; },
  // ID card: framed photo with tinted backdrop, sheen, name strip. x,y,w,h in px.
  card(img, x, y, w, h, o = {}) {
    const g = HD.g, u = HD.u, col = o.col || 0x40e0ff, t = HD.t;
    const ph = h - (o.name ? 34 * u : 0);
    // backdrop
    HD.rr(x, y, w, h, 4 * u); g.fillStyle = HD.css(0x03060a, 0.96); g.fill();
    g.save(); HD.rr(x + 3 * u, y + 3 * u, w - 6 * u, ph - 6 * u, 3 * u); g.clip();
    const bx = x + 3 * u, by = y + 3 * u, bw = w - 6 * u, bh = ph - 6 * u;
    const rg = g.createRadialGradient(bx + bw / 2, by + bh * 0.42, bw * 0.05, bx + bw / 2, by + bh * 0.5, bw * 0.85);
    rg.addColorStop(0, HD.css(mulCol(col, 0.45), 1)); rg.addColorStop(1, HD.css(mulCol(col, 0.06), 1));
    g.fillStyle = rg; g.fillRect(bx, by, bw, bh);
    // faint ID grid
    g.strokeStyle = HD.css(col, 0.07); g.lineWidth = 1; g.beginPath();
    for (let i = 1; i < 6; i++) { const yy = Math.round(by + bh * i / 6) + 0.5; g.moveTo(bx, yy); g.lineTo(bx + bw, yy); }
    g.stroke();
    if (img) {
      const s = Math.min(bw / img.width, bh / img.height) * 1.0, iw = img.width * s, ih = img.height * s;
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.globalAlpha = o.alpha ?? 1;
      g.drawImage(img, bx + (bw - iw) / 2, by + bh - ih + (o.bob || 0), iw, ih);
      g.globalAlpha = 1;
      if (img.crt) { // CRT monitor: scanlines, a slow rolling bright bar and a faint flicker
        const st = Math.max(2, Math.round(2 * u)), lw = Math.max(1, Math.round(st * 0.5));
        g.fillStyle = 'rgba(0,0,0,0.32)'; for (let yy = by; yy < by + bh; yy += st) g.fillRect(bx, yy, bw, lw);
        const ry = by + ((t * 0.18) % 1.3 - 0.15) * bh, rg = g.createLinearGradient(0, ry - bh * 0.08, 0, ry + bh * 0.08);
        rg.addColorStop(0, 'rgba(200,255,240,0)'); rg.addColorStop(0.5, 'rgba(200,255,240,0.07)'); rg.addColorStop(1, 'rgba(200,255,240,0)');
        g.fillStyle = rg; g.fillRect(bx, ry - bh * 0.08, bw, bh * 0.16);
        const fl = 0.03 + 0.025 * Math.sin(t * 47) * Math.sin(t * 13.7);
        g.fillStyle = `rgba(210,240,255,${Math.max(0, fl).toFixed(3)})`; g.fillRect(bx, by, bw, bh);
      }
      if (o.grade) { g.globalCompositeOperation = 'color'; g.fillStyle = HD.css(o.grade, o.gradeA ?? 0.35); g.fillRect(bx, by, bw, bh); g.globalCompositeOperation = 'source-over'; }
    } else if (o.silhouette !== false) {
      // unknown caller: generic silhouette
      g.fillStyle = HD.css(mulCol(col, 0.22), 1);
      g.beginPath(); g.ellipse(bx + bw / 2, by + bh * 0.42, bw * 0.2, bh * 0.2, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(bx + bw / 2, by + bh * 1.02, bw * 0.42, bh * 0.36, 0, 0, TAU); g.fill();
      HD.txt('?', bx + bw / 2, by + bh * 0.43, bh * 0.22, col, 0.5, 'center', 700, 2, 0, 0, false);
    }
    // rim light from the faction colour + vignette
    const vg = g.createLinearGradient(bx, by + bh * 0.55, bx, by + bh); vg.addColorStop(0, HD.css(0x000000, 0)); vg.addColorStop(1, HD.css(0x000000, 0.55));
    g.fillStyle = vg; g.fillRect(bx, by, bw, bh);
    // slow diagonal sheen (glass)
    const sx = bx + ((t * 0.25) % 2.2 - 0.6) * bw;
    const sg = g.createLinearGradient(sx, by, sx + bw * 0.5, by + bh); sg.addColorStop(0, HD.css(0xffffff, 0)); sg.addColorStop(0.5, HD.css(0xffffff, 0.08)); sg.addColorStop(1, HD.css(0xffffff, 0));
    g.fillStyle = sg; g.fillRect(bx, by, bw, bh);
    if (o.flash) { g.fillStyle = HD.css(col, o.flash); g.fillRect(bx, by, bw, bh); }
    g.restore();
    // frame
    g.lineWidth = 1; g.strokeStyle = HD.css(col, 0.45); HD.rr(x + 0.5, y + 0.5, w - 1, h - 1, 4 * u); g.stroke();
    HD.brackets(x - 2 * u, y - 2 * u, w + 4 * u, h + 4 * u, 12 * u, col, 0.95, 1.6 * u);
    if (o.tag) { const tw = HD.measure(o.tag, 10 * u, 700, 1) + 10 * u; HD.rr(x + 7 * u, y + 7 * u, tw, 15 * u, 2 * u); g.fillStyle = HD.css(0x000000, 0.6); g.fill(); HD.txt(o.tag, x + 12 * u, y + 15 * u, 10 * u, col, 1, 'left', 700, 1, 0, 0, false); }
    if (o.name) {
      const ny = y + ph;
      HD.rect(x + 3 * u, ny - 1, w - 6 * u, 1, col, 0.5);
      HD.txt(String(o.name).toUpperCase(), x + 8 * u, ny + 11 * u, 13 * u, 0xffffff, 1, 'left', 700, 0, w - 16 * u, 0.6 * u, false);
      if (o.sub) HD.txt(String(o.sub).toUpperCase(), x + 8 * u, ny + 25 * u, 10 * u, col, 0.9, 'left', 600, 0, w - 16 * u, 0.8 * u, false);
    }
  }
};
// who belongs where (target ID + portrait captions)
const NPC_FACTION = {
  okoro: 'lantern', rook: 'lantern', rook2: 'lantern', wen: 'lantern', pixel: 'lantern', noodle: 'lantern', beggar: 'lantern', lem2: 'bloom',
  vance: 'ward', hush: 'bloom', hush2: 'bloom', elder: 'bloom', bloomkin: 'bloom', preacher: 'bloom', saint: 'rotters', tally: 'rotters', grinder: 'rotters',
  patch: 'lantern', drunk: 'civ', citizenA: 'civ', citizenB: 'civ', marrow: 'helix', kade: 'helix'
};
const FACTION_LABEL = { lantern: 'THE LANTERN', ward: 'THE WARD', bloom: 'BLOOMBORN', rotters: 'ROTTERS', gang: 'ROTTERS', helix: 'HELIX BIODYNE', mutant: 'BLOOM MUTANT', civ: 'CIVILIAN', ally: 'ALLIED SQUAD' };
const FACTION_COL = { lantern: 0xffb040, ward: 0xffd040, bloom: 0xa8ff3c, rotters: 0xff4fb0, gang: 0xff4fb0, helix: 0x60d0ff, mutant: 0xc0ff60, civ: 0x9ab8c8, ally: 0x60ff90 };
