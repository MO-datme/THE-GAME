// ===================================================================
// Expansion pass: bigger districts with height. Every grid grows to the
// east and south (so every existing coordinate stays put) and gets new
// zones built from stamped ASCII blocks. Heights come in tiers:
//   a 0.35  b 0.7   (walkable stairs: the body steps up 0.42)
//   1 1.05  2 1.75  3 2.4   (decks, roofs, ledges: 0.65-0.7 apart, so each needs a jump)
// A jump rises ~1.0, so a tier up is a jump, two tiers is never possible, and the highest
// deck (2.4) stays under the 2.5 fall-damage line. tools/test_layout.js walks every zone
// with jumps, checks each pickup is reachable and that no pit is a trap.
// ===================================================================
Object.assign(Layout, {
  // grow a district's grid by dw columns (east) and dh rows (south), filled with its outer wall
  grow(id, dw, dh, fill) {
    const def = LEVELS[id], W = def.grid[0].length;
    def.grid = def.grid.map(r => r + fill.repeat(dw));
    for (let i = 0; i < dh; i++) def.grid.push(fill.repeat(W + dw));
  },
  // tier legend keys (Greek letters never clash with the districts' ASCII keys)
  TIER: { a: 'α', b: 'β', 1: 'γ', 2: 'δ', 3: 'ε' },
  TIER_F: { a: 0.35, b: 0.7, 1: 1.05, 2: 1.75, 3: 2.4 },
  tiers(L, base) { for (const k in Layout.TIER) L.legend(Layout.TIER[k], base(Layout.TIER_F[k], k)); },
  // stamp rows of terrain; map turns stamp chars into grid chars, ' ' leaves the tile alone
  stamp(L, x0, y0, rows, map) {
    const w = rows[0].length;
    rows.forEach((r, j) => { if (r.length !== w) console.warn('stamp row width', x0, y0, j, r.length, w); [...r].forEach((c, i) => { if (c === ' ') return; const g = map[c] ?? Layout.TIER[c]; if (g === undefined) { console.warn('stamp key', c); return; } L.set(x0 + i, y0 + j, g); }); });
  }
});

// ------------------------------------------------------------------
// RUSTLINE: "The Stacks" east of the main street (a scrap yard with stairs up to a catwalk,
// a roof run and a water-tank deck), and "the Drowned Cut", a canal under a broken bridge
// south of the flooded back lot.
// ------------------------------------------------------------------
Layout.grow('rustline', 16, 12, '&');
Layout.edit('rustline', L => {
  const metal = (f, k) => TL.street({ f, floor: f >= 1 ? 'grate' : 'metal', stepTex: 'metal', step: 'metal', lf: f >= 1.7 ? 0x3e3a3a : 0x3a3a40, lt: 0x2a2a30, lb: 0x5a4a30, lth: 0x9a9080 });
  Layout.tiers(L, metal);
  L.legend('ω', TL.street({ f: -0.55, floor: 'sludge', lf: 0x1e3a12, lb: 0x2a4a18, lth: 0x7a9a60, liquid: 0.06, slow: 0.75, step: 'water' }));
  const M = { '#': '&', '.': 'l', 'c': 'c', '~': '~', 'w': 'ω', 'P': 'P' };
  // open the street's east end
  L.rect(47, 13, 1, 3, 'l');
  Layout.stamp(L, 48, 4, [
    '###############',
    '#3333222222222#',
    '#3333222222222#',
    '#####~~~~~~~22#',
    '#11111111~1122#',
    '#11111111~1122#',
    '#bb......~....#',
    '#aa......~....#',
    '#.....c.......#',
    '......c...cc..#',
    '..............#',
    '......cc......#',
    '#......c......#',
    '#.....1111....#',
    '#.....1111222.#',
    '#.....1111222.#',
    '#.cc......222.#',
    '#.............#',
    '#..~~~......c.#',
    '###############'
  ], M);
  L.mark(50, 5, '$').mark(58, 5, '+').mark(55, 6, 'g').mark(59, 19, 'a').mark(52, 14, 'p').mark(57, 13, 'p').mark(53, 20, 'k');
  L.mark(51, 15, 'F').mark(60, 13, 'O').mark(49, 21, 'T').mark(61, 16, 'L').mark(55, 21, 'T').mark(60, 11, 'O');
  L.pool(51.5, 15, 4, 0x5a2a10).pool(56, 8.5, 4, 0x302838).pool(55, 18, 3, 0x2a2030).pool(50.5, 5.5, 3, 0x40303a);
  // the Drowned Cut: down a gap in the back lot's south wall
  L.rect(20, 28, 2, 1, 'l');
  Layout.stamp(L, 14, 29, [
    '######..#############',
    '#c..................#',
    '#.....c...aa.......c#',
    '#..~~.....bb........#',
    '#.........11.....c..#',
    '#..c......11........#',
    '#wwwwwwwwwwwwwwwwwww#',
    '#wwwwwwwww11wwwwwwww#',
    '#.........bb........#',
    '#..c......aa....~~..#',
    '#c..........c......c#',
    '#####################'
  ], M);
  L.mark(16, 30, 'T').mark(29, 33, 'F').mark(19, 38, 'U').mark(29, 39, 'e').mark(25, 37, '$').mark(22, 33, 's').mark(29, 38, 'k').mark(16, 32, 'O').mark(28, 31, 'L');
  L.pool(31, 33, 4, 0x5a2a10).pool(24.5, 35.5, 5, 0x10200c).pool(28, 31, 3, 0x3a3020);
});

