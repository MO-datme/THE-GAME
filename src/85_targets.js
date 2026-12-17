// ===================================================================
// TargetID: the "machine vision" target identification layer (HD overlay).
// Every visible enemy / NPC / ally / boss in line of sight gets HD corner brackets sized to its
// sprite's screen box, colour coded by allegiance. Far targets stay subtle (thin brackets, a range
// tick); near hostiles get a compact tag and health strip; the crosshair target gets the full read-out
// (leader line, name, faction, HP, range, threat, status tags) plus a lock-on reticle. New contacts
// get a short scan sweep. Alerted hostiles outside the view show as chevrons at the screen edge.
// ===================================================================
const TID_COL = { hostile: 0xff3448, unaware: 0xffa030, neutral: 0xffe070, ally: 0x50ff88, contact: 0x40e8ff, civ: 0x7fe0c8, boss: 0xff3cd0 };
const THREAT = ['', 'LOW', 'GUARDED', 'HIGH', 'SEVERE', 'EXTREME'];
const TargetID = {
  MAX: 10, MAX_LABELS: 5, MAX_OFF: 6,
  trk: new Map(), time: 0, lock: null, lockT: 0, _qt: '', _qtT: -9, _v0: null, _v1: null, _vis: [], _off: [], _placed: [],
  classify(e) {
    if (e.kind === 'npc') {
      const named = !!NPC_FACTION[e.npc] && NPC_FACTION[e.npc] !== 'civ';
      return { k: named ? 'contact' : 'civ', tag: named ? 'CONTACT' : 'CIVILIAN', fac: named ? NPC_FACTION[e.npc] : 'civ' };
    }
    if (e.ally) return { k: 'ally', tag: 'ALLY', fac: 'ally' };
    if (e.boss) return { k: 'boss', tag: 'HOSTILE', fac: e.faction };
    if (e.hostile) return { k: e.state === 'idle' ? 'unaware' : 'hostile', tag: 'HOSTILE', fac: e.faction };
    return { k: 'neutral', tag: 'NEUTRAL', fac: e.faction };
  },
  threat(e) { if (e.boss) return 5; const x = (e.T && e.T.xp) || 0; return x < 12 ? 1 : x < 20 ? 2 : x < 35 ? 3 : x < 60 ? 4 : 5; },
  questText() {
    if (this.time - this._qtT < 0.5) return this._qt;
    this._qtT = this.time; let s = '';
    try { if (Game.quests && typeof QUESTS !== 'undefined') for (const id in Game.quests) { const q = Game.quests[id], Q = QUESTS[id]; if (!q.done && Q) s += ' ' + Q.title + ' ' + (Q.stages && Q.stages[q.stage] || ''); } } catch (e) { }
    return this._qt = s.toLowerCase();
  },
  isQuest(n) {
    const qt = this.questText(); if (!qt) return false;
    for (const w of String(n.name || '').toLowerCase().split(/[\s.]+/)) if (w.length > 2 && !['the', 'mama', 'old', 'sgt', 'dr', 'market', 'local'].includes(w) && qt.includes(w)) return true;
    return false;
  },
  tags(e, c) {
    const out = [c.tag];
    if (e.kind === 'npc') { if (this.isQuest(e)) out.push('QUEST'); if (e.D && e.D.shop) out.push('VENDOR'); return out; }
    const T = e.T || {};
    if (e.boss) out.push('BOSS');
    if (c.k === 'unaware') out.push('UNAWARE');
    if ((T.res && T.res.phys >= 0.2) || T.robot) out.push('ARMORED');
    if (e.maxHp && e.hp / e.maxHp < 0.3) out.push('WEAK');
    if (T.res && T.res.energy < 0) out.push('EMP-VULN');
    if (e.stun > 0) out.push('STUNNED');
    if (e.dot > 0) out.push('TOXIC');
    if (T.cloak) out.push('CLOAKED');
    return out;
  },
  draw(dt) {
    const p = Game.player; if (!p || !Game.level) return;
    this.time += dt; const T = this.time;
    const g = HD.g, u = HD.u, W = HD.W, H = HD.H, cx = W / 2, cy = H / 2, cam = R.camera;
    const v0 = this._v0 || (this._v0 = new THREE.Vector3()), v1 = this._v1 || (this._v1 = new THREE.Vector3());
    const vis = this._vis, off = this._off; vis.length = 0; off.length = 0;
    let lock = null, lockD = 1e9;
    const scan = (e) => {
      if (e.dead || e.remove || e.dormant || !e.mesh) return;
      const d = dist2(e.x, e.y, p.x, p.y); if (d > 36 || d < 0.35) return;
      let tr = this.trk.get(e);
      if (!tr) { tr = { t0: -1, last: -9, los: false, losT: -9, c: null }; this.trk.set(e, tr); }
      if (T - tr.losT > 0.12) { tr.losT = T + Math.random() * 0.05; tr.los = !!Game.level.los(p.x, p.y, p.z + 0.6, e.x, e.y, (e.z || 0) + (e.zOff || 0) + (e.h || 0.8) * 0.6); }
      const m = e.mesh, gp = m.geometry.parameters || { width: 0.6, height: 0.8 };
      const hh = (gp.height || 0.8) * m.scale.y, ww = (gp.width || 0.6) * m.scale.x;
      v0.copy(m.position).project(cam); v1.set(m.position.x, m.position.y + hh, m.position.z).project(cam);
      const front = v0.z < 1 && v0.z > -1;
      const sx = (v0.x * 0.5 + 0.5) * W, y1 = (-v0.y * 0.5 + 0.5) * H, y0 = (-v1.y * 0.5 + 0.5) * H;
      const bh = Math.max(6, y1 - y0), bw = Math.max(6, bh * ww / hh * 0.66);
      const on = front && sx > -bw && sx < W + bw && y1 > 0 && y0 < H && m.visible !== false;
      tr.c = this.classify(e);
      if (!on || !tr.los) {
        if (!on && (tr.c.k === 'hostile' || tr.c.k === 'boss') && d < 30) off.push(e, d);
        return;
      }
      if (T - tr.last > 1.2) tr.t0 = T;
      tr.last = T; tr.d = d; tr.x0 = sx - bw / 2; tr.x1 = sx + bw / 2; tr.y0 = y0; tr.y1 = y1;
      vis.push(e);
      const pad = 8 * u;
      if (cx > tr.x0 - pad && cx < tr.x1 + pad && cy > y0 - pad && cy < y1 + pad && d < lockD) { lock = e; lockD = d; }
    };
    for (const e of Game.enemies) scan(e);
    for (const n of Game.npcs) scan(n);
    // forget stale contacts (and dead entities)
    if ((UIS.frameNo & 31) === 0) for (const [e, tr] of this.trk) if (e.dead || e.remove || T - tr.last > 4) this.trk.delete(e);
    if (lock !== this.lock) { this.lock = lock; this.lockT = 0; if (lock && typeof Audio2 !== 'undefined' && lock.kind !== 'npc') try { Audio2.ui('move'); } catch (e) { } }
    else this.lockT += dt;
    // priority: hostiles and bosses first, then allies, named contacts, civilians; nearest first within a class.
    // Crowds are capped so the view never turns into a wall of labels.
    const pri = e => { const tr = this.trk.get(e), k = tr.c.k; return tr.d + (k === 'boss' ? -50 : k === 'hostile' ? 0 : k === 'unaware' ? 3 : k === 'ally' ? 6 : k === 'contact' ? 8 : 14); };
    vis.sort((a, b) => pri(a) - pri(b));
    this._placed.length = 0; this._labels = 0;
    if (lock) { const r = this.cardRect(lock, this.trk.get(lock)); this._placed.push(r.lx - 4 * u, r.ly - 4 * u, r.cw + 8 * u, r.chh + 8 * u); }
    let n = 0;
    for (const e of vis) if (e !== lock && n++ < this.MAX) this.drawOne(e, this.trk.get(e), false);
    if (lock) this.drawOne(lock, this.trk.get(lock), true);
    // off-screen threat chevrons (nearest few; ones that would overlap merge into the nearer arrow)
    const offs = []; for (let i = 0; i < off.length; i += 2) offs.push([off[i], off[i + 1]]);
    offs.sort((a, b) => a[1] - b[1]);
    const used = [];
    for (const [e, d] of offs) {
      if (used.length >= this.MAX_OFF) break;
      const ra = angDiff(p.a, Math.atan2(e.y - p.y, e.x - p.x));
      if (used.some(o => Math.abs(angDiff(o, ra)) < 0.16)) continue;
      used.push(ra);
      const rel = ra, ang = rel - Math.PI / 2;
      const ex = cx + Math.cos(ang) * W * 0.44, ey = cy + Math.sin(ang) * H * (Math.sin(ang) > 0 ? 0.3 : 0.4);
      const a = clamp(1.25 - d / 30, 0.25, 0.9), col = e.boss ? TID_COL.boss : TID_COL.hostile, s = 9 * u;
      g.strokeStyle = HD.css(col, a); g.lineWidth = 2.2 * u; g.lineCap = 'round'; g.lineJoin = 'round';
      const c = Math.cos(ang), sn = Math.sin(ang);
      for (let k = 0; k < 2; k++) { const o = k * 6 * u; g.beginPath(); g.moveTo(ex - c * (s + o) - sn * s, ey - sn * (s + o) + c * s); g.lineTo(ex - c * o, ey - sn * o); g.lineTo(ex - c * (s + o) + sn * s, ey - sn * (s + o) - c * s); g.globalAlpha = k ? 0.5 : 1; g.stroke(); }
      g.globalAlpha = 1; g.lineCap = 'butt';
      HD.txt(Math.round(d) + 'm', ex - c * 26 * u, ey - sn * 26 * u, 10 * u, col, a, 'center', 700, 1);
    }
  },
  // where the crosshair target's read-out card goes (kept clear of the minimap and bottom HUD)
  cardRect(e, tr, x0 = tr.x0, x1 = tr.x1, y0 = tr.y0) {
    const u = HD.u, npc = e.kind === 'npc', hpF = e.maxHp ? 1 : null, nm = String(e.name || '').toUpperCase();
    const cw = Math.max(268 * u, HD.measure(nm, 14 * u, 700, 0, 0.6 * u) + 76 * u), chh = (hpF !== null && !npc ? 78 : 60) * u;
    const L = HUDL.calc(), right = L.mx - 12 * u;
    const flip = x1 + 30 * u + cw > right && x0 - 30 * u - cw > 12 * u;
    const lx = flip ? x0 - 30 * u - cw : Math.min(x1 + 30 * u, HD.W - 12 * u - cw);
    const ly = clamp(y0 - 26 * u, 10 * u, L.vy - chh - 60 * u);
    return { cw, chh, flip, lx, ly };
  },
  drawOne(e, tr, isLock) {
    const g = HD.g, u = HD.u, T = this.time, c = tr.c, d = tr.d;
    const col = TID_COL[c.k] || 0xffffff;
    const npc = e.kind === 'npc', threat = !npc && c.k !== 'ally' && c.k !== 'neutral';
    const near = d < (threat ? 13 : 6);
    const age = T - tr.t0, sc = clamp(age / 0.35, 0, 1), ease = 1 - Math.pow(1 - sc, 3);
    // subtle at distance, crisp when close or locked
    const a = isLock ? 1 : near ? (threat ? 0.85 : 0.6) : clamp(0.75 - d / 60, 0.28, 0.55);
    let x0 = tr.x0, x1 = tr.x1, y0 = tr.y0, y1 = tr.y1;
    const grow = (1 - ease) * 18 * u; x0 -= grow; x1 += grow; y0 -= grow; y1 += grow;
    const bw = x1 - x0, bh = y1 - y0;
    // NPCs at range: just a small diamond over the head
    if (npc && !near && !isLock) {
      const mx = (x0 + x1) / 2, my = y0 - 8 * u, s = 4 * u;
      g.save(); g.translate(mx, my); g.rotate(Math.PI / 4); g.strokeStyle = HD.css(col, a); g.lineWidth = 1.4 * u; g.strokeRect(-s / 2, -s / 2, s, s); g.restore();
      return;
    }
    const L = Math.max(4 * u, Math.min(bw, bh) * (isLock ? 0.28 : 0.22)), lw = (isLock ? 2 : near ? 1.6 : 1.1) * u;
    HD.brackets(x0, y0, bw, bh, L, 0x000000, a * 0.45, lw + 2);
    HD.brackets(x0, y0, bw, bh, L, col, a * (0.4 + 0.6 * ease), lw);
    // acquisition scan sweep: a bright line runs down the box once
    if (age < 0.5) {
      const sy = y0 + bh * clamp(age / 0.4, 0, 1), gr = g.createLinearGradient(0, sy - 18 * u, 0, sy);
      gr.addColorStop(0, HD.css(col, 0)); gr.addColorStop(1, HD.css(col, 0.28 * (1 - age / 0.5)));
      g.fillStyle = gr; g.fillRect(x0, Math.max(y0, sy - 18 * u), bw, Math.min(18 * u, sy - y0));
      HD.rect(x0, sy, bw, 1.2, col, 0.9 * (1 - age / 0.5));
      if (near || isLock) HD.txt('SCANNING', x0, y1 + 10 * u, 9 * u, col, 0.8 * (1 - age / 0.5), 'left', 700, 1, 0, 1.5 * u);
    }
    const hpF = e.maxHp ? clamp(e.hp / e.maxHp, 0, 1) : null;
    if (!isLock) {
      if (near) {
        // compact tag: name + range above the box, slim health strip below
        const nm = String(e.name || '').toUpperCase(), fs = 10.5 * u, tw = Math.min(HD.measure(nm, fs, 700, 0, 0.8 * u), Math.max(90 * u, bw * 2));
        const rx = x0 - 4 * u, ry = y0 - 17 * u, rw = tw + 8 * u, rh = 15 * u, P = this._placed;
        let free = this._labels < this.MAX_LABELS; if (free) for (let i = 0; i < P.length; i += 4) if (rx < P[i] + P[i + 2] && rx + rw > P[i] && ry < P[i + 1] + P[i + 3] && ry + rh > P[i + 1]) { free = false; break; }
        if (free) {
          P.push(rx, ry, rw, rh); this._labels++;
          HD.rr(rx, ry, rw, rh, 2 * u); g.fillStyle = HD.css(0x000000, 0.5 * a); g.fill();
          HD.txt(nm, x0, y0 - 9 * u, fs, col, a, 'left', 700, 0, Math.max(90 * u, bw * 2), 0.8 * u, false);
        }
        HD.txt(d.toFixed(0) + 'm', x1, y1 + 9 * u, 9.5 * u, col, a * 0.85, 'right', 600, 1);
        if (hpF !== null && threat) HD.bar(x0, y1 + 3 * u, bw, 2.5 * u, hpF, col, 0x200808, 0, a);
      } else if (threat) {
        // far hostiles: just a range tick, only where it doesn't collide with another label
        const P = this._placed, rx = x1 + 3 * u, ry = y0 - 1 * u, rw = 22 * u, rh = 12 * u;
        let free = true; for (let i = 0; i < P.length; i += 4) if (rx < P[i] + P[i + 2] && rx + rw > P[i] && ry < P[i + 1] + P[i + 3] && ry + rh > P[i + 1]) { free = false; break; }
        if (free) { P.push(rx, ry, rw, rh); HD.txt(d.toFixed(0) + 'm', x1 + 4 * u, y0 + 5 * u, 9 * u, col, a, 'left', 600, 1); }
      }
      return;
    }
    // ---- crosshair target: lock-on reticle + full read-out ----
    const lk = clamp(this.lockT / 0.3, 0, 1), locked = lk >= 1;
    const cxs = HD.W / 2, cys = HD.H / 2, rr = (18 + (1 - lk) * 14) * u;
    g.save(); g.translate(cxs, cys); g.rotate(T * 1.6);
    g.strokeStyle = HD.css(col, 0.85); g.lineWidth = 1.5 * u;
    for (let q = 0; q < 4; q++) { g.beginPath(); g.arc(0, 0, rr, q * Math.PI / 2 + 0.25, q * Math.PI / 2 + Math.PI / 2 - 0.25); g.stroke(); }
    g.restore();
    if (locked) for (let q = 0; q < 4; q++) { const ang = q * Math.PI / 2 + Math.PI / 4; HD.tri(cxs + Math.cos(ang) * (rr + 6 * u), cys + Math.sin(ang) * (rr + 6 * u), 4 * u, ang + Math.PI, col, 0.9); }
    // inward ticks on the box corners
    const tk = 5 * u;
    HD.tri(x0 - tk, y0 - tk, 3.5 * u, Math.PI / 4, col, 0.9); HD.tri(x1 + tk, y0 - tk, 3.5 * u, Math.PI * 0.75, col, 0.9);
    HD.tri(x0 - tk, y1 + tk, 3.5 * u, -Math.PI / 4, col, 0.9); HD.tri(x1 + tk, y1 + tk, 3.5 * u, -Math.PI * 0.75, col, 0.9);
    // label card
    const nm = String(e.name || '').toUpperCase(), fac = FACTION_LABEL[c.fac] || String(c.fac || '').toUpperCase();
    const tags = this.tags(e, c);
    const { cw, chh, flip, lx, ly } = this.cardRect(e, tr, x0, x1, y0);
    const ax = flip ? x0 : x1, ay = y0;
    const reveal = clamp(age / 0.35, 0, 1);
    g.strokeStyle = HD.css(col, 0.8); g.lineWidth = 1.2 * u; g.beginPath(); g.moveTo(ax, ay); g.lineTo(flip ? lx + cw + 10 * u : lx - 10 * u, ly + 12 * u); g.lineTo(flip ? lx + cw : lx, ly + 12 * u); g.stroke();
    HD.circle(ax, ay, 2.2 * u, col, 1);
    g.save(); g.beginPath(); g.rect(flip ? lx + cw * (1 - reveal) : lx, ly - 4 * u, cw * reveal + 4 * u, chh + 8 * u); g.clip();
    HD.panel(lx, ly, cw, chh, col, 0x03060a, 0.78, { r: 3 * u, sheen: false, ca: 0.9 });
    HD.rect(lx, ly, 3 * u, chh, col, 0.9);
    let yy = ly + 13 * u;
    const tl = npc ? 0 : this.threat(e);
    HD.txt(nm, lx + 12 * u, yy, 14 * u, 0xffffff, 1, 'left', 700, 0, cw - 64 * u, 0.6 * u, false);
    if (!npc) for (let i = 0; i < 5; i++) { g.fillStyle = HD.css(i < tl ? (tl >= 4 ? TID_COL.hostile : col) : 0x30363c, i < tl ? 0.95 : 0.8); g.fillRect(lx + cw - 12 * u - (5 - i) * 7 * u + 2 * u, yy - 4 * u, 5 * u, 8 * u); }
    yy += 16 * u;
    const dtx = d.toFixed(1) + ' m', fw = HD.measure(fac, 9.5 * u, 700, 0, 1.6 * u);
    HD.txt(fac, lx + 12 * u, yy, 9.5 * u, FACTION_COL[c.fac] || col, 0.95, 'left', 700, 0, cw * 0.5, 1.6 * u, false);
    HD.txt(dtx, lx + 12 * u + Math.min(fw, cw * 0.5) + 10 * u, yy, 10 * u, 0xd8e8f0, 1, 'left', 600, 1, 0, 0, false);
    if (!npc) HD.txt('THREAT ' + THREAT[tl], lx + cw - 12 * u, yy, 8.5 * u, tl >= 4 ? 0xff8090 : 0x8a98a0, 1, 'right', 700, 0, 0, 1 * u, false);
    yy += 13 * u;
    if (hpF !== null && !npc) {
      HD.bar(lx + 12 * u, yy - 2 * u, cw - 80 * u, 5 * u, hpF, hpF < 0.3 ? 0xff5040 : col, 0x22080c, 10);
      HD.txt(`${Math.max(0, Math.ceil(e.hp))}/${e.maxHp}`, lx + cw - 12 * u, yy + 0.5 * u, 10 * u, 0xd8e8f0, 1, 'right', 600, 1, 0, 0, false);
      yy += 16 * u;
    }
    // status chips
    let tx = lx + 12 * u;
    for (const t of tags) {
      const tw = HD.measure(t, 8.5 * u, 700, 0, 1 * u) + 10 * u; if (tx + tw > lx + cw - 8 * u) break;
      const tc = t === 'HOSTILE' || t === 'BOSS' ? TID_COL.hostile : t === 'WEAK' || t === 'EMP-VULN' || t === 'ALLY' ? 0x60ff90 : t === 'QUEST' ? 0xffc040 : t === 'ARMORED' ? 0xa0b0c0 : col;
      HD.rr(tx, yy - 6.5 * u, tw, 13 * u, 2 * u); g.fillStyle = HD.css(tc, 0.16); g.fill(); g.lineWidth = 1; g.strokeStyle = HD.css(tc, 0.7); g.stroke();
      HD.txt(t, tx + 5 * u, yy + 0.5 * u, 8.5 * u, tc, 1, 'left', 700, 0, 0, 1 * u, false);
      tx += tw + 5 * u;
    }
    g.restore();
    HD.txt(locked ? (npc ? 'IDENTIFIED' : 'LOCKED') : 'ACQUIRING', HD.W / 2, HD.H / 2 - rr - 11 * u, 8.5 * u, col, locked ? 0.75 : (Math.floor(T * 8) % 2 ? 0.9 : 0.4), 'center', 700, 1, 0, 2 * u);
  }
};
