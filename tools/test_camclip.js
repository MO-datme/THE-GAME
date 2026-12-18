// Camera clipping play-test: drives the player into walls, corners, door frames, low ceilings and floor steps,
// sprinting, dashing, sliding and jumping under screen shake, and checks every frame that the camera's near plane
// stays out of level geometry. Game update functions are stepped directly (no real-time waits; swiftshader is slow).
//
// Two checks per frame, against walls, closed/opening door slabs, ceilings and floors around the camera:
//   sphere : distance from the eye to the nearest geometry box must exceed the near-plane corner radius
//            nr = near * sqrt(1 + tan(fov/2)^2 * (1 + aspect^2)) at the live FOV and aspect
//   points : a 3x3 grid on the near plane (corners, edge midpoints, centre) must all be in open space
// Viewports 1280x720, 3440x1440 (ultrawide) and 720x1280 (tall), at the default FOV setting and the maximum (130).
// Worst frames are re-rendered and saved to /tmp/camclip/.
//
// usage: node tools/test_camclip.js [path/to/dist/index.html] [levels=rustline,market,drain,tower]
// exits 1 if any frame fails.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DIST = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'index.html'));
const LEVELS = (process.argv[3] || 'rustline,market,drain,tower').split(',');
const OUT = '/tmp/camclip';
fs.mkdirSync(OUT, { recursive: true });

