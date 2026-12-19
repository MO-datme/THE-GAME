// ===================================================================
// Comms: non-blocking incoming-call overlay (Kade's chip calls, Lantern radio).
// Comms.call({ name, voice, lines:[...], portrait?:'kade'|'rook'|'wen'|'okoro'|null, channel?, onEnd? })
// Calls queue. Player keeps moving. Lines type out synced to Audio2.speak; Tab skips a line.
// Comms.update(dt) / Comms.draw() are deduped per frame, so they can be called by the game loop
// and are also driven from UIS.draw as a fallback.
// ===================================================================
// caller cards: HD portraits are rendered from the speaker's NPC sprite (Portrait.forNpc)
const COMMS_ID = {
  kade: { sub: 'Director · Helix BioDyne', tag: 'HELIX//EXEC', grade: 0x5a86b8, gradeA: 0.45 },
  rook: { sub: 'The Lantern · Runner', tag: 'LANTERN' },
  wen: { sub: 'Lantern Band 3.14', tag: 'RADIO' },
  okoro: { sub: 'Clinic · The Lantern', tag: 'LANTERN' }
};

const Comms = {
  queue: [], cur: null, active: false, _uf: -1, _df: -1,
  call(c) {
    if (!c || !c.lines || !c.lines.length) { c && c.onEnd && c.onEnd(); return; }
    this.queue.push(Object.assign({ name: 'UNKNOWN', voice: null, portrait: null }, c));
    this.active = true;
  },
  clear() { if (this.cur) try { Audio2.stopVoice(); } catch (e) { } this.queue.length = 0; this.cur = null; this.active = false; try { Audio2.comm?.(false); } catch (e) { } },
  _start(c) {
    this.cur = c; c.phase = 'ring'; c.t = 0; c.i = 0; c.typed = 0; c.slide = 0;
    try { Audio2.sting?.('call'); } catch (e) { }
    try { Audio2.comm?.(true); } catch (e) { }
    if (typeof Audio2 !== 'undefined' && !Audio2.sting) Audio2.ui?.('open');
  },
  _line(c) {
    const text = String(c.lines[c.i] || '');
    let dur = 0;
    try { const prof = (typeof VOICES !== 'undefined' && VOICES[c.voice]) || null; if (prof) dur = Audio2.speak(text, prof, null, c.emo || null) || 0; } catch (e) { dur = 0; }
    c.phase = 'talk'; c.t = 0; c.typed = 0;
    c.dur = dur > 0 ? dur : text.length / 22 + 0.4;
    c.cps = Math.max(18, text.length / Math.max(0.5, c.dur * 0.92));
    c.hold = c.dur + Math.max(1.4, text.length * 0.012);
  },
  _end() {
    const c = this.cur; this.cur = null;
    try { Audio2.comm?.(false); } catch (e) { }
    if (c && c.onEnd) { try { c.onEnd(); } catch (e) { console.error(e); } }
    this.active = this.queue.length > 0 || !!this.cur;
  },
  // consumes Tab while a call is up (so the game loop should check Comms.active before opening the map)
  update(dt) {
    const f = typeof UIS !== 'undefined' ? UIS.frameNo : -2;
    if (f === this._uf) return; this._uf = f;
    if (typeof Overlay !== 'undefined' && Overlay.blocking) return;
    if (!this.cur) {
      if (!this.queue.length) { this.active = false; return; }
      // a new call waits out an act title card so the two never stack in the middle of the screen
      if (typeof Overlay !== 'undefined' && Overlay.card && Game.state === 'play') { this.active = true; this._tab = false; return; }
      this._start(this.queue.shift());
    }
    const c = this.cur; c.t += dt; c.slide = Math.min(1, c.slide + dt * 5);
    this.active = true;
    const skip = Input.hit('Tab') || this._tab; this._tab = false; if (skip) delete Input.pressed.Tab;
    if (c.phase === 'ring') { if (c.t > 1.1 || skip) this._line(c); return; }
    if (c.phase === 'talk') {
      const L = String(c.lines[c.i]).length;
      c.typed = Math.min(L, c.typed + dt * c.cps);
      if (c.typed < L && Math.random() < 0.25) try { Audio2.ui('type'); } catch (e) { }
      if (skip && c.typed < L) { c.typed = L; return; }
      if (c.t > c.hold || skip) {
        if (skip) try { Audio2.stopVoice(); } catch (e) { }
        c.i++;
        if (c.i >= c.lines.length) { c.phase = 'close'; c.t = 0; } else this._line(c);
      }
      return;
    }
    if (c.phase === 'close') { c.slide = 1 - c.t * 4; if (c.t > 0.3) this._end(); }
  },
  draw() {
    const f = typeof UIS !== 'undefined' ? UIS.frameNo : -2;
    if (f === this._df) return; this._df = f;
    const c = this.cur; if (!c) return;
    const g = HD.g, u = HD.u, t = Game.t;
    const kade = c.portrait === 'kade', id = COMMS_ID[c.portrait] || null;
    const fc = kade ? 0x60d0ff : 0xffb040;
    const W = Math.min(HD.W * 0.46, 560 * u), H = 196 * u;
    const sl = c.phase === 'close' ? clamp(c.slide, 0, 1) : c.slide;
    const ease = 1 - Math.pow(1 - sl, 3);
    const top = Math.max(HD.H * 0.3, (UIS._leftY || 0) + 10 * u);   // dock under the objective and event feed
    const x = lerp(-W - 20 * u, 18 * u, ease), y = clamp(top, 120 * u, HD.H - H - 130 * u);
    HD.panel(x, y, W, H, fc, kade ? 0x03080e : 0x0a0703, 0.88);
    // header strip
    const blink = Math.floor(t * 3) % 2 === 0, hh = 24 * u;
    g.fillStyle = HD.css(fc, 0.14); g.fillRect(x + 1, y + 1, W - 2, hh);
    HD.rect(x + 1, y + hh, W - 2, 1, fc, 0.35);
    const chan = c.channel || (kade ? 'CHIP-LINK // HELIX SECURE' : 'RADIO // LANTERN BAND 3.14');
    const ring = c.phase === 'ring';
    HD.txt(ring ? 'INCOMING SIGNAL' : chan, x + 14 * u, y + hh / 2 + 1, 11 * u, ring ? 0xffffff : fc, ring && !blink ? 0.55 : 1, 'left', 700, 0, 0, 2.4 * u, false);
    // signal bars + link LED
    for (let i = 0; i < 4; i++) { const bh = (4 + i * 3) * u, on = ring ? (Math.floor(t * 6) % 5) > i : true; g.fillStyle = HD.css(fc, on ? 0.95 : 0.25); g.fillRect(x + W - 52 * u + i * 6 * u, y + hh / 2 + 7 * u - bh, 4 * u, bh); }
    HD.circle(x + W - 18 * u, y + hh / 2, 3.5 * u, blink ? (kade ? 0xff4050 : 0x60ff90) : fc, blink ? 1 : 0.3);
    // portrait ID card
    const pw = 112 * u, ph = H - hh - 46 * u, px = x + 14 * u, py = y + hh + 12 * u;
    const talking = c.phase === 'talk' && c.typed < String(c.lines[c.i] || '').length;
    if (ring) {
      HD.rr(px, py, pw, ph, 4 * u); g.fillStyle = HD.css(0x000000, 0.7); g.fill();
      g.lineWidth = 1; g.strokeStyle = HD.css(fc, 0.4); HD.rr(px + 0.5, py + 0.5, pw - 1, ph - 1, 4 * u); g.stroke();
      for (let k = 0; k < 3; k++) { const ph2 = ((t * 0.9 + k / 3) % 1); HD.circle(px + pw / 2, py + ph / 2 - 8 * u, 8 * u + ph2 * pw * 0.42, fc, (1 - ph2) * 0.6, 1.5 * u); }
      HD.circle(px + pw / 2, py + ph / 2 - 8 * u, 6 * u, fc, blink ? 1 : 0.5);
      HD.txt('NO VIDEO', px + pw / 2, py + ph - 16 * u, 10 * u, fc, 0.8, 'center', 700, 1, 0, 1.5 * u, false);
      HD.brackets(px - 2 * u, py - 2 * u, pw + 4 * u, ph + 4 * u, 10 * u, fc, 0.9, 1.5 * u);
    } else {
      const img = c.portrait ? Portrait.forNpc(c.portrait) : null;
      const lv = talking ? Math.abs(Math.sin(t * 13)) * 0.06 : 0;
      Portrait.card(img, px, py, pw, ph, { col: fc, tag: id ? id.tag : 'UNKNOWN', grade: id && id.grade, gradeA: id && id.gradeA, flash: lv, bob: talking ? Math.sin(t * 9) * 0.8 * u : 0 });
    }
    // speaker + text
    const tx = px + pw + 18 * u, tw = x + W - 18 * u - tx;
    HD.txt(String(c.name).toUpperCase(), tx, py + 9 * u, 17 * u, kade ? 0xffffff : 0xffe0a0, 1, 'left', 700, 0, tw - 40 * u, 0.6 * u, false);
    if (id) HD.txt(id.sub.toUpperCase(), tx, py + 26 * u, 10 * u, fc, 0.85, 'left', 600, 0, tw, 1.6 * u, false);
    if (c.lines.length > 1) HD.txt(`${Math.min(c.i + 1, c.lines.length)}/${c.lines.length}`, x + W - 18 * u, py + 9 * u, 12 * u, fc, 0.7, 'right', 600, 1, 0, 0, false);
    HD.rect(tx, py + 36 * u, tw, 1, fc, 0.3);
    if (!ring) {
      const line = String(c.lines[Math.min(c.i, c.lines.length - 1)] || '');
      let left = c.phase === 'close' ? line.length : Math.floor(c.typed);
      const fs = Math.max(13, 15 * u), lh = fs * 1.4;
      const ls = HD.wrap(line, tw, fs, 500).slice(0, 5);
      ls.forEach((l, k) => { const lb = left, s = l.slice(0, Math.max(0, lb)); left -= l.length + 1; const yy = py + 52 * u + k * lh; if (s) HD.txt(s, tx, yy, fs, 0xe8f4f8, 1, 'left', 500, 0, 0, 0, false); if (lb >= 0 && lb < l.length && Math.floor(t * 6) % 2) HD.rect(tx + HD.measure(s, fs, 500) + 2, yy - fs * 0.5, 2 * u, fs, fc, 0.9); });
    } else {
      // carrier wave while ringing
      g.strokeStyle = HD.css(fc, 0.8); g.lineWidth = 1.5 * u; g.beginPath();
      for (let i = 0; i <= 60; i++) { const xx = tx + tw * i / 60, v = Math.sin(i * 0.5 + t * 14) * Math.sin(i * 0.11 + t * 3); const yy = py + 70 * u + v * 14 * u; if (i) g.lineTo(xx, yy); else g.moveTo(xx, yy); }
      g.stroke();
      HD.txt('Signal source: ' + (kade ? 'your implant' : 'short-wave'), tx, py + 104 * u, 12 * u, fc, 0.7, 'left', 500, 0, 0, 0, false);
    }
    // footer: key hint + voice meter
    const fy = y + H - 18 * u;
    const kw = HD.key(x + 14 * u, fy, 'TAB', 0xe8f4f8, 10 * u);
    HD.txt(ring ? 'answer' : 'skip line', x + 20 * u + kw, fy, 12 * u, 0x9ab0b8, 1, 'left', 600, 0, 0, 0, false);
    if (this.queue.length) HD.txt(`+${this.queue.length} queued`, x + 100 * u + kw, fy, 11 * u, fc, 0.7, 'left', 600, 0, 0, 0, false);
    const mx = x + W - 18 * u - 14 * 6 * u;
    for (let i = 0; i < 14; i++) { const lv = talking ? 0.15 + Math.abs(Math.sin(t * 13 + i * 1.7)) * (0.5 + 0.5 * Math.sin(t * 7 + i)) : 0.06; const bh = Math.max(2, lv * 16 * u); g.fillStyle = HD.css(fc, 0.45 + lv * 0.5); g.fillRect(mx + i * 6 * u, fy - bh / 2, 3.5 * u, bh); }
  }
};

// While a call is up, Tab skips the call line instead of opening the map: hide Tab from the gameplay
// update (which runs before UI draws) and hand it to Comms. Harmless if the loop also checks Comms.active.
if (typeof Game !== 'undefined' && typeof Game.update === 'function' && !Game._commsTabWrap) {
  const _gu = Game.update;
  Game._commsTabWrap = true;
  Game.update = function (dt) {
    if (Comms.active && Input.pressed.Tab) { delete Input.pressed.Tab; Comms._tab = true; }
    return _gu.call(this, dt);
  };
}
