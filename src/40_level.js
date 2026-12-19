// ===================================================================
// Levels: tile grids with DOOM 64 style sector lighting (5 colours per
// sector: floor, ceiling, wall-top, wall-bottom, things) built into meshes
// ===================================================================
function Grid(w, h, fill) {
  const g = { w, h, cells: [] };
  for (let y = 0; y < h; y++) g.cells.push(new Array(w).fill(fill));
  g.set = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) g.cells[y][x] = c; return g; };
  g.rect = (x, y, rw, rh, c) => { for (let j = y; j < y + rh; j++) for (let i = x; i < x + rw; i++) g.set(i, j, c); return g; };
  g.str = (x, y, s) => { [...s].forEach((c, i) => { if (c !== ' ') g.set(x + i, y, c); }); return g; };
  g.border = (x, y, rw, rh, c) => { for (let i = x; i < x + rw; i++) { g.set(i, y, c); g.set(i, y + rh - 1, c); } for (let j = y; j < y + rh; j++) { g.set(x, j, c); g.set(x + rw - 1, j, c); } return g; };
  g.rows = () => g.cells.map(r => r.join(''));
  return g;
}
// common terrain presets (light colours are hex, brightness baked in)
const TL = {
  bld: (wall, h, hv) => ({ solid: true, wall, h, hv: hv || 0 }),
  street: (o = {}) => Object.assign({ f: 0, c: null, floor: 'asphalt', lf: 0x343c50, lt: 0x2a3048, lb: 0x5a4060, lth: 0x8a88a0 }, o),
  indoor: (o = {}) => Object.assign({ f: 0.1, c: 1.35, roof: 2.2, floor: 'tile', ceil: 'ceil', wall: 'concrete', lf: 0x707870, lc: 0x5a605a, lt: 0x6a7470, lb: 0x3a403c, lth: 0xa0a8a0 }, o)
};

const LEVELS = {};

// ------------------------------------------------------------------
// DISTRICT 1: RUSTLINE (slums, rain)
// ------------------------------------------------------------------
LEVELS.rustline = (() => {
  const m = Grid(48, 32, '#');
  m.rect(0, 0, 16, 11, '#').rect(16, 0, 16, 11, '%').rect(32, 0, 16, 11, '&');
  m.rect(0, 18, 48, 14, '&').rect(16, 18, 10, 14, '%');
  m.rect(1, 11, 46, 1, ',').rect(1, 17, 46, 1, ',').rect(1, 12, 46, 5, '.');
  m.rect(0, 11, 1, 7, 'B').rect(47, 11, 1, 7, 'B');
  // north alley with Hush pocket
  m.rect(9, 5, 3, 6, ',').rect(4, 2, 9, 4, ':');
  m.set(13, 3, 'b').set(3, 4, 'b');
  m.str(4, 2, 'c').str(12, 5, 'c');
  // ward checkpoint road
  m.rect(35, 3, 3, 8, ',').set(36, 2, 'G').set(35, 2, 'W').set(37, 2, 'W').rect(35, 1, 3, 1, 'x').set(34, 3, 'W').set(38, 3, 'W');
  m.rect(36, 3, 1, 8, '.');
  // raised loading dock on north side
  m.rect(24, 8, 6, 3, '^').set(23, 10, ',');
  m.set(22, 10, 'n').set(30, 10, 'n');
  // clinic
  m.rect(3, 19, 11, 8, '_').set(8, 18, 'd').set(6, 18, 'N').set(10, 18, 'N');
  m.rect(3, 23, 1, 1, '|').rect(9, 23, 5, 1, '|').set(11, 23, 'D');
  m.rect(3, 27, 5, 3, '_').set(5, 27, '_');
  m.rect(9, 27, 5, 1, '|').rect(8, 27, 1, 3, '|');
  // depot
  m.set(31, 18, 'd').rect(28, 19, 13, 1, '=').rect(28, 20, 13, 8, 'w').rect(28, 23, 11, 1, '=').rect(33, 20, 1, 3, '=');
  m.rect(42, 19, 4, 4, 'o').set(41, 20, 'd');
  m.rect(42, 25, 4, 4, 'o').set(41, 26, 'K');
  m.set(30, 18, 'R').set(32, 18, 'R');
  // street details
  m.set(14, 14, '~').set(15, 14, '~').set(15, 15, '~').set(40, 13, '~').set(41, 13, '~');
  m.str(18, 12, 'c').str(44, 15, 'cc').str(44, 16, 'c');
  // markers
  m.set(8, 25, '@'); m.set(5, 21, '1'); m.set(12, 20, '6'); m.set(36, 5, '2'); m.set(7, 3, '3'); m.set(17, 17, '4');
  m.set(22, 11, '5'); m.set(20, 11, '!'); m.set(27, 17, '7');
  m.set(5, 4, 'p'); m.set(10, 3, 'p'); m.set(11, 4, 'g');
  m.set(41, 14, 's'); m.set(43, 12, 's'); m.set(25, 9, 'p'); m.set(35, 7, 'r'); m.set(37, 4, 'r');
  m.set(30, 21, 's'); m.set(35, 25, 's'); m.set(38, 21, 'k'); m.set(37, 26, 'k'); m.set(29, 26, 'k'); m.set(39, 24, 't'); m.set(33, 27, 's');
  m.set(44, 21, 'y'); m.set(43, 27, 'M'); m.set(44, 26, 'Y'); m.set(42, 25, 'e');
  m.set(4, 20, '+'); m.set(12, 26, 'a'); m.set(26, 9, 'q'); m.set(43, 19, 'v'); m.set(6, 5, '$'); m.set(30, 24, 'a'); m.set(4, 28, 'z'); m.set(7, 28, '+');
  m.set(20, 16, 'F'); m.set(33, 12, 'F'); m.set(8, 5, 'F'); m.set(2, 12, 'O'); m.set(29, 19, 'O'); m.set(19, 11, 'T'); m.set(45, 12, 'T'); m.set(12, 17, 'T');
  m.set(4, 25, 'U'); m.set(4, 26, 'U'); m.set(36, 8, 'L'); m.set(13, 12, 'L'); m.set(1, 13, 'j');
  m.set(45, 22, '8'); m.set(45, 19, '9'); m.set(13, 21, '0'); m.set(2, 16, 'A');
  return {
    id: 'rustline', name: 'RUSTLINE', subtitle: 'District 1 / The Slums below the Wall', music: 'rustline', ambience: 'rain', rain: 1,
    sky: { top: 0x05060c, bot: 0x1a1020, city: 0x161a24, win: 0xffb040, glow: 0x401838 }, fog: { color: 0x07060c, near: 5, far: 26 },
    grid: m.rows(),
    legend: {
      '#': TL.bld('bldA', 5, 4), '%': TL.bld('bldB', 7, 6), '&': TL.bld('bldC', 4, 3), 'B': TL.bld('brick', 2.2),
      'N': TL.bld('signClinic', 3), 'b': TL.bld('signBar', 3), 'n': TL.bld('signNoodle', 3), 'W': TL.bld('signWard', 3), 'R': TL.bld('signDanger', 2.6),
      '|': { solid: true, wall: 'concrete', h: 2 }, 'c': { solid: true, wall: 'crate', h: 0.75, low: true },
      '.': TL.street(), ',': TL.street({ f: 0.12, floor: 'sidewalk', lf: 0x383c48 }), ':': TL.street({ floor: 'asphalt', lf: 0x3a2034, lb: 0x6a2050, lth: 0xa070a0 }),
      '^': TL.street({ f: 0.38, floor: 'metal', lf: 0x404040, lb: 0x5a4a30 }),
      '~': TL.street({ f: -0.06, floor: 'sludge', lf: 0x205010, hurt: 4, liquid: 0.05, step: 'water' }),
      'x': TL.street({ exit: 'market', lf: 0x504020 }),
      'G': TL.indoor({ f: 0, c: 1.6, door: { lock: 'gate_open', msg: 'The Ward gate is sealed. Sergeant Vance controls it.' }, wall: 'metal', tex: 'doorLocked', floor: 'asphalt', lf: 0x505040 }),
      '_': TL.indoor({ lf: 0x7a8a80, lc: 0x506058, lt: 0x8a9a90, lb: 0x3a4a40, lth: 0xb0c0b0 }),
      'd': TL.indoor({ door: {}, lf: 0x5a5a5a }), 'D': TL.indoor({ door: {}, lf: 0x6a7a70 }),
      'K': TL.indoor({ door: { lock: 'key_depot', msg: 'Locked. Needs the Depot Keycard.' }, tex: 'doorLocked', lf: 0x504030 }),
      '=': TL.indoor({ f: 0.1, c: 1.7, floor: 'grate', ceil: 'ceilDark', wall: 'metal', lf: 0x5a4a30, lc: 0x2a2418, lt: 0x3a3020, lb: 0x6a5030, lth: 0x9a8a70, step: 'metal' }),
      'w': TL.indoor({ f: -0.22, c: 1.7, floor: 'water', ceil: 'ceilDark', wall: 'metal', lf: 0x2a3a50, lc: 0x1a2028, lt: 0x2a3038, lb: 0x3a4a5a, lth: 0x7a8aa0, liquid: 0.08, slow: 0.7, step: 'water' }),
      'o': TL.indoor({ f: 0.1, c: 1.3, floor: 'wood', wall: 'concrete', lf: 0x6a5a40, lc: 0x40382a, lt: 0x5a5040, lb: 0x3a3020, lth: 0xa09070 })
    },
    marks: {
      '!': { prop: 'terminal', id: 'radio', light: 0xff9040, r: 2 }, '@': { player: true }, '1': { npc: 'okoro' }, '6': { npc: 'rook' }, '2': { npc: 'vance' }, '3': { npc: 'hush' }, '4': { npc: 'pixel' }, '5': { npc: 'noodle' }, '7': { npc: 'beggar' },
      'p': { enemy: 'punk' }, 'g': { enemy: 'gunner' }, 's': { enemy: 'shambler' }, 'k': { enemy: 'skitter' }, 't': { enemy: 'spitter' }, 'r': { enemy: 'drone' },
      'y': { item: 'key_depot' }, 'M': { item: 'crate_meds' }, 'Y': { item: 'bip' }, '+': { item: 'medkit' }, 'a': { ammo: 'bullets', n: 24 }, 'e': { ammo: 'shells', n: 8 },
      'q': { weapon: 'smg', q: 0 }, 'v': { armor: 'hardhat' }, '$': { creds: 40 }, 'z': { item: 'stim' },
      'F': { prop: 'fire', light: 0xc06020, r: 3.5 }, 'O': { prop: 'barrel', explode: true }, 'T': { prop: 'trash' }, 'U': { prop: 'body' }, 'L': { prop: 'lamp', light: 0x8a7a50, r: 3 }, 'j': { prop: 'terminal', id: 'rust_term' },
      '8': { item: 'shard2' }, '9': { prop: 'terminal', id: 'depot_term' }, '0': { prop: 'terminal', id: 'okoro_cabinet', light: 0x60a080, r: 2 }, 'A': { item: 'badge' }
    },
    pools: [[8, 14, 4, 0x402040], [36, 12, 5, 0x303010], [7, 3, 4, 0x501848], [26, 13, 4, 0x402010]]
  };
})();

