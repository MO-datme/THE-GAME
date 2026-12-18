// ===================================================================
// District look: colour grade, grime, fog and atmosphere per level.
// The grime is a world-space shader pass (R.worldMaterial), so it never
// repeats per tile; values here are the only knobs.
// ===================================================================
const LOOKS = {
  //            sat   shadow tint          light tint            grain  grime: amt wet rust soot   exposure  fog (colour, near, far)
  rustline: { sat: 1.0, sh: [0.62, 0.7, 0.82], hi: [1.06, 0.97, 0.86], grain: 0.05, grime: [0.85, 0.75, 0.8, 0.5], exposure: 2.35, fog: [0x0b0a0d, 4, 24] },
  market: { sat: 1.08, sh: [0.72, 0.56, 0.86], hi: [1.06, 0.96, 0.9], grain: 0.045, grime: [0.7, 0.35, 0.5, 0.45], exposure: 2.45, fog: [0x0e0612, 6, 29] },
  drain: { sat: 0.82, sh: [0.56, 0.68, 0.56], hi: [1.0, 1.0, 0.86], grain: 0.06, grime: [0.95, 0.5, 1.0, 0.8], exposure: 2.55, fog: [0x040703, 3, 16] },
  tower: { sat: 0.92, sh: [0.56, 0.68, 0.92], hi: [1.0, 1.0, 1.02], grain: 0.04, grime: [0.45, 0.0, 0.25, 0.35], exposure: 1.6, fog: [0x03070b, 5, 24] },
  terrace: { sat: 1.0, sh: [0.78, 0.66, 0.66], hi: [1.06, 0.98, 0.88], grain: 0.035, grime: [0.3, 0.0, 0.2, 0.1], exposure: 2.3, fog: [0x140c0a, 9, 36] }
};
// apply a district look; called from Game.loadLevel after the def's own exposure and fog
R.applyLook = function (def) {
  const L = LOOKS[def.id]; const k = R.look;
  if (!L) { k.sat.value = 1.3; k.sh.value.set(0.6, 0.66, 1.0); k.hi.value.set(1.04, 1.0, 0.94); k.grain.value = 0; R.grime.value.set(0.6, 0, 0.5, 0.4); return; }
  k.sat.value = L.sat; k.sh.value.set(...L.sh); k.hi.value.set(...L.hi); k.grain.value = L.grain;
  R.grime.value.set(...L.grime);
  if (L.exposure) R.exposure.value = L.exposure;
  if (L.fog) { R.fog.color.value.setHex(L.fog[0]); R.fog.near.value = L.fog[1] * VIEW_K; R.fog.far.value = L.fog[2] * VIEW_K; def.fog = { color: L.fog[0], near: L.fog[1], far: L.fog[2] }; }
};

// ---- palette retunes: toxic liquids were glowing flat neon green; keep them sickly, not radioactive ----
(() => {
  const D = LEVELS.drain.legend;
  Object.assign(D['~'], { lf: 0x24401a, lb: 0x2e5218, lth: 0x7a9a60 });
  Object.assign(D['m'], { lf: 0x2e4418, lb: 0x3a5a1a });
  Object.assign(D['M'], { lf: 0x2e1a34, lb: 0x2a4418 });
  Object.assign(D['b'], { lf: 0x3a2448, lb: 0x2e4622 });
  Object.assign(D['='], { lf: 0x26301c, lb: 0x34441c });
  Object.assign(LEVELS.rustline.legend['~'], { lf: 0x1a3810 });
  LEVELS.drain.marks.Q.light = 0x30420c;                                     // bloom pods: dimmer, so the Mother's chamber reads as flesh and dark
  Object.assign(D['m'], { lf: 0x26361a, lb: 0x30461a, lth: 0x9a8aa0 });
})();

// ===================================================================
// Layout pass: extra spaces, cover and landmarks carved into the
// district grids. Edits never overwrite a marker (NPCs, items, props),
// a door or an exit, so story placements stay where they are.
// tools/test_layout.js checks every marker and exit is still reachable.
// ===================================================================
const Layout = {
  edit(id, fn) {
    const def = LEVELS[id], g = def.grid.map(r => [...r]), H = g.length, W = g[0].length;
    const keep = ch => def.marks[ch] !== undefined || (def.legend[ch] && (def.legend[ch].door || def.legend[ch].exit));
    const open = ch => def.legend[ch] && !def.legend[ch].solid && !def.legend[ch].door && !def.legend[ch].exit;
    const api = {
      set(x, y, c) { if (x > 0 && y > 0 && x < W - 1 && y < H - 1 && !keep(g[y][x])) g[y][x] = c; return api; },
      rect(x, y, w, h, c) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) api.set(i, j, c); return api; },
      // place a marker only on open floor that holds no marker yet
      mark(x, y, c) { if (open(g[y] && g[y][x])) g[y][x] = c; return api; },
      legend(k, v) { if (def.legend[k] || def.marks[k]) console.warn('layout: key in use', id, k); def.legend[k] = v; return api; },
      pool(x, y, r, col) { (def.pools = def.pools || []).push([x, y, r, col]); return api; }
    };
    fn(api);
    def.grid = g.map(r => r.join(''));
  }
};