// ------------------------------------------------------------------
// NEON MARKET: "the Upper Bazaar", stall roofs and a sign gantry over the north-east
// corner (stairs from the plaza, a jump to the gantry, a roof run to the crown deck),
// and "the Sunk Lot", a flooded car park below the south-west lot.
// ------------------------------------------------------------------
Layout.grow('market', 14, 10, '%');
Layout.edit('market', L => {
  const deck = (f, k) => TL.street({ f, floor: f >= 1 ? 'grate' : 'tile', stepTex: 'metal', step: 'metal', lf: f >= 1.7 ? 0x4a3450 : 0x40304c, lt: 0x1a1030, lb: 0x7a3a70, lth: 0xb090c0 });
  Layout.tiers(L, deck);
  L.legend('ω', TL.street({ f: -0.55, floor: 'water', lf: 0x2a3050, lb: 0x5a3a70, lth: 0x9090c0, liquid: 0.08, slow: 0.75, step: 'water' }));
  const M = { '#': '%', '.': 'l', 'c': 'c', 'w': 'ω' };
  // stairs off the plaza's north-east sidewalk
  Layout.stamp(L, 39, 0, [
    '########################',
    '#3333222222222222222####',
    '#3333222222222222222####',
    '#3333...##2222##...22###',
    '##111...##2222##....2###',
    '##111.............c.2###',
    '##111.....c.......1122##',
    '#bb11...........ab11....',
    'aabb#..c.....c........##',
    '###########.....########'
  ], M);
  L.mark(41, 2, '$').mark(54, 2, '+').mark(48, 1, 'B').mark(50, 4, 'u').mark(45, 6, 'p').mark(53, 6, 'p').mark(42, 5, 'z');
  L.mark(46, 4, 'K').mark(58, 8, 'O').mark(47, 8, 'T').mark(54, 5, 'T').mark(60, 7, 'L').mark(51, 8, 'L');
  L.pool(46, 4.5, 4, 0x502818).pool(52, 7, 4, 0x401838).pool(42, 2.5, 3, 0x402050);
  // a dead-end nook off the bottom of the bazaar
  L.rect(51, 9, 3, 3, 'l').set(53, 11, 'c');
  L.mark(51, 11, 'T');
  // the Sunk Lot below the south-west lot
  L.rect(12, 34, 2, 2, 'l');
  Layout.stamp(L, 4, 36, [
    '########..#########',
    '#c.....aa.........#',
    '#......bb...c.....#',
    '#......11wwwwwwww.#',
    '#..c...11ww11wwww.#',
    '#wwwwwwwwww11ww22.#',
    '#wwwwwwwwwwwwww22.#',
    '#..~~........c....#',
    '#.....c.......c..c#',
    '###################'
  ], Object.assign({}, M, { '~': 'ω' }));
  L.mark(20, 41, '$').mark(9, 37, 'T').mark(6, 43, 'O').mark(15, 43, 's').mark(18, 37, 'q').mark(11, 44, 'q').mark(16, 40, 'K').mark(6, 38, 'L');
  L.pool(16, 40, 4, 0x502818).pool(10, 41, 5, 0x201040);
});