// ------------------------------------------------------------------
// DISTRICT 2: NEON MARKET (Glasswater)
// ------------------------------------------------------------------
LEVELS.market = (() => {
  const m = Grid(50, 36, '%');
  m.rect(0, 0, 25, 36, '#').rect(25, 0, 25, 36, '%');
  // central plaza
  m.rect(8, 8, 30, 20, '.').rect(7, 7, 32, 1, ',').rect(7, 28, 32, 1, ',').rect(7, 7, 1, 22, ',').rect(38, 7, 1, 22, ',');
  // raised centre with stalls
  m.rect(17, 14, 12, 8, '^').rect(16, 13, 14, 1, 'v').rect(16, 22, 14, 1, 'v').rect(16, 13, 1, 10, 'v').rect(29, 13, 1, 10, 'v');
  m.str(19, 16, 'cc  cc').str(19, 19, 'cc  cc');
  // south entry from rustline
  m.rect(21, 29, 4, 6, ',').rect(22, 29, 2, 6, '.').set(22, 34, '.').set(23, 34, '.');
  // gun shop (west)  — Grinder
  m.rect(1, 9, 5, 7, '_').set(6, 12, 'd').set(6, 10, 'g').set(6, 14, 'g');
  // armor shop (west south) — Patch
  m.rect(1, 19, 5, 7, '_').set(6, 22, 'd').set(6, 20, 'a').set(6, 24, 'a');
  // bar (north) — Old Wen
  m.rect(14, 1, 12, 5, 'r').set(19, 6, 'd').set(17, 6, 'b').set(22, 6, 'b').set(20, 6, 'd');
  // fixer booth (north east) — Tally
  m.rect(30, 2, 6, 4, 'f').set(32, 6, 'd').set(31, 6, 'F').set(34, 6, 'F');
  // Rotter hideout (east alleys)
  m.rect(39, 15, 3, 3, ',').set(42, 16, 'D').rect(43, 10, 6, 14, 'h').rect(43, 15, 1, 3, 'h');
  m.rect(45, 12, 1, 4, 'C').rect(45, 19, 1, 3, 'C');
  m.set(41, 14, 'R').set(41, 18, 'R');
  // drain hatch room (south east)
  m.rect(33, 29, 1, 2, 'E').set(33, 31, 'H').rect(33, 32, 6, 3, 'k').set(38, 33, 'x');
  // neon signs on plaza walls
  m.set(12, 7, 'n').set(26, 7, 'o').set(7, 18, 'o').set(38, 11, 'n').set(38, 24, 'o').set(14, 28, 'n').set(30, 28, 'n');
  // markers
  m.set(22, 32, '@'); m.set(3, 12, '1'); m.set(3, 22, '2'); m.set(20, 3, '3'); m.set(19, 1, '!'); m.set(33, 3, '4'); m.set(46, 17, '5');
  m.set(15, 10, '6'); m.set(31, 24, '7'); m.set(11, 25, '8'); m.set(24, 3, '9');
  m.set(44, 11, 'p'); m.set(47, 13, 'p'); m.set(44, 22, 'p'); m.set(47, 21, 'u'); m.set(47, 17, 'u'); m.set(40, 16, 'p'); m.set(45, 17, 'p');
  m.set(34, 34, 's'); m.set(37, 32, 's'); m.set(36, 34, 'q');
  m.set(48, 11, 'A'); m.set(48, 23, '+'); m.set(43, 13, 'B'); m.set(48, 15, '$'); m.set(25, 3, 'z');
  m.set(9, 9, 'L'); m.set(36, 9, 'L'); m.set(9, 26, 'L'); m.set(36, 26, 'L'); m.set(23, 17, 'K'); m.set(18, 21, 'T'); m.set(27, 15, 'T'); m.set(15, 2, 'P'); m.set(25, 5, 'P');
  m.set(37, 33, 'O');
  m.set(35, 3, 'S'); m.set(43, 23, 'Y'); m.set(30, 5, 'X'); m.set(37, 27, 'W'); m.set(8, 16, 'J');
  return {
    id: 'market', name: 'NEON MARKET', subtitle: 'District 2 / Glasswater Bazaar', music: 'grind', ambience: 'market', rain: 0.35,
    sky: { top: 0x080410, bot: 0x2a0a28, city: 0x1a1430, win: 0xff60c0, glow: 0x601040 }, fog: { color: 0x0a0410, near: 7, far: 32 },
    grid: m.rows(),
    legend: {
      '#': TL.bld('bldC', 6, 6), '%': TL.bld('bldB', 7, 8),
      'g': TL.bld('signGuns', 3), 'a': TL.bld('signArmor', 3), 'b': TL.bld('signBar', 3), 'F': TL.bld('signFix', 3), 'R': TL.bld('signRot', 2.5),
      'n': TL.bld('signNoodle', 3.2), 'o': TL.bld('signOpen', 3.2), 'C': { solid: true, wall: 'crate', h: 0.75, low: true }, 'c': { solid: true, wall: 'crate', h: 0.8, low: true },
      '.': TL.street({ lf: 0x3a2a48, lt: 0x1a1030, lb: 0x7a3a70, lth: 0xb090c0 }), ',': TL.street({ f: 0.12, floor: 'sidewalk', lf: 0x403448, lb: 0x6a3060 }),
      '^': TL.street({ f: 0.36, floor: 'tile', lf: 0x5a4060, lb: 0x8a5040, lth: 0xd0a0c0 }), 'v': TL.street({ f: 0.18, floor: 'sidewalk', lf: 0x4a3a50 }),
      '_': TL.indoor({ floor: 'wood', wall: 'brick', lf: 0x7a6a50, lc: 0x4a4030, lt: 0x8a7a60, lb: 0x4a3a2a, lth: 0xc0b090 }),
      'r': TL.indoor({ floor: 'carpet', wall: 'brick', ceil: 'ceilDark', lf: 0x6a2830, lc: 0x3a1018, lt: 0x8a3040, lb: 0x4a1820, lth: 0xd08080 }),
      'f': TL.indoor({ floor: 'carpet', wall: 'tech', ceil: 'ceilDark', lf: 0x4a3070, lc: 0x2a1840, lt: 0x6a40a0, lb: 0x302050, lth: 0xb090e0 }),
      'h': TL.indoor({ f: 0.1, c: 1.5, floor: 'asphalt', wall: 'brick', ceil: 'ceilDark', lf: 0x4a3a2a, lc: 0x2a2018, lt: 0x5a3020, lb: 0x3a2a1a, lth: 0x9a8070 }),
      'k': TL.indoor({ f: 0.1, c: 1.4, floor: 'grate', wall: 'sewer', ceil: 'ceilDark', lf: 0x2a4020, lc: 0x1a2814, lt: 0x2a3a20, lb: 0x3a5a20, lth: 0x80a070, step: 'metal' }),
      'd': TL.indoor({ door: {}, lf: 0x5a5a5a }),
      'D': TL.indoor({ door: { lock: 'rot_door', msg: 'Rotter steel door. Barred from the inside. (Hack it with TEC 5, or talk your way in.)', hack: 5 }, tex: 'doorLocked', lf: 0x4a3a2a }),
      'H': TL.indoor({ door: { lock: 'hatch_open', msg: 'The Drain hatch. Iron bolts, a padlock shaped like a skull. (Needs the Drain Hatch Key, or TEC 6 to bypass.)', hack: 6 }, tex: 'doorLocked', lf: 0x2a4020, wall: 'sewer' }),
      'E': TL.street({ f: 0.12, floor: 'sidewalk', lf: 0x403448 }),
      'x': TL.indoor({ f: 0.1, c: 1.4, floor: 'grate', wall: 'sewer', ceil: 'ceilDark', exit: 'drain', lf: 0x405020 })
    },
    marks: {
      '!': { prop: 'terminal', id: 'radio', light: 0xff9040, r: 2 }, '@': { player: true }, '1': { npc: 'grinder' }, '2': { npc: 'patch' }, '3': { npc: 'wen' }, '4': { npc: 'tally' }, '5': { npc: 'saint' },
      '6': { npc: 'citizenA' }, '7': { npc: 'citizenB' }, '8': { npc: 'preacher' }, '9': { npc: 'drunk' },
      'p': { enemy: 'punk', tag: 'rotter' }, 'u': { enemy: 'gunner', tag: 'rotter' }, 's': { enemy: 'shambler' }, 'q': { enemy: 'skitter' },
      'A': { armor: 'kevlar' }, '+': { item: 'medkit' }, 'B': { ammo: 'shells', n: 12 }, '$': { creds: 80 }, 'z': { item: 'antitox' },
      'L': { prop: 'lamp', light: 0x9a5a90, r: 4 }, 'K': { prop: 'fire', light: 0xc06020, r: 4 }, 'T': { prop: 'trash' }, 'P': { prop: 'plant' }, 'O': { prop: 'barrel', explode: true },
      'S': { item: 'shard3' }, 'Y': { item: 'shard4' }, 'X': { prop: 'terminal', id: 'tally_term' }, 'W': { prop: 'terminal', id: 'freight', light: 0x40c080, r: 2.5 }, 'J': { prop: 'terminal', id: 'pitboard', light: 0xff4fb0, r: 2 }
    },
    pools: [[23, 18, 7, 0x201028], [3, 12, 3, 0x302010], [32, 4, 3, 0x201040]]
  };
})();