// ---------------- in-page harness ----------------
const HARNESS = () => {
  const H = window.CT = {};
  const V3 = THREE.Vector3;
  // geometry boxes near (x, y): [x0, x1, y0, y1 (height), z0, z1] in three.js axes (tile y -> world z)
  H.boxes = (x, z) => {
    const L = Game.level, out = [];
    for (let ty = Math.floor(z) - 2; ty <= Math.floor(z) + 2; ty++) for (let tx = Math.floor(x) - 2; tx <= Math.floor(x) + 2; tx++) {
      const t = L.T(tx, ty);
      if (t.solid) { out.push([tx, tx + 1, -99, t.h ?? 99, ty, ty + 1, 'wall']); continue; }
      out.push([tx, tx + 1, -99, t.f || 0, ty, ty + 1, 'floor']);
      if (t.c !== null && t.c !== undefined) out.push([tx, tx + 1, t.c, 99, ty, ty + 1, 'ceil']);
      const d = t.doorRef; if (d && d.mesh) { const y = d.mesh.position.y; out.push([tx, tx + 1, y - d.hgt / 2, y + d.hgt / 2, ty, ty + 1, 'door']); }
    }
    return out;
  };
  const bd = (p, b) => Math.hypot(Math.max(0, b[0] - p.x, p.x - b[1]), Math.max(0, b[2] - p.y, p.y - b[3]), Math.max(0, b[4] - p.z, p.z - b[5]));
  const inside = (p, b) => p.x > b[0] && p.x < b[1] && p.y > b[2] && p.y < b[3] && p.z > b[4] && p.z < b[5];
  H.check = () => {
    const C = R.camera; C.updateMatrixWorld(); C.updateProjectionMatrix();
    const e = C.position, tv = Math.tan(C.fov * Math.PI / 360);
    const half = C.near * tv * Math.sqrt(1 + C.aspect * C.aspect), nr = Math.hypot(C.near, half);
    const bx = H.boxes(e.x, e.z); let dmin = 99, kind = '', box = null;
    for (const b of bx) { const d = bd(e, b); if (d < dmin) { dmin = d; kind = b[6]; box = b; } }
    let hits = 0, hitKind = '';
    for (const sx of [-1, 0, 1]) for (const sy of [-1, 0, 1]) { const v = new V3(sx, sy, -1).unproject(C); for (const b of bx) if (inside(v, b)) { hits++; hitKind = b[6]; break; } }
    return { margin: dmin - nr, dmin, nr, half, kind, hits, hitKind, box, cam: [e.x, e.y, e.z].map(v => +v.toFixed(3)) };
  };
  // ---- spot finding ----
  const open = t => t && !t.solid && !t.doorRef && !t.exit && !t.hurt && !t.liquid && t !== Game.level.OOB;
  const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  H.spots = () => {
    const L = Game.level, S = { corner: [], wall: [], low: [], door: [], step: [], jamb: [] };
    for (let y = 1; y < L.h - 1; y++) for (let x = 1; x < L.w - 1; x++) {
      const t = L.T(x, y);
      if (t.doorRef && !t.doorRef.lock) {
        for (const [dx, dy] of N4) { const a = L.T(x - dx, y - dy), b = L.T(x + dx, y + dy); if (open(a) && open(b)) { S.door.push({ x, y, dx, dy, c: t.c }); break; } }
      }
      if (!open(t)) continue;
      const sol = N4.map(([dx, dy]) => L.T(x + dx, y + dy).solid && !L.T(x + dx, y + dy).low);
      for (let i = 0; i < 4; i++) { const j = [2, 3, 1, 0][i]; if (sol[i] && sol[j]) S.corner.push({ x, y, dx: N4[i][0] + N4[j][0], dy: N4[i][1] + N4[j][1], c: t.c, f: t.f || 0 }); }
      const ns = sol.filter(Boolean).length;
      if (ns === 1) { const i = sol.indexOf(true); S.wall.push({ x, y, dx: N4[i][0], dy: N4[i][1], c: t.c, f: t.f || 0 }); }
      if (t.c !== null && t.c !== undefined) S.low.push({ x, y, h: t.c - (t.f || 0), c: t.c, f: t.f || 0 });
      for (const [dx, dy] of N4) { const n = L.T(x + dx, y + dy); if (open(n) && (n.f || 0) - (t.f || 0) > 0.15 && (n.f || 0) - (t.f || 0) <= 0.42) S.step.push({ x, y, dx, dy, rise: (n.f || 0) - (t.f || 0) }); }
      // door jamb: open tile next to a door tile, with a wall on the other side of it
      for (const [dx, dy] of N4) { const n = L.T(x + dx, y + dy); if (n.doorRef && !n.doorRef.lock && L.T(x + dy, y + dx).solid) S.jamb.push({ x, y, dx, dy }); }
    }
    S.low.sort((a, b) => a.h - b.h); S.corner.sort((a, b) => (a.c ?? 99) - (a.f || 0) - ((b.c ?? 99) - (b.f || 0)));
    S.wall.sort((a, b) => (a.c ?? 99) - (b.c ?? 99));
    const pick = (arr, n) => { if (arr.length <= n) return arr; const o = []; for (let i = 0; i < n; i++) o.push(arr[Math.floor(i * arr.length / n)]); return o; };
    return { corner: [...S.corner.slice(0, 2), ...pick(S.corner, 3)], wall: [...S.wall.slice(0, 2), ...pick(S.wall, 2)], low: S.low.slice(0, 3), door: pick(S.door, 3), step: pick(S.step, 3), jamb: pick(S.jamb, 3) };
  };
  // ---- one episode: keys per step via a script fn(i) -> {keys, hit, a, pitch, shake} ----
  H.worst = null;
  H.ep = (name, sx, sy, script, steps) => {
    const G = Game, p = G.player, L = G.level;
    if (!G.canStand(sx, sy, 0.22, L.floorAt(sx, sy), null)) return { name, skipped: 1 };
    p.x = sx; p.y = sy; p.z = L.floorAt(sx, sy); p.vx = p.vy = p.vz = 0; p.slideT = 0; p.dashT = 0; p.dashCd = 0; p.landK = 0; p.dead = false; p.airTop = undefined;
    let seed = 0x9e3779b9 ^ Math.floor(sx * 131 + sy * 7919 + name.length * 31); Math.random = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    let worst = { margin: 9 }, fails = 0, ptFails = 0, n = 0, sway = 0;
    for (let i = 0; i < steps; i++) {
      const s = script(i);
      Input.keys = s.keys || {}; Input.pressed = s.hit || {};
      if (s.a !== undefined) p.a = s.a; if (s.pitch !== undefined) p.pitch = s.pitch; if (s.shake) G.shake = Math.max(G.shake, s.shake);
      if (s.door) s.door();
      if (G.state !== 'play') G.setState('play');
      p.hp = 9999; G.update(1 / 60);
      const wasDead = p.dead; if (s.dead) p.dead = true;
      G.updateCamera(1 / 60);
      const c = H.check(); n++; sway = Math.max(sway, Math.hypot(R.camera.position.x - p.x, R.camera.position.z - p.y));
      if (c.margin < 0) fails++; if (c.hits) ptFails++;
      if (c.margin < worst.margin) { worst = Object.assign(c, { i, pz: +p.z.toFixed(3), pxy: [+p.x.toFixed(3), +p.y.toFixed(3)], camY: +R.camera.position.y.toFixed(3), fov: +R.camera.fov.toFixed(1), dash: p.dashT > 0, slide: p.slideT > 0 }); }
      if (!H.worst || c.margin < H.worst.margin) H.worst = { margin: c.margin, name, pos: R.camera.position.toArray(), rot: [R.camera.rotation.x, R.camera.rotation.y, R.camera.rotation.z], fov: R.camera.fov };
      p.dead = wasDead; Input.endFrame();
    }
    Input.keys = {}; G.shake = 0;
    const r = (v) => +v.toFixed(4);
    return { name, n, fails, ptFails, sway, worst: { margin: r(worst.margin), dmin: r(worst.dmin), nr: r(worst.nr), kind: worst.kind, hitKind: worst.hitKind, i: worst.i, pz: worst.pz, camY: worst.camY, fov: worst.fov, dash: worst.dash, slide: worst.slide, box: worst.box, cam: worst.cam, pxy: worst.pxy } };
  };
  // ---- scenarios ----
  H.run = () => {
    const S = H.spots(), res = [], L = Game.level, TAU = Math.PI * 2;
    const ang = (dx, dy) => Math.atan2(dy, dx);
    const W = { KeyW: true }, WS = { KeyW: true, ShiftLeft: true };
    // aggressive mix: sprint, dash every 0.9s, jump, strafe wiggle, big shake bursts, pitch sweep
    const rush = (a0) => i => ({
      keys: Object.assign({}, WS, i % 40 < 20 ? { KeyA: true } : { KeyD: true }, i % 30 < 12 ? { Space: true } : {}),
      hit: i % 55 === 5 ? { KeyF: true } : (i % 30 === 0 ? { Space: true } : {}),
      a: a0 + Math.sin(i * 0.23) * 0.7, pitch: Math.sin(i * 0.11) * 1.15, shake: i % 25 === 0 ? 1.3 : 0,
    });
    for (const c of S.corner) res.push(H.ep('corner', c.x + 0.5, c.y + 0.5, rush(ang(c.dx, c.dy)), 160));
    for (const w of S.wall) res.push(H.ep('wall', w.x + 0.5, w.y + 0.5, rush(ang(w.dx, w.dy)), 140));
    // low ceilings: jump-spam and look straight up, with shake
    for (const l of S.low) res.push(H.ep('lowceil', l.x + 0.5, l.y + 0.5, i => ({ keys: Object.assign({ Space: true }, i % 50 < 25 ? W : {}), hit: i % 45 === 3 ? { KeyF: true } : {}, a: i * 0.05, pitch: i % 60 < 30 ? 1.15 : 0.6, shake: i % 20 === 0 ? 1.3 : 0 }), 150));
    // doors: open fully, sprint-jump-dash through; then again while the door is still rising (open 0.85 -> 1)
    for (const d of S.door) {
      const D = L.T(d.x, d.y).doorRef, a = ang(d.dx, d.dy), sx = d.x - d.dx + 0.5, sy = d.y - d.dy + 0.5;
      const go = (opening) => i => Object.assign(rush(a)(i), { a: a + Math.sin(i * 0.3) * 0.5, door: i === 0 ? () => { D.target = 1; D.open = opening ? 0.85 : 1; D.stayOpen = true; D.mesh.position.y = D.base + D.open * D.hgt * 0.98; } : null });
      res.push(H.ep('door', sx, sy, go(false), 120));
      res.push(H.ep('door-opening', sx + d.dx * 0.25, sy + d.dy * 0.25, i => Object.assign(go(true)(i), { keys: { Space: true, KeyW: i > 10 }, hit: i === 1 ? { Space: true } : {}, pitch: 0.9 }), 40));
    }
    // door jambs: strafe-sprint along the wall into the frame edge
    for (const j of S.jamb) {
      const D = L.T(j.x + j.dx, j.y + j.dy).doorRef;
      res.push(H.ep('jamb', j.x + 0.5, j.y + 0.5, i => Object.assign(rush(ang(j.dx, j.dy) + 0.6)(i), { door: i === 0 ? () => { D.target = 1; D.open = 1; D.stayOpen = true; D.mesh.position.y = D.base + D.hgt * 0.98; } : null }), 120));
    }
    // floor steps: sprint + slide (and land dip) into a raised floor
    for (const s of S.step) res.push(H.ep('step-slide', s.x + 0.5 - s.dx * 0.25, s.y + 0.5 - s.dy * 0.25, i => ({ keys: Object.assign({}, WS, { ControlLeft: i > 6 && i < 40 }), hit: i === 7 ? { ControlLeft: true } : {}, a: ang(s.dx, s.dy), pitch: i % 2 ? 0.4 : -0.6, shake: i === 8 ? 1.3 : 0 }), 50));
    // death camera (eye drops to the floor) pressed against a wall, with shake
    for (const w of S.wall.slice(0, 2)) res.push(H.ep('dead', w.x + 0.5 + w.dx * 0.28, w.y + 0.5 + w.dy * 0.28, i => ({ dead: true, a: ang(w.dx, w.dy), pitch: -0.3, shake: i % 10 === 0 ? 1.3 : 0 }), 40));
    return res;
  };
};

