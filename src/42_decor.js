// ===================================================================
// Decor: breaks up the tile grid with non-colliding detail.
// Facade clutter (AC units, pipes, balconies, awnings, neon tubes, blade
// signs), corner pillars, rooftop antennas / billboards / tanks, sagging
// cables across streets, street lamps, debris and neon-reflecting puddles.
// Everything is merged into a handful of meshes per material.
// ===================================================================
const Decor = {
  posterTex: null,
  // 4x4 atlas: 0-7 posters, 8-11 neon graffiti tags, 12-15 corporate (Helix) signage
  makePosters() {
    const S = 128, cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S * 4;
    const g = cv.getContext('2d'); const rnd = mulberry(4242); const pk = a => a[Math.floor(rnd() * a.length)];
    const font = (px, w = 'bold') => `${w} ${px}px "IBM Plex Mono","DejaVu Sans Mono",monospace`;
    const posters = [['ROT', '#a8ff3c', '#1a2010'], ['OBEY\nTHE WARD', '#ffd040', '#202020'], ['MISSING', '#f0f0f0', '#802020'], ['HELIX\nLIES', '#ff4fb0', '#101018'], ['NOODLE\n2CR', '#ffb340', '#601010'], ['WANTED', '#202020', '#d8c8a0'], ['SYNTH\nLOVE', '#40e0ff', '#301040'], ['VOTE\nKADE', '#e8eef4', '#203a5a']];
    posters.forEach(([txt, fg, bg], i) => {
      const x = (i % 4) * S, y = Math.floor(i / 4) * S, px = x + 8, py = y + 4, w = S - 16, h = S - 8;
      g.fillStyle = bg; g.fillRect(px, py, w, h);
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      const lines = txt.split('\n'); g.font = font(lines.length > 1 ? 24 : 28);
      lines.forEach((l, j) => g.fillText(l, x + S / 2, py + 22 + j * 26));
      if (txt === 'MISSING' || txt === 'WANTED') { g.fillStyle = txt === 'WANTED' ? '#504030' : '#c0c0c0'; g.beginPath(); g.ellipse(x + S / 2, py + 80, 20, 25, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = bg; g.fillRect(x + S / 2 - 12, py + 72, 8, 4); g.fillRect(x + S / 2 + 4, py + 72, 8, 4); }
      else { g.globalAlpha = 0.6; for (let k = 0; k < 6; k++) g.fillRect(px + 10, py + 64 + k * 9, w - 20 - rnd() * 30, 3); g.globalAlpha = 1; }
      // torn corner + grime
      g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(px + w - 14 - rnd() * 10, py + h - 16, 30, 20);
      for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.25})`; g.fillRect(px + rnd() * w, py + rnd() * h, 2 + rnd() * 6, 2 + rnd() * 6); }
    });
    const tags = [['KRSH', '#ff4fb0'], ['B L O O M', '#a8ff3c'], ['RUST 4EVA', '#40e0ff'], ['NO GODS', '#ffc040']];
    tags.forEach(([txt, col], i) => {
      const k = 8 + i, x = (k % 4) * S, y = Math.floor(k / 4) * S;
      g.save(); g.translate(x + S / 2, y + S / 2); g.rotate((rnd() - 0.5) * 0.3);
      g.font = font(txt.length > 6 ? 20 : 34); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 6; g.strokeStyle = '#000'; g.strokeText(txt, 0, 0); g.fillStyle = col; g.fillText(txt, 0, 0);
      g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.moveTo(-50, 22); g.quadraticCurveTo(0, 34, 50, 18); g.stroke();
      for (let d = 0; d < 5; d++) g.fillRect(-40 + rnd() * 80, 8, 2, 8 + rnd() * 20); // drips
      g.restore();
    });
    const corp = [['HELIX', '#30e8ff'], ['BIO-\nSAFETY', '#ffc040'], ['LEVEL\n04', '#e8eef4'], ['AUTH\nONLY', '#ff5040']];
    corp.forEach(([txt, col], i) => {
      const k = 12 + i, x = (k % 4) * S, y = Math.floor(k / 4) * S;
      g.fillStyle = '#e8ecf0'; g.fillRect(x + 6, y + 20, S - 12, S - 40); g.fillStyle = '#202830'; g.fillRect(x + 6, y + 20, S - 12, 14);
      g.fillStyle = col === '#e8eef4' ? '#203040' : col; g.font = font(22); g.textAlign = 'center'; g.textBaseline = 'middle';
      txt.split('\n').forEach((l, j) => g.fillText(l, x + S / 2, y + 56 + j * 24));
    });
    const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
    return t;
  },
  build(L, scene) {
    const rnd = mulberry(strHash(L.def.id + '_decor'));
    const R1 = () => rnd(), RR = (a, b) => a + (b - a) * rnd(), pk = a => a[Math.floor(rnd() * a.length)];
    const outdoor = !!L.def.sky, lid = L.def.id, clean = lid === 'terrace';
    const groups = {};
    const NEONS = [0x40e0ff, 0xff4fb0, 0xffb340, 0xa8ff3c, 0xc070ff, 0xff5040];
    const lightAt = (x, y) => { const t = L.T(Math.floor(x), Math.floor(y)); const b = hexToArr(t.lth || t.lf || 0x606060); const p = L.L ? L.L(Math.floor(x), Math.floor(y)) : [0, 0, 0]; return clamp((b[0] + b[1] + b[2]) / 3 * 1.4 + (p[0] + p[1] + p[2]) * 0.25, 0.3, 1.2); };
    const add = (geo, col, m, emis, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const mtx = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
      const g = geo.clone().applyMatrix4(mtx).toNonIndexed();
      const lit = emis ? 1 : Math.max(lightAt(x, z), Decor._litMin || 0);
      if (emis && m === MAT.NEON && outdoor && typeof Weather !== 'undefined' && Weather.neonSpots.length < 400 && y > 0.8) { const tt = L.T(Math.floor(x), Math.floor(z)); if (!tt.solid && (tt.c === null || tt.c === undefined)) { const c = hexToArr(col); Weather.neonSpots.push([x, z, y, c[0], c[1], c[2]]); } }
      const key = (emis ? 'e' : 'l') + '_' + m + '_' + (emis ? col : mulCol(col, Math.round(lit * 8) / 8));
      (groups[key] = groups[key] || { col: emis ? col : mulCol(col, Math.round(lit * 8) / 8), m, emis, geos: [] }).geos.push(g);
    };
    const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8), PLANE = new THREE.PlaneGeometry(1, 1);
    const box = (w, h, d, x, y, z, col, m = MAT.METAL, emis = false, ry = 0, rx = 0, rz = 0) => add(BOX, col, m, emis, x, y, z, rx, ry, rz, w, h, d);
    const cyl = (r, h, x, y, z, col, m = MAT.METAL, emis = false, rx = 0, rz = 0) => add(CYL, col, m, emis, x, y, z, rx, 0, rz, r * 2, h, r * 2);
    const W = L.w, H = L.h;
    if (typeof Weather !== 'undefined') Weather.neonSpots = [];
    try { Decor.storyPlan(L, rnd); } catch (e) { console.warn('story plan', e); Decor.storyItems = []; Decor.storyOcc = new Set(); }
    const occ = Decor.storyOcc || new Set();
    const open = (x, y) => { const t = L.T(x, y); return t && !t.solid && t !== L.OOB; };
    const isBld = t => t.solid && t.wall && (t.wall.startsWith('bld') || t.wall === 'brick' || t.wall === 'concrete' || t.wall === 'metal' || t.wall === 'helix' || t.wall === 'sewer' || t.wall === 'tech');
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = L.T(x, y);
      if (!t.solid) {
        const f = t.f || 0, ceil = (t.c === null || t.c === undefined) ? null : t.c;
        const top = ceil ?? 9;
        // ---- wall-attached clutter on each adjacent solid face ----
        for (const [dx, dy] of dirs) {
          const B = L.T(x + dx, y + dy); if (!isBld(B)) continue;
          if (occ.has(x + ',' + y + ',' + dx + ',' + dy)) continue;
          const wallTop = Math.min(ceil !== null ? ceil : 99, B.h || 0);   // a partition under a high ceiling stops at its own top
          // face plane position & along-axis
          const fx = x + 0.5 + dx * 0.5, fz = y + 0.5 + dy * 0.5;
          const ax = dy !== 0 ? 1 : 0, az = dx !== 0 ? 1 : 0; // along-wall axis
          const nx = -dx, nz = -dy;                         // normal into the open tile
          const along = RR(-0.32, 0.32);
          const px = fx + ax * along, pz = fz + az * along;
          const ry = dx !== 0 ? Math.PI / 2 : 0;   // turns a box's x size onto the along-wall axis
          const r = R1();
          if (clean && !(r >= 0.26 && r < 0.42)) continue; // the Lid: no pipes, no AC, no buzzing tubes
          if (r < 0.14 && wallTop > f + 2.2) { // AC unit with fan grille
            const hy = RR(f + 1.7, Math.min(wallTop - 0.4, f + 4));
            box(0.42, 0.32, 0.26, px + nx * 0.13, hy, pz + nz * 0.13, 0x7a8088, MAT.METAL, false, ry);
            box(0.3, 0.22, 0.02, px + nx * 0.27, hy, pz + nz * 0.27, 0x30343a, MAT.METAL, false, ry);
            box(0.06, 0.4, 0.06, px + nx * 0.05, hy - 0.36, pz + nz * 0.05, 0x505860);
          } else if (r < 0.26) { // vertical pipes / conduit bundle
            const n = 1 + Math.floor(R1() * 3);
            for (let i = 0; i < n; i++) cyl(0.035 + R1() * 0.03, wallTop - f, px + ax * i * 0.1 + nx * 0.06, f + (wallTop - f) / 2, pz + az * i * 0.1 + nz * 0.06, pk([0x5a6068, 0x6a5040, 0x3a4048]));
          } else if (r < 0.34 && outdoor && wallTop > f + 3) { // balcony with railing
            const hy = RR(f + 2.4, Math.min(wallTop - 0.6, f + 5));
            box(0.9, 0.07, 0.32, fx + nx * 0.16, hy, fz + nz * 0.16, 0x4a4e58, MAT.METAL, false, ry);
            for (let i = -2; i <= 2; i++) box(0.025, 0.3, 0.025, fx + ax * i * 0.2 + nx * 0.3, hy + 0.17, fz + az * i * 0.2 + nz * 0.3, 0x6a7078);
            box(0.9, 0.025, 0.025, fx + nx * 0.3, hy + 0.32, fz + nz * 0.3, 0x6a7078, MAT.METAL, false, ry);
            if (R1() < 0.5) box(0.3, 0.2, 0.02, fx + nx * 0.02 + ax * 0.2, hy + 0.35, fz + nz * 0.02 + az * 0.2, pk(NEONS), MAT.WINDOW, true, ry); // lit window behind
          } else if (r < 0.42 && outdoor && wallTop > f + 2.1) { // awning (slanted) with neon trim
            const hy = f + RR(1.5, 1.9), col = pk([0x803040, 0x305070, 0x406030, 0x705020, 0x3a3a48]);
            add(BOX, col, MAT.BRICK, false, fx + nx * 0.28, hy, fz + nz * 0.28, dx !== 0 ? 0 : 0.45 * Math.sign(nz), 0, dx !== 0 ? -0.45 * Math.sign(nx) : 0, dx !== 0 ? 0.6 : 0.95, 0.04, dx !== 0 ? 0.95 : 0.6);
            box(dx !== 0 ? 0.03 : 0.95, 0.03, dx !== 0 ? 0.95 : 0.03, fx + nx * 0.55, hy - 0.14, fz + nz * 0.55, pk(NEONS), MAT.NEON, true);
          } else if (r < 0.5) { // vertical neon tube
            const col = pk(NEONS), h0 = f + RR(0.9, 1.6), h1 = Math.min(wallTop - 0.2, h0 + RR(0.8, 2.5));
            if (h1 > h0 + 0.3) box(0.04, h1 - h0, 0.04, px + nx * 0.04, (h0 + h1) / 2, pz + nz * 0.04, col, MAT.NEON, true);
          } else if (r < 0.56 && outdoor && wallTop > f + 2.5) { // blade sign sticking out of the wall
            const col = pk(NEONS), hy = RR(f + 2, Math.min(wallTop - 0.5, f + 4));
            box(dx !== 0 ? 0.5 : 0.05, 0.9, dx !== 0 ? 0.05 : 0.5, px + nx * 0.3, hy, pz + nz * 0.3, 0x15161c, MAT.METAL);
            box(dx !== 0 ? 0.4 : 0.07, 0.75, dx !== 0 ? 0.07 : 0.4, px + nx * 0.3, hy, pz + nz * 0.3, col, MAT.NEON, true);
          } else if (r < 0.6 && wallTop > f + 0.95) { // junction box / vent (only where the wall reaches above it)
            box(0.25, 0.3, 0.1, px + nx * 0.05, f + RR(0.6, Math.min(1.4, wallTop - f - 0.2)), pz + nz * 0.05, pk([0x505a60, 0x6a6a50, 0x404850]), MAT.METAL, false, ry);
          }
        }
        // ---- floor clutter ----
        const fr = R1();
        const nearWall = dirs.some(([dx, dy]) => L.T(x + dx, y + dy).solid);
        if (!clean && !t.liquid && !t.hurt && !t.doorRef && !t.exit) {
          if (outdoor && ceil === null && fr < 0.11) { // neon-reflecting puddle
            const col = pk(NEONS);
            add(PLANE, mulCol(col, 0.42), MAT.LIQUID, true, x + RR(0.25, 0.75), f + 0.012, y + RR(0.25, 0.75), -Math.PI / 2, 0, R1() * 3, RR(0.4, 0.9), RR(0.3, 0.7), 1);
          } else if (fr < 0.17 && nearWall) { // debris pile hugging the wall
            for (let i = 0; i < 3 + R1() * 4; i++) { const dh = RR(0.05, 0.16); box(RR(0.08, 0.25), dh, RR(0.08, 0.25), x + RR(0.15, 0.85), f + dh / 2, y + RR(0.15, 0.85), pk([0x3a3a3e, 0x4a4030, 0x2a3028, 0x505060]), MAT.METAL, false, R1() * 3); }
          } else if (outdoor && ceil === null && fr < 0.205 && nearWall) { // street lamp
            const lx = x + 0.5, lz = y + 0.5; let ox = 0, oz = 0;
            for (const [dx, dy] of dirs) if (L.T(x + dx, y + dy).solid) { ox = dx * 0.38; oz = dy * 0.38; break; }
            cyl(0.04, 3.1, lx + ox, f + 1.55, lz + oz, 0x30343a);
            box(0.5, 0.05, 0.08, lx + ox * 0.4, f + 3.1, lz + oz * 0.4, 0x30343a, MAT.METAL, false, ox !== 0 ? 0 : Math.PI / 2);
            box(0.22, 0.06, 0.14, lx - ox * 0.2, f + 3.05, lz - oz * 0.2, 0xffe0a0, MAT.NEON, true);
          } else if (fr < 0.235 && nearWall) { // crate / barrier / bin
            const k = R1();
            if (k < 0.4) box(0.32, 0.32, 0.32, x + RR(0.2, 0.8), f + 0.16, y + RR(0.2, 0.8), 0x6a5030, MAT.WALL, false, R1());
            else if (k < 0.7) { cyl(0.18, 0.55, x + RR(0.3, 0.7), f + 0.28, y + RR(0.3, 0.7), pk([0x3a5a30, 0x2a3a4a, 0x5a3020])); }
            else box(0.9, 0.35, 0.12, x + 0.5, f + 0.18, y + 0.5, 0xc0a020, MAT.METAL, false, R1() < 0.5 ? 0 : Math.PI / 2);
          }
        }
        // ---- overhead: sagging cables and hanging lanterns across streets ----
        if (outdoor && !clean && ceil === null && R1() < 0.06) {
          for (const [dx, dy] of [[1, 0], [0, 1]]) {
            // find wall-to-wall span through this tile
            let a = 0, b = 0;
            while (a < 8 && open(x - dx * (a + 1), y - dy * (a + 1))) a++;
            while (b < 8 && open(x + dx * (b + 1), y + dy * (b + 1))) b++;
            const span = a + b + 1; if (span < 2 || span > 9) continue;
            const WA = L.T(x - dx * (a + 1), y - dy * (a + 1)), WB = L.T(x + dx * (b + 1), y + dy * (b + 1));
            // both ends must be real walls tall enough to hold the cable (wrecks and low walls left cables hanging in the air)
            if (!WA.solid || !WB.solid || WA.low || WB.low) continue;
            const wTop = Math.min(WA === L.OOB ? 9 : WA.h || 0, WB === L.OOB ? 9 : WB.h || 0);
            if (wTop < 3) continue;
            const sx = x - dx * a + (dx ? 0 : 0.5), sz = y - dy * a + (dy ? 0 : 0.5);
            const ex = x + dx * (b + 1) + (dx ? 0 : 0.5), ez = y + dy * (b + 1) + (dy ? 0 : 0.5);
            const hy = RR(2.8, Math.min(4.2, wTop - 0.1)), sag = RR(0.3, 0.8), segs = Math.max(4, span * 3);
            const ox = dx ? 0 : RR(0.2, 0.8), oz = dy ? 0 : RR(0.2, 0.8);
            const lantern = R1() < 0.6, lc = pk(NEONS);
            for (let i = 0; i < segs; i++) {
              const t0 = i / segs, t1 = (i + 1) / segs;
              const p0 = [lerp(sx, ex, t0) + ox * (dx ? 0 : 0), hy - Math.sin(t0 * Math.PI) * sag, lerp(sz, ez, t0)];
              const p1 = [lerp(sx, ex, t1), hy - Math.sin(t1 * Math.PI) * sag, lerp(sz, ez, t1)];
              const mx = (p0[0] + p1[0]) / 2 + (dx ? 0 : ox - 0.5), my = (p0[1] + p1[1]) / 2, mz = (p0[2] + p1[2]) / 2 + (dy ? 0 : oz - 0.5);
              const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
              const pitch = Math.atan2(p1[1] - p0[1], dx ? (p1[0] - p0[0]) : (p1[2] - p0[2]));
              box(dx ? len : 0.025, 0.025, dy ? len : 0.025, mx, my, mz, 0x15161a, MAT.METAL, false, 0, dy ? -pitch : 0, dx ? pitch : 0);
              if (lantern && i % 3 === 1) { box(0.1, 0.14, 0.1, mx, my - 0.08, mz, lc, MAT.NEON, true); }   // hangs off the cable (was 4 cm under it)
            }
          }
        }
        continue;
      }
      // ---- solid tiles: rooftop silhouettes & corner pillars ----
      if (outdoor && isBld(t) && t.h >= 3) {
        const rr = R1();
        if (rr < 0.05) { // antenna mast with blinking beacon
          const hgt = RR(1.2, 3.2); cyl(0.03, hgt, x + 0.5, t.h + hgt / 2, y + 0.5, 0x40444a);
          box(0.08, 0.08, 0.08, x + 0.5, t.h + hgt, y + 0.5, 0xff2020, MAT.NEON, true);
          box(0.6, 0.02, 0.02, x + 0.5, t.h + hgt * 0.7, y + 0.5, 0x40444a);
        } else if (rr < 0.085) { // water tank
          cyl(0.35, 0.6, x + 0.5, t.h + 0.75, y + 0.5, 0x5a4a3a, MAT.WALL);
          for (const [ox, oz] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) box(0.04, 0.45, 0.04, x + 0.5 + ox, t.h + 0.22, y + 0.5 + oz, 0x30343a);
        } else if (rr < 0.11 && !clean) { // rooftop billboard
          const col = pk(NEONS), ry = R1() < 0.5 ? 0 : Math.PI / 2;
          box(1.6, 0.9, 0.06, x + 0.5, t.h + 0.95, y + 0.5, 0x15161c, MAT.METAL, false, ry);
          box(1.45, 0.75, 0.08, x + 0.5, t.h + 0.95, y + 0.5, col, MAT.NEON, true, ry);
          box(0.05, 0.5, 0.05, x + 0.5, t.h + 0.25, y + 0.5, 0x30343a);
        } else if (rr < 0.16) { // setback block (stepped skyline)
          const sh = RR(0.4, 1.4); box(RR(0.4, 0.9), sh, RR(0.4, 0.9), x + 0.5, t.h + sh / 2, y + 0.5, 0x2a2e38, MAT.WALL);
        }
        // convex street corners get a column so the block outline is not a hard right angle
        for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const sx = cx ? 1 : -1, sy = cy ? 1 : -1;
          if (open(x + sx, y) && open(x, y + sy) && open(x + sx, y + sy) && R1() < 0.7) {
            cyl(0.16, Math.min(t.h, 4.5), x + cx, Math.min(t.h, 4.5) / 2, y + cy, 0x3a3e48, MAT.WALL);
            if (R1() < 0.5) box(0.05, Math.min(t.h, 4.5) - 0.6, 0.05, x + cx + sx * 0.15, Math.min(t.h, 4.5) / 2, y + cy + sy * 0.15, pk(NEONS), MAT.NEON, true);
          }
        }
      }
    }
    // =================================================================
    // District litter & set dressing (static, non-colliding, merged)
    // =================================================================
    {
      const id = L.def.id;
      Decor._litMin = 0.6;
      const SPH = new THREE.SphereGeometry(0.5, 6, 4), TOR = new THREE.TorusGeometry(0.5, 0.18, 5, 10);
      const sph = (r, x, y, z, col, m = MAT.METAL, emis = false, sx = 1, sy = 1, sz = 1) => add(SPH, col, m, emis, x, y, z, 0, R1() * 3, 0, r * 2 * sx, r * 2 * sy, r * 2 * sz);
      const tor = (r, x, y, z, col, m = MAT.METAL, emis = false, rx = Math.PI / 2, ry = 0) => add(TOR, col, m, emis, x, y, z, rx, ry, 0, r * 2, r * 2, r * 2);
      const start = L.marks.find(k => k.m && k.m.player);
      const markAt = new Set(L.marks.map(k => k.x + ',' + k.y));
      const nearDoor = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = L.T(x + i, y + j); if (q.doorRef || q.exit) return true; } return false; };
      const ok = (x, y, big) => {
        const t = L.T(x, y); if (t.solid || t.liquid || t.hurt || t.doorRef || t.exit || t === L.OOB) return false;
        if (start && Math.hypot(x - start.x, y - start.y) < (big ? 2.5 : 1.3)) return false;
        if (nearDoor(x, y)) return false;
        if (big && markAt.has(x + ',' + y)) return false;
        return true;
      };
      const wallDir = (x, y) => { for (const [dx, dy] of dirs) { const B = L.T(x + dx, y + dy); if (B.solid && B !== L.OOB) return [dx, dy]; } return null; };
      // palettes per district
      const PAL = {
        rustline: { bag: [0x3c4838, 0x485058, 0x5c5c48, 0x786445], paper: [0xa8a090, 0x908878, 0xc0b8a0], box: [0x7a5a34, 0x6a4c2c, 0x8a6a40], can: [0x8a3028, 0x34587a, 0x8a8434, 0x3a6a3a, 0x7a7a80] },
        market: { bag: [0x5c3c5c, 0x3c4868, 0x684848], paper: [0x9a8a86, 0x8e8a74, 0x7e8a90], box: [0x8a6a40, 0x7a5030, 0x9a7a4a], can: [0x8a3a62, 0x3a6a78, 0x8a6a30, 0x5a7a34, 0x8a8a88] },
        drain: { bag: [0x3c4828, 0x485838, 0x5c5c38], paper: [0x6a6a50, 0x787857], box: [0x785f3e, 0x786445], can: [0x5a6a40, 0x6a5040, 0x6b786b] },
        tower: { bag: [0x646c78, 0x485058], paper: [0xe8eef4, 0xd0d8e0, 0xf0f0f0], box: [0xb0b8c0, 0x8a9098], can: [0xe0e8f0, 0x40e0ff, 0x9aa4b0] }
      }[id] || null;
      if (PAL) {
        const brass = 0xc8a040;
        for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
          if (!ok(x, y, false)) continue;
          const t = L.T(x, y), f = t.f || 0, indoor = t.c !== null && t.c !== undefined, wd = wallDir(x, y);
          // ---------- small litter: 1-4 bits on most tiles ----------
          const n = R1() < (id === 'tower' ? 0.35 : 0.72) ? 1 + Math.floor(R1() * (id === 'tower' ? 2 : 4)) : 0;
          for (let k = 0; k < n; k++) {
            const px = x + RR(0.08, 0.92), pz = y + RR(0.08, 0.92), r = R1();
            if (r < 0.32) add(PLANE, pk(PAL.paper), MAT.WALL, false, px, f + 0.008, pz, -Math.PI / 2, 0, R1() * 6, RR(0.25, 0.45), RR(0.3, 0.55), 1); // paper / flyers
            else if (r < 0.5) cyl(0.05, 0.16, px, f + 0.05, pz, pk(PAL.can), MAT.METAL, false, Math.PI / 2, R1() * 6);             // can on its side
            else if (r < 0.62) { for (let c = 0; c < 4; c++) box(0.02, 0.02, 0.05, clamp(px + RR(-0.15, 0.15), x + 0.04, x + 0.96), f + 0.008, clamp(pz + RR(-0.1, 0.1), y + 0.04, y + 0.96), brass, MAT.METAL, false, R1() * 6); } // spent casings
            else if (r < 0.74) box(RR(0.12, 0.32), RR(0.05, 0.12), RR(0.12, 0.3), px, f + 0.04, pz, pk([0x707078, 0x786850, 0x505060, 0x5c5c5c]), MAT.METAL, false, R1() * 6); // rubble chunk
            else if (r < 0.82 && id !== 'tower') sph(RR(0.08, 0.15), px, f + 0.04, pz, pk([0x6a5a40, 0x61784b, 0x786f6c]), MAT.WALL, false, 1, 0.4, 1); // food scrap / mush
            else if (r < 0.9) { // floor cable snaking
              let cx = px, cz = pz, a = R1() * 6;
              for (let s = 0; s < 5; s++) { const nx2 = cx + Math.cos(a) * 0.16, nz2 = cz + Math.sin(a) * 0.16; box(0.17, 0.03, 0.03, (cx + nx2) / 2, f + 0.01, (cz + nz2) / 2, pk([0x282830, 0x485868, 0x784040]), MAT.METAL, false, -a); cx = nx2; cz = nz2; a += RR(-0.8, 0.8); }
            } else if (id !== 'tower') { box(0.26, 0.02, 0.17, px, f + 0.01, pz, 0x646c78, MAT.METAL, false, R1() * 6); box(0.21, 0.024, 0.13, px, f + 0.016, pz, mulCol(pk(NEONS), 0.35), MAT.WINDOW, true, R1() * 6); } // dead phone / tablet glow
          }
          // ---------- medium / large set dressing ----------
          const big = ok(x, y, true);
          const q = R1();
          if (!big) continue;
          if (id === 'rustline' || id === 'market') {
            if (wd && q < 0.07) { // trash bag pile against the wall
              const bx = x + 0.5 + wd[0] * 0.28, bz = y + 0.5 + wd[1] * 0.28;
              for (let b = 0; b < 2 + R1() * 4; b++) sph(RR(0.13, 0.2), bx + RR(-0.25, 0.25), f + 0.12 + (b > 2 ? 0.14 : 0), bz + RR(-0.25, 0.25), pk(PAL.bag), MAT.WALL, false, 1, 0.75, 1);
            } else if (wd && q < 0.12) { // cardboard boxes stacked
              const bx = x + 0.5 + wd[0] * 0.25, bz = y + 0.5 + wd[1] * 0.25;
              let sy = f, ls = 0.4; for (let b = 0; b < 1 + R1() * 3; b++) { const s = Math.min(ls, RR(0.2, 0.34)), j = b ? 0.04 : 0.15; box(s, s * 0.8, s, bx + RR(-j, j), sy + s * 0.4, bz + RR(-j, j), pk(PAL.box), MAT.WALL, false, R1()); sy += s * 0.8; ls = s; }
            } else if (q < 0.145 && !indoor) { // tyre(s)
              tor(0.16, x + RR(0.3, 0.7), f + 0.04, y + RR(0.3, 0.7), 0x38383c, MAT.METAL);
              if (R1() < 0.5) tor(0.16, x + RR(0.3, 0.7), f + 0.1, y + RR(0.3, 0.7), 0x48484c, MAT.METAL);
            } else if (q < 0.16 && !indoor) { // abandoned shopping cart (tipped sometimes)
              const cx2 = x + 0.5, cz2 = y + 0.5, ry = R1() * 6, tip = R1() < 0.4 ? 1.3 : 0, M = 0x8a9098;
              // parts in cart space (x along the cart, y up), tipped about the cart's long axis, then yawed; the whole cart
              // is dropped so its lowest corner is on the floor (before, a tipped cart's parts each turned about their own
              // centres and hung in the air, and the wheels were not turned with the basket)
              const parts = [[0.5, 0.02, 0.32, 0, 0.32, 0], [0.5, 0.25, 0.02, 0, 0.45, 0.16], [0.5, 0.25, 0.02, 0, 0.45, -0.16], [0.02, 0.25, 0.32, 0.25, 0.45, 0], [0.02, 0.25, 0.32, -0.25, 0.45, 0], [0.03, 0.42, 0.03, -0.28, 0.32, 0.1]];
              for (const [ox, oz] of [[0.2, 0.13], [0.2, -0.13], [-0.2, 0.13], [-0.2, -0.13]]) parts.push([0.025, 0.25, 0.025, ox, 0.19, oz], [0.06, 0.08, 0.025, ox, 0.04, oz]);   // legs + wheels
              const ct = Math.cos(tip), st = Math.sin(tip), tz = (ox, oy) => [ox * ct - oy * st, ox * st + oy * ct];
              let low = 9; for (const [w, h, d, ox, oy] of parts) for (const sx of [-1, 1]) for (const sy of [-1, 1]) low = Math.min(low, tz(ox + sx * w / 2, oy + sy * h / 2)[1]);
              for (const [w, h, d, ox, oy, oz] of parts) { const [px, py] = tz(ox, oy); add(BOX, M, MAT.METAL, false, cx2 + Math.cos(ry) * px - Math.sin(ry) * oz, f + py - low, cz2 + Math.sin(ry) * px + Math.cos(ry) * oz, 0, -ry, tip, w, h, d); }
            } else if (wd && q < 0.18) { // vending machine
              const bx = x + 0.5 + wd[0] * 0.3, bz = y + 0.5 + wd[1] * 0.3, ry = wd[0] !== 0 ? Math.PI / 2 : 0, col = pk(NEONS);
              box(0.55, 1.15, 0.38, bx, f + 0.575, bz, pk([0x646c78, 0x782f43, 0x2f5078]), MAT.ROBOT, false, ry);
              box(0.4, 0.7, 0.02, bx - wd[0] * 0.2, f + 0.72, bz - wd[1] * 0.2, mulCol(col, 0.75), MAT.WINDOW, true, ry);
              box(0.4, 0.06, 0.02, bx - wd[0] * 0.2, f + 1.05, bz - wd[1] * 0.2, col, MAT.NEON, true, ry);
              box(0.12, 0.08, 0.02, bx - wd[0] * 0.2, f + 0.25, bz - wd[1] * 0.2, 0x282828, MAT.METAL, false, ry);
            } else if (q < 0.2 && !indoor) { // broken screen leaning / face down
              // the glass sits on the frame's face (it used to get its own spot and turn, and hovered next to it)
              const sx2 = x + RR(0.3, 0.7), sz2 = y + RR(0.3, 0.7), sry = R1() * 6, tl = 0.35, nx2 = Math.cos(tl) * Math.sin(sry), ny2 = -Math.sin(tl), nz2 = Math.cos(tl) * Math.cos(sry);
              box(0.45, 0.32, 0.03, sx2, f + 0.15, sz2, 0x485058, MAT.METAL, false, sry, tl);
              box(0.4, 0.27, 0.01, sx2 + nx2 * 0.02, f + 0.15 + ny2 * 0.02, sz2 + nz2 * 0.02, mulCol(pk(NEONS), 0.3), MAT.WINDOW, true, sry, tl);
            } else if (wd && q < 0.24 && id === 'market' && !indoor) { // market stall
              const bx = x + 0.5 + wd[0] * 0.15, bz = y + 0.5 + wd[1] * 0.15, ry = wd[0] !== 0 ? Math.PI / 2 : 0;
              const ax = wd[1] !== 0 ? 1 : 0, az = wd[0] !== 0 ? 1 : 0, nx = -wd[0], nz = -wd[1];
              const cloth = pk([0xc03050, 0x3080c0, 0xd09020, 0x40a060, 0x8040c0, 0xd05020]);
              box(0.95, 0.55, 0.4, bx, f + 0.28, bz, pk([0x785743, 0x616c78, 0x6a5040]), MAT.WALL, false, ry);
              for (const s of [-1, 1]) box(0.04, 1.5, 0.04, bx + ax * s * 0.45 + nx * 0.2, f + 0.75, bz + az * s * 0.45 + nz * 0.2, 0x646c78);
              add(BOX, cloth, MAT.BRICK, false, bx + nx * 0.08, f + 1.55, bz + nz * 0.08, wd[1] !== 0 ? -0.35 * nz : 0, ry, wd[0] !== 0 ? 0.35 * nx : 0, 1.05, 0.03, 0.75);
              for (let g2 = 0; g2 < 7; g2++) { const o = RR(-0.4, 0.4), gx = bx + ax * o + nx * RR(-0.1, 0.12), gz = bz + az * o + nz * RR(-0.1, 0.12); if (R1() < 0.5) { const gr = RR(0.04, 0.07); sph(gr, gx, f + 0.555 + gr * 0.85, gz, pk([0xff6030, 0xffd040, 0x80ff40, 0xff40a0, 0xe0e0e0]), MAT.PICKUP); } else { const gh = RR(0.05, 0.12); box(RR(0.05, 0.1), gh, RR(0.05, 0.1), gx, f + 0.555 + gh / 2, gz, pk([0x40e0ff, 0xc0c0c0, 0xffb340, 0x804020]), MAT.PICKUP); } }
              for (const s of [-0.35, 0, 0.35]) { box(0.08, 0.12, 0.08, bx + ax * s + nx * 0.38, f + 1.32, bz + az * s + nz * 0.38, pk(NEONS), MAT.NEON, true); box(0.01, 0.12, 0.01, bx + ax * s + nx * 0.38, f + 1.44, bz + az * s + nz * 0.38, 0x484848); }
              if (R1() < 0.6) box(0.5, 0.14, 0.02, bx + nx * 0.21, f + 0.42, bz + nz * 0.21, pk(NEONS), MAT.NEON, true, ry); // price strip
            } else if (q < 0.27 && !indoor && id === 'rustline') { // burnt-out barrel / crate cluster
              cyl(0.17, 0.5, x + RR(0.3, 0.7), f + 0.25, y + RR(0.3, 0.7), pk([0x785038, 0x687078, 0x783c28]), MAT.METAL);
              box(0.3, 0.2, 0.3, x + RR(0.3, 0.7), f + 0.1, y + RR(0.3, 0.7), 0x785c39, MAT.WALL, false, R1());
            } else if (indoor && q < 0.3) { // interior: chair, table, mattress
              const k = R1();
              if (k < 0.35) { const cx2 = x + RR(0.3, 0.7), cz2 = y + RR(0.3, 0.7); box(0.28, 0.04, 0.28, cx2, f + 0.3, cz2, 0x786450, MAT.WALL); box(0.28, 0.3, 0.04, cx2, f + 0.45, cz2 + 0.12, 0x786450, MAT.WALL); for (const [ox, oz] of [[0.12, 0.12], [-0.12, 0.12], [0.12, -0.12], [-0.12, -0.12]]) box(0.03, 0.3, 0.03, cx2 + ox, f + 0.15, cz2 + oz, 0x646c78); }
              else if (k < 0.65) { const cx2 = x + 0.5, cz2 = y + 0.5; box(0.6, 0.04, 0.45, cx2, f + 0.55, cz2, 0x6a5a48, MAT.WALL); for (const [ox, oz] of [[0.26, 0.18], [-0.26, 0.18], [0.26, -0.18], [-0.26, -0.18]]) box(0.04, 0.55, 0.04, cx2 + ox, f + 0.27, cz2 + oz, 0x646c78); cyl(0.04, 0.1, cx2 + 0.1, f + 0.62, cz2, pk(PAL.can)); add(PLANE, pk(PAL.paper), MAT.WALL, false, cx2 - 0.1, f + 0.575, cz2, -Math.PI / 2, 0, R1(), 0.2, 0.26, 1); }
              else box(0.7, 0.1, 0.4, x + 0.5, f + 0.05, y + 0.5, pk([0x6a6a8a, 0x8a6a6a, 0x5a7a6a]), MAT.WALL, false, R1() * 0.5);
            }
          } else if (id === 'drain') {
            if (wd && q < 0.1) { // horizontal pipes along the wall with valve wheel
              const ax = wd[1] !== 0 ? 1 : 0, az = wd[0] !== 0 ? 1 : 0, bx = x + 0.5 + wd[0] * 0.38, bz = y + 0.5 + wd[1] * 0.38, hy = f + RR(0.4, 1.1), col = pk([0x78644d, 0x64786b, 0x6a3a28]);
              cyl(0.07, 1.0, bx, hy, bz, col, MAT.METAL, false, az ? Math.PI / 2 : 0, ax ? Math.PI / 2 : 0);
              for (const s2 of [-0.35, 0.35]) box(ax ? 0.04 : 0.1, 0.16, az ? 0.04 : 0.1, bx + ax * s2 + wd[0] * 0.07, hy, bz + az * s2 + wd[1] * 0.07, 0x3a3a3e);   // wall brackets
              if (R1() < 0.5) { const b2x = x + 0.5 + wd[0] * 0.45, b2z = y + 0.5 + wd[1] * 0.45; cyl(0.045, 1.0, b2x, hy + 0.2, b2z, mulCol(col, 0.8), MAT.METAL, false, az ? Math.PI / 2 : 0, ax ? Math.PI / 2 : 0); }
              if (R1() < 0.4) tor(0.09, bx - wd[0] * 0.1, hy, bz - wd[1] * 0.1, 0xa02020, MAT.METAL, false, 0, wd[0] !== 0 ? Math.PI / 2 : 0);
            } else if (q < 0.16) { // sludge drums, glowing lids
              const cx2 = x + RR(0.3, 0.7), cz2 = y + RR(0.3, 0.7), tipped = R1() < 0.3;
              if (tipped) { cyl(0.16, 0.48, cx2, f + 0.16, cz2, pk([0x50782f, 0x78642f]), MAT.METAL, false, Math.PI / 2, R1()); add(PLANE, 0x6aff30, MAT.BLOOM, true, cx2 + 0.3, f + 0.01, cz2, -Math.PI / 2, 0, R1(), 0.5, 0.35, 1); }
              else { cyl(0.16, 0.48, cx2, f + 0.24, cz2, pk([0x50782f, 0x78642f, 0x785038]), MAT.METAL); cyl(0.13, 0.02, cx2, f + 0.49, cz2, 0x8aff40, MAT.BLOOM, true); }
            } else if (q < 0.22) { // bones
              const cx2 = x + RR(0.3, 0.7), cz2 = y + RR(0.3, 0.7);
              for (let b = 0; b < 4; b++) cyl(0.015, RR(0.15, 0.3), cx2 + RR(-0.15, 0.15), f + 0.02, cz2 + RR(-0.15, 0.15), 0xd8d0b8, MAT.HUMAN, false, Math.PI / 2, R1() * 6);
              if (R1() < 0.5) { sph(0.07, cx2, f + 0.06, cz2, 0xe0d8c0, MAT.HUMAN); box(0.05, 0.02, 0.02, cx2 + 0.03, f + 0.07, cz2 - 0.06, 0x282828); }
            } else if (q < 0.28 && (wd || q < 0.24)) { // glowing fungus cluster (floor or wall foot)
              const col = pk([0xa8ff3c, 0xc070ff, 0x40ffc0]), cx2 = x + (wd ? 0.5 + wd[0] * 0.4 : RR(0.3, 0.7)), cz2 = y + (wd ? 0.5 + wd[1] * 0.4 : RR(0.3, 0.7));
              for (let b = 0; b < 3 + R1() * 5; b++) { const h2 = RR(0.05, 0.22), gx = cx2 + RR(-0.15, 0.15), gz = cz2 + RR(-0.15, 0.15); cyl(0.012, h2, gx, f + h2 / 2, gz, 0x6a6050, MAT.CREATURE); sph(RR(0.02, 0.04), gx, f + h2, gz, col, MAT.BLOOM, true, 1, 0.5, 1); }
            } else if (q < 0.36) { // rusted grate panel on the floor
              const cx2 = x + 0.5, cz2 = y + 0.5;
              for (let b = 0; b < 5; b++) box(0.6, 0.02, 0.04, cx2, f + 0.01, cz2 - 0.2 + b * 0.1, 0x78502f, MAT.METAL);
            }
          } else if (id === 'tower') {
            if (!indoor && q < 0.05) { box(0.5, 0.5, 0.5, x + 0.5, f + 0.25, y + 0.5, 0x616c78, MAT.ROBOT); continue; }
            if (wd && q < 0.08) { // server rack with LED rows
              const bx = x + 0.5 + wd[0] * 0.28, bz = y + 0.5 + wd[1] * 0.28, ry = wd[0] !== 0 ? Math.PI / 2 : 0, top = Math.min(1.25, (t.c || 2) - f - 0.05);
              box(0.55, top, 0.4, bx, f + top / 2, bz, 0x303844, MAT.ROBOT, false, ry);
              for (let r2 = 0; r2 < 7; r2++) box(0.42, 0.025, 0.01, bx - wd[0] * 0.205, f + 0.15 + r2 * top * 0.13, bz - wd[1] * 0.205, R1() < 0.7 ? pk([0x40e0ff, 0x40ff90, 0xffc040]) : 0xff3030, MAT.NEON, true, ry);
            } else if (wd && q < 0.15) { // lab bench with monitor, flasks, papers
              const bx = x + 0.5 + wd[0] * 0.22, bz = y + 0.5 + wd[1] * 0.22, ry = wd[0] !== 0 ? Math.PI / 2 : 0, ax = wd[1] !== 0 ? 1 : 0, az = wd[0] !== 0 ? 1 : 0;
              box(0.95, 0.05, 0.45, bx, f + 0.55, bz, 0xd8dee4, MAT.METAL, false, ry);
              box(0.9, 0.5, 0.04, bx + wd[0] * 0.2, f + 0.27, bz + wd[1] * 0.2, 0x9aa4b0, MAT.METAL, false, ry);
              box(0.34, 0.22, 0.03, bx + wd[0] * 0.12 + ax * 0.2, f + 0.715, bz + wd[1] * 0.12 + az * 0.2, 0x485058, MAT.METAL, false, ry);
              box(0.06, 0.04, 0.06, bx + wd[0] * 0.12 + ax * 0.2, f + 0.595, bz + wd[1] * 0.12 + az * 0.2, 0x30343a);   // monitor foot
              box(0.3, 0.18, 0.01, bx + wd[0] * 0.1 + ax * 0.2, f + 0.715, bz + wd[1] * 0.1 + az * 0.2, pk([0x40e0ff, 0x60ff90, 0xc070ff]), MAT.WINDOW, true, ry);
              for (let b = 0; b < 3; b++) { const o = RR(-0.4, 0); cyl(0.03, 0.1, bx + ax * o, f + 0.63, bz + az * o, pk([0x80ffe0, 0xff80c0, 0xc8ff40]), MAT.NEON, true); }
              add(PLANE, 0xf0f4f8, MAT.WALL, false, bx - ax * 0.25, f + 0.58, bz - az * 0.25, -Math.PI / 2, 0, R1(), 0.2, 0.26, 1);
            } else if (q < 0.18 && indoor) { // hologram pillar
              const cx2 = x + 0.5, cz2 = y + 0.5, col = pk([0x40e0ff, 0xc070ff, 0x40ffc0]), hh = Math.min(1.2, (t.c || 2) - f - 0.1);
              cyl(0.2, 0.08, cx2, f + 0.04, cz2, 0x646c78); cyl(0.2, 0.04, cx2, hh + f - 0.02, cz2, 0x646c78);
              for (let r2 = 0; r2 < 6; r2++) tor(0.14, cx2, f + 0.15 + r2 * hh * 0.15, cz2, col, MAT.NEON, true);
              cyl(0.02, hh, cx2, f + hh / 2, cz2, col, MAT.FX, true);
            } else if (q < 0.23) { // office plant
              const cx2 = x + RR(0.3, 0.7), cz2 = y + RR(0.3, 0.7);
              cyl(0.12, 0.25, cx2, f + 0.125, cz2, 0xe8e8e8, MAT.METAL);
              cyl(0.015, 0.3, cx2, f + 0.4, cz2, 0x3a5a2a, MAT.BLOOM);
              for (let b = 0; b < 6; b++) sph(RR(0.07, 0.12), cx2 + RR(-0.07, 0.07), f + RR(0.3, 0.5), cz2 + RR(-0.07, 0.07), pk([0x2a8a40, 0x3aa050, 0x206a30]), MAT.BLOOM, false, 1, 1.6, 0.6);
            } else if (wd && q < 0.27) { // glass partition panel
              const bx = x + 0.5 + wd[0] * 0.05, bz = y + 0.5 + wd[1] * 0.05, ry = wd[0] !== 0 ? 0 : Math.PI / 2;
              box(0.03, 1.1, 0.9, bx - wd[0] * 0.3, f + 0.55, bz - wd[1] * 0.3, 0x346178, MAT.WINDOW, true, ry);
              box(0.04, 0.04, 0.92, bx - wd[0] * 0.3, f + 1.1, bz - wd[1] * 0.3, 0xa0a8b0, MAT.METAL, false, ry);
            } else if (q < 0.3) { // floor monitor / crate of samples
              box(0.4, 0.3, 0.3, x + 0.5, f + 0.15, y + 0.5, 0xd0d8e0, MAT.ROBOT, false, R1());
              box(0.3, 0.02, 0.2, x + 0.5, f + 0.31, y + 0.5, 0x40e0ff, MAT.NEON, true, R1());
            }
          }
        }
      }
      // ---------- posters, graffiti and stickers on walls (one textured, merged mesh) ----------
      if (!Decor.posterTex) Decor.posterTex = Decor.makePosters();
      const pp = [], pu = [], pc = [];
      Decor.posterLog = [];   // [tile x, tile y, dx, dy, bottom, top] per poster, for tools/test_float.js
      const pRate = { rustline: 0.22, market: 0.3, drain: 0.12, tower: 0.08 }[id] || 0.1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const t = L.T(x, y); if (t.solid || t.doorRef) continue;
        const f = t.f || 0, ceil = (t.c === null || t.c === undefined) ? null : t.c;
        for (const [dx, dy] of dirs) {
          const B = L.T(x + dx, y + dy); if (!B.solid || B === L.OOB || (B.wall && B.wall.startsWith('sign'))) continue;
          if (R1() > pRate || occ.has(x + ',' + y + ',' + dx + ',' + dy)) continue;
          const cell = id === 'tower' ? 12 + Math.floor(R1() * 4) : id === 'drain' ? pk([8, 9, 10, 11, 4, 5]) : Math.floor(R1() * 12);
          const graff = cell >= 8 && cell < 12;
          const w = graff ? RR(0.6, 0.95) : RR(0.3, 0.5), h = graff ? w * 0.5 : w * 1.35;
          const along = RR(-0.48 + w / 2, 0.48 - w / 2), cy = f + (graff ? RR(0.4, 1.0) : RR(0.9, 1.7));
          if (ceil !== null && cy + h / 2 > ceil - 0.05) continue;
          // paper and paint need wall behind all of them: never on crates or rails, never sticking up past a short wall's top
          if (B.low || cy + h / 2 > (ceil !== null ? ceil : B.h) - 0.05 || cy - h / 2 < f + 0.02) continue;
          Decor.posterLog.push([x, y, dx, dy, cy - h / 2, cy + h / 2]);
          const fx = x + 0.5 + dx * 0.49, fz = y + 0.5 + dy * 0.49, ax = dy !== 0 ? 1 : 0, az = dx !== 0 ? 1 : 0;
          // corners: left/right along wall as seen from the open tile
          const sx = dx !== 0 ? 0 : -dy, sz = dx !== 0 ? dx : 0; // right vector when facing the wall
          const cxp = fx + ax * along * Math.abs(sx || 1) * 0 + (sx * along), czp = fz + (sz * along);
          const tilt = graff ? 0 : RR(-0.08, 0.08);
          const corner = (u, v) => { const ox = (u - 0.5) * w, oy = (v - 0.5) * h; const rx = ox * Math.cos(tilt) - oy * Math.sin(tilt), ry2 = ox * Math.sin(tilt) + oy * Math.cos(tilt); return [cxp + sx * rx, cy + ry2, czp + sz * rx]; };
          const cu = (cell % 4) / 4, cv = 1 - Math.floor(cell / 4) / 4 - 0.25;
          const lit = graff ? 1 : lightAt(x + 0.5, y + 0.5);
          const quad = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
          for (const [u, v] of quad) { pp.push(...corner(u, v)); pu.push(cu + u * 0.25, cv + v * 0.25); pc.push(lit, graff ? 1 : 0, 0); }
          void ax; void az;
        }
      }
      if (pp.length) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(pu, 2));
        geo.setAttribute('pl', new THREE.Float32BufferAttribute(pc, 3));
        const mat = new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          uniforms: { map: { value: Decor.posterTex }, fogColor: R.fog.color, fogNear: R.fog.near, fogFar: R.fog.far, uExp: R.exposure },
          vertexShader: `attribute vec3 pl; varying vec2 vUv; varying vec3 vL; varying vec3 vW; void main(){ vUv=uv; vL=pl; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
          fragmentShader: `precision highp float; uniform sampler2D map; uniform vec3 fogColor; uniform float fogNear, fogFar, uExp; varying vec2 vUv; varying vec3 vL; varying vec3 vW;
void main(){ vec4 t=texture2D(map,vUv); if(t.a<0.5) discard; float d=length(cameraPosition-vW);
  vec3 c = vL.y>0.5 ? t.rgb*1.15 : t.rgb*vL.x*0.9;   // graffiti is fluorescent paint, posters take the sector light
  c=mix(c,fogColor,smoothstep(fogNear,fogFar,d)*(vL.y>0.5?0.6:1.));
  gl_FragColor=vec4(c,((vL.y>0.5?3.:13.)+.5)/32.); }`
        });
        scene.add(new THREE.Mesh(geo, mat));
      }
    }
    // =================================================================
    // District extras: layered neon, laundry, bloom growth, corporate
    // light panels, and the Terrace gardens. Static + merged; anything
    // that animates is handed to Life via Decor.fountains / Decor.pulse.
    // =================================================================
    Decor.fountains = []; Decor.pulseKeys = new Set(); Decor.flickKeys = new Set();
    try {
      const SPH2 = new THREE.SphereGeometry(0.5, 7, 5), CONE = new THREE.ConeGeometry(0.5, 1, 10, 1, true);
      const ball = (r, x, y, z, col, m, emis, sx = 1, sy = 1, sz = 1) => add(SPH2, col, m, emis, x, y, z, 0, 0, 0, r * 2 * sx, r * 2 * sy, r * 2 * sz);
      const pulse = (geoFn, col) => { Decor.pulseKeys.add('e_' + MAT.BLOOM + '_' + col); geoFn(); };
      const openOut = (x, y) => { const t = L.T(x, y); return t !== L.OOB && !t.solid && (t.c === null || t.c === undefined); };
      const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const sag = (ax, ay, az, bx, by, bz, sagD, segs, cb) => { // calls cb(mx,my,mz,len,pitch,i,t) per segment along a catenary-ish curve
        for (let i = 0; i < segs; i++) {
          const t0 = i / segs, t1 = (i + 1) / segs;
          const p0 = [lerp(ax, bx, t0), lerp(ay, by, t0) - Math.sin(t0 * Math.PI) * sagD, lerp(az, bz, t0)], p1 = [lerp(ax, bx, t1), lerp(ay, by, t1) - Math.sin(t1 * Math.PI) * sagD, lerp(az, bz, t1)];
          cb((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2, Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]), Math.atan2(p1[1] - p0[1], Math.hypot(p1[0] - p0[0], p1[2] - p0[2])), i, (t0 + t1) / 2);
        }
      };
      // spans of open sky across a street: wall-to-wall runs along x or z
      const spans = [];
      if (outdoor) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        if (!openOut(x, y)) continue;
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          if (openOut(x - dx, y - dy)) continue; // start of a run
          if (!L.T(x - dx, y - dy).solid) continue;
          let n = 1; while (n < 12 && openOut(x + dx * n, y + dy * n)) n++;
          const E = L.T(x + dx * n, y + dy * n); if (!E.solid || n < 2 || n > 11) continue;
          const B0 = L.T(x - dx, y - dy);
          if (B0.low || E.low) continue;   // a low wall or a wreck can't hold a line up
          spans.push({ x, y, dx, dy, n, top: Math.min(B0 === L.OOB ? 9 : B0.h || 0, E === L.OOB ? 9 : E.h || 0), f: L.T(x, y).f || 0 });
        }
      }
      if (outdoor && !clean) {
        // ---- laundry lines and cable bundles strung high across the canyon ----
        for (const sp of spans) {
          if (R1() > 0.4 || sp.top < 3.7) continue;
          const lines = 1 + Math.floor(R1() * 3);
          for (let k = 0; k < lines; k++) {
            const hy = RR(3.2, Math.min(sp.top - 0.3, 8)), o = RR(0.15, 0.85), sagD = RR(0.15, 0.5) * sp.n / 4;
            const ax = sp.dx ? sp.x : sp.x + o, az = sp.dy ? sp.y : sp.y + o, bx = sp.dx ? sp.x + sp.n : sp.x + o, bz = sp.dy ? sp.y + sp.n : sp.y + o;
            const laundry = R1() < 0.55, cloth = [0xc04040, 0xd0c8b0, 0x4070b0, 0xd0a030, 0x80a060, 0xb060a0, 0xe0e0e0, 0x406060];
            const segs = Math.max(6, sp.n * 4);
            sag(ax, hy, az, bx, hy, bz, sagD, segs, (mx, my, mz, len, pitch, i) => {
              box(sp.dx ? len : 0.022, 0.022, sp.dy ? len : 0.022, mx, my, mz, 0x111216, MAT.METAL, false, 0, sp.dy ? -pitch : 0, sp.dx ? pitch : 0);
              if (laundry && i % 2 === 0 && R1() < 0.8) {
                const cw = RR(0.16, 0.34), ch = RR(0.22, 0.5), col = pk(cloth);
                box(sp.dx ? cw : 0.02, ch, sp.dy ? cw : 0.02, mx, my - ch / 2 - 0.02, mz, col, MAT.BRICK, false, 0, 0, RR(-0.08, 0.08));
              } else if (!laundry && i % 5 === 2 && R1() < 0.5) box(0.07, 0.1, 0.07, mx, my - 0.06, mz, pk(NEONS), MAT.NEON, true);
            });
          }
        }
        // ---- layered neon: horizontal tubes, frames and lit window bands up the facades ----
        for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
          if (!openOut(x, y)) continue;
          for (const [dx, dy] of D4) {
            const B = L.T(x + dx, y + dy); if (!isBld(B) || B.h < 4 || occ.has(x + ',' + y + ',' + dx + ',' + dy)) continue;
            const rr = R1(); if (rr > 0.3) continue;
            const fx = x + 0.5 + dx * 0.47, fz = y + 0.5 + dy * 0.47, ax = dy !== 0 ? 1 : 0, az = dx !== 0 ? 1 : 0, col = pk(NEONS);
            const hy = RR(2.6, Math.min(B.h - 0.4, 7.5));
            if (rr < 0.14) box(ax ? 0.9 : 0.04, 0.05, az ? 0.9 : 0.04, fx, hy, fz, col, MAT.NEON, true);
            else if (rr < 0.22) { // neon frame
              const fw = RR(0.5, 0.9), fh = RR(0.4, 0.9);
              for (const s2 of [-1, 1]) { box(ax ? fw : 0.04, 0.04, az ? fw : 0.04, fx, hy + s2 * fh / 2, fz, col, MAT.NEON, true); box(0.04, fh, 0.04, fx + ax * s2 * fw / 2, hy, fz + az * s2 * fw / 2, col, MAT.NEON, true); }
              box(ax ? fw * 0.8 : 0.02, fh * 0.7, az ? fw * 0.8 : 0.02, fx - dx * 0.01, hy, fz - dy * 0.01, mulCol(col, 0.25), MAT.WINDOW, true);
            } else { // dual stacked tubes
              const c2 = pk(NEONS);
              box(ax ? 0.95 : 0.035, 0.035, az ? 0.95 : 0.035, fx, hy, fz, col, MAT.NEON, true);
              box(ax ? 0.95 : 0.035, 0.035, az ? 0.95 : 0.035, fx, hy - 0.12, fz, c2, MAT.NEON, true);
            }
          }
        }
      }
      if (lid === 'market' || lid === 'rustline') {
        // ---- awning-covered stalls and hanging paper lanterns in the plaza ----
        for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
          if (!openOut(x, y) || R1() > (lid === 'market' ? 0.05 : 0.02)) continue;
          const t = L.T(x, y); if (t.liquid || t.hurt || t.exit) continue;
          if ((L.marks || []).some(m => Math.abs(m.x - x - 0.5) < 1 && Math.abs(m.y - y - 0.5) < 1)) continue;
          if (D4.some(([dx, dy]) => { const n = L.T(x + dx, y + dy); return n.doorRef || n.exit; })) continue;
          // the lanterns hang from a post with a cross-arm (they used to hang on strings tied to nothing)
          const f0 = t.f || 0, hy = f0 + RR(2.4, 3.0), top = hy + 0.55, px = x + 0.5, pz = y + 0.5, along = R1() < 0.5;
          cyl(0.035, top - f0, px, f0 + (top - f0) / 2, pz, 0x202226);
          cyl(0.09, 0.08, px, f0 + 0.04, pz, 0x202226);
          box(along ? 0.84 : 0.03, 0.03, along ? 0.03 : 0.84, px + (along ? 0.02 : 0), top, pz + (along ? 0 : 0.02), 0x202226);
          for (const k of [-0.34, 0.15, 0.38]) { const lx = px + (along ? k : 0), lz = pz + (along ? 0 : k), col = pk([0xff5040, 0xffb340, 0xff4fb0, 0xffd080]); box(0.02, 0.43, 0.02, lx, hy + 0.33, lz, 0x202020); ball(0.11, lx, hy, lz, col, MAT.NEON, true, 1, 1.25, 1); }
        }
      }
      if (lid === 'drain') {
        // ---- Bloom growth: flesh blobs on walls, glowing lichen veins, hanging pods ----
        const bloomy = t => t && (t.floor === 'bloom' || t.wall === 'bloom' || t.ceil === 'bloom');
        const BCOL = [0x5a2a60, 0x6a3a50, 0x3a5a2a, 0x4a2a4a], GLOW = [0xa8ff3c, 0x60ffc0, 0xc070ff];
        for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
          const t = L.T(x, y); if (t.solid || t.doorRef || t.exit) continue;
          const f = t.f || 0, c = (t.c === null || t.c === undefined) ? f + 3 : t.c;
          const near = bloomy(t) || D4.some(([dx, dy]) => bloomy(L.T(x + dx, y + dy)));
          const dens = near ? 1 : 0.22;
          for (const [dx, dy] of D4) {
            const B = L.T(x + dx, y + dy); if (!B.solid || B === L.OOB || B.doorRef || occ.has(x + ',' + y + ',' + dx + ',' + dy)) continue;
            if (R1() > 0.55 * dens) continue;
            const fx = x + 0.5 + dx * 0.5, fz = y + 0.5 + dy * 0.5, ax = dy !== 0 ? 1 : 0, az = dx !== 0 ? 1 : 0;
            // lichen vein: a wandering emissive line up the wall
            const gcol = pk(GLOW);
            let u = RR(-0.4, 0.4), v = f + RR(0.05, 0.4), a = RR(1.2, 1.9);
            const nSeg = 4 + Math.floor(R1() * 7);
            pulse(() => {
              for (let k = 0; k < nSeg && v < c - 0.08; k++) {
                const l = RR(0.1, 0.22), nu = clamp(u + Math.cos(a) * l, -0.48, 0.48), nv = v + Math.sin(a) * l;
                const mx = fx + ax * (u + nu) / 2 - dx * 0.012, mz = fz + az * (u + nu) / 2 - dy * 0.012, my = (v + nv) / 2;
                add(BOX, gcol, MAT.BLOOM, true, mx, my, mz, 0, ax ? 0 : -Math.PI / 2, Math.atan2(nv - v, (nu - u)) , Math.hypot(nu - u, nv - v) + 0.02, 0.018, 0.01);
                if (R1() < 0.25) ball(0.025, mx, my, mz, gcol, MAT.BLOOM, true);
                u = nu; v = nv; a += RR(-0.7, 0.7); a = clamp(a, 0.4, 2.7);
              }
            }, gcol);
            if (near && R1() < 0.6) for (let k = 0; k < 2 + R1() * 4; k++) { // fleshy growth hugging the wall base
              const uu = RR(-0.4, 0.4), r = RR(0.08, 0.2);
              ball(r, fx + ax * uu - dx * 0.04, f + RR(0, 0.5), fz + az * uu - dy * 0.04, pk(BCOL), MAT.BLOOM, false, ax ? 1.2 : 0.5, 0.9, az ? 1.2 : 0.5);
            }
            if (near && R1() < 0.3) { const pcol = pk(GLOW); pulse(() => ball(0.035, fx - dx * 0.08 + ax * RR(-0.3, 0.3), f + RR(0.3, 1.1), fz - dy * 0.08 + az * RR(-0.3, 0.3), pcol, MAT.BLOOM, true), pcol); }
          }
          // hanging pods / dripping strands from bloom ceilings
          if (near && t.c !== null && t.c !== undefined && R1() < 0.18) {
            const px = x + RR(0.25, 0.75), pz = y + RR(0.25, 0.75), len = RR(0.25, Math.min(1.2, c - f - 0.8));
            box(0.02, len, 0.02, px, c - len / 2, pz, 0x4a2a4a, MAT.BLOOM);
            ball(0.12, px, c - len - 0.02, pz, pk(BCOL), MAT.CREATURE, false, 1, 0.9, 1);
            const pc = pk(GLOW); pulse(() => ball(0.085, px, c - len - 0.16, pz, pc, MAT.BLOOM, true, 1, 1.7, 1), pc);
          }
          // floor carpet of glowing spores on bloom floors
          if (bloomy(t) && R1() < 0.5) { const gc = pk(GLOW); pulse(() => { for (let k = 0; k < 4; k++) ball(RR(0.015, 0.035), x + R1(), f + 0.01, y + R1(), gc, MAT.BLOOM, true, 1, 0.4, 1); }, gc); }
        }
      }
      if (lid === 'tower') {
        // ---- clean corporate light: ceiling panels, floor-edge strips, glass with green frames, holo info panels ----
        for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
          const t = L.T(x, y); if (t.solid || t.doorRef) continue;
          const f = t.f || 0, c = (t.c === null || t.c === undefined) ? null : t.c;
          if (c !== null && (x + y) % 2 === 0 && t.floor !== 'grate' && t.floor !== 'bloom') box(0.6, 0.02, 0.6, x + 0.5, c - 0.012, y + 0.5, 0xe8f4ff, MAT.WINDOW, true);
          for (const [dx, dy] of D4) {
            const B = L.T(x + dx, y + dy); if (!B.solid || B === L.OOB || B.low || B.doorRef) continue;
            const fx = x + 0.5 + dx * 0.485, fz = y + 0.5 + dy * 0.485, ax = dy !== 0 ? 1 : 0, az = dx !== 0 ? 1 : 0;
            box(ax ? 1 : 0.02, 0.025, az ? 1 : 0.02, fx, f + 0.04, fz, t.floor === 'bloom' ? 0xa8ff3c : 0x40e0ff, MAT.NEON, true);
            if (occ.has(x + ',' + y + ',' + dx + ',' + dy) || R1() > 0.12 || c !== null && c - f < 1.1) continue;
            // holo info panel: faint teal pane with bright rule lines
            const hy = f + RR(0.75, 1.0), pw = RR(0.5, 0.8), ph = RR(0.3, 0.45), oc = pk([0x40e0ff, 0x50ffa0, 0xe8fff8]);
            box(ax ? pw : 0.01, ph, az ? pw : 0.01, fx - dx * 0.03, hy, fz - dy * 0.03, mulCol(oc, 0.22), MAT.WINDOW, true);
            for (let k = 0; k < 4; k++) box(ax ? pw * RR(0.3, 0.85) : 0.012, 0.02, az ? pw * RR(0.3, 0.85) : 0.012, fx - dx * 0.035 - ax * pw * 0.05, hy + ph * 0.3 - k * ph * 0.18, fz - dy * 0.035 - az * pw * 0.05, oc, MAT.NEON, true);
            box(ax ? pw : 0.012, 0.03, az ? pw : 0.012, fx - dx * 0.035, hy + ph / 2, fz - dy * 0.035, 0x50ffa0, MAT.NEON, true);
          }
        }
      }
      if (clean) {
        // =========================== THE TERRACE ===========================
        const grass = t => t && !t.solid && t.floor === 'carpet';
        const WARM = [0xffe0a0, 0xffd080, 0xfff0c0];
        // fountains: each connected patch of liquid tiles
        const seen = new Set();
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const t0 = L.T(x, y); if (!(t0.liquid && !t0.solid) || seen.has(x + ',' + y)) continue;
          const q = [[x, y]], cells = []; seen.add(x + ',' + y);
          while (q.length) { const [a, b] = q.pop(); cells.push([a, b]); for (const [dx, dy] of D4) { const k = (a + dx) + ',' + (b + dy), tt = L.T(a + dx, b + dy); if (!seen.has(k) && tt.liquid && !tt.solid) { seen.add(k); q.push([a + dx, b + dy]); } } }
          let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [a, b] of cells) { x0 = Math.min(x0, a); x1 = Math.max(x1, a + 1); y0 = Math.min(y0, b); y1 = Math.max(y1, b + 1); }
          const fx = (x0 + x1) / 2, fz = (y0 + y1) / 2, f = t0.f || 0;
          const stone = 0xd8ccb0;
          for (const [a, b] of cells) for (const [dx, dy] of D4) { const tt = L.T(a + dx, b + dy); if (tt.liquid) continue; box(dx ? 0.14 : 1.0, 0.32, dy ? 0.14 : 1.0, a + 0.5 + dx * 0.5, f + 0.16, b + 0.5 + dy * 0.5, stone, MAT.WALL); }
          cyl(0.16, 1.0, fx, f + 0.5, fz, stone, MAT.WALL);
          cyl(0.55, 0.08, fx, f + 1.0, fz, stone, MAT.WALL); cyl(0.5, 0.03, fx, f + 1.05, fz, 0x80c0e0, MAT.LIQUID, true);
          cyl(0.08, 0.5, fx, f + 1.3, fz, stone, MAT.WALL); cyl(0.26, 0.06, fx, f + 1.55, fz, stone, MAT.WALL);
          ball(0.08, fx, f + 1.66, fz, 0xffe0a0, MAT.NEON, true);
          Decor.fountains.push([fx, fz, f + 1.6, f + 1.05, f + 0.02, Math.min(x1 - x0, y1 - y0) / 2]);
        }
        for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
          const t = L.T(x, y), f = t.f || 0;
          // glass railings with brass caps over the drop
          if (t.solid && t.low && t.wall === 'metal' && t.h > 0.6) {
            const horiz = L.T(x - 1, y).solid && L.T(x - 1, y).low || L.T(x + 1, y).solid && L.T(x + 1, y).low;
            box(horiz ? 1.02 : 0.08, 0.04, horiz ? 0.08 : 1.02, x + 0.5, t.h + 0.02, y + 0.5, 0xd8b060, MAT.METAL, false);
            box(horiz ? 1.0 : 0.02, 0.02, horiz ? 0.02 : 1.0, x + 0.5, t.h + 0.045, y + 0.5, 0xffe0a0, MAT.NEON, true);
            continue;
          }
          // linen on the supper table: cloth, candles, plates, glasses, and chairs either side
          if (t.solid && t.low && t.wall === 'crate') {
            const hz = L.T(x - 1, y).wall === 'crate' || L.T(x + 1, y).wall === 'crate';
            box(hz ? 1.02 : 1.12, 0.04, hz ? 1.12 : 1.02, x + 0.5, t.h + 0.02, y + 0.5, 0xf4f0e8, MAT.WALL);
            box(hz ? 1.02 : 0.02, 0.4, hz ? 0.02 : 1.02, x + 0.5 + (hz ? 0 : 0.56), t.h - 0.18, y + 0.5 + (hz ? 0.56 : 0), 0xe8e4dc, MAT.WALL);
            box(hz ? 1.02 : 0.02, 0.4, hz ? 0.02 : 1.02, x + 0.5 - (hz ? 0 : 0.56), t.h - 0.18, y + 0.5 - (hz ? 0.56 : 0), 0xe8e4dc, MAT.WALL);
            for (const s2 of [-0.3, 0.3]) {
              const px = x + 0.5 + (hz ? 0 : s2), pz = y + 0.5 + (hz ? s2 : 0);
              cyl(0.09, 0.012, px, t.h + 0.05, pz, 0xffffff, MAT.METAL); cyl(0.025, 0.08, px + 0.12, t.h + 0.09, pz + 0.05, 0xc0e8f0, MAT.WINDOW);
              const cx = x + 0.5 + (hz ? 0 : s2 * 2.3), cz = y + 0.5 + (hz ? s2 * 2.3 : 0);
              if (!L.T(cx, cz).solid) { box(0.26, 0.03, 0.26, cx, f + 0.3, cz, 0xe8e0d0, MAT.WALL); box(hz ? 0.26 : 0.03, 0.3, hz ? 0.03 : 0.26, cx + (hz ? 0 : Math.sign(s2) * 0.12), f + 0.45, cz + (hz ? Math.sign(s2) * 0.12 : 0), 0xe8e0d0, MAT.WALL); for (const [ox, oz] of [[0.1, 0.1], [-0.1, 0.1], [0.1, -0.1], [-0.1, -0.1]]) box(0.02, 0.3, 0.02, cx + ox, f + 0.15, cz + oz, 0xc8a050); }
            }
            cyl(0.02, 0.14, x + 0.5, t.h + 0.11, y + 0.5, 0xfff8e8, MAT.WALL); ball(0.025, x + 0.5, t.h + 0.21, y + 0.5, 0xffc060, MAT.NEON, true, 1, 1.6, 1);
            ball(0.07, x + 0.5 + (hz ? 0.35 : 0), t.h + 0.08, y + 0.5 + (hz ? 0 : 0.35), pk([0xd03050, 0xf0a0b0, 0xfff0f0]), MAT.BLOOM, false);
            continue;
          }
          // benches get slats and a back
          if (t.solid && t.low && t.wall === 'concrete' && t.h > 0.3 && t.h < 0.6) {
            for (let k = 0; k < 3; k++) box(0.9, 0.03, 0.08, x + 0.5, t.h + 0.02, y + 0.3 + k * 0.2, 0x8a6038, MAT.WALL);
            continue;
          }
          if (t.solid || t.doorRef || t.exit) continue;
          const c = t.c;
          if (c !== null && c !== undefined) continue;
          // hedges where the lawn meets a path; roses on top
          if (grass(t)) {
            for (const [dx, dy] of D4) {
              const n = L.T(x + dx, y + dy); if (grass(n) || n.solid || n.liquid) continue;
              const hx = x + 0.5 + dx * 0.38, hz = y + 0.5 + dy * 0.38;
              box(dx ? 0.2 : 1.0, 0.3, dy ? 0.2 : 1.0, hx, f + 0.15, hz, 0x3c8a3c, MAT.BLOOM);
              for (let k = 0; k < 6; k++) if (R1() < 0.75) ball(RR(0.035, 0.055), hx + (dy ? RR(-0.45, 0.45) : RR(-0.08, 0.08)), f + RR(0.28, 0.34), hz + (dx ? RR(-0.45, 0.45) : RR(-0.08, 0.08)), pk([0xff3050, 0xff7090, 0xfff4ec, 0xe02040, 0xffb0c0]), MAT.BLOOM, false);
            }
            for (let k = 0; k < 6; k++) box(0.04, RR(0.04, 0.09), 0.04, x + R1(), f + 0.03, y + R1(), pk([0x5aa040, 0x6ab04a, 0x4a9a3a]), MAT.BLOOM, false, R1());
            if (R1() < 0.06) { // parasol
              const ux = x + 0.5, uz = y + 0.5, ucol = pk([0xf0e8d8, 0x2a6a60, 0xc8a050]);
              cyl(0.018, 1.05, ux, f + 0.52, uz, 0xd8c8a0, MAT.METAL);
              add(CONE, ucol, MAT.BRICK, false, ux, f + 1.1, uz, 0, R1(), 0, 1.3, 0.3, 1.3);
              cyl(0.26, 0.025, ux, f + 0.4, uz, 0xf0ece4, MAT.WALL);
            }
          }
        }
        // festoon lights strung over the garden
        for (const sp of spans) {
          if (R1() > 0.35 || sp.top < 2.4) continue;
          const hy = RR(1.7, 2.2), o = RR(0.2, 0.8), segs = Math.max(6, sp.n * 3);
          const ax = sp.dx ? sp.x : sp.x + o, az = sp.dy ? sp.y : sp.y + o, bx = sp.dx ? sp.x + sp.n : sp.x + o, bz = sp.dy ? sp.y + sp.n : sp.y + o;
          sag(ax, hy, az, bx, hy, bz, 0.35, segs, (mx, my, mz, len, pitch, i) => {
            box(sp.dx ? len : 0.015, 0.015, sp.dy ? len : 0.015, mx, my, mz, 0x302820, MAT.METAL, false, 0, sp.dy ? -pitch : 0, sp.dx ? pitch : 0);
            if (i % 2 === 0) ball(0.045, mx, my - 0.06, mz, pk(WARM), MAT.NEON, true);
          });
        }
      }
    } catch (e) { console.warn('decor extras', e); }
    Decor._litMin = 0;
    for (const fn of Decor.extras || []) try { fn(L, { box, cyl, add, R1, RR, pk, outdoor, lid, NEONS }); } catch (e) { console.warn('decor extra', e); }
    try { Decor.storyBuild(L, scene, { box: (w, h, d, x, y, z, col) => box(w, h, d, x, y, z, col, MAT.METAL) }); } catch (e) { console.warn('story build', e); }
    // ---- merge into one mesh per (colour, material) ----
    Decor.pulse = [];
    for (const key in groups) {
      const gr = groups[key];
      let n = 0; for (const g of gr.geos) n += g.attributes.position.count;
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
      let o = 0;
      for (const g of gr.geos) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; g.dispose(); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      const mat = Weather.mat(gr.col, gr.m, gr.emis);
      mat.side = THREE.DoubleSide;
      if (Decor.pulseKeys && Decor.pulseKeys.has(key)) Decor.pulse.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      scene.add(mesh);
    }
  }
};