// ------------------------------------------------------------------
// DISTRICT 3: THE DRAIN (Undercroft sewers)
// ------------------------------------------------------------------
LEVELS.drain = (() => {
  const m = Grid(52, 40, 'S');
  // entry chamber
  m.rect(2, 2, 7, 6, '=').set(5, 2, '=');
  // main west tunnel going south
  m.rect(4, 8, 3, 14, '=').rect(5, 8, 1, 14, '~');
  // first cross tunnel east
  m.rect(7, 12, 18, 3, '=').rect(7, 13, 18, 1, '~');
  // Marrow's safe room (north middle)
  m.rect(14, 3, 8, 6, '_').set(17, 9, 'd').rect(17, 10, 1, 2, '=');
  // pump room / lever area
  m.rect(25, 9, 9, 9, 'p').rect(28, 12, 3, 3, 'P');
  // south west cistern (big, deep water)
  m.rect(2, 22, 14, 10, 'w').rect(3, 23, 12, 1, '=').rect(3, 30, 12, 1, '=').rect(8, 23, 1, 8, '=');
  // corridor to Bloomborn camp
  m.rect(16, 26, 10, 3, '=').rect(16, 27, 10, 1, '~');
  m.rect(26, 22, 10, 10, 'b').set(31, 21, 'b').rect(30, 18, 3, 4, '=');
  // east tunnel to Mother's chamber
  m.rect(36, 26, 4, 3, '=').rect(40, 14, 10, 22, 'M').rect(42, 16, 6, 18, 'm');
  m.rect(36, 27, 4, 1, '~');
  // exit lift beyond the mother
  m.rect(44, 3, 4, 5, 'L').rect(45, 8, 2, 6, '=').set(45, 13, 'G').set(46, 13, 'G').set(46, 4, 'x').set(45, 4, 'x');
  // side loop with stalkers
  m.rect(34, 2, 8, 3, '=').rect(34, 5, 3, 4, '=').rect(41, 2, 3, 3, '=');
  m.set(33, 9, '=').set(33, 8, '=').rect(34, 8, 1, 1, '=');
  // markers
  m.set(5, 4, '@'); m.set(17, 5, '1'); m.set(30, 26, '2'); m.set(28, 24, '3'); m.set(33, 29, '3'); m.set(31, 23, '4'); m.set(45, 20, '5');
  m.set(5, 16, 's'); m.set(12, 13, 'k'); m.set(20, 14, 's'); m.set(23, 12, 't'); m.set(4, 20, 'k'); m.set(6, 19, 'k');
  m.set(27, 10, 's'); m.set(32, 16, 'h'); m.set(26, 16, 't'); m.set(5, 26, 's'); m.set(12, 28, 's'); m.set(10, 25, 'k'); m.set(14, 24, 't'); m.set(4, 29, 'r');
  m.set(37, 3, 'v'); m.set(40, 3, 'v'); m.set(35, 6, 'k'); m.set(42, 3, 'k');
  m.set(20, 27, 't'); m.set(23, 28, 's');
  m.set(8, 4, 'a'); m.set(20, 4, '+'); m.set(15, 4, 'c'); m.set(29, 13, 'q'); m.set(14, 30, '+'); m.set(3, 30, 'e'); m.set(41, 4, 'A'); m.set(43, 4, 'z'); m.set(33, 11, 'g'); m.set(8, 30, '$');
  m.set(6, 9, 'O'); m.set(24, 14, 'O'); m.set(10, 22, 'Q'); m.set(15, 23, 'Q'); m.set(27, 22, 'Q'); m.set(35, 22, 'Q'); m.set(42, 15, 'Q'); m.set(47, 15, 'Q'); m.set(42, 32, 'Q'); m.set(47, 33, 'Q');
  m.set(19, 3, 'X');
  m.set(28, 30, '6'); m.set(26, 10, '7'); m.set(34, 24, '8'); m.set(14, 8, '9'); m.set(12, 14, 'U');
  return {
    id: 'drain', name: 'THE DRAIN', subtitle: 'District 3 / Undercroft Sewers', music: 'void', ambience: 'sewer', rain: 0, exposure: 2.9,
    sky: null, fog: { color: 0x030602, near: 3, far: 17 },
    grid: m.rows(),
    legend: {
      'S': { solid: true, wall: 'sewer', h: 3 },
      '=': TL.indoor({ f: 0.1, c: 1.45, floor: 'grate', ceil: 'ceilDark', wall: 'sewer', lf: 0x2a3a20, lc: 0x101808, lt: 0x1a2410, lb: 0x3a5020, lth: 0x7a9a6a, step: 'metal' }),
      '~': TL.indoor({ f: -0.18, c: 1.45, floor: 'sludge', ceil: 'ceilDark', wall: 'sewer', lf: 0x3a6a18, lc: 0x1a3008, lt: 0x1a2a10, lb: 0x4a8020, lth: 0x8ab070, hurt: 5, liquid: 0.12, slow: 0.75, step: 'water' }),
      'w': TL.indoor({ f: -0.3, c: 2.2, floor: 'water', ceil: 'ceilDark', wall: 'sewer', lf: 0x1a2a3a, lc: 0x0a1018, lt: 0x14202a, lb: 0x2a4050, lth: 0x6a8090, liquid: 0.07, slow: 0.65, step: 'water' }),
      '_': TL.indoor({ f: 0.1, c: 1.4, floor: 'tile', ceil: 'ceil', wall: 'helix', lf: 0x8a9aa0, lc: 0x5a6a70, lt: 0x9aaab0, lb: 0x4a5a60, lth: 0xc0d0d8 }),
      'p': TL.indoor({ f: 0.1, c: 2.4, floor: 'metal', ceil: 'ceilDark', wall: 'metal', lf: 0x5a4a2a, lc: 0x201810, lt: 0x3a2a18, lb: 0x6a4a20, lth: 0xa09070, step: 'metal' }),
      'P': TL.indoor({ f: 0.4, c: 2.4, floor: 'hazard', ceil: 'ceilDark', wall: 'hazard', lf: 0x6a5a30, lc: 0x201810, lt: 0x3a2a18, lb: 0x6a4a20, lth: 0xa09070, step: 'metal' }),
      'b': TL.indoor({ f: 0.05, c: 2.0, floor: 'bloom', ceil: 'bloom', wall: 'bloom', lf: 0x4a2a5a, lc: 0x2a1438, lt: 0x5a3070, lb: 0x3a5a2a, lth: 0xb090d0 }),
      'M': TL.indoor({ f: 0, c: 4.2, floor: 'bloom', ceil: 'bloom', wall: 'bloom', lf: 0x3a2040, lc: 0x1a0a20, lt: 0x4a2050, lb: 0x3a6020, lth: 0xa080b0 }),
      'm': TL.indoor({ f: -0.15, c: 4.2, floor: 'sludge', ceil: 'bloom', wall: 'bloom', lf: 0x4a6a20, lc: 0x1a0a20, lt: 0x4a2050, lb: 0x5a8020, lth: 0xb0a0b0, hurt: 3, liquid: 0.05 }),
      'L': TL.indoor({ f: 0.1, c: 1.6, floor: 'hazard', ceil: 'ceil', wall: 'metal', lf: 0x6a6a50, lc: 0x404030, lt: 0x6a6a50, lb: 0x4a4a30, lth: 0xc0c0a0, step: 'metal' }),
      'G': TL.indoor({ f: 0.1, c: 1.45, door: { lock: 'mother_done', msg: 'The lift gate is fused shut with Bloom tissue. It pulses in time with something deeper in.' }, tex: 'doorLocked', wall: 'metal', lf: 0x4a4a30 }),
      'd': TL.indoor({ door: {}, wall: 'helix', lf: 0x6a7a80 }),
      'x': TL.indoor({ f: 0.1, c: 1.6, floor: 'hazard', ceil: 'ceil', wall: 'metal', exit: 'tower', lf: 0x8a8a60 })
    },
    marks: {
      '@': { player: true }, '1': { npc: 'marrow' }, '2': { npc: 'elder' }, '3': { npc: 'bloomkin' }, '4': { npc: 'hush2' }, '5': { boss: 'mother' },
      's': { enemy: 'shambler' }, 'k': { enemy: 'skitter' }, 't': { enemy: 'spitter' }, 'h': { enemy: 'howler' }, 'r': { enemy: 'brute' }, 'v': { enemy: 'stalker' },
      'a': { ammo: 'bullets', n: 30 }, '+': { item: 'medkit' }, 'c': { ammo: 'cells', n: 40 }, 'q': { weapon: 'nail', q: 1 }, 'e': { ammo: 'shells', n: 10 }, 'A': { armor: 'bioweave' }, 'z': { item: 'antitox' }, 'g': { ammo: 'gel', n: 30 }, '$': { creds: 120 },
      'O': { prop: 'barrel', explode: true }, 'Q': { prop: 'pod', light: 0x4a6a10, r: 2.5 }, 'X': { prop: 'terminal', id: 'marrow_term' },
      '6': { npc: 'lem2' }, '7': { prop: 'terminal', id: 'pump_plaque' }, '8': { prop: 'terminal', id: 'lantern_radio', light: 0xffb040, r: 2.5 }, '9': { prop: 'terminal', id: 'safe_note' }, 'U': { prop: 'terminal', id: 'pipe_scratch' }
    },
    pools: [[17, 5, 4, 0x202830], [30, 26, 5, 0x301838], [45, 24, 7, 0x281030], [29, 13, 4, 0x302008]]
  };
})();

