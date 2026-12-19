// Float test: nothing in any district hangs in the air.
//   billboards (pickups, props, NPCs, enemies): the lowest opaque texel of the current frame vs the floor under it
//   every built sprite frame (all views): rows of air under the feet
//   decor + Life meshes: a support graph. A primitive is anchored if it sits on the floor (or a low solid's top), hangs
//   from the ceiling or touches a wall face that reaches its height; anything touching an anchored primitive is held
//   too. Whatever is left is floating. Flyers (drones), the holo logo, blowing paper and searchlights are skipped.
// usage: NODE_PATH=$(npm root -g) node tools/test_float.js [levels]   (exits 1 when anything floats)
const { chromium } = require('playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DIST = process.env.DIST || require('path').join(__dirname, '..', 'dist', 'index.html');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  const logs = []; p.on('pageerror', e => logs.push('PAGEERROR ' + e.message));
  await p.goto('file://' + DIST); await sleep(3000);
  const ev = c => p.evaluate(c).catch(e => 'ERR ' + e.message);
  await ev(`Input.requestLock=()=>{}; Game.startNew({name:'VEX',bg:'cop',stats:{STR:6,REF:6,TEC:6,VIT:6,NRV:6},diff:1});`); await sleep(1500);
  await ev(`Game.setState('play'); Overlay.cineQ.length=0; if (Overlay.cine) Overlay._finish(); Overlay.card=null; Overlay.cardQ.length=0; Comms.clear(); HUDFX.wipeT=1;`);
  // instrument: record each decor primitive's bbox + call site
  await ev(`(() => {
    window.__prims = null;
    const orig = THREE.BufferGeometry.prototype.toNonIndexed;
    THREE.BufferGeometry.prototype.toNonIndexed = function () {
      const r = orig.call(this);
      if (window.__prims) { this.computeBoundingBox(); const bb = this.boundingBox; const st = (new Error().stack || '').split('\\n');
        const site = st.slice(2, 6).map(s => (s.match(/:(\\d+):\\d+\\)?$/) || [])[1]).join('<');
        window.__prims.push({ a: [bb.min.x, bb.min.y, bb.min.z], b: [bb.max.x, bb.max.y, bb.max.z], site }); }
      return r; };
    const ob = Decor.build; Decor.build = function (L, s) { window.__prims = []; try { return ob.call(this, L, s); } finally { window.__decor = window.__prims; window.__prims = null; } };
  })()`);
  const levels = (process.argv[2] || 'rustline,market,drain,tower,terrace').split(',');
  let total = 0;
  for (const lv of levels) {
    await ev(`Game.loadLevel('${lv}')`); await sleep(1200);
    await ev(`Game.setState('play'); Overlay.cineQ.length=0; if (Overlay.cine) Overlay._finish(); Overlay.card=null; Comms.clear(); for (const e of Game.enemies) { e.update && 0; }`);
    await sleep(600);
    const r = await ev(`(() => {
      const L = Game.level, out = { sprites: [], decor: [] };
      // ---------- billboards ----------
      const alphaBottom = img => { if (!img) return null; if (img.__ab !== undefined) return img.__ab; let c = img;
        if (!(img instanceof HTMLCanvasElement)) { c = document.createElement('canvas'); c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height; c.getContext('2d').drawImage(img, 0, 0); }
        const W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data; let yb = 0;
        for (let y = H - 1; y >= 0 && !yb; y--) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 40) { yb = y + 1; break; }
        return img.__ab = (H - yb) / H; };
      const ents = [['pickup', Game.pickups], ['prop', Game.props], ['npc', Game.npcs], ['enemy', Game.enemies]];
      for (const [k, arr] of ents) for (const e of arr || []) {
        if (!e.mesh || e.remove) continue;
        if (e.fly) continue;
        const m = e.mesh, gp = m.geometry.parameters || {}, h = (gp.height || 1) * m.scale.y;
        const tex = m.material.uniforms && m.material.uniforms.map && m.material.uniforms.map.value;
        const pad = alphaBottom(tex && tex.image) || 0;
        const fl = L.floorAt(e.x, e.y), vis = m.position.y + pad * h, gap = vis - fl;
        out.sprites.push({ k, id: e.propId || e.npc || e.type || (e.data && (e.data.item || e.data.ammo || (e.data.weapon && 'w_' + e.data.weapon) || (e.data.creds && 'creds'))), x: +e.x.toFixed(2), y: +e.y.toFixed(2), gap: +gap.toFixed(3), pad: +(pad * h).toFixed(3), zOff: +(e.zOff || 0).toFixed(3) });
      }
      // also every enemy/npc frame & view: worst padding
      // ---------- decor support graph ----------
      const P = (window.__decor || []).slice();
      if (Life.root) Life.root.traverse(o => { if (!o.isMesh || !o.visible) return; const gt = o.geometry.type, gp = o.geometry.parameters || {};
        if (gt === 'TorusKnotGeometry' || (gt === 'PlaneGeometry' && gp.width < 0.3) || (gt === 'CylinderGeometry' && gp.height > 30)) return;   // holo logo, blowing paper, searchlights
        let top = o; while (top.parent && top.parent !== Life.root) top = top.parent; if (!top.visible) return;
        const bb = new THREE.Box3().setFromObject(o); P.push({ a: [bb.min.x, bb.min.y, bb.min.z], b: [bb.max.x, bb.max.y, bb.max.z], site: 'life:' + gt + (top !== o ? '/grp' + top.children.length : ' s' + o.scale.toArray().map(v => +v.toFixed(2)).join(',')) }); });
      const anchored = q => {
        const cx = (q.a[0] + q.b[0]) / 2, cz = (q.a[2] + q.b[2]) / 2, T = L.T(Math.floor(cx), Math.floor(cz));
        const f = T.solid ? (T.h || 0) : (T.f || 0);
        if (q.a[1] <= f + 0.03) return true;                            // on the floor (or on a low solid's top)
        if (!T.solid && T.c !== null && T.c !== undefined && q.b[1] >= T.c - 0.05) return true; // hangs from the ceiling
        // touches a solid tile face (walls, low solids) that reaches its height
        for (let z = Math.floor(q.a[2] - 0.06); z <= Math.floor(q.b[2] + 0.06); z++) for (let x = Math.floor(q.a[0] - 0.06); x <= Math.floor(q.b[0] + 0.06); x++) {
          const S = L.T(x, z); if (!S.solid) continue;
          if (q.a[0] - 0.06 <= x + 1 && q.b[0] + 0.06 >= x && q.a[2] - 0.06 <= z + 1 && q.b[2] + 0.06 >= z && (S === L.OOB || q.a[1] <= (S.low ? S.h : Math.max(S.h || 99, !T.solid && T.c != null ? T.c : 0)) + 0.03)) return true;   // a tall wall is drawn up to the room's ceiling
        }
        return false;
      };
      // posters, graffiti and story writing: wall behind the whole sheet (not a crate, not past a short wall's top, not under the floor)
      out.paper = [];
      const paperOK = (x, y, dx, dy, y0, y1) => { const t = L.T(x, y), B = L.T(x + dx, y + dy); if (!B.solid || B === L.OOB) return 'no wall';
        const top = B.low ? B.h : (t.c != null ? t.c : B.h); if (y1 > top + 0.02) return 'above wall ' + (y1 - top).toFixed(2); if (y0 < (t.f || 0) - 0.02) return 'below floor'; return null; };
      for (const r of Decor.posterLog || []) { if (L.T(r[0] + r[2], r[1] + r[3]).low) { out.paper.push({ k: 'poster on low', at: r.slice(0, 4) }); continue; } const e = paperOK(...r); if (e) out.paper.push({ k: 'poster ' + e, at: r.slice(0, 4) }); }
      for (const it of Decor.storyItems || []) { if (it.low || it.blade) continue; const e = paperOK(Math.floor(it.x), Math.floor(it.z), it.dx, it.dy, it.y - it.h / 2, it.y + it.h / 2); if (e) out.paper.push({ k: 'story ' + it.e.st + ' ' + e, at: [Math.floor(it.x), Math.floor(it.z), it.dx, it.dy] }); }
      const n = P.length, grid = new Map(), key = (x, z) => x + ',' + z;
      P.forEach((q, i) => { for (let z = Math.floor(q.a[2]); z <= Math.floor(q.b[2]); z++) for (let x = Math.floor(q.a[0]); x <= Math.floor(q.b[0]); x++) { const k = key(x, z); (grid.get(k) || grid.set(k, []).get(k)).push(i); } });
      const touch = (p, q, e = 0.015) => p.a[0] - e <= q.b[0] && q.a[0] - e <= p.b[0] && p.a[1] - e <= q.b[1] && q.a[1] - e <= p.b[1] && p.a[2] - e <= q.b[2] && q.a[2] - e <= p.b[2];
      const ok = new Uint8Array(n), stack = [];
      P.forEach((q, i) => { if (anchored(q)) { ok[i] = 1; stack.push(i); } });
      while (stack.length) { const i = stack.pop(), q = P[i];
        for (let z = Math.floor(q.a[2]); z <= Math.floor(q.b[2]); z++) for (let x = Math.floor(q.a[0]); x <= Math.floor(q.b[0]); x++) for (const j of grid.get(key(x, z)) || []) if (!ok[j] && touch(q, P[j])) { ok[j] = 1; stack.push(j); } }
      const bySite = {};
      P.forEach((q, i) => { if (ok[i]) return; const T = L.T(Math.floor((q.a[0]+q.b[0])/2), Math.floor((q.a[2]+q.b[2])/2)); const gap = q.a[1] - (T.f || 0);
        const s = bySite[q.site] || (bySite[q.site] = { site: q.site, n: 0, maxGap: 0, ex: null }); s.n++; if (gap > s.maxGap) { s.maxGap = +gap.toFixed(3); s.ex = [+(q.a[0]).toFixed(2), +(q.a[1]).toFixed(2), +(q.a[2]).toFixed(2)]; } });
      out.decor = Object.values(bySite).sort((a, b) => b.n - a.n);
      out.decorN = n;
      // every built frame of every cached sprite (all views): air under the feet, in canvas rows
      out.frames = [];
      for (const k in Sprites.cache) { const o = Sprites.cache[k]; if (!o || !o.views) continue; for (let v = 0; v < 5; v++) { if (!o.omni || v === 0) try { o.view(v); } catch (e) {} const fr = o.views[v]; if (!fr) continue;
        fr.forEach((t, f) => { if (!t || !t.image || !t.image.getContext) return; const c = t.image, W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data; let yb = 0;
          for (let y = H - 1; y >= 0 && !yb; y--) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 40) { yb = y + 1; break; }
          if (H - yb > 2) out.frames.push(k + ' v' + v + ' f' + f + ' air ' + (H - yb) + '/' + H); }); } }
      return out; })()`);
    if (typeof r === 'string') { console.log(lv, r); continue; }
    const fl = r.sprites.filter(s => s.gap > 0.03);
    console.log(`\n=== ${lv}: ${r.sprites.length} billboards, ${fl.length} float >3cm; decor prims ${r.decorN}, unsupported decor/life call sites ${r.decor.length}, paper off its wall ${r.paper.length}`);
    for (const q of r.paper.slice(0, 20)) console.log('  PAPER', JSON.stringify(q));
    for (const s of fl.slice(0, 40)) console.log('  SPRITE', JSON.stringify(s));
    for (const d of r.decor.slice(0, 40)) console.log('  DECOR', JSON.stringify(d));
    r.frames.sort((a, b) => +b.split('air ')[1].split('/')[0] - +a.split('air ')[1].split('/')[0]);
    if (r.frames.length) console.log('  FRAMES with air under the feet', r.frames.length, JSON.stringify(r.frames.slice(0, 14)));
    total += fl.length + r.decor.reduce((a, d) => a + d.n, 0) + r.frames.length + r.paper.length;
  }
  console.log('\nTOTAL floating', total);
  if (logs.length) console.log(logs.slice(0, 10).join('\n'));
  await b.close();
  process.exit(total ? 1 : 0);
})();