// ===================================================================
// Environmental storytelling: the design doc's district lines, verbatim,
// painted / chalked / posted / engraved onto real wall faces along the
// paths, sized so the letters survive the glyph renderer at a few metres.
// One canvas atlas + one merged mesh per level.
//  line prefixes:  '*' small line   '!' big line
//  styles: chalk spray painted crossed poster ward helix stencil board plaque lichen scorched screen sign tiny card neonv
// ===================================================================
Object.assign(Decor, {
  STORY: {
    rustline: [
      { t: ["LANTERN'S LIT"], st: 'chalk', n: 4, h: 0.26, near: 'door' },
      { t: ["DON'T TURN ALONE"], st: 'painted', n: 2, h: 0.42 },
      { t: ['THE RINSE', 'RUNS DOWNHILL'], st: 'spray', col: '#40e0ff', n: 2, h: 0.36, near: { liquid: 1 } },
      { t: ['!REPORT TURNING.', 'A REPORTED NEIGHBOUR', 'IS A SAFE NEIGHBOUR.'], st: 'ward', n: 3, h: 0.24 },
      { t: ['!STILLWATER.', 'ONE MORE WEEK WITH', 'THE PEOPLE YOU LOVE.', '!28 CR.'], st: 'helix', n: 3, h: 0.22 },
      { t: ['CURFEW AT THE', 'SECOND SIREN.'], st: 'stencil', col: '#e8e0c0', n: 1, h: 0.26 },
      { t: ['NOODLE'], st: 'neonv', col: '#ffb340', n: 1 }, { t: ['CLINIC'], st: 'neonv', col: '#40ffb0', n: 1 }, { t: ['FILTERS'], st: 'neonv', col: '#40e0ff', n: 1 }, { t: ['STILLIES'], st: 'neonv', col: '#ff4fb0', n: 1 }, { t: ['PAWN'], st: 'neonv', col: '#ff5040', n: 1 }
    ],
    market: [
      { t: ['WHO PAYS THE ROT?'], st: 'crossed', n: 3, h: 0.36 },
      { t: ['!SAINT ROT', 'SAVES.', '!CHEAP.'], st: 'crown', n: 3, h: 0.26 },
      { t: ['TONIGHT:', 'THE CROWN vs', "WHOEVER'S STUPID.", '*Odds on request.'], st: 'board', n: 1, h: 0.2, near: { mark: 'pitboard' }, tall: 1 },
      { t: ['!BE A COURIER.', 'SEE THE SUN.', '*Must pass implant suitability.'], st: 'helix', n: 3, h: 0.22 },
      { t: ['Tips 5 cr. Truth 50.', "Don't ask for both."], st: 'board', n: 1, h: 0.17, near: { wall: 'signBar' } },
      { t: ["LANTERN'S LIT"], st: 'chalk', n: 1, h: 0.24, near: { wall: 'signBar' } },
      { t: ['OPEN 24'], st: 'neonv', col: '#ff4fb0', n: 1 }, { t: ['GUNS'], st: 'neonv', col: '#ff5040', n: 1 }, { t: ['CREDS'], st: 'neonv', col: '#ffc040', n: 1 }, { t: ['SYNTH'], st: 'neonv', col: '#c070ff', n: 1 }, { t: ['ODDS'], st: 'neonv', col: '#a8ff3c', n: 1 }, { t: ['PIT'], st: 'neonv', col: '#ff4fb0', n: 1 }
    ],
    drain: [
      { t: ['SOFT ONES WELCOME.', 'SPEAK SLOWLY.'], st: 'lichen', n: 3, h: 0.3, near: { floor: 'bloom' } },
      { t: ['SHE WAKES, WE RISE'], st: 'spray', col: '#c070ff', n: 3, h: 0.3 },
      { t: ['*WARD BURN ORDER', 'Section 9.', 'Torch on sight.', 'Do not engage', 'in conversation.'], st: 'scorched', n: 2, h: 0.2 },
      { t: ['!LAZARUS PUMP 3', 'Commissioned Year \u22121.', 'Nobody dies here.'], st: 'plaque', n: 1, h: 0.15, near: { mark: 'pump_plaque' } },
      { t: ['Hush now, the rain is only rain.'], st: 'tiny', n: 1, h: 0.09, near: { mark: 'pipe_scratch' } }
    ],
    tower: [
      { t: ['!HELIX BIODYNE.', '!WE MAKE TOMORROW LAST.'], st: 'screen', n: 4, h: 0.21, near: { mark: 'lobby_screen' } },
      { t: ['QUARTERLY TARGETS', 'ARE A KINDNESS TO', 'YOUR FUTURE SELF.'], st: 'helix', n: 4, h: 0.17 },
      { t: ['OPERATOR: DIRECTOR ONLY.', 'DO NOT FIRE NEAR ART.'], st: 'stencil', col: '#ffc040', n: 1, h: 0.12 }
    ],
    terrace: [
      { t: ['RESIDENTS ARE KINDLY', 'ASKED NOT TO LOOK', 'OVER THE WALL.'], st: 'sign', n: 3, h: 0.25, low: 1, lowWall: 'metal', near: { mark: 'railing_sign' } },
      { t: ['!THE WALL', 'KEEPS US WELL.'], st: 'civic', n: 2, h: 0.24 },
      { t: ['EVERGREEN, MONTHLY.', 'RENEW BEFORE YOU NOTICE.'], st: 'screen', col: '#60ffa0', n: 2, h: 0.19, near: { mark: 'pharmacy' } },
      { t: ["LANTERN'S LIT"], st: 'tiny', n: 1, h: 0.07, low: 1, bench: 1 }
    ]
  },

  // ---- draw every entry into one atlas; returns [{u0,v0,u1,v1,aspect}] ----
  storyAtlas(entries) {
    const S = 56, PAD = 18, W = 2048;
    const font = (px, w = 'bold', fam = '"DejaVu Sans Mono","IBM Plex Mono",monospace') => `${w} ${px}px ${fam}`;
    const sans = '"DejaVu Sans","Liberation Sans",Arial,sans-serif', serif = '"DejaVu Serif","Liberation Serif",Georgia,serif';
    const meas = document.createElement('canvas').getContext('2d');
    const LS = px => Math.round(px * 0.1) + 'px';
    const lineInfo = (e, l) => { const sm = l[0] === '*', bg = l[0] === '!'; const txt = (sm || bg) ? l.slice(1) : l; const px = Math.round(S * (sm ? 0.6 : bg ? 1.3 : 1)); return { txt, px }; };
    const famOf = e => (e.st === 'card') ? serif : (e.st === 'chalk' || e.st === 'lichen' || e.st === 'tiny' || e.st === 'board') ? sans : undefined;
    // measure
    const boxes = entries.map(e => {
      if (e.st === 'neonv') { const n = e.t[0].length; return { w: S * 1.5, h: n * S * 1.08 + PAD * 2 }; }
      let w = 0, h = 0;
      for (const l of e.t) { const { txt, px } = lineInfo(e, l); meas.font = font(px, 'bold', famOf(e)); meas.letterSpacing = LS(px); w = Math.max(w, meas.measureText(txt).width); h += px * 1.18; }
      const pad = (e.st === 'chalk' || e.st === 'spray' || e.st === 'painted' || e.st === 'crossed' || e.st === 'lichen' || e.st === 'tiny') ? PAD : PAD * 2.2;
      return { w: Math.ceil(w + pad * 2), h: Math.ceil(h + pad * 2 + (e.st === 'crossed' ? S * 0.9 : 0)) };
    });
    // shelf pack
    let x = 0, y = 0, rowH = 0; const pos = [];
    for (const b of boxes) { if (x + b.w > W) { x = 0; y += rowH + 4; rowH = 0; } pos.push([x, y]); x += b.w + 4; rowH = Math.max(rowH, b.h); }
    const H = Math.min(4096, 1 << Math.ceil(Math.log2(Math.max(64, y + rowH + 4))));
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); const rnd = mulberry(777);
    const R1 = () => rnd(), RR = (a, b) => a + (b - a) * rnd();
    const out = [];
    entries.forEach((e, i) => {
      const b = boxes[i], [ox, oy] = pos[i], w = b.w, h = b.h;
      g.save(); g.beginPath(); g.rect(ox, oy, w, h); g.clip(); g.translate(ox, oy);
      const PANEL = a => `rgba(${a},0.62)`; // alpha 0.62 = backing panel, alpha 1 = ink
      const lines = e.t.map(l => lineInfo(e, l));
      const tot = lines.reduce((s, l) => s + l.px * 1.18, 0);
      const drawLines = (fill, opt = {}) => {
        let cy = h / 2 - tot / 2 + (opt.dy || 0);
        for (const { txt, px } of lines) {
          g.font = font(px, opt.weight || 'bold', famOf(e)); g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = LS(px);
          if (opt.stroke) { g.lineWidth = opt.stroke + px * 0.07; g.strokeStyle = opt.strokeCol || '#000'; g.strokeText(txt, w / 2, cy + px * 0.59); }
          g.lineWidth = px * 0.04; g.strokeStyle = fill; g.strokeText(txt, w / 2, cy + px * 0.59);
          g.fillStyle = fill; g.fillText(txt, w / 2, cy + px * 0.59); cy += px * 1.18;
        }
      };
      const st = e.st;
      if (st === 'chalk' || st === 'tiny') {
        drawLines(st === 'tiny' ? '#d8d4c8' : '#f0ece0');
        g.globalCompositeOperation = 'destination-out';
        for (let k = 0; k < w * h / 90; k++) { g.fillStyle = `rgba(0,0,0,${RR(0.3, 0.9)})`; g.fillRect(R1() * w, R1() * h, RR(1, 3), RR(1, 2)); }
        g.globalCompositeOperation = 'source-over';
      } else if (st === 'spray' || st === 'lichen') {
        const col = e.col || (st === 'lichen' ? '#a8ff3c' : '#ff4fb0');
        drawLines(col, { stroke: st === 'spray' ? 5 : 3, strokeCol: st === 'spray' ? '#000' : '#203008' });
        g.fillStyle = col;
        if (st === 'spray') for (let d = 0; d < w / 60; d++) g.fillRect(RR(PAD, w - PAD), h / 2 + tot / 2 - 14, 3, RR(8, 20)); // drips
        else for (let d = 0; d < w / 16; d++) { g.beginPath(); const yy = R1() < 0.5 ? RR(2, PAD) : h - RR(2, PAD); g.arc(R1() * w, yy, RR(1.5, 4), 0, 7); g.fill(); } // spore dots round the edge
      } else if (st === 'painted') {
        drawLines('#e02020', { stroke: 4, strokeCol: '#400' });
        for (let d = 0; d < w / 26; d++) { g.fillStyle = '#e02020'; g.fillRect(RR(PAD, w - PAD), h / 2 + 10, 4, RR(10, 30)); }
        // Ward grey over the right half, in rough roller passes that miss bits
        g.fillStyle = '#6c7078';
        for (let k = 0; k < 9; k++) { const yy = RR(0, h), x0 = w * RR(0.42, 0.55); g.fillRect(x0, yy - 14, w - x0 - RR(0, 30), RR(18, 30)); }
        for (let k = 0; k < 4; k++) g.fillRect(w * RR(0.5, 0.6), 0, w * 0.5, h * 0.3 + k * h * 0.17);
      } else if (st === 'crossed') {
        // small original, scribbled out, then rewritten bigger beneath
        const small = Math.round(S * 0.62); g.font = font(small); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe070';
        g.fillText(lines[0].txt, w / 2, PAD + small * 0.6); g.strokeStyle = '#ffd040'; g.lineWidth = 5;
        for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(w * 0.28, PAD + small * 0.6 + RR(-10, 10)); g.lineTo(w * 0.72, PAD + small * 0.6 + RR(-10, 10)); g.stroke(); }
        drawLines('#ff4fb0', { stroke: 7, dy: S * 0.45 });
      } else if (st === 'neonv') {
        const col = e.col || '#ff4fb0', n = e.t[0].length;
        g.fillStyle = PANEL('16,14,22'); g.fillRect(0, 0, w, h);
        g.strokeStyle = col; g.lineWidth = 5; g.strokeRect(6, 6, w - 12, h - 12);
        g.font = font(S); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 10;
        for (let k = 0; k < n; k++) g.fillText(e.t[0][k], w / 2, PAD + S * 1.08 * (k + 0.5));
      } else {
        // panelled styles
        const P = {
          poster: ['40,40,40', '#e8e0d0', '#e8e0d0'], ward: ['70,74,82', '#ff3a30', '#f0f0f0'], helix: ['14,26,40', '#40e0ff', '#e8f4ff'],
          stencil: ['30,30,30', e.col || '#e8e0c0', e.col || '#e8e0c0'], board: ['18,30,22', '#f0ece0', '#f0ece0'], plaque: ['70,52,24', '#ffd890', '#f0d090'],
          scorched: ['44,34,28', '#ff9a40', '#f4ead8'], screen: ['6,30,30', e.col || '#80ffd0', '#e8fff8'], sign: ['20,48,32', '#ffe0a0', '#ffe0a0'],
          civic: ['36,30,22', '#ffd080', '#fff0d0'], crown: ['16,10,16', '#ff4fb0', '#ffb0e0'], card: ['240,234,220', '#403020', '#403020']
        }[st] || ['40,40,40', '#fff', '#fff'];
        g.fillStyle = PANEL(P[0]); g.fillRect(0, 0, w, h);
        if (st === 'scorched') { // burnt edges
          g.globalCompositeOperation = 'destination-out';
          for (let k = 0; k < 40; k++) { g.beginPath(); const ex = R1() < 0.5 ? (R1() < 0.5 ? 0 : w) : R1() * w, ey = ex === 0 || ex === w ? R1() * h : (R1() < 0.5 ? 0 : h); g.arc(ex, ey, RR(8, 30), 0, 7); g.fill(); }
          g.globalCompositeOperation = 'source-over';
          g.fillStyle = 'rgba(10,6,4,0.62)'; for (let k = 0; k < 30; k++) { g.beginPath(); g.arc(R1() * w, R1() < 0.5 ? RR(0, 18) : h - RR(0, 18), RR(6, 20), 0, 7); g.fill(); }
        }
        if (st === 'ward' || st === 'helix' || st === 'screen' || st === 'sign' || st === 'civic' || st === 'plaque') { g.strokeStyle = P[1]; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16); }
        if (st === 'helix' || st === 'screen') { // knotted-helix mark in the corner
          g.strokeStyle = P[1]; g.lineWidth = 4; g.beginPath(); for (let k = 0; k <= 40; k++) { const a = k / 40 * Math.PI * 4; g.lineTo(22 + Math.sin(a) * 10, 18 + k * 1.1); } g.stroke();
          g.beginPath(); for (let k = 0; k <= 40; k++) { const a = k / 40 * Math.PI * 4 + Math.PI; g.lineTo(22 + Math.sin(a) * 10, 18 + k * 1.1); } g.stroke();
        }
        if (st === 'crown') { g.fillStyle = P[1]; g.beginPath(); g.moveTo(w / 2 - 40, 46); g.lineTo(w / 2 - 40, 14); g.lineTo(w / 2 - 20, 30); g.lineTo(w / 2, 6); g.lineTo(w / 2 + 20, 30); g.lineTo(w / 2 + 40, 14); g.lineTo(w / 2 + 40, 46); g.closePath(); g.fill(); }
        let cy = h / 2 - tot / 2 + (st === 'crown' ? 18 : 0);
        lines.forEach(({ txt, px }, j) => {
          g.font = font(px, 'bold', famOf(e)); g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = LS(px);
          g.fillStyle = g.strokeStyle = j === 0 || px > S ? P[1] : P[2]; g.lineWidth = px * 0.035; g.strokeText(txt, w / 2, cy + px * 0.59); g.fillText(txt, w / 2, cy + px * 0.59); cy += px * 1.18;
        });
        if (st === 'ward') { g.fillStyle = P[1]; g.fillRect(14, h - 22, w - 28, 8); }
      }
      g.restore();
      out.push({ u0: ox / W, u1: (ox + w) / W, v0: 1 - (oy + h) / H, v1: 1 - oy / H, aspect: w / h, pxH: h });
    });
    const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
    return { tex: t, rects: out };
  },

  // ---- choose wall faces for each line (data only, before the facade clutter so pipes stay off the text) ----
  storyPlan(L, rnd) {
    const id = L.def.id, list = this.STORY[id];
    this.storyOcc = new Set(); this.storyItems = []; this.storyA = null;
    if (!list) return;
    if (this._storyTex) { this._storyTex.dispose(); this._storyTex = null; }
    const A = this.storyA = this.storyAtlas(list); this._storyTex = A.tex;
    const aspectOf = e => A.rects[list.indexOf(e)].aspect;
    const W = L.w, H = L.h, D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const R1 = () => rnd(), RR = (a, b) => a + (b - a) * rnd();
    const openT = t => t && t !== L.OOB && !t.solid && !t.doorRef && !t.exit;
    const rows = L.def.grid || [];
    // faces: open tile (x,y) whose neighbour (x+dx,y+dy) is a wall we may write on
    const faceOK = (x, y, dx, dy, low) => {
      const t = L.T(x, y), B = L.T(x + dx, y + dy);
      if (!openT(t) || !B.solid || B === L.OOB || B.doorRef) return false;
      if (B.wall && /^sign|screen/.test(B.wall)) return false;
      if (low) return !!B.low;
      const top = (t.c !== null && t.c !== undefined) ? t.c : B.h;
      return !B.low && top - (t.f || 0) > 1.1;
    };
    const runs = { tall: [], low: [] };
    for (const low of [0, 1]) for (const [dx, dy] of D4) {
      const rx = -dy, rz = dx; // right-hand direction when facing the wall
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!faceOK(x, y, dx, dy, low) || faceOK(x - rx, y - rz, dx, dy, low)) continue;
        let n = 1; while (n < 40 && faceOK(x + rx * n, y + rz * n, dx, dy, low)) n++;
        let f = -9, top = 99;
        for (let k = 0; k < n; k++) { const t = L.T(x + rx * k, y + rz * k), B = L.T(x + rx * k + dx, y + rz * k + dy); f = Math.max(f, t.f || 0); top = Math.min(top, (t.c !== null && t.c !== undefined) ? t.c : B.h); }
        (low ? runs.low : runs.tall).push({ x, y, dx, dy, rx, rz, n, f, top, used: [], lowH: low ? L.T(x + dx, y + dy).h : 0 });
      }
    }
    // proximity helpers
    const markPos = key => { const m = (L.marks || []).find(k => k.m && (k.m.id === key || k.m.npc === key)); return m ? [m.x + 0.5, m.y + 0.5] : null; };
    const tilesWhere = pred => { const a = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (pred(L.T(x, y), x, y)) a.push([x + 0.5, y + 0.5]); return a; };
    const nearest = (pts, x, y) => { let b = 1e9; for (const p of pts) { const d = Math.hypot(p[0] - x, p[1] - y); if (d < b) b = d; } return b; };
    const placedAll = [];
    for (const e of list) {
      if (e.st === 'neonv') continue;
      let targets = null;
      if (e.near === 'door') targets = tilesWhere(t => !!t.doorRef);
      else if (e.near && e.near.mark) { const p = markPos(e.near.mark); targets = p ? [p] : null; }
      else if (e.near && e.near.liquid) targets = tilesWhere(t => !t.solid && t.liquid);
      else if (e.near && e.near.wall) targets = tilesWhere(t => t.solid && t.wall === e.near.wall);
      else if (e.near && e.near.floor) targets = tilesWhere(t => !t.solid && t.floor === e.near.floor);
      if (targets && !targets.length) targets = null;
      const pool = e.low ? runs.low : runs.tall;
      const mine = [];
      for (let c = 0; c < e.n; c++) {
        // candidates scored: fits, near target, far from same text and from everything already placed
        let best = null, bs = -1e9;
        for (let tries = 0; tries < 160; tries++) {
          const r = pool[(R1() * pool.length) | 0]; if (!r) break;
          if (e.bench && !(L.T(r.x + r.dx, r.y + r.dy).h < 0.6)) continue;
          if (e.lowWall && L.T(r.x + r.dx, r.y + r.dy).wall !== e.lowWall) continue;
          const hh = e.t.reduce((s, l) => s + (l[0] === '*' ? 0.6 : l[0] === '!' ? 1.3 : 1) * e.h * 1.18, 0) * A.rects[list.indexOf(e)].pxH / Math.max(1, e.t.reduce((s, l) => s + (l[0] === '*' ? 0.6 : l[0] === '!' ? 1.3 : 1) * 56 * 1.18, 0));
          const ww = hh * aspectOf(e);
          if (ww > r.n - 0.08) continue;
          const room = e.low ? 9 : r.top - r.f; if (room < hh + 0.15) continue;
          const s0 = RR(0.04, r.n - ww - 0.04);
          if (r.used.some(u => s0 < u[1] + 0.25 && s0 + ww > u[0] - 0.25)) continue;
          const mx = r.x + 0.5 - r.rx * 0.5 + r.rx * (s0 + ww / 2), my = r.y + 0.5 - r.rz * 0.5 + r.rz * (s0 + ww / 2);
          let sc = R1() * 2;
          if (targets) sc -= nearest(targets, mx, my) * 1.2;
          for (const p of mine) sc -= Math.max(0, 10 - Math.hypot(p[0] - mx, p[1] - my)) * 1.5;
          for (const p of placedAll) sc -= Math.max(0, 3.5 - Math.hypot(p[0] - mx, p[1] - my)) * 2;
          if (sc > bs) { bs = sc; best = { r, s0, ww, hh, mx, my }; }
        }
        if (!best) continue;
        const { r, s0, ww, hh } = best;
        r.used.push([s0, s0 + ww]); mine.push([best.mx, best.my]); placedAll.push([best.mx, best.my]);
        for (let k = Math.floor(s0); k < Math.ceil(s0 + ww); k++) this.storyOcc.add((r.x + r.rx * k) + ',' + (r.y + r.rz * k) + ',' + r.dx + ',' + r.dy);
        // vertical placement: eye level-ish for posters, a little higher for graffiti, low for tiny ones
        let cy;
        if (e.low) cy = e.bench ? r.f + Math.max(0.06, r.lowH * 0.3) : r.lowH + 0.08 + hh / 2;
        else { const want = e.st === 'tiny' ? 0.55 : e.st === 'chalk' ? RR(0.75, 1.0) : (e.st === 'spray' || e.st === 'painted' || e.st === 'crossed') ? RR(0.85, 1.35) : e.tall ? 1.05 : RR(0.8, 1.05); cy = r.f + clamp(want, hh / 2 + 0.08, r.top - r.f - hh / 2 - 0.06); }
        this.storyItems.push({ e, x: best.mx, z: best.my, y: cy, w: ww, h: hh, dx: r.dx, dy: r.dy, low: !!e.low, tilt: (e.st === 'chalk' || e.st === 'spray' || e.st === 'crossed') ? RR(-0.06, 0.06) : RR(-0.015, 0.015) });
      }
    }
    // vertical neon blade signs (outdoor facades, above head height)
    if (L.def.sky) {
      const blades = list.filter(e => e.st === 'neonv');
      const cand = runs.tall.filter(r => { const t = L.T(r.x, r.y); return (t.c === null || t.c === undefined) && r.top - r.f > 4.2; });
      for (const e of blades) for (let c = 0; c < e.n; c++) {
        for (let tries = 0; tries < 40; tries++) {
          const r = cand[(R1() * cand.length) | 0]; if (!r) break;
          const s0 = RR(0.2, r.n - 0.2), mx = r.x + 0.5 - r.rx * 0.5 + r.rx * s0, my = r.y + 0.5 - r.rz * 0.5 + r.rz * s0;
          if (placedAll.some(p => Math.hypot(p[0] - mx, p[1] - my) < 2.5)) continue;
          const hh = Math.min(e.t[0].length * 0.42 + 0.3, r.top - r.f - 2.6);
          if (hh < 1.4) continue;
          placedAll.push([mx, my]);
          this.storyItems.push({ e, x: mx, z: my, y: r.f + 2.3 + hh / 2, w: hh * 0.25, h: hh, dx: r.dx, dy: r.dy, blade: 1, tilt: 0 });
          break;
        }
      }
    }
  },

  storyBuild(L, scene, solid) {
    const items = this.storyItems, A = this.storyA; if (!items || !items.length || !A) return;
    const list = this.STORY[L.def.id];
    const P = [], UV = [], SM = [];
    // [ink material, panel material, ink brightness, panel brightness]
    const MATS = { chalk: [4, 4, 0.95, 0.6], tiny: [4, 4, 0.9, 0.6], spray: [3, 3, 1.05, 0.7], lichen: [3, 3, 1.15, 0.6], painted: [3, 8, 0.95, 0.75], crossed: [3, 3, 1.05, 0.6], neonv: [3, 4, 1.2, 0.5],
      poster: [4, 13, 0.9, 0.5], ward: [4, 13, 0.95, 0.5], helix: [4, 4, 0.95, 0.5], stencil: [4, 13, 0.9, 0.5], board: [4, 13, 0.95, 0.5], plaque: [4, 8, 0.95, 0.5], scorched: [4, 13, 0.95, 0.5],
      screen: [3, 4, 1.05, 0.5], sign: [4, 13, 1.0, 0.5], civic: [4, 13, 1.0, 0.5], crown: [3, 13, 1.0, 0.5], card: [13, 13, 0.6, 1.0] };
    const quad = (cx, cy, cz, fx, fz, w, h, tilt, rc, sm) => {
      const rx = -fz, rz = fx; // viewer's right
      const c = Math.cos(tilt), s = Math.sin(tilt);
      const pt = (u, v) => { const ox = (u - 0.5) * w, oy = (v - 0.5) * h; const a = ox * c - oy * s, b = ox * s + oy * c; return [cx + rx * a, cy + b, cz + rz * a]; };
      const vs = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
      for (const [u, v] of vs) { P.push(...pt(u, v)); UV.push(rc.u0 + (rc.u1 - rc.u0) * u, rc.v0 + (rc.v1 - rc.v0) * v); SM.push(sm[0], sm[1], sm[2], sm[3]); }
    };
    let seed = 1;
    for (const it of items) {
      const rc = A.rects[list.indexOf(it.e)], st = it.e.st, m = MATS[st] || [4, 13, 1, 0.5];
      if (it.blade) {
        const w = it.h * rc.aspect, nx = -it.dx, nz = -it.dy, out = 0.12 + w / 2;
        const bx = it.x + it.dx * 0.5 + nx * out, bz = it.z + it.dy * 0.5 + nz * out;
        const sm = [m[0], m[1], m[2], 0.2 + seed++ * 0.37];
        quad(bx + it.dy * 0.035, it.y, bz - it.dx * 0.035, it.dy, -it.dx, w, it.h, 0, rc, sm);
        quad(bx - it.dy * 0.035, it.y, bz + it.dx * 0.035, -it.dy, it.dx, w, it.h, 0, rc, sm);
        solid && solid.box(it.dy !== 0 ? 0.06 : w + 0.08, it.h + 0.08, it.dy !== 0 ? w + 0.08 : 0.06, bx, it.y, bz, 0x15161c);
        solid && solid.box(it.dx !== 0 ? 0.14 + w : 0.04, 0.04, it.dy !== 0 ? 0.14 + w : 0.04, it.x + it.dx * 0.5 + nx * out, it.y + it.h / 2 + 0.06, it.z + it.dy * 0.5 + nz * out, 0x30343a);
        if (typeof Weather !== 'undefined' && Weather.neonSpots && Weather.neonSpots.length < 400) { const c = hexToArr(parseInt((it.e.col || '#ff4fb0').slice(1), 16)); Weather.neonSpots.push([bx, bz, it.y, c[0], c[1], c[2]]); }
        continue;
      }
      const w = it.h * rc.aspect, h = it.h;
      const off = it.low ? 0.0 : 0.018;
      const px = it.x + it.dx * (0.5 - off), pz = it.z + it.dy * (0.5 - off);
      if (it.low) {
        // free-standing sign on the railing (posts + a dark back so the reverse is blank), or under a bench
        const fx = it.dx, fz = it.dy, sx = px - fx * 0.03, sz = pz - fz * 0.03;
        quad(sx - fx * 0.02, it.y, sz - fz * 0.02, fx, fz, w, h, 0, rc, [m[0], m[1], m[2], -m[3]]);
        if (!it.e.bench && solid) {
          solid.box(fx !== 0 ? 0.03 : w + 0.06, h + 0.06, fz !== 0 ? 0.03 : w + 0.06, sx, it.y, sz, 0x1a2418);
          for (const k of [-0.42, 0.42]) solid.box(0.04, it.y - h / 2, 0.04, sx + (-fz) * w * k, (it.y - h / 2) / 2, sz + fx * w * k, 0x8a7040);
        }
      } else quad(px, it.y, pz, it.dx, it.dy, w, h, it.tilt, rc, [m[0], m[1], m[2], -m[3]]);
      it.wActual = w;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    geo.setAttribute('sm', new THREE.Float32BufferAttribute(SM, 4));
    const mat = this.storyMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: A.tex }, uT: { value: 0 }, fogColor: R.fog.color, fogNear: R.fog.near, fogFar: R.fog.far },
      vertexShader: `attribute vec4 sm; varying vec2 vUv; varying vec4 vS; varying vec3 vW; void main(){ vUv=uv; vS=sm; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `precision highp float; uniform sampler2D map; uniform float uT, fogNear, fogFar; uniform vec3 fogColor; varying vec2 vUv; varying vec4 vS; varying vec3 vW;
float hs(float x){ return fract(sin(x*91.7)*43758.5); }
void main(){
  vec4 t=texture2D(map,vUv); if(t.a<0.3) discard;
  bool ink=t.a>0.82; float m=ink?vS.x:vS.y; float b=ink?vS.z:(vS.w<0.?-vS.w:0.5);
  if(vS.w>0.){ float k=floor(uT*9.+vS.w*13.); float dead=step(0.93,hs(k+vS.w)); b*=mix(1.,0.15,dead)*(0.92+0.08*sin(uT*41.+vS.w*7.)); }
  vec3 c=t.rgb*b;
  float d=length(cameraPosition-vW);
  c=mix(c,fogColor,smoothstep(fogNear,fogFar*1.15,d)*0.55);
  gl_FragColor=vec4(c,(m+.5)/32.);
}`,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 1; scene.add(mesh);
  }
});