// ------------------------------------------------------------------
// DISTRICT 4: HELIX TOWER
// ------------------------------------------------------------------
LEVELS.tower = (() => {
  const m = Grid(50, 40, 'H');
  // arrival lift lobby (south)
  m.rect(21, 33, 8, 5, 'l').set(24, 32, 'd');
  // security hall
  m.rect(20, 24, 10, 8, '_').rect(23, 27, 4, 2, 'K');
  m.set(24, 23, 'd').set(25, 23, 'd');
  // west labs
  m.rect(6, 20, 13, 9, 'b').set(19, 26, 'd').rect(9, 22, 2, 2, 'K').rect(14, 22, 2, 2, 'K').rect(9, 26, 2, 1, 'K');
  m.rect(6, 14, 5, 6, 'b').rect(6, 8, 9, 6, 'c');
  // east server farm
  m.rect(31, 18, 14, 12, 's').set(30, 26, 'd');
  for (let i = 0; i < 4; i++) m.rect(33 + i * 3, 20, 1, 8, 'R');
  // atrium (centre) with raised walkways
  m.rect(16, 8, 18, 15, 'a').rect(18, 10, 14, 11, 'A').rect(22, 13, 6, 5, 'a');
  m.set(24, 23, 'd').set(25, 23, 'd');
  // executive corridor north
  m.rect(23, 4, 4, 4, '_').set(24, 7, 'Y').set(25, 7, 'Y');
  // Core chamber
  m.rect(14, 0, 22, 1, 'H');
  m.rect(16, 1, 18, 3, 'C');
  m.rect(36, 1, 10, 6, 'e').set(35, 2, 'd');
  m.set(15, 10, 'd').rect(11, 10, 4, 1, 'b');
  m.rect(35, 10, 8, 6, 'e').set(34, 12, 'd');
  // markers
  m.set(25, 35, '@'); m.set(24, 36, '1'); m.set(24, 2, '2'); m.set(25, 2, 'X');
  m.set(21, 25, 't'); m.set(28, 25, 't'); m.set(22, 30, 'u'); m.set(28, 30, 'u'); m.set(25, 28, 'D');
  m.set(8, 21, 't'); m.set(16, 24, 'v'); m.set(12, 27, 'r'); m.set(8, 10, 'v'); m.set(12, 12, 'h'); m.set(8, 16, 'k'); m.set(9, 17, 'k');
  m.set(32, 19, 't'); m.set(43, 28, 't'); m.set(38, 24, 'D'); m.set(44, 19, 'u'); m.set(36, 29, 'D');
  m.set(19, 9, 't'); m.set(31, 9, 't'); m.set(20, 20, 'D'); m.set(30, 20, 'D'); m.set(24, 15, 'u'); m.set(26, 15, 'u'); m.set(17, 15, 'v');
  m.set(37, 2, 't'); m.set(44, 5, 't'); m.set(40, 11, 'v'); m.set(42, 14, 't');
  m.set(23, 36, '+'); m.set(27, 34, 'j'); m.set(7, 27, 'q'); m.set(44, 22, 'w'); m.set(41, 3, 'Z'); m.set(45, 1, 'B'); m.set(42, 12, '+'); m.set(7, 9, 'j'); m.set(13, 9, 'z'); m.set(18, 21, 'n'); m.set(31, 11, '+'); m.set(37, 15, 'g'); m.set(43, 11, 'f');
  m.set(21, 37, 'P'); m.set(28, 37, 'P'); m.set(23, 5, 'P'); m.set(34, 2, 'C');
  m.set(20, 35, 'L'); m.set(20, 34, 'E'); m.set(20, 36, 'E');
  m.set(44, 3, '3'); m.set(12, 24, '4'); m.set(21, 31, '5'); m.set(28, 33, '6');
  return {
    id: 'tower', name: 'HELIX TOWER', subtitle: 'District 4 / The Spire of Helix BioDyne', music: 'industrial', ambience: 'tower', rain: 0, exposure: 1.7,
    sky: null, fog: { color: 0x02060a, near: 6, far: 26 },
    grid: m.rows(),
    legend: {
      'H': { solid: true, wall: 'helix', h: 3 }, 'R': { solid: true, wall: 'tech', h: 1.6 }, 'K': { solid: true, wall: 'screen', h: 0.9, low: true }, 'Y': TL.indoor({ door: { lock: 'card_helix', msg: 'Executive door. Requires a Helix Black Card.', hack: 7 }, tex: 'doorLocked', wall: 'helix', lf: 0x6a7a80 }),
      'l': TL.indoor({ floor: 'hazard', wall: 'metal', lf: 0x6a6a60, lc: 0x40403a, lt: 0x6a6a5a, lb: 0x4a4a40, lth: 0xc0c0b0, step: 'metal' }),
      '_': TL.indoor({ floor: 'tile', wall: 'helix', lf: 0x8a98a8, lc: 0x5a6878, lt: 0xa0b0c0, lb: 0x4a5868, lth: 0xd0dce8 }),
      'b': TL.indoor({ floor: 'tile', wall: 'helix', lf: 0x6a9a90, lc: 0x3a5a58, lt: 0x7ab0a8, lb: 0x3a5a50, lth: 0xb0e0d8 }),
      'c': TL.indoor({ f: 0.1, c: 1.4, floor: 'bloom', wall: 'bloom', ceil: 'ceilDark', lf: 0x5a3060, lc: 0x2a1030, lt: 0x6a3070, lb: 0x304a20, lth: 0xc090d0 }),
      's': TL.indoor({ f: 0.1, c: 1.6, floor: 'grate', wall: 'tech', ceil: 'ceilDark', lf: 0x204858, lc: 0x102028, lt: 0x205060, lb: 0x103038, lth: 0x80c0d0, step: 'metal' }),
      'a': TL.indoor({ f: 0.1, c: 3.6, floor: 'tile', wall: 'helix', ceil: 'ceil', lf: 0x7a8898, lc: 0x4a5868, lt: 0x8a98a8, lb: 0x3a4858, lth: 0xc8d4e0 }),
      'A': TL.indoor({ f: 0.45, c: 3.6, floor: 'metal', wall: 'helix', ceil: 'ceil', lf: 0x6a7a8a, lc: 0x4a5868, lt: 0x8a98a8, lb: 0x30a0c0, lth: 0xc8d4e0, step: 'metal' }),
      'e': TL.indoor({ floor: 'carpet', wall: 'helix', lf: 0x6a5a4a, lc: 0x3a3028, lt: 0x8a7a6a, lb: 0x4a3a30, lth: 0xd0c0b0 }),
      'C': TL.indoor({ f: 0.1, c: 3.2, floor: 'grate', wall: 'tech', ceil: 'ceilDark', lf: 0x1a6070, lc: 0x0a2a38, lt: 0x2a8090, lb: 0x104050, lth: 0x90e0f0, step: 'metal' }),
      'd': TL.indoor({ door: {}, wall: 'helix', lf: 0x6a7a80 }),
      'L': TL.indoor({ floor: 'hazard', wall: 'metal', exit: 'terrace', lf: 0xa08a50, lth: 0xffe0a0 }), 'E': TL.bld('signHelix', 3)
    },
    marks: {
      '@': { player: true }, '1': { npc: 'rook2' }, '2': { npc: 'kade' }, 'X': { prop: 'terminal', id: 'core' },
      't': { enemy: 'trooper' }, 'u': { enemy: 'turret' }, 'D': { enemy: 'drone' }, 'v': { enemy: 'stalker' }, 'r': { enemy: 'brute' }, 'h': { enemy: 'howler' }, 'k': { enemy: 'skitter' },
      '+': { item: 'medkit' }, 'j': { ammo: 'cells', n: 60 }, 'q': { weapon: 'plasma', q: 1 }, 'w': { weapon: 'rail', q: 1 }, 'Z': { armor: 'aegis' }, 'B': { item: 'battery' }, 'z': { item: 'card_helix' }, 'n': { ammo: 'grenades', n: 4 }, 'g': { ammo: 'shells', n: 14 }, 'f': { armor: 'visor' },
      'P': { prop: 'plant' },
      '3': { prop: 'terminal', id: 'kade_desk', light: 0xffc080, r: 2 }, '4': { prop: 'terminal', id: 'lab_term', light: 0x40e0ff, r: 2 }, '5': { prop: 'terminal', id: 'fenn_locker' }, '6': { prop: 'terminal', id: 'lobby_screen', light: 0x30e8ff, r: 2.5 }
    },
    pools: [[25, 2, 6, 0x103040], [21, 35, 2, 0x605020], [12, 12, 4, 0x301038], [38, 24, 6, 0x082028]]
  };
})();