(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let total = 0, fails = 0, ptFails = 0; const summary = [];
  for (const [W, H] of [[1280, 720], [3440, 1440], [720, 1280]]) {
    const p = await b.newPage({ viewport: { width: W, height: H } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + DIST); await p.waitForFunction(() => window.Game && Game.player !== undefined, null, { timeout: 60000 }).catch(() => { }); await sleep(1500);
    const ev = c => p.evaluate(c).catch(e => 'ERR ' + e.message);
    await ev(`Input.requestLock=()=>{}; Game.noLockHint=true; Game.startNew({name:'VEX',bg:'cop',stats:{STR:6,REF:6,TEC:6,VIT:6,NRV:6},diff:1});`); await sleep(800);
    await ev(`Game.setState('play')`); await sleep(300);
    // freeze the real-time loop: everything from here is stepped by hand
    await ev(`window.requestAnimationFrame = () => 0;`); await sleep(200);
    await p.evaluate(HARNESS);
    for (const fovSet of [112, 130]) for (const lv of LEVELS) {
      const r = await ev(`(() => { if ((CT.lv || 'rustline') !== '${lv}') Game.loadLevel('${lv}'); CT.lv = '${lv}';
        Overlay.cineQ.length = 0; if (Overlay.cine) Overlay._finish(); Overlay.card = null; Overlay.cardQ.length = 0; Comms.clear(); if (Story.q) Story.q.length = 0;
        Game.exitTo = () => {}; Game.hurtPlayer = () => {}; for (const e of Game.enemies) { e.dead = true; if (e.mesh) e.mesh.visible = false; } Game.enemies.length = 0;
        Game.settings.fov = ${fovSet}; Game.applySettings(); Game._fovBase = undefined; Game.setState('play');
        return JSON.stringify(CT.run()); })()`);
      if (typeof r === 'string' && r.startsWith('ERR')) { console.log(W + 'x' + H, lv, r); fails++; continue; }
      const rows = JSON.parse(r); const by = {};
      for (const x of rows) { if (x.skipped) continue; const k = by[x.name] || (by[x.name] = { eps: 0, n: 0, fails: 0, ptFails: 0, worst: { margin: 9 } }); k.eps++; k.n += x.n; k.fails += x.fails; k.ptFails += x.ptFails; k.sway = Math.max(k.sway || 0, x.sway); if (x.worst.margin < k.worst.margin) k.worst = x.worst; }
      for (const [k, v] of Object.entries(by)) {
        total += v.n; fails += v.fails; ptFails += v.ptFails;
        const line = `${W}x${H} fov${fovSet} ${lv.padEnd(8)} ${k.padEnd(12)} eps ${v.eps} frames ${String(v.n).padStart(4)} sphereFail ${v.fails} pointFail ${v.ptFails}  sway ${v.sway.toFixed(3)} worst margin ${v.worst.margin} (d ${v.worst.dmin} vs nr ${v.worst.nr}, ${v.worst.kind}${v.worst.hitKind ? ' HIT ' + v.worst.hitKind : ''}, camY ${v.worst.camY} pz ${v.worst.pz} fov ${v.worst.fov}${v.worst.dash ? ' dash' : ''}${v.worst.slide ? ' slide' : ''})`;
        console.log(line); summary.push(line); if (v.fails || v.ptFails) console.log('    worst detail: cam', JSON.stringify(v.worst.cam), 'player', JSON.stringify(v.worst.pxy), 'box', JSON.stringify(v.worst.box));
      }
    }
    // re-render the worst frame of this viewport, plus a doorway and a corner pose, for eyeballing
    const tag = `${W}x${H}`;
    const shot = async (name, js) => { await ev(js); await ev(`HUDFX.wipeT = 9; R.camera.updateMatrixWorld(); R.camera.updateProjectionMatrix(); UI.clear(0); VM.update(0); UIS.draw(0); R.render();`); await p.screenshot({ path: `${OUT}/${tag}_${name}.png` }); };
    const w = JSON.parse(await ev(`JSON.stringify(CT.worst)`));
    console.log(tag, 'worst frame overall', w.name, 'margin', +w.margin.toFixed(4));
    await shot('worst', `R.camera.position.fromArray(${JSON.stringify(w.pos)}); R.camera.rotation.set(${w.rot.join(',')}); R.camera.fov = ${w.fov};`);
    // posed shots through the real updateCamera: mid-jump in a rustline doorway looking up at the open door's slab, and a corner under full shake
    const pose = (lvl, kind) => `(() => { if (CT.lv !== '${lvl}') { Game.loadLevel('${lvl}'); CT.lv = '${lvl}'; } HUDFX.wipeT = 9; FX.desat = 0; R.tintAmt = 0; Game.glitch = 0;
      for (const e of Game.enemies) { if (e.mesh) e.mesh.visible = false; } Game.enemies.length = 0; for (const n of Game.npcs) if (n.mesh) n.mesh.visible = false;
      const S = CT.spots(), p = Game.player, L = Game.level; Game.fovKick = 0; Game._fovBase = undefined;
      if ('${kind}' === 'door') { const d = S.door[0], D = L.T(d.x, d.y).doorRef; D.target = 1; D.open = 1; D.stayOpen = true; D.mesh.position.y = D.base + D.hgt * 0.98;
        p.x = d.x + 0.5 - d.dx * 0.3; p.y = d.y + 0.5 - d.dy * 0.3; p.z = L.ceilNear(p.x, p.y, 0.22) - PACE.headRoom; p.a = Math.atan2(d.dy, d.dx) + 0.3; p.pitch = 0.3; p.dashT = 0.1; }
      else { const c = S.corner[0]; p.x = c.x + 0.5 + c.dx * 0.28; p.y = c.y + 0.5 + c.dy * 0.28; p.z = L.floorAt(p.x, p.y) + 0.3; p.a = Math.atan2(c.dy, c.dx); p.pitch = 0.5; p.dashT = 0.1; }
      p.dead = false; p.slideT = 0; for (let i = 0; i < 30; i++) { Game.shake = '${kind}' === 'door' ? 0 : 1.3; Game.updateCamera(1 / 60); }
      return JSON.stringify(CT.check()); })()`;
    for (const [lvl, kind] of [['rustline', 'door'], ['drain', 'corner']]) {
      const c = JSON.parse(await ev(pose(lvl, kind)));
      console.log(tag, 'pose', lvl, kind, 'margin', +c.margin.toFixed(4), 'hits', c.hits);
      await shot(lvl + '_' + kind, '0');
    }
    console.log('errs', errs.slice(0, 3));
    await p.close();
  }
  await b.close();
  console.log(`TOTAL frames ${total}, sphere fails ${fails}, near-plane point fails ${ptFails}`);
  process.exit(fails || ptFails ? 1 : 0);
})();