// ------------------------------------------------------------------
// THE DRAIN: "the Pump Hall", a tall chamber between the west pipe and the Rot nest,
// with ledges up the old pump housings; and "the Sump", a stepped settling pit under the
// overflow tunnel.
// ------------------------------------------------------------------
Layout.grow('drain', 0, 12, 'S');
Layout.edit('drain', L => {
  const ledge = c => (f, k) => TL.indoor({ f, c, floor: f >= 1 ? 'grate' : 'metal', wall: 'sewer', ceil: 'ceilDark', stepTex: 'metal', step: 'metal', lf: 0x26301c, lc: 0x101408, lt: 0x2a3220, lb: 0x3a4a1c, lth: 0x8a9a70 });
  Layout.tiers(L, ledge(4.2));
  L.legend('η', TL.indoor({ f: 0.1, c: 4.2, floor: 'grate', wall: 'sewer', ceil: 'ceilDark', lf: 0x26301c, lc: 0x101408, lt: 0x2a3220, lb: 0x34441c, lth: 0x7a8a60, step: 'metal' }))
    .legend('ω', TL.indoor({ f: -0.55, c: 4.2, floor: 'sludge', wall: 'sewer', ceil: 'ceilDark', lf: 0x24401a, lc: 0x101408, lt: 0x2a3220, lb: 0x2e5218, lth: 0x7a9a60, liquid: 0.06, hurt: 3, slow: 0.7, step: 'water' }))
    .legend('ψ', TL.indoor({ f: 0.1, c: 1.45, floor: 'grate', wall: 'sewer', ceil: 'ceilDark', lf: 0x26301c, lc: 0x1a2014, lt: 0x2a3220, lb: 0x34441c, lth: 0x7a8a60, step: 'metal' }));
  const M = { '#': 'S', '.': 'η', 'w': 'ω', '=': 'ψ', 'P': 'S' };
  // the Pump Hall: doorways from the west pipe (6,17) and the Rot nest's west wall (24,16)
  Layout.stamp(L, 7, 15, [
    '##################',
    '#33222....##22222#',
    '=.3111..1.##..111.',
    '#.bbb...11...bbb.#',
    '#.aaa........aaa.#',
    '#.......ww.......#',
    '##################'
  ], M);
  L.mark(9, 16, '$').mark(20, 16, 'c').mark(12, 20, 's').mark(18, 18, 'k').mark(19, 18, 'k').mark(23, 20, 'O');
  L.pool(15, 18, 5, 0x203010).pool(10, 16.5, 3, 0x2a3818);
  // the Sump: a ladder of ledges down from the overflow tunnel into a sludge pit
  L.rect(13, 34, 2, 3, 'ψ');
  Layout.stamp(L, 6, 37, [
    '#######..#############',
    '#......aa............#',
    '#..b11.bb..11..22....#',
    '#..b11wwwwww11w22w...#',
    '#.....wwwwwwwwwwwww..#',
    '#.ww..wwww11wwwwww...#',
    '#.....wwww11wwww.....#',
    '#....................#',
    '######################'
  ], M);
  L.mark(22, 39, '+').mark(11, 39, 'a').mark(10, 43, 'e').mark(24, 41, 's').mark(25, 44, 'k').mark(8, 42, 'k').mark(26, 38, 'O');
  L.pool(16, 41, 6, 0x182010).pool(10, 39, 3, 0x203010);
});

