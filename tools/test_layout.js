// Layout test: in every district, each marker (NPC, item, prop, enemy) and each exit is reachable on foot
// from the player start (doors count as passable). Story marks and exits must be reachable on foot (steps up to 0.42);
// pickups, enemies and props may need jumps (see moves()), and no reachable tile may be a trap you can't climb out of. Run: NODE_PATH=$(npm root -g) node tools/test_layout.js
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html')); await p.waitForTimeout(3000);
  const res = await p.evaluate(() => {
    const out = {};
    for (const id in LEVELS) {
      const L = new Level(LEVELS[id]), W = L.w, H = L.h;
      const st = L.marks.find(m => m.m.player);
      // low solids (crates, benches) are floors at their top, but only from above: getting on one is always a jump
      const F = (x, y) => { const t = L.T(x, y); return t.solid ? t.h : t.f || 0; }, C = (x, y) => { const c = L.T(x, y).c; return c === null || c === undefined ? 99 : c; };
      const low = (x, y) => L.T(x, y).solid && L.T(x, y).low;
      const open = (x, y) => x >= 0 && y >= 0 && x < W && y < H && (!L.T(x, y).solid || low(x, y));
      // walking: steps up to 0.42. jumping (the body rises ~1.0 and can step 0.42 more at the top; use 0.95 to keep it easy):
      // straight up to a neighbour, or over a gap of 1-2 lower tiles onto a tile at most 0.75 higher, with head room for the arc
      const moves = (x, y, jump, cb) => {
        const f = F(x, y);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy; if (!open(nx, ny)) continue;
          const r = F(nx, ny) - f;
          if (r <= 0.42 && !(low(nx, ny) && r > -0.03)) cb(nx, ny);
          else if (jump && r <= 0.95 && Math.min(C(x, y), C(nx, ny)) - f >= 1.0 + 0.45) cb(nx, ny);
          if (!jump) continue;
          for (let g = 1; g <= 2; g++) {        // gap jumps
            let ok = true; for (let k = 1; k <= g; k++) { const gx = x + dx * k, gy = y + dy * k; if (!open(gx, gy) || F(gx, gy) > f + 0.42 || C(gx, gy) - f < 1.45) ok = false; }
            const tx = x + dx * (g + 1), ty = y + dy * (g + 1); if (!ok || !open(tx, ty)) break;
            if (F(tx, ty) - f <= 0.75 && C(tx, ty) - f >= 1.45) cb(tx, ty);
          }
        }
      };
      const flood = (sx, sy, jump) => { const seen = new Uint8Array(W * H), q = [[sx, sy]]; seen[sy * W + sx] = 1;
        while (q.length) { const [x, y] = q.pop(); moves(x, y, jump, (nx, ny) => { if (!seen[ny * W + nx]) { seen[ny * W + nx] = 1; q.push([nx, ny]); } }); }
        return seen; };
      const walk = flood(st.x, st.y, false), seen = flood(st.x, st.y, true);
      const bad = [];
      // the district's own (pre-expansion) story marks and exits must stay reachable on foot; everything else with jumps
      const story = m => m.m.npc || m.m.player || (m.m.item && !['medkit', 'stim', 'antitox'].includes(m.m.item)) || (m.m.prop === 'terminal');
      for (const m of L.marks) if (!(story(m) ? walk : seen)[m.y * W + m.x]) bad.push(m.ch + '@' + m.x + ',' + m.y + (story(m) ? '(walk)' : ''));
      let exits = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = L.T(x, y); if (t.exit) { exits++; if (!walk[y * W + x]) bad.push('exit@' + x + ',' + y); } }
      // no traps: from every tile the player can reach, the start is reachable again (with jumps)
      const back = new Uint8Array(W * H); { const q = [[st.x, st.y]]; back[st.y * W + st.x] = 1;
        // reverse search: a tile t can reach the start if some move from t lands on a tile that can
        let changed = true; while (changed) { changed = false; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (back[y * W + x] || !seen[y * W + x]) continue;
          let ok = false; moves(x, y, true, (nx, ny) => { if (back[ny * W + nx]) ok = true; }); if (ok) { back[y * W + x] = 1; changed = true; } } } void q; }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (seen[y * W + x] && !back[y * W + x]) bad.push('trap@' + x + ',' + y);
      out[id] = { marks: L.marks.length, exits, bad };
    }
    return out;
  });
  let fail = 0;
  for (const id in res) { const r = res[id]; console.log(id.padEnd(9), 'marks', r.marks, 'exits', r.exits, r.bad.length ? 'UNREACHABLE ' + r.bad.join(' ') : 'ok'); if (r.bad.length) fail = 1; }
  if (errs.length) { console.log('page errors', errs.slice(0, 5)); fail = 1; }
  await b.close(); process.exit(fail);
})();
