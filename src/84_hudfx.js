// ===================================================================
// HUD juice: hit markers, damage arcs, low-HP pulse, kill feed, combo + multikill banners,
// XP pops and level-up banner, low-ammo warning, key-cap interaction prompt, menu sweep (all drawn on the HD layer).
// ===================================================================
const HUDFX = {
  hm: { t: 9, crit: false, kill: false, head: false },
  feed: [], combo: 0, comboT: 0, comboKills: [], banner: null, xpPops: [], lastXp: -1, lastLvl: -1,
  lvlT: 9, questT: 9, questId: null, gotMulti: false, wipeT: 9, hurtT: 0, hurtAmt: 0
};
const MULTI_NAMES = ['', '', 'DOUBLE KILL', 'TRIPLE KILL', 'QUAD KILL', 'MASSACRE', 'MASSACRE', 'ROT STORM'];
Bus.on('hit', (e, dmg, crit) => { if (Game.hitMarker) return; const h = HUDFX.hm; h.t = 0; h.crit = !!crit; h.kill = false; h.head = false; });
Bus.on('kill', e => {
  const h = HUDFX.hm; if (!Game.hitMarker) { h.t = 0; h.kill = true; }
  const nm = e ? String(e.name || (typeof ENEMIES !== 'undefined' && ENEMIES[e.type] && ENEMIES[e.type].name) || e.type || 'TARGET').toUpperCase().slice(0, 18) : 'TARGET';
  HUDFX.feed.unshift({ text: nm, xp: e && e.xp ? e.xp : 0, t: 0, head: false, boss: !!(e && e.boss) });
  if (HUDFX.feed.length > 5) HUDFX.feed.length = 5;
  HUDFX.combo = HUDFX.comboT > 0 ? HUDFX.combo + 1 : 1; HUDFX.comboT = 3;
  // derive multikills locally unless the game loop emits 'multikill'
  if (!HUDFX.gotMulti) {
    const now = Game.t, ks = HUDFX.comboKills; ks.push(now); while (ks.length && now - ks[0] > 0.9) ks.shift();
    if (ks.length >= 2) HUDFX.showMulti(ks.length);
  }
});
Bus.on('multikill', n => { HUDFX.gotMulti = true; HUDFX.showMulti(n); });
Bus.on('headshot', () => { HUDFX.hm.head = true; HUDFX.hm.t = Math.min(HUDFX.hm.t, 0.01); if (HUDFX.feed[0] && HUDFX.feed[0].t < 0.3) HUDFX.feed[0].head = true; HUDFX.headT = 0; });
Bus.on('quest', id => { HUDFX.questT = 0; HUDFX.questId = id; });
Bus.on('hurt', d => { HUDFX.hurtT = 0; HUDFX.hurtAmt = Math.min(1, (d || 0) / 30); });
Bus.on('state', (s, prev) => {
  const quiet = ['play', 'dialogue', 'intro_card', 'dead'];
  if (prev && s !== prev && !(quiet.includes(s) && quiet.includes(prev)) && !(s === 'play' && prev === 'title')) HUDFX.wipeT = 0;
});
HUDFX.showMulti = function (n) {
  n = Math.max(2, n | 0);
  this.banner = { text: MULTI_NAMES[Math.min(n, MULTI_NAMES.length - 1)], sub: `${n} KILLS`, t: 0, col: n >= 4 ? 0xff4060 : 0xffc040 };
  try { FX.flash = Math.max(FX.flash, 0.12); FX.flashCol = [1, 0.7, 0.3]; } catch (e) { }
};