// ------------------------------------------------------------------
// THE TERRACE (above the Wall): gardens, Aubade's supper, Evergreen
// ------------------------------------------------------------------
LEVELS.terrace = (() => {
  const m = Grid(32, 24, '#');
  m.rect(0, 0, 32, 1, 'v').rect(1, 1, 20, 1, 'r');
  // gardens: lawn with gravel paths
  m.rect(1, 2, 20, 16, '.').rect(2, 3, 18, 13, 'g').rect(10, 2, 2, 16, '.').rect(1, 8, 20, 2, '.');
  // fountain
  m.rect(14, 11, 3, 3, 'w');
  // Aubade's garden supper (long table)
  m.rect(3, 12, 5, 1, 't');
  // Evergreen pharmacy (north east)
  m.rect(22, 2, 9, 6, '_').set(21, 5, 'd').set(21, 3, 'E').set(21, 7, 'E').rect(26, 3, 3, 1, 'k');
  // promenade east
  m.rect(22, 9, 9, 9, ',').rect(21, 12, 1, 3, ',').rect(30, 9, 1, 9, 'r').set(30, 8, '#');
  m.rect(24, 11, 1, 1, 'b').rect(27, 15, 2, 1, 'b');
  // the Wall lift platform (south)
  m.rect(12, 18, 6, 4, 'l').rect(10, 17, 10, 1, '.').rect(14, 22, 2, 1, 'x');
  // markers
  m.set(15, 20, '@');
  m.set(5, 11, '1'); m.set(27, 5, '2'); m.set(25, 13, '3'); m.set(17, 5, '4'); m.set(7, 4, '5'); m.set(4, 14, '6');
  m.set(3, 3, 'P'); m.set(19, 3, 'P'); m.set(3, 15, 'P'); m.set(19, 15, 'P'); m.set(9, 6, 'P'); m.set(12, 13, 'P'); m.set(23, 16, 'P'); m.set(29, 10, 'P'); m.set(8, 3, 'P'); m.set(13, 3, 'P');
  m.set(9, 9, 'L'); m.set(12, 9, 'L'); m.set(9, 17, 'L'); m.set(20, 17, 'L'); m.set(22, 10, 'L'); m.set(29, 16, 'L');
  m.set(15, 2, 'T'); m.set(23, 3, 'V'); m.set(28, 12, 'U'); m.set(1, 10, 'I'); m.set(28, 14, 'B');
  return {
    id: 'terrace', name: 'THE TERRACE', subtitle: 'Above the Wall / Where nobody looks down', music: 'terrace', ambience: 'terrace', rain: 0, exposure: 2.4,
    sky: { top: 0x0c0a1c, bot: 0x6a3a1a, city: 0x241a24, win: 0xffd080, glow: 0x804020 }, fog: { color: 0x140c0a, near: 9, far: 36 },
    grid: m.rows(),
    legend: {
      '#': TL.bld('bldA', 6, 3), 'E': TL.bld('signHelix', 3),
      'v': { solid: true, wall: 'concrete', h: 0.15, low: true }, 'r': { solid: true, wall: 'metal', h: 0.9, low: true },
      't': { solid: true, wall: 'crate', h: 0.7, low: true }, 'k': { solid: true, wall: 'screen', h: 0.9, low: true }, 'b': { solid: true, wall: 'concrete', h: 0.45, low: true },
      '.': TL.street({ floor: 'sidewalk', f: 0.05, lf: 0x7a6a50, lt: 0x504038, lb: 0x8a6040, lth: 0xe0c8a0 }),
      ',': TL.street({ floor: 'tile', f: 0.05, lf: 0x8a7a60, lt: 0x504038, lb: 0x8a6040, lth: 0xe8d8b8 }),
      'g': TL.street({ floor: 'carpet', f: 0.05, lf: 0x4a7a3a, lt: 0x2a4a2a, lb: 0x5a7a30, lth: 0xc0e0a0 }),
      'w': TL.street({ f: -0.1, floor: 'water', lf: 0x4a7a9a, lb: 0x6a9ab0, lth: 0xd0f0ff, liquid: 0.05, slow: 0.85, step: 'water' }),
      '_': TL.indoor({ floor: 'tile', wall: 'helix', lf: 0x9ab8a8, lc: 0x6a8878, lt: 0xb0d0c0, lb: 0x5a7868, lth: 0xe0fff0 }),
      'l': TL.street({ f: 0.12, floor: 'hazard', lf: 0x8a8060, lb: 0x6a5a30, lth: 0xffe0a0, step: 'metal' }),
      'd': TL.indoor({ door: {}, wall: 'helix', lf: 0x8a9a90 }),
      'x': TL.street({ f: 0.12, floor: 'hazard', exit: 'tower', lf: 0xa08a50 })
    },
    marks: {
      '@': { player: true }, '1': { npc: 'aubade' }, '2': { npc: 'pharmacist' }, '3': { npc: 'resident1' }, '4': { npc: 'resident2' }, '5': { npc: 'gardener' }, '6': { npc: 'resident3' },
      'P': { prop: 'plant' }, 'L': { prop: 'lamp', light: 0xc09050, r: 4 },
      'T': { prop: 'terminal', id: 'railing_sign' }, 'V': { prop: 'terminal', id: 'pharmacy', light: 0x60ffa0, r: 2.5 }, 'U': { prop: 'terminal', id: 'complaints' }, 'I': { prop: 'terminal', id: 'invitation', light: 0xffd080, r: 2 }, 'B': { prop: 'terminal', id: 'bench' }
    },
    pools: [[15, 12, 5, 0x305060], [5, 12, 4, 0x604020], [26, 5, 4, 0x206040], [15, 19, 4, 0x504020]]
  };
})();

