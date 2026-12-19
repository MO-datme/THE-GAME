// ============================================================================
// Critters: Retro Diffusion pixel-art vermin (assets/art/crit_*.png, tools/pfx_pack.py).
//   Rats: billboards that replaced the old box rats. crit_rat = 8 cells: side walk 0..5 (facing right),
//         front, back. The view follows the rat's heading against the camera, mirrored for leftward runs.
//   Roaches: a small pool laid flat on the floor (crit_roach = 6 top-down walk cells, head up). Every so often a
//         few burst out from the foot of a wall near the player, scatter away from them in jittery dashes and
//         slip back under a wall. Stepping on one squishes it.
// Falls back to the old box rats (Life.setup) when the art is missing or ?art=0.
// Coords: mesh.position = (x, height, tileY).
// ============================================================================
const Critters = {
  rats: [], roaches: [], ratTex: null, roachTex: null, L: null, spots: [], nextSwarm: 0,
  RAT: { side: 0.4, front: 0.27, back: 0.29, fps: 16, light: 0.5 },
  ROACH: { size: 0.24, fps: 22, light: 1.15 },
  // how many rats per district and how busy the roaches are (swarms per minute, 0 = none)
  RATS: { rustline: 9, market: 7, drain: 16, tower: 3, terrace: 0 },
  SWARMS: { rustline: 2.2, market: 2.5, drain: 4, tower: 0.6, terrace: 0 },

  cells(key, n, mip = true) {
    const im = typeof Art !== 'undefined' && Art.on && Art.img[key];
    if (!im || !Art.ok(im)) return null;
    const w = Math.floor(im.naturalWidth / n), h = im.naturalHeight, out = [];
    for (let i = 0; i < n; i++) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, i * w, 0, w, h, 0, 0, w, h); out.push(Sprites.tex(c, mip)); }
    return out;
  },
  ready() {
    if (!this.ratTex) this.ratTex = this.cells('crit_rat', 8);
    if (!this.roachTex) this.roachTex = this.cells('crit_roach', 6, false);   // no mipmaps: the thin legs and feelers would average away
    return !!(this.ratTex && this.roachTex);
  },

  // called from Life.setup; returns false (old rats are built instead) when there is no art
  setup(L, root, walls) {
    this.rats = []; this.roaches = []; this.L = L; this.spots = walls; this.nextSwarm = rand(6, 14);
    if (!this.ready()) return false;
    const id = L.def.id, nRat = this.RATS[id] ?? 6;
    const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0);
    for (let i = 0; i < nRat && walls.length; i++) {
      const [x, y] = walls[(Math.random() * walls.length) | 0];
      const m = new THREE.Mesh(geo, R.spriteMaterial(this.ratTex[0], MAT.CREATURE)); m.frustumCulled = false; root.add(m);
      this.rats.push({ m, x: x + .5, y: y + .5, tx: x + .5, ty: y + .5, a: rand(0, TAU), wait: rand(0, 3), sp: rand(1.8, 2.6), ph: rand(0, 6), lt: 0 });
    }
    if (this.SWARMS[id] ?? 1) {
      const fg = new THREE.PlaneGeometry(1, 1); fg.rotateX(-Math.PI / 2);
      for (let i = 0; i < 14; i++) {
        const mat = R.spriteMaterial(this.roachTex[0], MAT.CREATURE); mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -4;
        const m = new THREE.Mesh(fg, mat); m.visible = false; m.scale.setScalar(this.ROACH.size * rand(0.85, 1.15)); root.add(m);
        this.roaches.push({ m, on: false, x: 0, y: 0, a: 0, ta: 0, sp: 0, t: 0, life: 0, turn: 0, stop: 0, ph: rand(0, 6), home: null });
      }
    }
    return true;
  },

  light(o, k) {
    const L = this.L, t = L.T(o.x, o.y), p = L.L ? L.L(o.x, o.y) : [0, 0, 0], b = hexToArr(t.lth || t.lf || 0x808080);
    o.m.material.uniforms.uLight.value.set((b[0] * 0.9 + p[0] * 0.8) * k, (b[1] * 0.9 + p[1] * 0.8) * k, (b[2] * 0.9 + p[2] * 0.8) * k);   // the RD art is bright and clean: sit it down into the grime
  },

  update(dt, T, P, near) {
    const L = this.L; if (!L) return;
    const cam = R.camera, e = cam.matrixWorld.elements, cx = cam.position.x, cy = cam.position.z;
    const C = this.RAT;
    // ---- rats ----
    for (const r of this.rats) {
      const dp = Math.hypot(r.x - P.x, r.y - P.y);
      if (dp < 2.5 && r.wait > 0) { r.wait = 0; const a = Math.atan2(r.y - P.y, r.x - P.x); r.tx = r.x + Math.cos(a) * 3; r.ty = r.y + Math.sin(a) * 3; r.sp = 4; }
      let moving = false;
      if (r.wait > 0) r.wait -= dt;
      else {
        const dx = r.tx - r.x, dy = r.ty - r.y, d = Math.hypot(dx, dy);
        if (d < .1) { r.wait = rand(.5, 4); r.sp = rand(1.8, 2.6); const c = this.spots[(Math.random() * this.spots.length) | 0]; if (c) { r.tx = c[0] + .5 + rand(-.3, .3); r.ty = c[1] + .5 + rand(-.3, .3); } }
        else {
          const s = Math.min(d, r.sp * dt), nx = r.x + dx / d * s, ny = r.y + dy / d * s;
          if (L.T(nx, ny).solid) { r.tx = r.x; r.ty = r.y; } else { r.x = nx; r.y = ny; moving = true; }
          r.a = Math.atan2(dy, dx);
        }
      }
      const vis = r.m.visible = near(r.x, r.y, 30);
      if (!vis) continue;
      // view: front when running at the camera, back when running away, else the side cycle (mirrored when heading screen-left)
      const rel = Math.abs(angDiff(r.a, Math.atan2(cy - r.y, cx - r.x)));
      const u = r.m.material.uniforms;
      let cell, sz;
      if (rel < 0.6) { cell = 6; sz = C.front; u.uFlip.value = 0; }
      else if (rel > 2.55) { cell = 7; sz = C.back; u.uFlip.value = 0; }
      else { cell = moving ? Math.floor(T * C.fps * r.sp / 2.2 + r.ph) % 6 : 0; sz = C.side; u.uFlip.value = Math.cos(r.a) * e[0] + Math.sin(r.a) * e[2] < 0 ? 1 : 0; }
      u.map.value = this.ratTex[cell];
      r.m.scale.set(sz, sz, 1);
      r.m.position.set(r.x, L.floorAt(r.x, r.y) + (moving && cell >= 6 ? Math.abs(Math.sin(T * 22)) * .015 : 0), r.y);
      r.m.rotation.y = cam.rotation.y;
      if ((r.lt -= dt) < 0) { r.lt = 0.25; this.light(r, C.light); }
    }
    // ---- roaches ----
    if (!this.roaches.length) return;
    const rate = this.SWARMS[L.def.id] ?? 1;
    if ((this.nextSwarm -= dt) < 0) { this.nextSwarm = rand(0.6, 1.4) * 60 / rate; this.swarm(P); }
    for (const q of this.roaches) {
      if (!q.on) continue;
      q.t += dt; q.life -= dt;
      const dp = Math.hypot(q.x - P.x, q.y - P.y);
      if (dp < 0.22 && q.t > 0.2 && P.z !== undefined && P.z <= L.floorAt(q.x, q.y) + 0.3) { this.squish(q); continue; }
      // steer: flee the player when close, head home once the time is up, else wander in jittery bursts
      if (dp < 2.2) q.ta = Math.atan2(q.y - P.y, q.x - P.x) + rand(-0.5, 0.5);
      else if (q.life < 0 && q.home) q.ta = Math.atan2(q.home[1] - q.y, q.home[0] - q.x);
      else if ((q.turn -= dt) < 0) { q.turn = rand(0.15, 0.6); q.ta += rand(-1.6, 1.6); }
      if ((q.stop -= dt) < -rand(0.4, 1.2) && dp > 2.2 && Math.random() < dt * 3) q.stop = rand(0.15, 0.5);   // freeze for a beat, like they do
      q.a += angDiff(q.a, q.ta) * Math.min(1, dt * 14);
      const go = q.stop > 0 ? 0 : q.sp * (dp < 2.2 ? 1.6 : 1);
      if (go > 0) {
        const nx = q.x + Math.cos(q.a) * go * dt, ny = q.y + Math.sin(q.a) * go * dt, t = L.T(nx, ny);
        if (t.solid || t.liquid || Math.abs(L.floorAt(nx, ny) - L.floorAt(q.x, q.y)) > 0.3) {
          if (q.life < 0) { q.on = false; q.m.visible = false; continue; }   // slipped back under the wall
          q.ta = q.a + Math.PI + rand(-1, 1); q.a = q.ta;
        } else { q.x = nx; q.y = ny; }
      }
      if (q.life < -6 || !near(q.x, q.y, 26)) { q.on = false; q.m.visible = false; continue; }
      q.m.material.uniforms.map.value = this.roachTex[go > 0 ? Math.floor(q.t * this.ROACH.fps + q.ph) % 6 : 0];
      q.m.position.set(q.x, L.floorAt(q.x, q.y) + 0.012, q.y);
      q.m.rotation.y = -q.a - Math.PI / 2;
      if (((q.lt = (q.lt || 0) - dt)) < 0) { q.lt = 0.3; this.light(q, this.ROACH.light); }
    }
  },

  // 3..7 roaches pour out from the foot of a wall 3..9 tiles from the player
  swarm(P) {
    const L = this.L, c = [];
    for (let k = 0; k < 40 && !c.length; k++) {
      const s = this.spots[(Math.random() * this.spots.length) | 0]; if (!s) return;
      const d = Math.hypot(s[0] + .5 - P.x, s[1] + .5 - P.y);
      if (d > 3 && d < 9) c.push(s);
    }
    if (!c.length) return;
    const [x, y, ws] = c[0], hx = x + .5 + ws[0] * 0.45, hy = y + .5 + ws[1] * 0.45, out = Math.atan2(-ws[1], -ws[0]);
    let n = 3 + ((Math.random() * 5) | 0);
    for (const q of this.roaches) {
      if (q.on || n <= 0) continue; n--;
      Object.assign(q, { on: true, x: hx + rand(-.25, .25) * Math.abs(ws[1]), y: hy + rand(-.25, .25) * Math.abs(ws[0]), a: out + rand(-0.8, 0.8), sp: rand(1.4, 2.4), t: 0, life: rand(4, 9), turn: rand(0.1, 0.4), stop: 0, home: [hx, hy], lt: 0 });
      q.ta = q.a; q.m.visible = true;
    }
  },
  squish(q) {
    q.on = false; q.m.visible = false;
    const f = this.L.floorAt(q.x, q.y);
    if (typeof Fx !== 'undefined' && Fx.attach()) { Fx.decal(q.x, q.y, f, 'goo', 0.07); Fx.spawn(Fx.K.blood, q.x, q.y, f + 0.03, rand(-.4, .4), rand(-.4, .4), rand(.3, .8), 0.3, 0.03, 0.02, 0.45, 0.4, 0.12, MAT.GORE, 9, 0.4); }
    if (typeof Audio2 !== 'undefined') Audio2.play('splat', { x: q.x, y: q.y, z: f }, 0.25, 1.9);
  },
  clear() { this.rats = []; this.roaches = []; this.L = null; }
};
