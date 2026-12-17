// ===================================================================
// Overlay: full-screen cinematics (flashbacks, the Wall lift) and act title cards.
// Overlay.cinematic(lines, { title, desat, onEnd, col, auto })  -> blocks gameplay (Overlay.blocking)
// Overlay.title(label, subtitle)                                 -> non-blocking big block-letter card
// Overlay.update(dt) / Overlay.draw() are per-frame deduped; the game loop calls them after UI draws,
// and UIS.draw also drives them as a fallback.
// ===================================================================
const Overlay = {
  blocking: false, cine: null, cineQ: [], card: null, cardQ: [], _uf: -1, _df: -1,
  cinematic(lines, opts = {}) {
    const c = { lines: (Array.isArray(lines) ? lines : [lines]).map(String), title: opts.title || null, desat: !!opts.desat, onEnd: opts.onEnd || null, col: opts.col || 0xe8f4f8, auto: opts.auto !== false, t: 0, i: 0, typed: 0, hold: 0, ended: false, out: 0 };
    if (this.cine) { this.cineQ.push(c); return; }
    this._begin(c);
  },
  _begin(c) {
    this.cine = c; this.blocking = true;
    if (c.desat) FX.desat = 1;
    try { Audio2.stopVoice(); } catch (e) { }
  },
  _finish() {
    const c = this.cine; if (!c || c.ended) return;
    c.ended = true; this.cine = null;
    if (c.desat) FX.desat = 0;
    this.blocking = false;
    // swallow keys so the press that closed the scene doesn't also jump / pause
    for (const k of ['Space', 'Enter', 'Escape']) delete Input.pressed[k];
    if (c.onEnd) { try { c.onEnd(); } catch (e) { console.error(e); } }
    if (!this.cine && this.cineQ.length) this._begin(this.cineQ.shift());
  },
  title(label, subtitle = '') {
    this.cardQ.push({ label: String(label || ''), sub: String(subtitle || ''), t: 0, seed: randi(1, 999) });
    if (!this.card) this.card = this.cardQ.shift();
  },
  update(dt) {
    const f = typeof UIS !== 'undefined' ? UIS.frameNo : -2;
    if (f === this._uf) return; this._uf = f;
    const c = this.cine;
    if (c) {
      c.t += dt; if (c.desat) FX.desat = 1;
      const line = c.lines[c.i] || '';
      if (c.typed < line.length) {
        c.typed = Math.min(line.length, c.typed + dt * 34);
        if (Math.random() < 0.35) try { Audio2.ui('type'); } catch (e) { }
      } else c.hold += dt;
      const adv = Input.hit('Space') || Input.hit('Enter') || Input.clicked[0];
      if (Input.hit('Escape')) { this._finish(); return; }
      if (c.i >= c.lines.length) { c.out += dt; if (c.out > 0.5 || adv) this._finish(); return; }
      const autoNext = c.auto && c.hold > 1.6 + line.length * 0.035;
      if (adv && c.typed < line.length) { c.typed = line.length; }
      else if (adv || autoNext) { c.i++; c.typed = 0; c.hold = 0; if (c.i < c.lines.length) try { Audio2.ui('move'); } catch (e) { } }
      for (const k of ['Space', 'Enter']) delete Input.pressed[k];
    }
    // title cards only run during play (they wait out the district card and menus)
    if (this.card && Game.state === 'play' && !this.cine) { this.card.t += dt; if (this.card.t > 3.6) this.card = this.cardQ.shift() || null; }
  },
  draw() {
    const f = typeof UIS !== 'undefined' ? UIS.frameNo : -2;
    if (f === this._df) return; this._df = f;
    if (this.card && Game.state === 'play' && !this.cine) this.drawCard(this.card);
    if (this.cine) this.drawCine(this.cine);
  },
  drawCard(k) {
    const t = k.t, T = 3.6, g = HD.g, u = HD.u;
    const a = t < 0.6 ? t / 0.6 : t > T - 0.8 ? Math.max(0, (T - t) / 0.8) : 1;
    const y = Math.floor(R.urows * 0.22);
    const nl = BigText.lines(k.label).length;
    // soft cinematic band behind the card
    const Y0 = (y - 4) * HD.ch, Y1 = (y + 13 + (nl - 1) * 6) * HD.ch;
    const bg = g.createLinearGradient(0, Y0, 0, Y1); bg.addColorStop(0, HD.css(0, 0)); bg.addColorStop(0.22, HD.css(0, 0.68 * a)); bg.addColorStop(0.78, HD.css(0, 0.68 * a)); bg.addColorStop(1, HD.css(0, 0));
    g.fillStyle = bg; g.fillRect(0, Y0, HD.W, Y1 - Y0);
    const rule = Math.min(1, t * 2) * Math.min(HD.W * 0.55, 620 * u);
    const rl = (yy) => { const cx = HD.W / 2, ry = yy * HD.ch + HD.ch / 2; const gr = g.createLinearGradient(cx - rule / 2, 0, cx + rule / 2, 0); gr.addColorStop(0, HD.css(0xff4fb0, 0)); gr.addColorStop(0.5, HD.css(0xff4fb0, a)); gr.addColorStop(1, HD.css(0xff4fb0, 0)); g.fillStyle = gr; g.fillRect(cx - rule / 2, ry - 0.75, rule, 1.5); g.save(); g.translate(cx, ry); g.rotate(Math.PI / 4); g.fillStyle = HD.css(0xff4fb0, a); g.fillRect(-3 * u, -3 * u, 6 * u, 6 * u); g.restore(); };
    rl(y - 2);
    const used = BigText.block(y, k.label, { reveal: a, seed: k.seed, glitch: t < 0.5 ? 0.6 : 0.02, shadow: mulCol(0x401030, a), col: (j) => mulCol([0xffe080, 0xffc040, 0xffa030, 0xff8040, 0xff5060][j], 0.4 + a * 0.6) });
    const sub = k.sub.slice(0, Math.floor(Math.max(0, t - 0.4) * 40));
    if (sub) HD.txt(sub.toUpperCase(), HD.W / 2, (y + used + 2.5) * HD.ch, HD.fs * 1.15, 0xe8f4f8, a, 'center', 600, 0, 0, HD.fs * 0.18);
    rl(y + used + 4);
  },
  drawCine(c) {
    const g = HD.g, u = HD.u, W = HD.W, H = HD.H, ch = HD.ch;
    const intro = clamp(c.t / 0.5, 0, 1), outro = c.i >= c.lines.length ? clamp(1 - c.out / 0.5, 0, 1) : 1;
    const k = intro * outro;
    const bar = Math.round(H * 0.11 * k);
    g.fillStyle = HD.css(0x000000, 0.72 * k); g.fillRect(0, 0, W, H);
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.9); vg.addColorStop(0, HD.css(0, 0)); vg.addColorStop(1, HD.css(0, 0.6 * k));
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    g.fillStyle = '#000'; g.fillRect(0, 0, W, bar); g.fillRect(0, H - bar, W, bar);
    if (bar > 18 * u) {
      HD.rect(0, bar - 1, W, 1, 0x8a96a0, 0.25 * k); HD.rect(0, H - bar, W, 1, 0x8a96a0, 0.25 * k);
      HD.txt(c.desat ? 'MEMORY // FRAGMENT' : 'NEON ROT', 28 * u, bar / 2, 11 * u, 0x8a96a0, 0.8 * k, 'left', 700, 0, 0, 3 * u, false);
      if (c.lines.length > 1) HD.txt(`${Math.min(c.i + 1, c.lines.length)} / ${c.lines.length}`, W - 28 * u, bar / 2, 12 * u, 0x8a96a0, 0.8 * k, 'right', 600, 1, 0, 0, false);
      if (c.desat) { HD.circle(28 * u + HD.measure('MEMORY // FRAGMENT', 11 * u, 700, 0, 3 * u) + 14 * u, bar / 2, 4 * u, 0xff4050, (Math.floor(HD.t * 2) % 2 ? 0.9 : 0.25) * k); }
    }
    let y = bar + 28 * u;
    if (c.title) {
      // "SHARD 1 // THE CANAL" -> small kicker "SHARD 1" + big "THE CANAL"
      if (c.kicker === undefined) { const m = String(c.title).split(/\s*\/\/\s*/); c.kicker = m.length > 1 ? m[0] : ''; c.big = m.length > 1 ? m.slice(1).join(' ') : c.title; }
      if (c.kicker) { HD.txt(c.kicker.toUpperCase(), W / 2, y, 13 * u, 0x8a96a0, k, 'center', 700, 0, 0, 5 * u); y += 26 * u; }
      const bs = BigText.size(0.8);
      BigText.center((y + bs * 0.42) / ch - 2.5, c.big, { col: j => mulCol(c.col, (0.62 + j * 0.09) * k), shadow: 0x101418, reveal: Math.min(1, c.t * 1.5), scale: 0.8 });
      y += BigText.size(0.8) * 0.95;
      const rw = Math.min(W * 0.4, 420 * u), gr = g.createLinearGradient(W / 2 - rw / 2, 0, W / 2 + rw / 2, 0);
      gr.addColorStop(0, HD.css(0x606a72, 0)); gr.addColorStop(0.5, HD.css(0x8090a0, 0.7 * k)); gr.addColorStop(1, HD.css(0x606a72, 0));
      g.fillStyle = gr; g.fillRect(W / 2 - rw / 2, y, rw, 1); y += 44 * u;
    } else y += 30 * u;
    const size = Math.max(16, 21 * u), lh = size * 1.55, mw = Math.min(W * 0.62, 820 * u);
    const maxY = H - bar - 50 * u;
    // previous lines dim, current line bright and typing
    const blocks = [];
    for (let i = 0; i <= Math.min(c.i, c.lines.length - 1); i++) blocks.push({ ls: HD.wrap(c.lines[i], mw, size, 500), cur: i === c.i });
    let total = 0; for (const b of blocks) total += (b.ls.length + 0.6) * lh;
    while (blocks.length > 1 && total > maxY - y) { total -= (blocks[0].ls.length + 0.6) * lh; blocks.shift(); }
    for (const b of blocks) {
      let left = b.cur ? Math.floor(c.typed) : 1e9;
      for (const l of b.ls) {
        const s = l.slice(0, Math.max(0, left)); left -= l.length + 1;
        const a = b.cur ? k : 0.4 * k;
        const fullW = HD.measure(l, size, 500), x0 = W / 2 - fullW / 2;
        if (s) HD.txt(s, x0, y, size, c.col, a, 'left', 500, 0, 0, 0, true);
        if (b.cur && s.length < l.length && s.length > 0) { const cw2 = HD.measure(s, size, 500); HD.rect(x0 + cw2 + 3, y - size * 0.55, Math.max(2, 2 * u), size * 1.1, 0xc0d0d8, 0.8 * k); }
        y += lh;
      }
      y += lh * 0.6;
    }
    const line = c.lines[c.i] || '';
    if (c.i < c.lines.length) {
      const hint = c.typed < line.length ? 'reveal' : (c.i === c.lines.length - 1 ? 'close' : 'continue');
      const hy = H - Math.max(bar / 2, 22 * u), fs = 12 * u;
      let hx = W - 28 * u - HD.measure('skip', fs, 600);
      HD.txt('skip', hx, hy, fs, 0x707a80, k, 'left', 600, 0, 0, 0, false); hx -= 8 * u; hx -= HD.measure('ESC', fs * 0.85, 700, 1) + fs * 0.9; HD.key(hx, hy, 'ESC', 0x8a949a, fs * 0.85, k);
      hx -= 22 * u + HD.measure(hint, fs, 600);
      HD.txt(hint, hx, hy, fs, 0xc0c8cc, k, 'left', 600, 0, 0, 0, false); hx -= 8 * u; hx -= HD.measure('SPACE', fs * 0.85, 700, 1) + fs * 0.9; HD.key(hx, hy, 'SPACE', 0xd8e0e4, fs * 0.85, k);
    }
  }
};
