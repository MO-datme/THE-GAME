const { chromium } = require('playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 960, height: 540 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file:///home/user/the-game/dist/index.html'); await sleep(4000);
  const ev = c => p.evaluate(c).catch(e => 'ERR ' + e.message);
  await ev(`Input.requestLock=()=>{}; Game.noLockHint=true; Game.startNew({name:'VEX',bg:'cop',stats:{STR:6,REF:6,TEC:6,VIT:6,NRV:6},diff:1});`); await sleep(1000);
  await ev(`Game.setState('play')`); await sleep(500);
  await ev(`Overlay.cineQ.length=0; if (Overlay.cine) Overlay._finish(); Overlay.card=null; Overlay.cardQ.length=0; Comms.clear(); if (Story.q) Story.q.length=0;`);
  console.log(await ev(`(() => { const L = Game.level, p = Game.player; let best = null;
    for (let y = 1; y < L.h - 1; y++) for (let x = 1; x < L.w - 1; x++) { const t = L.T(x, y); if (t.solid || t.c == null || t.doorRef) continue;
      const h = t.c - (t.f || 0); if (!best || h < best.h) best = { x, y, h, c: t.c, f: t.f || 0 }; }
    p.x = best.x + 0.5; p.y = best.y + 0.5; p.z = best.f; p.vz = 0; window.__log = []; window.__best = best;
    const o = Game.updateCamera.bind(Game); Game.updateCamera = dt => { o(dt); __log.push([+p.z.toFixed(3), +R.camera.position.y.toFixed(3), +L.ceilNear(R.camera.position.x, R.camera.position.z, 0.16).toFixed(3)]); };
    return JSON.stringify(best); })()`));
  await sleep(300);
  await ev(`Game.player.vz = 5.4; Game.player.airTop = Game.player.z; __log.length = 0;`);
  await sleep(1500);
  console.log(await ev(`(() => { const l = __log; let mz = 0, worst = 9; for (const [z, cy, c] of l) { mz = Math.max(mz, z); worst = Math.min(worst, c - cy); } return JSON.stringify({ n: l.length, maxZ: mz, minGapToCeil: worst, sample: l.filter((_, i) => i % 6 == 0).slice(0, 14) }); })()`));
  await p.screenshot({ path: '/tmp/jt.png' });
  console.log('errs', errs.slice(0, 5)); await b.close();
})();