// ===================================================================
// Level runtime: parse, build geometry, collision and line of sight
// ===================================================================
class Level {
  constructor(def) {
    this.def = def;
    const rows = def.grid;
    this.h = rows.length; this.w = Math.max(...rows.map(r => r.length));
    this.tiles = []; this.marks = []; this.doors = []; this.light = []; this.emitters = [];
    const solidOOB = { solid: true, wall: 'concrete', h: 6 };
    this.OOB = solidOOB;
    const isMark = ch => def.marks[ch] !== undefined;
    for (const k in def.marks) if (def.legend[k]) console.warn('marker/terrain clash in', def.id, k);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        let ch = rows[y][x] || '#';
        if (isMark(ch)) {
          this.marks.push({ x, y, ch, m: def.marks[ch] });
          // terrain under a marker = first neighbouring real terrain
          let under = null;
          for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1]]) {
            const c = (rows[y + dy] || '')[x + dx];
            if (c && !isMark(c) && def.legend[c] && !def.legend[c].solid && !def.legend[c].door && !def.legend[c].exit) { under = c; break; }
          }
          ch = under || Object.keys(def.legend).find(k => !def.legend[k].solid && !def.legend[k].door && !def.legend[k].exit);
        }
        let t = def.legend[ch] || solidOOB;
        t = Object.assign({ ch }, t);
        if (t.solid) t.h = (t.h || 3) + (t.hv ? Math.floor(hash(x, y * 3 + 1) * 3) / 2 * t.hv / 1.5 : 0);
        if (t.door) { const d = { x, y, open: 0, target: 0, lock: t.door.lock, msg: t.door.msg, hack: t.door.hack, t }; t.doorRef = d; this.doors.push(d); }
        this.tiles.push(t);
        this.light.push([0, 0, 0]);
        if (t.solid && t.wall && t.wall.startsWith('sign')) this.emitters.push({ type: 'buzz', x: x + 0.5, y: y + 0.5, vol: 0.25 });
        if (t.hurt && hash(x, y) < 0.2) this.emitters.push({ type: 'bubble', x: x + 0.5, y: y + 0.5, vol: 0.3 });
      }
    }
    // light pools
    const addPool = (px, py, r, col) => {
      const c = hexToArr(col);
      for (let y = Math.floor(py - r); y <= py + r; y++) for (let x = Math.floor(px - r); x <= px + r; x++) {
        if (x < 0 || y < 0 || x >= this.w || y >= this.h) continue;
        const d = dist2(x + 0.5, y + 0.5, px, py); if (d > r) continue;
        const k = Math.pow(1 - d / r, 1.4), L = this.light[y * this.w + x];
        L[0] += c[0] * k; L[1] += c[1] * k; L[2] += c[2] * k;
      }
    };
    for (const p of def.pools || []) addPool(p[0] + 0.5, p[1] + 0.5, p[2], p[3]);
    for (const mk of this.marks) if (mk.m.light) addPool(mk.x + 0.5, mk.y + 0.5, mk.m.r || 3, mk.m.light);
    // signs glow onto nearby floor
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const t = this.T(x, y);
      if (t.solid && t.wall && t.wall.startsWith('sign')) {
        const tex = R.textures[t.wall]; const col = SIGN_COLS[t.wall] || 0x402040;
        addPool(x + 0.5, y + 0.5, 3.2, mulCol(col, 0.35));
      }
      if (t.hurt && t.liquid) addPool(x + 0.5, y + 0.5, 1.2, 0x0c1a05);
    }
  }
  T(x, y) { x = Math.floor(x); y = Math.floor(y); if (!(x >= 0 && y >= 0 && x < this.w && y < this.h)) return this.OOB; return this.tiles[y * this.w + x]; }
  L(x, y) { x = Math.floor(x); y = Math.floor(y); if (!(x >= 0 && y >= 0 && x < this.w && y < this.h)) return [0, 0, 0]; return this.light[y * this.w + x]; }
  doorAt(x, y) { const t = this.T(x, y); return t.doorRef || null; }
  floorAt(x, y) { const t = this.T(x, y); if (t.solid) return t.h; return t.f || 0; }
  ceilAt(x, y) { const t = this.T(x, y); return t.c === null || t.c === undefined ? 99 : t.c; }
  // lowest ceiling over open tiles within r of (x, y): keeps the player's head and the camera's near plane under it
  ceilNear(x, y, r) {
    let c = 99;
    for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
      const t = this.T(tx, ty); if (t.solid || t.c === null || t.c === undefined) continue;
      // an open door's slab hangs just under its tile's ceiling (and lower while it is still rising): its bottom edge is the ceiling there
      const d = t.doorRef, tc = d && d.mesh ? Math.min(t.c, d.mesh.position.y - d.hgt / 2) : t.c;
      const cx = clamp(x, tx, tx + 1), cy = clamp(y, ty, ty + 1); if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) c = Math.min(c, tc);
    }
    return c;
  }
  // highest floor over open tiles within r of (x, y): a step the body can walk up (<= 0.42) still stands above a low (sliding) eye
  floorNear(x, y, r) {
    let f = -99;
    for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
      const t = this.T(tx, ty); if (t.solid) continue;
      const cx = clamp(x, tx, tx + 1), cy = clamp(y, ty, ty + 1); if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) f = Math.max(f, t.f || 0);
    }
    return f;
  }
  // push the point (x, y) out to r from every wall or closed door that rises above height z; returns [x, y]
  // (the camera uses it: the body can overlap a crate's side while it drops off the crate's top)
  pushOut(x, y, r, z) {
    for (let k = 0; k < 2; k++) for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
      const t = this.T(tx, ty); if (!(t.solid && (t.h ?? 99) > z) && !(t.doorRef && t.doorRef.open < 0.85)) continue;
      const cx = clamp(x, tx, tx + 1), cy = clamp(y, ty, ty + 1), d = Math.hypot(x - cx, y - cy);
      if (d < r && d > 1e-6) { x = cx + (x - cx) * r / d; y = cy + (y - cy) * r / d; }
    }
    return [x, y];
  }
  // is tile blocked for a mover standing at floor height fz
  blocked(tx, ty, fz, isEnemy = false, fly = 0) {
    const t = this.T(tx, ty);
    if (t.solid) return !(fly && t.low && fz + fly > t.h);
    if (t.doorRef && t.doorRef.open < 0.85) return true;
    if (!fly && (t.f || 0) - fz > 0.42) return true;
    if (isEnemy && t.hurt && !fly && Math.random() < 0) return true;
    return false;
  }
  // 2D DDA ray; returns distance to first opaque tile (solid/closed door)
  rayDist(x, y, dx, dy, maxD = 64, zAt = null) {
    let mapX = Math.floor(x), mapY = Math.floor(y);
    const ddx = Math.abs(1 / (dx || 1e-9)), ddy = Math.abs(1 / (dy || 1e-9));
    let stepX, stepY, sx, sy;
    if (dx < 0) { stepX = -1; sx = (x - mapX) * ddx; } else { stepX = 1; sx = (mapX + 1 - x) * ddx; }
    if (dy < 0) { stepY = -1; sy = (y - mapY) * ddy; } else { stepY = 1; sy = (mapY + 1 - y) * ddy; }
    let d = 0, side = 0;
    for (let i = 0; i < 200; i++) {
      if (sx < sy) { d = sx; sx += ddx; mapX += stepX; side = 0; } else { d = sy; sy += ddy; mapY += stepY; side = 1; }
      if (d > maxD) return { d: maxD, hit: false };
      const t = this.T(mapX, mapY);
      const hz = zAt ? zAt(d) : 0.5;
      if (t.solid && hz < t.h) return { d, hit: true, tx: mapX, ty: mapY, side, t };
      if (t.doorRef && t.doorRef.open < 0.85) return { d, hit: true, tx: mapX, ty: mapY, side, t, door: t.doorRef };
      if (!t.solid && hz < (t.f || 0)) return { d, hit: true, tx: mapX, ty: mapY, side, t, floor: true };
      if (!t.solid && t.c !== null && t.c !== undefined && hz > t.c) return { d, hit: true, tx: mapX, ty: mapY, side, t, ceil: true };
    }
    return { d: maxD, hit: false };
  }
  los(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy);
    if (L < 0.01) return true;
    const r = this.rayDist(ax, ay, dx / L, dy / L, L, d => az + (bz - az) * (d / L));
    return !r.hit;
  }
  // ---------- mesh building ----------
  build(scene) {
    const groups = {};
    const G = (tex) => groups[tex] || (groups[tex] = { p: [], u: [], c: [], n: [], i: [] });
    const quad = (tex, v, uv, cols, nrm) => {
      const g = G(tex), base = g.p.length / 3;
      for (let k = 0; k < 4; k++) { g.p.push(...v[k]); g.u.push(...uv[k]); g.c.push(...cols[k]); g.n.push(...nrm); }
      g.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    const W = this.w, H = this.h;
    const tl = (x, y, key) => { // tile light component + pool
      const t = this.T(x, y); const p = this.L(x, y);
      const b = hexToArr(t[key] || t.lf || 0x404040);
      const pk = key === 'lc' ? 0.55 : key === 'lt' ? 0.35 : 1;
      return [b[0] + p[0] * pk, b[1] + p[1] * pk, b[2] + p[2] * pk];
    };
    // smooth corner light from up to four open tiles around the corner
    const corner = (cx, cy, key) => {
      let s = [0, 0, 0], n = 0;
      for (const [ox, oy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
        const t = this.T(cx + ox, cy + oy); if (t.solid) continue;
        const l = tl(cx + ox, cy + oy, key); s[0] += l[0]; s[1] += l[1]; s[2] += l[2]; n++;
      }
      return n ? [s[0] / n, s[1] / n, s[2] / n] : [0, 0, 0];
    };
    const dirs = [[1, 0, 'E'], [-1, 0, 'W'], [0, 1, 'S'], [0, -1, 'N']];
    const wallQuad = (tex, x, y, d, y0, y1, cb, ct) => {
      if (y1 - y0 < 0.001) return;
      // wall on edge of tile (x,y) facing into the tile, towards direction d
      let a, b, nrm;
      if (d === 'E') { a = [x + 1, y + 1]; b = [x + 1, y]; nrm = [-1, 0, 0]; }
      else if (d === 'W') { a = [x, y]; b = [x, y + 1]; nrm = [1, 0, 0]; }
      else if (d === 'S') { a = [x, y + 1]; b = [x + 1, y + 1]; nrm = [0, 0, -1]; }
      else { a = [x + 1, y]; b = [x, y]; nrm = [0, 0, 1]; }
      // u must increase to the viewer's right, or signs read mirrored on W/S facing walls
      const fl = (d === 'W' || d === 'S') ? -1 : 1;
      const u0 = fl * ((d === 'E' || d === 'W') ? a[1] : a[0]), u1 = fl * ((d === 'E' || d === 'W') ? b[1] : b[0]);
      const cA = cb[0], cB = cb[1], tA = ct[0], tB = ct[1];
      quad(tex, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]],
        [[u0, y0], [u1, y0], [u1, y1], [u0, y1]], [cA, cB, tB, tA], nrm);
    };
    const edgeCorners = (x, y, d) => d === 'E' ? [[x + 1, y + 1], [x + 1, y]] : d === 'W' ? [[x, y], [x, y + 1]] : d === 'S' ? [[x, y + 1], [x + 1, y + 1]] : [[x + 1, y], [x, y]];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const A = this.T(x, y);
      if (A.solid) {
        // top cap for low solids, and height-difference faces between solids
        const top = hexToArr(0x303440);
        if (A.low || A.h < 3.2) quad(A.wall, [[x, A.h, y], [x + 1, A.h, y], [x + 1, A.h, y + 1], [x, A.h, y + 1]], [[0, 0], [1, 0], [1, 1], [0, 1]], [top, top, top, top], [0, 1, 0]);
        for (const [dx, dy, d] of dirs) {
          const B = this.T(x + dx, y + dy);
          if (B.solid && B.h < A.h && B !== this.OOB) {
            const c0 = hexToArr(0x22252e), c1 = hexToArr(0x14161c);
            // face belongs to A, looking toward B: build as a wall of tile B facing back
            const od = d === 'E' ? 'W' : d === 'W' ? 'E' : d === 'S' ? 'N' : 'S';
            wallQuad(A.wall, x + dx, y + dy, od, B.h, A.h, [c0, c0], [c1, c1]);
          }
        }
        continue;
      }
      const f = A.f || 0, c = (A.c === null || A.c === undefined) ? null : A.c;
      // floor
      const fc = [corner(x, y, 'lf'), corner(x + 1, y, 'lf'), corner(x + 1, y + 1, 'lf'), corner(x, y + 1, 'lf')];
      if (!A.doorRef) quad(A.floor || 'concrete', [[x, f, y], [x + 1, f, y], [x + 1, f, y + 1], [x, f, y + 1]], [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], fc, [0, 1, 0]);
      else quad(A.floor || 'concrete', [[x, f, y], [x + 1, f, y], [x + 1, f, y + 1], [x, f, y + 1]], [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], fc, [0, 1, 0]);
      if (c !== null) {
        const cc = [corner(x, y, 'lc'), corner(x + 1, y, 'lc'), corner(x + 1, y + 1, 'lc'), corner(x, y + 1, 'lc')];
        quad(A.ceil || 'ceil', [[x, c, y + 1], [x + 1, c, y + 1], [x + 1, c, y], [x, c, y]], [[x, y + 1], [x + 1, y + 1], [x + 1, y], [x, y]], [cc[3], cc[2], cc[1], cc[0]], [0, -1, 0]);
      }
      for (const [dx, dy, d] of dirs) {
        const B = this.T(x + dx, y + dy);
        const ec = edgeCorners(x, y, d);
        const lb = [corner(ec[0][0], ec[0][1], 'lb'), corner(ec[1][0], ec[1][1], 'lb')];
        const lt = [tl(x, y, 'lt'), tl(x, y, 'lt')];
        if (B.solid) {
          // a low solid (crate, rail, bench) stops at its own top under a ceiling too: it is something you stand on, not a pillar
          const top = B.low ? Math.min(B.h, c !== null ? c : 99) : c !== null ? c : B.h;
          if (top > f) {
            // split tall walls so the gradient sits low (DOOM64 style wall-bottom glow)
            const mid = Math.min(top, f + 1.3);
            wallQuad(B.wall, x, y, d, f, mid, lb, lt);
            if (top > mid) { const dk = lt.map(v => v.map(q => q * 0.8)); wallQuad(B.wall, x, y, d, mid, top, lt, dk); }
          }
          continue;
        }
        const bf = B.f || 0, bc = (B.c === null || B.c === undefined) ? null : B.c;
        if (bf > f) wallQuad(B.stepTex || (B.floor === 'grate' ? 'metal' : B.wall && !B.door ? B.wall : 'concrete'), x, y, d, f, bf, lb, [lb[0].map(v => v * 1.1), lb[1].map(v => v * 1.1)]);
        const topA = c === null ? 99 : c, topB = bc === null ? 99 : bc;
        if (topB < topA) {
          const upTo = c !== null ? c : (B.roof || topB + 0.8);
          wallQuad(B.doorRef ? (B.wall || 'metal') : (B.wall || 'concrete'), x, y, d, topB, upTo, lt, lt.map(v => v.map(q => q * 0.6)));
        }
      }
    }
    const meshes = [];
    for (const key in groups) {
      const g = groups[key];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3));
      geo.setIndex(g.i);
      const tex = R.textures[key] || R.textures.concrete;
      const matId = TEX_MAT[key] ?? MAT.WALL;
      const mat = R.worldMaterial(tex, matId, { emisMat: key.startsWith('bld') ? MAT.WINDOW : key === 'ceil' ? MAT.CEIL : MAT.NEON, emisK: EMIS_K[key] ?? 1, scroll: (key === 'water' ? 0.06 : key === 'sludge' ? 0.1 : 0) });
      mat.side = THREE.DoubleSide;
      const mesh = new THREE.Mesh(geo, mat);
      scene.add(mesh); meshes.push(mesh);
    }
    // doors
    for (const d of this.doors) {
      const t = d.t; const f = t.f || 0, c = t.c ?? 1.4; const hgt = c - f;
      const geo = new THREE.BoxGeometry(1, hgt, 1);
      const col = []; const L = tl(d.x, d.y, 'lth').map(v => v * 0.8);
      for (let i = 0; i < geo.attributes.position.count; i++) col.push(...L);
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      // scale uvs for the box so the texture covers 1 unit
      const mat = R.worldMaterial(R.textures[t.tex || 'door'], MAT.METAL, {});
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(d.x + 0.5, f + hgt / 2, d.y + 0.5);
      d.mesh = mesh; d.base = f + hgt / 2; d.hgt = hgt;
      scene.add(mesh); meshes.push(mesh);
    }
    this.meshes = meshes;
  }
  updateDoors(dt) {
    for (const d of this.doors) {
      if (d.open !== d.target) {
        d.open += Math.sign(d.target - d.open) * dt * 1.6;
        if (Math.abs(d.open - d.target) < dt * 1.7) d.open = d.target;
        d.mesh.position.y = d.base + d.open * d.hgt * 0.98;
      }
      if (d.target === 1 && d.open === 1) {
        d.timer = (d.timer || 0) + dt;
        if (d.timer > 4 && !d.stayOpen) {
          // close only if nobody stands in the doorway
          const busy = Game.entitiesNear(d.x + 0.5, d.y + 0.5, 0.9);
          if (!busy) { d.target = 0; d.timer = 0; Audio2.play('door', { x: d.x + 0.5, y: d.y + 0.5 }, 0.8); }
        }
      }
    }
  }
}
const TEX_MAT = { asphalt: MAT.FLOOR, sidewalk: MAT.FLOOR, tile: MAT.FLOOR, wood: MAT.FLOOR, carpet: MAT.FLOOR, grate: MAT.METAL, metal: MAT.METAL, hazard: MAT.METAL, water: MAT.LIQUID, sludge: MAT.LIQUID, ceil: MAT.CEIL, ceilDark: MAT.CEIL, brick: MAT.BRICK, sewer: MAT.BRICK, bloom: MAT.BLOOM, tech: MAT.METAL, helix: MAT.WALL, door: MAT.METAL, doorLocked: MAT.METAL, crate: MAT.WALL, screen: MAT.METAL, concrete: MAT.WALL, bldA: MAT.WALL, bldB: MAT.WALL, bldC: MAT.WALL };
// emissive strength per surface: glowing slime and bloom veins read as sickly light, not neon floor tiles
const EMIS_K = { ceil: 0.75, sludge: 0.5, bloom: 0.45, water: 0.6 };
const SIGN_COLS = { signClinic: 0x40ff9a, signBar: 0xff4fb0, signNoodle: 0xffb340, signGuns: 0xff5040, signArmor: 0x40c8ff, signHelix: 0x30e8ff, signWard: 0xffd040, signOpen: 0xff4fb0, signFix: 0xc070ff, signDanger: 0xff3030, signRot: 0xa8ff3c };
