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
    const outdoor = !!L.def.sky;
    const groups = {};
    const NEONS = [0x40e0ff, 0xff4fb0, 0xffb340, 0xa8ff3c, 0xc070ff, 0xff5040];
    const lightAt = (x, y) => { const t = L.T(Math.floor(x), Math.floor(y)); const b = hexToArr(t.lth || t.lf || 0x606060); const p = L.L ? L.L(Math.floor(x), Math.floor(y)) : [0, 0, 0]; return clamp((b[0] + b[1] + b[2]) / 3 * 1.4 + (p[0] + p[1] + p[2]) * 0.25, 0.3, 1.2); };
    const add = (geo, col, m, emis, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const mtx = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
      const g = geo.clone().applyMatrix4(mtx).toNonIndexed();
      const lit = emis ? 1 : Math.max(lightAt(x, z), Decor._litMin || 0);
      const key = (emis ? 'e' : 'l') + '_' + m + '_' + (emis ? col : mulCol(col, Math.round(lit * 8) / 8));
      (groups[key] = groups[key] || { col: emis ? col : mulCol(col, Math.round(lit * 8) / 8), m, emis, geos: [] }).geos.push(g);
    };
    const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8), PLANE = new THREE.PlaneGeometry(1, 1);
    const box = (w, h, d, x, y, z, col, m = MAT.METAL, emis = false, ry = 0, rx = 0, rz = 0) => add(BOX, col, m, emis, x, y, z, rx, ry, rz, w, h, d);
    const cyl = (r, h, x, y, z, col, m = MAT.METAL, emis = false, rx = 0, rz = 0) => add(CYL, col, m, emis, x, y, z, rx, 0, rz, r * 2, h, r * 2);
    const W = L.w, H = L.h;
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
          const wallTop = ceil !== null ? ceil : B.h;
          // face plane position & along-axis
          const fx = x + 0.5 + dx * 0.5, fz = y + 0.5 + dy * 0.5;
          const ax = dy !== 0 ? 1 : 0, az = dx !== 0 ? 1 : 0; // along-wall axis
          const nx = -dx, nz = -dy;                         // normal into the open tile
          const along = RR(-0.32, 0.32);
          const px = fx + ax * along, pz = fz + az * along;
          const ry = dx !== 0 ? 0 : Math.PI / 2;
          const r = R1();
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
          } else if (r < 0.42 && outdoor) { // awning (slanted) with neon trim
            const hy = f + RR(1.5, 1.9), col = pk([0x803040, 0x305070, 0x406030, 0x705020, 0x3a3a48]);
            add(BOX, col, MAT.BRICK, false, fx + nx * 0.28, hy, fz + nz * 0.28, dx !== 0 ? 0 : 0.45 * Math.sign(nz), ry, dx !== 0 ? -0.45 * Math.sign(nx) : 0, dx !== 0 ? 0.6 : 0.95, 0.04, dx !== 0 ? 0.95 : 0.6);
            box(dx !== 0 ? 0.03 : 0.95, 0.03, dx !== 0 ? 0.95 : 0.03, fx + nx * 0.55, hy - 0.14, fz + nz * 0.55, pk(NEONS), MAT.NEON, true);
          } else if (r < 0.5) { // vertical neon tube
            const col = pk(NEONS), h0 = f + RR(0.9, 1.6), h1 = Math.min(wallTop - 0.2, h0 + RR(0.8, 2.5));
            if (h1 > h0 + 0.3) box(0.04, h1 - h0, 0.04, px + nx * 0.04, (h0 + h1) / 2, pz + nz * 0.04, col, MAT.NEON, true);
          } else if (r < 0.56 && outdoor && wallTop > f + 2.5) { // blade sign sticking out of the wall
            const col = pk(NEONS), hy = RR(f + 2, Math.min(wallTop - 0.5, f + 4));
            box(dx !== 0 ? 0.5 : 0.05, 0.9, dx !== 0 ? 0.05 : 0.5, px + nx * 0.3, hy, pz + nz * 0.3, 0x15161c, MAT.METAL);
            box(dx !== 0 ? 0.4 : 0.07, 0.75, dx !== 0 ? 0.07 : 0.4, px + nx * 0.3, hy, pz + nz * 0.3, col, MAT.NEON, true);
          } else if (r < 0.6) { // junction box / vent
            box(0.25, 0.3, 0.1, px + nx * 0.05, f + RR(0.6, 1.4), pz + nz * 0.05, pk([0x505a60, 0x6a6a50, 0x404850]), MAT.METAL, false, ry);
          }
        }
        // ---- floor clutter ----
        const fr = R1();
        const nearWall = dirs.some(([dx, dy]) => L.T(x + dx, y + dy).solid);
        if (!t.liquid && !t.hurt && !t.doorRef && !t.exit) {
          if (outdoor && ceil === null && fr < 0.11) { // neon-reflecting puddle
            const col = pk(NEONS);
            add(PLANE, mulCol(col, 0.42), MAT.LIQUID, true, x + RR(0.25, 0.75), f + 0.012, y + RR(0.25, 0.75), -Math.PI / 2, 0, R1() * 3, RR(0.4, 0.9), RR(0.3, 0.7), 1);
          } else if (fr < 0.17 && nearWall) { // debris pile hugging the wall
            for (let i = 0; i < 3 + R1() * 4; i++) box(RR(0.08, 0.25), RR(0.05, 0.16), RR(0.08, 0.25), x + RR(0.15, 0.85), f + 0.06, y + RR(0.15, 0.85), pk([0x3a3a3e, 0x4a4030, 0x2a3028, 0x505060]), MAT.METAL, false, R1() * 3);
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
        if (outdoor && ceil === null && R1() < 0.06) {
          for (const [dx, dy] of [[1, 0], [0, 1]]) {
            // find wall-to-wall span through this tile
            let a = 0, b = 0;
            while (a < 8 && open(x - dx * (a + 1), y - dy * (a + 1))) a++;
            while (b < 8 && open(x + dx * (b + 1), y + dy * (b + 1))) b++;
            const span = a + b + 1; if (span < 2 || span > 9) continue;
            if (!L.T(x - dx * (a + 1), y - dy * (a + 1)).solid || !L.T(x + dx * (b + 1), y + dy * (b + 1)).solid) continue;
            const sx = x - dx * a + (dx ? 0 : 0.5) - dx * 0, sz = y - dy * a + (dy ? 0 : 0.5);
            const ex = x + dx * (b + 1) + (dx ? 0 : 0), ez = y + dy * (b + 1) + (dy ? 0 : 0);
            const hy = RR(2.8, 4.2), sag = RR(0.3, 0.8), segs = Math.max(4, span * 3);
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
              if (lantern && i % 3 === 1) { box(0.1, 0.14, 0.1, mx, my - 0.12, mz, lc, MAT.NEON, true); }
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
        } else if (rr < 0.11) { // rooftop billboard
          const col = pk(NEONS), ry = R1() < 0.5 ? 0 : Math.PI / 2;
          box(1.6, 0.9, 0.06, x + 0.5, t.h + 0.95, y + 0.5, 0x15161c, MAT.METAL, false, ry);
          box(1.45, 0.75, 0.08, x + 0.5, t.h + 0.95, y + 0.5, col, MAT.NEON, true, ry);
          box(0.05, 0.5, 0.05, x + 0.5, t.h + 0.25, y + 0.5, 0x30343a);
        } else if (rr < 0.16) { // setback block (stepped skyline)
          box(RR(0.4, 0.9), RR(0.4, 1.4), RR(0.4, 0.9), x + 0.5, t.h + 0.35, y + 0.5, 0x2a2e38, MAT.WALL);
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
        rustline: { bag: [0x3c4838, 0x485058, 0x5c5c48, 0x786445], paper: [0xa8a090, 0x908878, 0xc0b8a0], box: [0x7a5a34, 0x6a4c2c, 0x8a6a40], can: [0xc03030, 0x3070c0, 0xc0c040, 0x40a040, 0xa0a0a8] },
        market: { bag: [0x5c3c5c, 0x3c4868, 0x684848], paper: [0xe0c0d0, 0xd0d0b0, 0xb0d0e0], box: [0x8a6a40, 0x7a5030, 0x9a7a4a], can: [0xff4fb0, 0x40e0ff, 0xffc040, 0xa8ff3c, 0xe0e0e0] },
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
            else if (r < 0.62) { for (let c = 0; c < 4; c++) box(0.02, 0.02, 0.05, px + RR(-0.15, 0.15), f + 0.008, pz + RR(-0.1, 0.1), brass, MAT.METAL, false, R1() * 6); } // spent casings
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
              for (let b = 0; b < 1 + R1() * 3; b++) { const s = RR(0.2, 0.34); box(s, s * 0.8, s, bx + RR(-0.15, 0.15), f + s * 0.4 + b * 0.24, bz + RR(-0.15, 0.15), pk(PAL.box), MAT.WALL, false, R1()); }
            } else if (q < 0.145 && !indoor) { // tyre(s)
              tor(0.16, x + RR(0.3, 0.7), f + 0.04, y + RR(0.3, 0.7), 0x38383c, MAT.METAL);
              if (R1() < 0.5) tor(0.16, x + RR(0.3, 0.7), f + 0.1, y + RR(0.3, 0.7), 0x48484c, MAT.METAL);
            } else if (q < 0.16 && !indoor) { // abandoned shopping cart (tipped sometimes)
              const cx2 = x + 0.5, cz2 = y + 0.5, ry = R1() * 6, tip = R1() < 0.4 ? 1.3 : 0, M = 0x8a9098;
              const cg = (w, h, d, ox, oy, oz) => add(BOX, M, MAT.METAL, false, cx2 + Math.cos(ry) * ox - Math.sin(ry) * oz, f + oy, cz2 + Math.sin(ry) * ox + Math.cos(ry) * oz, 0, -ry, tip, w, h, d);
              cg(0.5, 0.02, 0.32, 0, 0.32, 0); cg(0.5, 0.25, 0.02, 0, 0.45, 0.16); cg(0.5, 0.25, 0.02, 0, 0.45, -0.16); cg(0.02, 0.25, 0.32, 0.25, 0.45, 0); cg(0.02, 0.25, 0.32, -0.25, 0.45, 0); cg(0.03, 0.3, 0.03, -0.28, 0.2, 0.1);
              if (!tip) for (const [ox, oz] of [[0.2, 0.13], [0.2, -0.13], [-0.2, 0.13], [-0.2, -0.13]]) cyl(0.04, 0.03, cx2 + ox, f + 0.04, cz2 + oz, 0x484848, MAT.METAL, false, Math.PI / 2);
            } else if (wd && q < 0.18) { // vending machine
              const bx = x + 0.5 + wd[0] * 0.3, bz = y + 0.5 + wd[1] * 0.3, ry = wd[0] !== 0 ? Math.PI / 2 : 0, col = pk(NEONS);
              box(0.55, 1.15, 0.38, bx, f + 0.575, bz, pk([0x646c78, 0x782f43, 0x2f5078]), MAT.ROBOT, false, ry);
              box(0.4, 0.7, 0.02, bx - wd[0] * 0.2, f + 0.72, bz - wd[1] * 0.2, mulCol(col, 0.75), MAT.WINDOW, true, ry);
              box(0.4, 0.06, 0.02, bx - wd[0] * 0.2, f + 1.05, bz - wd[1] * 0.2, col, MAT.NEON, true, ry);
              box(0.12, 0.08, 0.02, bx - wd[0] * 0.2, f + 0.25, bz - wd[1] * 0.2, 0x282828, MAT.METAL, false, ry);
            } else if (q < 0.2 && !indoor) { // broken screen leaning / face down
              box(0.45, 0.32, 0.03, x + RR(0.3, 0.7), f + 0.15, y + RR(0.3, 0.7), 0x485058, MAT.METAL, false, R1() * 6, 0.35);
              box(0.4, 0.27, 0.01, x + 0.5, f + 0.16, y + 0.5, mulCol(pk(NEONS), 0.3), MAT.WINDOW, true, R1() * 6, 0.35);
            } else if (wd && q < 0.24 && id === 'market' && !indoor) { // market stall
              const bx = x + 0.5 + wd[0] * 0.15, bz = y + 0.5 + wd[1] * 0.15, ry = wd[0] !== 0 ? Math.PI / 2 : 0;
              const ax = wd[1] !== 0 ? 1 : 0, az = wd[0] !== 0 ? 1 : 0, nx = -wd[0], nz = -wd[1];
              const cloth = pk([0xc03050, 0x3080c0, 0xd09020, 0x40a060, 0x8040c0, 0xd05020]);
              box(0.95, 0.55, 0.4, bx, f + 0.28, bz, pk([0x785743, 0x616c78, 0x6a5040]), MAT.WALL, false, ry);
              for (const s of [-1, 1]) box(0.04, 1.5, 0.04, bx + ax * s * 0.45 + nx * 0.2, f + 0.75, bz + az * s * 0.45 + nz * 0.2, 0x646c78);
              add(BOX, cloth, MAT.BRICK, false, bx + nx * 0.08, f + 1.55, bz + nz * 0.08, wd[1] !== 0 ? -0.35 * nz : 0, ry, wd[0] !== 0 ? 0.35 * nx : 0, 1.05, 0.03, 0.75);
              for (let g2 = 0; g2 < 7; g2++) { const o = RR(-0.4, 0.4), gx = bx + ax * o + nx * RR(-0.1, 0.12), gz = bz + az * o + nz * RR(-0.1, 0.12); if (R1() < 0.5) sph(RR(0.04, 0.07), gx, f + 0.6, gz, pk([0xff6030, 0xffd040, 0x80ff40, 0xff40a0, 0xe0e0e0]), MAT.PICKUP); else box(RR(0.05, 0.1), RR(0.05, 0.12), RR(0.05, 0.1), gx, f + 0.6, gz, pk([0x40e0ff, 0xc0c0c0, 0xffb340, 0x804020]), MAT.PICKUP); }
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
              if (R1() < 0.5) cyl(0.045, 1.0, bx, hy + 0.2, bz, mulCol(col, 0.8), MAT.METAL, false, az ? Math.PI / 2 : 0, ax ? Math.PI / 2 : 0);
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
              box(0.34, 0.22, 0.03, bx + wd[0] * 0.12 + ax * 0.2, f + 0.75, bz + wd[1] * 0.12 + az * 0.2, 0x485058, MAT.METAL, false, ry);
              box(0.3, 0.18, 0.01, bx + wd[0] * 0.1 + ax * 0.2, f + 0.75, bz + wd[1] * 0.1 + az * 0.2, pk([0x40e0ff, 0x60ff90, 0xc070ff]), MAT.WINDOW, true, ry);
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
              for (let b = 0; b < 6; b++) sph(RR(0.07, 0.12), cx2 + RR(-0.1, 0.1), f + RR(0.3, 0.55), cz2 + RR(-0.1, 0.1), pk([0x2a8a40, 0x3aa050, 0x206a30]), MAT.BLOOM, false, 1, 1.6, 0.6);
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
      const pRate = { rustline: 0.22, market: 0.3, drain: 0.12, tower: 0.08 }[id] || 0.1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const t = L.T(x, y); if (t.solid || t.doorRef) continue;
        const f = t.f || 0, ceil = (t.c === null || t.c === undefined) ? null : t.c;
        for (const [dx, dy] of dirs) {
          const B = L.T(x + dx, y + dy); if (!B.solid || B === L.OOB || (B.wall && B.wall.startsWith('sign'))) continue;
          if (R1() > pRate) continue;
          const cell = id === 'tower' ? 12 + Math.floor(R1() * 4) : id === 'drain' ? pk([8, 9, 10, 11, 4, 5]) : Math.floor(R1() * 12);
          const graff = cell >= 8 && cell < 12;
          const w = graff ? RR(0.6, 0.95) : RR(0.3, 0.5), h = graff ? w * 0.5 : w * 1.35;
          const along = RR(-0.48 + w / 2, 0.48 - w / 2), cy = f + (graff ? RR(0.4, 1.0) : RR(0.9, 1.7));
          if (ceil !== null && cy + h / 2 > ceil - 0.05) continue;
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
    Decor._litMin = 0;
    // ---- merge into one mesh per (colour, material) ----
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
      const mesh = new THREE.Mesh(geo, mat);
      scene.add(mesh);
    }
  }
};