// ------------------------------------------------------------------
// HELIX TOWER: "the Server Gallery" east of security, a tall hall of rack stacks with
// cable gantries between them (the top gantry holds a weapon cache).
// ------------------------------------------------------------------
Layout.grow('tower', 14, 0, 'H');
Layout.edit('tower', L => {
  const rack = (f, k) => TL.indoor({ f, c: 3.6, floor: f >= 1 ? 'grate' : 'metal', wall: 'tech', ceil: 'ceilDark', stepTex: 'tech', step: 'metal', lf: 0x1a4858, lc: 0x0a1a24, lt: 0x205060, lb: 0x30a0c0, lth: 0x90d8e8 });
  Layout.tiers(L, rack);
  L.legend('η', TL.indoor({ f: 0.1, c: 3.6, floor: 'grate', wall: 'tech', ceil: 'ceilDark', lf: 0x204858, lc: 0x0a1a24, lt: 0x205060, lb: 0x103038, lth: 0x80c0d0, step: 'metal' }));
  const M = { '#': 'H', '.': 'η', 'R': 'R', 'K': 'K' };
  L.rect(45, 21, 1, 2, 'η');
  Layout.stamp(L, 46, 12, [
    '###############',
    '#3333..R..2222#',
    '#3333..R..2222#',
    '#.22....R..222#',
    '#.11...R...222#',
    '#.11...R..11..#',
    '#.bb...R..11..#',
    '#.aa......bb..#',
    '#.....K..K....#',
    '..11.....R.R..#',
    '..11.....R.R..#',
    '#.....11......#',
    '#.....11....bb#',
    '#...........aa#',
    '#....K....K...#',
    '#.............#',
    '#.....RR......#',
    '###############'
  ], M);
  L.mark(48, 13, 'g').mark(57, 13, '+').mark(58, 16, 'j').mark(53, 22, 't').mark(57, 25, 't').mark(50, 28, 'k').mark(55, 19, 'D').mark(49, 26, 'n');
  L.pool(53, 20, 6, 0x103848).pool(49, 13.5, 3, 0x204860);
});

// ------------------------------------------------------------------
// THE TERRACE: "the Hanging Gardens", stepped planter terraces east of the courtyard,
// climbing to a lookout over the Wall.
// ------------------------------------------------------------------
Layout.grow('terrace', 14, 0, '#');
Layout.edit('terrace', L => {
  const bed = (f, k) => TL.street({ f, floor: k === '3' ? 'tile' : 'carpet', stepTex: 'concrete', lf: k === '3' ? 0x8a7a60 : 0x4a7a3a, lt: 0x2a4a2a, lb: 0x8a6040, lth: 0xd8e0b0 });
  Layout.tiers(L, bed);
  L.legend('η', TL.street({ floor: 'tile', f: 0.05, lf: 0x8a7a60, lt: 0x504038, lb: 0x8a6040, lth: 0xe8d8b8 }));
  const M = { '#': '#', '.': 'η', 'w': 'w', 'b': 'b', 'r': 'r', 'g': 'g' };
  L.rect(30, 12, 2, 2, 'η');
  Layout.stamp(L, 32, 1, [
    '##############',
    '#333333#.....#',
    '#333333#.ggg.#',
    '#222..22.ggg.#',
    '#222..22.....#',
    '#22....1111..#',
    '#11.....111..#',
    '#11..ww..ab..#',
    '#ab..ww...gg.#',
    '#..........1.#',
    '#..........1.#',
    '...g....b11..#',
    '...g.....11..#',
    '#.....11.....#',
    '#.....11.....#',
    '#............#',
    '#....ggg.....#',
    '##############'
  ], Object.assign({}, M, { 'b': 'β', 'a': 'α' }));
  LEVELS.terrace.marks['¢'] = { creds: 60 };
  L.mark(37, 3, '¢').mark(36, 2, 'L').mark(34, 3, 'P').mark(43, 3, 'P').mark(39, 9, 'P').mark(35, 15, 'L').mark(42, 12, 'P');
  L.pool(37, 3, 4, 0x604020).pool(38, 10, 4, 0x305060);
});
