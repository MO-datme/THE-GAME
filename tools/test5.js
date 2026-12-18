const puppeteer = require('/tmp/npm3/node_modules/puppeteer-core');
require('fs').mkdirSync('/tmp/shots/vm', { recursive: true }); require('./testlib').watchdog(400);
const path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
  await sleep(3000);
  const r = await page.evaluate(() => {
    const out = [];
    for (const id of ['rustline', 'market', 'drain', 'tower']) {
      const L = new Level(LEVELS[id]);
      const start = L.marks.find(m => m.m.player);
      const seen = new Uint8Array(L.w * L.h); const q = [[start.x, start.y]]; seen[start.y * L.w + start.x] = 1;
      while (q.length) {
        const [x, y] = q.shift(); const t = L.T(x, y); const f = t.f || 0;
        for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h) continue;
          const n = ny * L.w + nx; if (seen[n]) continue;
          const nt = L.T(nx, ny); if (nt.solid) continue;
          if ((nt.f || 0) - f > 0.42) continue;
          seen[n] = 1; q.push([nx, ny]);
        }
      }
      const unreached = L.marks.filter(m => !m.m.prop && !seen[m.y * L.w + m.x]).map(m => m.ch + '@' + m.x + ',' + m.y);
      const exits = []; for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) { const t = L.T(x, y); if (t.exit) exits.push((seen[y * L.w + x] ? 'OK ' : 'NO ') + t.exit + '@' + x + ',' + y); }
      const rows = LEVELS[id].grid; const badRows = rows.filter(r => r.length !== rows[0].length).length;
      out.push(`${id}: ${L.w}x${L.h} badRows=${badRows} unreached=[${unreached.join(' ')}] exits=[${exits.join(' ')}] doors=${L.doors.map(d => (d.lock || '-') + '@' + d.x + ',' + d.y).join(' ')}`);
    }
    return out;
  });
  console.log(r.join('\n'));
  await browser.close();
})();