// RUSTLINE: a broken overpass across the main street (pillars, a roofed underpass), a scrapyard off the
// north-east, a flooded back lot behind the street's south side, and wrecks to break up the long road
Layout.edit('rustline', L => {
  L.legend('P', { solid: true, wall: 'concrete', h: 3.2 })
    .legend('u', TL.street({ c: 2.3, roof: 3.1, ceil: 'ceilDark', lf: 0x242834, lc: 0x14141a, lt: 0x2a2a34, lb: 0x4a3040, lth: 0x8a8090 }))
    .legend('i', TL.street({ f: 0.12, c: 2.3, roof: 3.1, floor: 'sidewalk', ceil: 'ceilDark', lf: 0x2a2e38, lc: 0x14141a, lt: 0x2a2a34, lb: 0x4a3040 }))
    .legend('l', TL.street({ floor: 'asphalt', lf: 0x2e2a26, lt: 0x221e1c, lb: 0x5a3a22, lth: 0xa08870 }))
    .legend('S', TL.street({ f: 0.12, floor: 'sidewalk', lf: 0x30302e, lb: 0x4a3828 }));
  // overpass x 28..31
  L.rect(28, 12, 4, 5, 'u').rect(28, 11, 4, 1, 'i').rect(28, 17, 4, 1, 'i');
  L.set(28, 13, 'P').set(31, 13, 'P').set(28, 15, 'P').set(31, 15, 'P');
  L.mark(29, 14, 'L').pool(29.5, 14, 3, 0x30201a);
  // wrecks and debris lanes on the open road
  L.rect(6, 14, 2, 1, 'c').rect(22, 13, 3, 1, 'c').rect(37, 15, 2, 1, 'c').set(38, 14, 'c');
  // north-east scrapyard: alley off the street, a yard with a burn barrel and sludge
  L.rect(43, 6, 2, 5, 'S').rect(40, 2, 7, 4, 'l').set(42, 10, 'R').set(45, 10, 'R');
  L.set(40, 2, 'c').set(41, 2, 'c').set(46, 5, 'c').set(46, 4, 'c').set(41, 5, '~').set(42, 5, '~');
  L.mark(43, 3, 'F').mark(45, 2, 'O').mark(40, 4, 'T').mark(44, 7, 'T').mark(46, 2, 's');
  L.pool(43.5, 3.5, 4, 0x5a2a10);
  // flooded back lot south of the street, reached down a narrow cut
  L.rect(20, 18, 2, 5, 'S').rect(17, 23, 8, 5, 'l').rect(19, 25, 4, 1, '~').set(20, 26, '~');
  L.set(17, 23, 'c').set(24, 27, 'c').set(24, 26, 'c').set(17, 27, 'c');
  L.mark(18, 26, 'F').mark(23, 23, 'O').mark(18, 24, 'U').mark(22, 27, 'T').mark(23, 24, 'k').mark(20, 24, 'k');
  L.pool(18.5, 26, 4, 0x502410).pool(21, 20, 2, 0x201830);
});

// NEON MARKET: stall aisles in the plaza, a back court behind the bar row and a dead-end lot off the south edge
Layout.edit('market', L => {
  L.legend('l', TL.street({ floor: 'asphalt', lf: 0x2a1c2e, lt: 0x180e20, lb: 0x5a2a4a, lth: 0x9a80a0 }));
  L.rect(10, 12, 3, 1, 'c').rect(10, 23, 3, 1, 'c').rect(33, 12, 3, 1, 'c').rect(33, 23, 3, 1, 'c');
  L.set(11, 18, 'c').set(34, 18, 'c');
  // back court (north-west), opened from the plaza sidewalk
  L.rect(9, 3, 2, 4, 'l').rect(8, 2, 5, 3, 'l').set(12, 1, 'o');
  L.mark(10, 2, 'K').mark(8, 4, 'T').mark(12, 4, 'T').mark(12, 2, 'O').pool(10, 3, 3, 0x502818);
  // south-west lot
  L.rect(11, 29, 2, 2, 'l').rect(9, 31, 7, 3, 'l').set(8, 31, 'n');
  L.mark(10, 33, 'K').mark(14, 32, 'T').mark(15, 33, 'O').mark(12, 33, 's').pool(11, 32, 3, 0x401838);
});

// THE DRAIN: an overflow tunnel looping from the cistern's south walk to the Bloomborn camp,
// with a sludge channel and a side niche, so the level is no longer all dead ends
Layout.edit('drain', L => {
  L.rect(8, 31, 1, 3, '=').rect(8, 33, 24, 1, '=').rect(9, 34, 22, 1, '~').rect(31, 32, 1, 2, '=');
  L.rect(18, 35, 5, 2, '=');
  L.mark(20, 36, 'Q').mark(14, 33, 's').mark(25, 33, 'k').mark(27, 34, 'k').mark(10, 33, 'O');
  L.pool(20, 35.5, 3, 0x203010).pool(12, 33.5, 3, 0x182010);
});