// HUD layout in px (HD layer); recomputed each frame from HD.W/H/u
const HUDL = {
  calc() {
    const u = HD.u, W = HD.W, H = HD.H, m = Math.round(20 * u);
    this.m = m; this.u = u;
    this.vw = Math.round(300 * u); this.vh = Math.round(92 * u);
    this.vx = m; this.vy = H - m - this.vh;                 // vitals (bottom left)
    this.wx = W - m - this.vw; this.wy = this.vy;           // weapon (bottom right)
    this.mm = Math.round(Math.min(186 * u, H * 0.27)); this.mx = W - m - this.mm; this.my = m + Math.round(18 * u);   // minimap
    this.cw = Math.round(Math.min(560 * u, W * 0.36)); this.cx = (W - this.cw) / 2; this.cy = H - m - Math.round(30 * u);  // compass
    return this;
  }
};
Object.assign(UIS, {
  frameNo: 0,
  // central crosshair cluster (play state only)
  crosshair(dt) {
    const p = Game.player, g = HD.g, u = HD.u;
    const cx = Math.round(HD.W / 2), cy = Math.round(HD.H / 2);
    const it = Game.interactTarget;
    // w2 sets Game.hitMarker = { t: Game.t at the hit (absolute), crit, kill, head, armor, weak }; else local Bus-driven marker
    const GM = Game.hitMarker, Hm = GM || HUDFX.hm;
    let age;
    if (GM) age = typeof GM.t === 'number' && GM.t > 1e-6 && GM.t <= Game.t + 1e-3 ? Game.t - GM.t : 9;
    else { HUDFX.hm.t += dt; age = HUDFX.hm.t; }
    // crosshair: centre dot + four ticks that open with recoil
    const rec = (typeof Weap !== 'undefined' && Weap.recoil > 0) ? Math.min(1, Weap.recoil * 3) : 0;
    const chc = it ? 0x60ff90 : 0xe0f6ff;
    const gap = (5 + rec * 7) * u, L = 7 * u, lw = Math.max(1.5, 1.6 * u);
    g.fillStyle = HD.css(0x000000, 0.45);
    g.fillRect(cx - gap - L - 1, cy - lw / 2 - 1, L + 2, lw + 2); g.fillRect(cx + gap - 1, cy - lw / 2 - 1, L + 2, lw + 2);
    g.fillRect(cx - lw / 2 - 1, cy + gap - 1, lw + 2, L + 2); if (!it) g.fillRect(cx - lw / 2 - 1, cy - gap - L - 1, lw + 2, L + 2);
    g.fillStyle = HD.css(chc, 0.92);
    g.fillRect(cx - gap - L, cy - lw / 2, L, lw); g.fillRect(cx + gap, cy - lw / 2, L, lw); g.fillRect(cx - lw / 2, cy + gap, lw, L);
    if (!it) g.fillRect(cx - lw / 2, cy - gap - L, lw, L);
    HD.circle(cx, cy, Math.max(1.2, 1.4 * u), chc, 1);
    if (it) HD.circle(cx, cy, 11 * u, 0x60ff90, 0.6, 1.2);
    // hit marker X
    if (age < 0.28) {
      const kill = Hm.kill, col = kill ? 0xff3040 : Hm.crit || Hm.head ? 0xffc040 : Hm.armor ? 0x8090a0 : Hm.weak ? 0x80ff90 : 0xffffff;
      const k = 1 - age / 0.28, r0 = (kill ? 9 : 7) * u + (1 - k) * 4 * u, r1 = r0 + (kill ? 10 : 7) * u;
      g.strokeStyle = HD.css(col, 0.4 + 0.6 * k); g.lineWidth = (kill ? 2.6 : 1.8) * u; g.lineCap = 'round'; g.beginPath();
      for (let q = 0; q < 4; q++) { const a = Math.PI / 4 + q * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); g.moveTo(cx + c * r0, cy + s * r0); g.lineTo(cx + c * r1, cy + s * r1); }
      g.stroke(); g.lineCap = 'butt';
      if (Hm.armor && !kill && age < 0.2) HD.txt('ARMORED', cx + 22 * u, cy + 18 * u, 11 * u, 0x8090a0, 1, 'left', 700, 0, 0, 1.5 * u);
      else if (Hm.weak && !kill && age < 0.2) HD.txt('WEAK POINT', cx + 22 * u, cy + 18 * u, 11 * u, 0x80ff90, 1, 'left', 700, 0, 0, 1.5 * u);
    }
    if (HUDFX.headT !== undefined && HUDFX.headT < 0.9) { HUDFX.headT += dt; const k = 1 - HUDFX.headT / 0.9; HD.txt('HEADSHOT', cx, cy - 42 * u - (1 - k) * 8 * u, 15 * u, HUDFX.headT % 0.2 < 0.1 ? 0xffc040 : 0xffffff, Math.min(1, k * 2), 'center', 800, 2, 0, 4 * u); }
    // reload ring / ammo warnings
    const w = Weap.cur();
    if (Weap.reload > 0) {
      const W = WEAPONS[w.id], fr = 1 - clamp(Weap.reload / (W.reload || 1), 0, 1);
      g.lineWidth = 2.5 * u; g.strokeStyle = HD.css(0xffc040, 0.18); g.beginPath(); g.arc(cx, cy, 20 * u, 0, TAU); g.stroke();
      g.strokeStyle = HD.css(0xffc040, 0.95); g.beginPath(); g.arc(cx, cy, 20 * u, -Math.PI / 2, -Math.PI / 2 + fr * TAU); g.stroke();
      HD.txt('RELOADING', cx, cy + 38 * u, 11 * u, 0xffc040, 1, 'center', 700, 0, 0, 2.5 * u);
    } else if (w && !WEAPONS[w.id].melee) {
      const W = WEAPONS[w.id], res = p.ammo[W.ammo] || 0, low = w.mag <= Math.max(1, Math.ceil((W.mag || 1) * 0.25));
      if (w.mag === 0 && res <= 0) HD.txt('NO AMMO', cx, cy + 34 * u, 13 * u, Math.floor(Game.t * 4) % 2 ? C.red : 0x802020, 1, 'center', 800, 0, 0, 3 * u);
      else if (low) {
        const bl = Math.floor(Game.t * 3) % 2, col = bl ? C.red : C.amber, fs = 12 * u;
        const t1 = 'LOW AMMO', w1 = HD.measure(t1, fs, 800, 0, 2.5 * u), kwid = fs * 2, w2 = HD.measure('reload', fs, 600);
        let x0 = cx - (w1 + kwid + w2 + 16 * u) / 2; const yy = cy + 34 * u;
        HD.txt(t1, x0, yy, fs, col, 1, 'left', 800, 0, 0, 2.5 * u); x0 += w1 + 8 * u;
        x0 += HD.key(x0, yy, 'R', col, fs * 0.85) + 6 * u; HD.txt('reload', x0, yy, fs, C.dim, 1, 'left', 600);
      }
    }
    if (!Input.locked && !Game.noLockHint && !(Input.free && performance.now() - (Input.freeAt || 0) > 6000)) { const fs = 14 * u, hint = Input.free ? 'Free-look: move the mouse or hold it at an edge. Click to capture' : 'Click to capture the mouse', tw = HD.measure(hint, fs, 600); HD.rr(cx - tw / 2 - 12 * u, cy - 84 * u - 13 * u, tw + 24 * u, 26 * u, 4 * u); g.fillStyle = HD.css(0, 0.6); g.fill(); HD.txt(hint, cx, cy - 84 * u, fs, C.amber, 1, 'center', 600, 0, 0, 0, false); }
    // interaction prompt: key cap + label in a pill
    if (it) {
      const lab = String(it.label || ''), fs = 14 * u, pulse = 0.75 + 0.25 * Math.sin(Game.t * 6);
      const tw = HD.measure(lab, fs, 600), kw = fs * 1.9, pw = kw + tw + 30 * u, ph = 30 * u, px = cx - pw / 2, py = cy + 44 * u;
      HD.panel(px, py, pw, ph, 0x60ff90, 0x020a06, 0.72, { r: 4 * u, ca: pulse, sheen: false });
      HD.key(px + 9 * u, py + ph / 2, 'E', mulCol(C.green, 0.85 + 0.15 * pulse), fs * 0.9);
      HD.txt(lab, px + 9 * u + kw + 8 * u, py + ph / 2 + 1, fs, 0xd8ffe8, 1, 'left', 600, 0, 0, 0, false);
    }
    // damage direction arc
    if (p.hurtT2 > 0) {
      p.hurtT2 -= dt;
      const rel = angDiff(p.a, p.hurtFrom), k = clamp(p.hurtT2, 0, 1), R0 = Math.min(HD.H * 0.2, 130 * u), ang = rel - Math.PI / 2;
      g.lineCap = 'round';
      g.lineWidth = 7 * u; g.strokeStyle = HD.css(0xff2a2a, 0.55 * k); g.beginPath(); g.arc(cx, cy, R0, ang - 0.32, ang + 0.32); g.stroke();
      g.lineWidth = 2 * u; g.strokeStyle = HD.css(0xff8080, 0.9 * k); g.beginPath(); g.arc(cx, cy, R0 + 7 * u, ang - 0.2, ang + 0.2); g.stroke();
      g.lineCap = 'butt';
      HD.tri(cx + Math.cos(ang) * (R0 + 16 * u), cy + Math.sin(ang) * (R0 + 16 * u), 6 * u, ang, 0xff4040, k);
    }
    // combo counter
    if (HUDFX.comboT > 0) {
      HUDFX.comboT -= dt;
      if (HUDFX.combo >= 2) {
        // heads the kill feed (right, under the minimap): keeps the crosshair area clear for target ID
        const s1 = 'x' + HUDFX.combo, cwid = HD.measure(s1, 20 * u, 800, 1) + 6 * u + HD.measure('COMBO', 10 * u, 700, 0, 2 * u);
        const x0 = HD.W - HUDL.m - Math.max(74 * u, cwid + 12 * u), y0 = HUDL.my + HUDL.mm + 16 * u, col = HUDFX.combo >= 5 ? 0xff4060 : C.amber;
        HD.txt(s1, x0, y0, 20 * u, col, 1, 'left', 800, 1);
        HD.txt('COMBO', x0 + HD.measure(s1, 20 * u, 800, 1) + 6 * u, y0 + 1, 10 * u, C.dim, 1, 'left', 700, 0, 0, 2 * u);
        HD.bar(x0, y0 + 14 * u, 74 * u, 3 * u, HUDFX.comboT / 3, col, 0x302010);
      }
    } else HUDFX.combo = 0;
  },
  // screen-edge juice + feeds; drawn every HUD frame
  hudJuice(dt) {
    const p = Game.player, play = Game.state === 'play', g = HD.g, u = HD.u, W = HD.W, H = HD.H, L = HUDL;
    const hf = p.hp / P.maxHp();
    const edge = (col, a) => { const rg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.34, W / 2, H / 2, Math.hypot(W, H) * 0.56); rg.addColorStop(0, HD.css(col, 0)); rg.addColorStop(1, HD.css(col, a)); g.fillStyle = rg; g.fillRect(0, 0, W, H); };
    // low-HP pulse on the screen edges
    if (hf < 0.3 && !p.dead) {
      const pulse = 0.5 + 0.5 * Math.sin(Game.t * (5 + (0.3 - hf) * 20));
      edge(0x900000, (0.25 + 0.3 * pulse) * (1.2 - hf * 2));
      try { FX.vignette = Math.max(FX.vignette, 0.35 + pulse * 0.25); } catch (e) { }
      if (play && Math.floor(Game.t * 2) % 2) HD.txt('! CRITICAL', L.vx, L.vy - 34 * u, 13 * u, C.red, 1, 'left', 800, 0, 0, 3 * u);
    }
    // hurt flash on edges
    if (HUDFX.hurtT < 0.35) { HUDFX.hurtT += dt; edge(0xa00000, (1 - HUDFX.hurtT / 0.35) * (0.25 + HUDFX.hurtAmt * 0.45)); }
    // kill feed (right side, under the minimap)
    let fy = L.my + L.mm + 52 * u;
    const fs = 12.5 * u;
    for (let i = 0; i < HUDFX.feed.length; i++) {
      const f = HUDFX.feed[i]; f.t += dt; if (f.t > 4.5) { HUDFX.feed.length = i; break; }
      const k = f.t > 3.5 ? 1 - (f.t - 3.5) : 1;
      const slide = Math.max(0, (0.15 - f.t) * 600 * u);
      const xp = f.xp ? `+${f.xp} XP` : '';
      const nw = HD.measure(f.text, fs, 700), xw = xp ? HD.measure(xp, fs * 0.9, 700, 1) + 10 * u : 0, hw = f.head ? 22 * u : 0;
      const bw = nw + xw + hw + 34 * u, bx = W - L.m - bw + slide, bh = 22 * u;
      HD.rr(bx, fy - bh / 2, bw, bh, 3 * u); g.fillStyle = HD.css(0x000000, 0.5 * k); g.fill();
      HD.rect(bx, fy - bh / 2 + 3 * u, 2 * u, bh - 6 * u, f.boss ? C.pink : C.red, k);
      // skull-ish kill glyph: crossed strokes
      g.strokeStyle = HD.css(C.red, k); g.lineWidth = 1.8 * u; g.beginPath(); const ix = bx + 14 * u; g.moveTo(ix - 4 * u, fy - 4 * u); g.lineTo(ix + 4 * u, fy + 4 * u); g.moveTo(ix + 4 * u, fy - 4 * u); g.lineTo(ix - 4 * u, fy + 4 * u); g.stroke();
      let tx = bx + 26 * u;
      if (f.head) { HD.circle(tx + 7 * u, fy, 5 * u, C.amber, k, 1.4 * u); HD.circle(tx + 7 * u, fy, 1.4 * u, C.amber, k); tx += hw; }
      HD.txt(f.text, tx, fy + 1, fs, f.boss ? C.pink : i === 0 ? 0xffffff : 0xb0c0c8, k, 'left', 700, 0, 0, 0, false);
      if (xp) HD.txt(xp, tx + nw + 10 * u, fy + 1, fs * 0.9, 0xc090ff, k, 'left', 700, 1, 0, 0, false);
      fy += bh + 4 * u;
    }
    // multikill banner
    const b = HUDFX.banner;
    if (b) {
      b.t += dt; if (b.t > 1.8) HUDFX.banner = null;
      else {
        const y = H * 0.27, a = b.t < 0.1 ? b.t / 0.1 : b.t > 1.4 ? (1.8 - b.t) / 0.4 : 1;
        const wob = b.t < 0.25 ? (Math.random() - 0.5) * 6 * u : 0, sz = 30 * u, sp = 8 * u;
        const tw = HD.measure(b.text, sz, 800, 2, sp);
        const bg = g.createLinearGradient(W / 2 - tw, 0, W / 2 + tw, 0); bg.addColorStop(0, HD.css(0, 0)); bg.addColorStop(0.5, HD.css(0, 0.55 * a)); bg.addColorStop(1, HD.css(0, 0));
        g.fillStyle = bg; g.fillRect(W / 2 - tw, y - sz * 0.8, tw * 2, sz * 2.1);
        HD.brackets(W / 2 - tw / 2 - 18 * u, y - sz * 0.75, tw + 36 * u, sz * 1.5, 10 * u, b.col, a, 1.6 * u);
        g.shadowColor = HD.css(b.col, 0.6 * a); g.shadowBlur = 14 * u;
        HD.txt(b.text, W / 2 + wob + sp / 2, y, sz, b.col, a, 'center', 800, 2, 0, sp, false);
        g.shadowBlur = 0;
        HD.txt(b.sub, W / 2, y + sz * 1.05, 12 * u, 0xe8f4f8, a * 0.85, 'center', 700, 0, 0, 3 * u);
      }
    }
    // XP pops + level-up banner
    if (HUDFX.lastLvl < 0 || p.level < HUDFX.lastLvl) { HUDFX.lastXp = p.xp; HUDFX.lastLvl = p.level; }
    if (p.level > HUDFX.lastLvl) { HUDFX.lvlT = 0; HUDFX.lastLvl = p.level; HUDFX.lastXp = p.xp; try { FX.flash = Math.max(FX.flash, 0.25); FX.flashCol = [1, 0.85, 0.35]; } catch (e) { } }
    else if (p.xp > HUDFX.lastXp) { HUDFX.xpPops.push({ n: p.xp - HUDFX.lastXp, t: 0 }); if (HUDFX.xpPops.length > 4) HUDFX.xpPops.shift(); HUDFX.lastXp = p.xp; }
    else if (p.xp < HUDFX.lastXp) HUDFX.lastXp = p.xp;
    for (let i = HUDFX.xpPops.length - 1; i >= 0; i--) { const x = HUDFX.xpPops[i]; x.t += dt; if (x.t > 1.4) { HUDFX.xpPops.splice(i, 1); continue; } HD.txt(`+${x.n} XP`, L.vx + L.vw + 14 * u, L.vy + 10 * u - x.t * 30 * u - i * 16 * u, 13 * u, 0xc090ff, clamp(1.2 - x.t * 0.8, 0, 1), 'left', 700, 1); }
    if (HUDFX.lvlT < 2.6 && play) {
      HUDFX.lvlT += dt; const t = HUDFX.lvlT;
      const a = t < 0.3 ? t / 0.3 : t > 2 ? (2.6 - t) / 0.6 : 1, y = 2;
      HD.halo(W / 2, (y + 3.2) * HD.ch, 380 * u, 95 * u, 0.62 * a);
      BigText.center(y, 'LEVEL UP', { reveal: a, seed: 3, scale: 0.7, shadow: mulCol(0x402000, a), col: j => mulCol([0xfff0a0, 0xffd060, 0xffc040, 0xffa030, 0xff8020][j], a) });
      HD.txt(`LEVEL ${p.level}`, W / 2 - 8 * u, (y + 5.2) * HD.ch, 14 * u, 0xffe0a0, a, 'right', 800, 0, 0, 2 * u);
      const kx = W / 2 + 8 * u; const kw = HD.key(kx, (y + 5.2) * HD.ch, 'K', 0xffe0a0, 11 * u, a); HD.txt('spend points', kx + kw + 6 * u, (y + 5.2) * HD.ch, 13 * u, 0xffe0a0, a * 0.85, 'left', 600);
    }
  },
  // objective tracker (top-left); returns the px y below it
  objective() {
    const u = HD.u, L = HUDL, g = HD.g;
    if (!Game.quests || typeof QUESTS === 'undefined') return L.m;
    const q = Object.entries(Game.quests).filter(([id, q]) => !q.done && QUESTS[id]).sort((a, b) => b[1].order - a[1].order)[0];
    if (!q) return L.m;
    const Q = QUESTS[q[0]], stage = Q.stages && Q.stages[q[1].stage];
    if (stage === undefined) return L.m;
    if (HUDFX.questT < 3) HUDFX.questT += 0.016;
    const fresh = HUDFX.questT < 2.5 && HUDFX.questId === q[0];
    const k = fresh ? 0.6 + 0.4 * Math.sin(HUDFX.questT * 12) : 1;
    const fs = 14 * u, w = Math.min(380 * u, HD.W * 0.32), lines = HD.wrap(String(stage), w - 26 * u, fs, 500).slice(0, 3);
    const x = L.m, y = L.m, h = 30 * u + lines.length * fs * 1.35 + 8 * u;
    const gr = g.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, HD.css(0x000000, 0.62)); gr.addColorStop(1, HD.css(0x000000, 0));
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    HD.rect(x, y, 2.5 * u, h, fresh ? 0xffffff : C.amber, 1);
    HD.txt('OBJECTIVE', x + 14 * u, y + 13 * u, 10 * u, 0xb09050, 1, 'left', 700, 0, 0, 2.5 * u, false);
    HD.txt(Q.title.toUpperCase(), x + 14 * u + HD.measure('OBJECTIVE', 10 * u, 700, 0, 2.5 * u) + 10 * u, y + 13 * u, 12.5 * u, mulCol(C.amber, k), 1, 'left', 700, 0, w - 120 * u, 1 * u, false);
    lines.forEach((l, i) => HD.txt(l, x + 14 * u, y + 32 * u + i * fs * 1.35, fs, fresh ? 0xffffff : 0xc8d8e0, 1, 'left', 500));
    return y + h + 6 * u;
  },
  // quick HD sweep over the whole screen for menu transitions
  wipe(dt) {
    if (HUDFX.wipeT >= 0.32) return;
    HUDFX.wipeT += dt;
    const g = HD.g, W = HD.W, H = HD.H, u = HD.u, prog = clamp(HUDFX.wipeT / 0.3, 0, 1);
    const fx = prog * (W + 260 * u) - 130 * u, sk = 90 * u;
    g.fillStyle = HD.css(0x02060a, 0.9 * (1 - prog * 0.3));
    g.beginPath(); g.moveTo(fx + sk, 0); g.lineTo(W, 0); g.lineTo(W, H); g.lineTo(fx - sk, H); g.closePath(); g.fill();
    const gr = g.createLinearGradient(fx - 160 * u, 0, fx, 0); gr.addColorStop(0, HD.css(0x40e0ff, 0)); gr.addColorStop(1, HD.css(0x40e0ff, 0.28));
    g.fillStyle = gr; g.beginPath(); g.moveTo(fx - 160 * u + sk, 0); g.lineTo(fx + sk, 0); g.lineTo(fx - sk, H); g.lineTo(fx - 160 * u - sk, H); g.closePath(); g.fill();
    g.strokeStyle = HD.css(0x9ff4ff, 0.9); g.lineWidth = 2 * u; g.beginPath(); g.moveTo(fx + sk, 0); g.lineTo(fx - sk, H); g.stroke();
  }
});
