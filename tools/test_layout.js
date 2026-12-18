// Layout test: in every district, each marker (NPC, item, prop, enemy) and each exit is reachable on foot
// from the player start (doors count as passable; steps up over 0.42 block). Run: NODE_PATH=$(npm root -g) node tools/test_layout.js
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html')); await p.waitForTimeout(3000);
  const res = await p.evaluate(() => {
    const out = {};
    for (const id in LEVELS) {
      const L = new Level(LEVELS[id]), W = L.w, H = L.h, seen = new Uint8Array(W * H);
      const st = L.marks.find(m => m.m.player); const q = [[st.x, st.y]]; seen[st.y * W + st.x] = 1;
      while (q.length) {
        const [x, y] = q.pop(), f = L.T(x, y).f || 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[ny * W + nx]) continue;
          const t = L.T(nx, ny); if (t.solid || (t.f || 0) - f > 0.42) continue;
          seen[ny * W + nx] = 1; q.push([nx, ny]);
        }
      }
      const bad = [];
      for (const m of L.marks) if (!seen[m.y * W + m.x]) bad.push(m.ch + '@' + m.x + ',' + m.y);
      let exits = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = L.T(x, y); if (t.exit) { exits++; if (!seen[y * W + x]) bad.push('exit@' + x + ',' + y); } }
      out[id] = { marks: L.marks.length, exits, bad };
    }
    return out;
  });
  let fail = 0;
  for (const id in res) { const r = res[id]; console.log(id.padEnd(9), 'marks', r.marks, 'exits', r.exits, r.bad.length ? 'UNREACHABLE ' + r.bad.join(' ') : 'ok'); if (r.bad.length) fail = 1; }
  if (errs.length) { console.log('page errors', errs.slice(0, 5)); fail = 1; }
  await b.close(); process.exit(fail);
})();
