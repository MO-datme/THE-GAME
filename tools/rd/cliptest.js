// Near-plane clip test: worst-case poses (FOV 130, dash kick, shake, looking up) under the lowest ceiling and in a corner,
// at 16:9, 32:9 and portrait. Counts near-plane corners inside walls or above ceilings; both should be 0.
// usage: node cliptest.js [path/to/dist/index.html]
const { chromium } = require('playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [W, H] of [[1280, 720], [1920, 540], [540, 960]]) {
    const p = await b.newPage({ viewport: { width: W, height: H } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + (process.argv[2] || "/home/user/the-game/dist/index.html") + '?art=1'); await sleep(3000);
    const ev = c => p.evaluate(c).catch(e => 'ERR ' + e.message);
    await ev(`Input.requestLock=()=>{}; Game.noLockHint=true; Game.startNew({name:'VEX',bg:'cop',stats:{STR:6,REF:6,TEC:6,VIT:6,NRV:6},diff:1});`); await sleep(800);
    await ev(`Game.setState('play')`); await sleep(400);
    await ev(`Overlay.cineQ.length=0; if (Overlay.cine) Overlay._finish(); Overlay.card=null; Overlay.cardQ.length=0; Comms.clear(); if (Story.q) Story.q.length=0; Game.settings.fov=130; Game.applySettings();`);
    // synthetic, deterministic: call updateCamera directly many times in worst-case poses, measure near-plane corners
    const r = await ev(`(() => { const G = Game, L = G.level, p = G.player, C = R.camera; let ceilHits = 0, wallHits = 0, n = 0;
      const corners = () => { C.updateMatrixWorld(); C.updateProjectionMatrix(); const o = []; for (const sx of [-1,1]) for (const sy of [-1,1]) o.push(new THREE.Vector3(sx, sy, -1).unproject(C)); return o; };
      let low = null, corner = null;
      for (let y = 1; y < L.h - 1; y++) for (let x = 1; x < L.w - 1; x++) { const t = L.T(x, y); if (t.solid || t.c == null || t.doorRef) continue;
        const h = t.c - (t.f || 0); if (!low || h < low.h) low = { x, y, h, f: t.f || 0 };
        if (!corner && L.T(x-1,y).solid && L.T(x,y-1).solid && L.T(x+1,y).c != null && !L.T(x+1,y).solid) corner = { x, y, f: t.f || 0 }; }
      const run = (px, py, pz, cases) => { for (const [a, pitch, shake, dash] of cases) { p.x = px; p.y = py; p.z = pz; p.a = a; p.pitch = pitch; G.shake = shake; p.dashT = dash ? 0.1 : 0; G.fovKick = dash ? 9 : 0; G._fovBase = undefined;
        for (let k = 0; k < 40; k++) { G.updateCamera(1/60); G.shake = shake; G.fovKick = dash ? 9 : 0; n++;
          for (const v of corners()) { const t = L.T(v.x, v.z); if (t.solid || (t.doorRef && t.doorRef.open < .85)) wallHits++; else if (t.c != null && v.y > t.c) ceilHits++; } } } };
      const cases = []; for (const a of [Math.PI, -Math.PI/2, -3*Math.PI/4, 0]) for (const pitch of [0, 0.5, 0.9]) for (const shake of [0, 1.3]) for (const dash of [0, 1]) cases.push([a, pitch, shake, dash]);
      // under the lowest ceiling, eye pushed up as if mid-jump
      if (low) run(low.x + 0.5, low.y + 0.5, low.f + Math.max(0, low.h - 0.45), cases);
      if (corner) run(corner.x + 0.221, corner.y + 0.221, corner.f, cases);
      return JSON.stringify({ n, wallHits, ceilHits, low, corner, fov: C.fov.toFixed(1), aspect: C.aspect.toFixed(2) }); })()`);
    console.log(W + 'x' + H, r, errs.slice(0, 3)); await p.close();
  }
  await b.close();
})();
