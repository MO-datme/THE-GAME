// ===================================================================
// Screens: title, character creation, HUD, menus, shop, ending
// ===================================================================
const LOGO = [
  "███╗   ██╗███████╗ ██████╗ ███╗   ██╗    ██████╗  ██████╗ ████████╗",
  "████╗  ██║██╔════╝██╔═══██╗████╗  ██║    ██╔══██╗██╔═══██╗╚══██╔══╝",
  "██╔██╗ ██║█████╗  ██║   ██║██╔██╗ ██║    ██████╔╝██║   ██║   ██║   ",
  "██║╚██╗██║██╔══╝  ██║   ██║██║╚██╗██║    ██╔══██╗██║   ██║   ██║   ",
  "██║ ╚████║███████╗╚██████╔╝██║ ╚████║    ██║  ██║╚██████╔╝   ██║   ",
  "╚═╝  ╚═══╝╚══════╝ ╚═════╝ ╚═╝  ╚═══╝    ╚═╝  ╚═╝ ╚═════╝    ╚═╝   "
];
const INTRO = [
  'KESSLER SPRAWL. YEAR 31 AFTER THE BLOOM.',
  '',
  'Helix BioDyne promised a cure for death. What leaked from their labs instead was the Bloom: a mutagen that turns most of its hosts into shambling, hungry flesh, and a few into something new.',
  '',
  'The rich sealed themselves above the Wall. The Ward, Helix\'s private police, keeps the rest of us below it.',
  '',
  'You were a Helix courier. Three nights ago someone shot you and threw you in the Rustline canal. You do not remember why.',
  '',
  'But the chip behind your ear is still blinking.'
];
const C = { cyan: 0x40e0ff, pink: 0xff4fb0, amber: 0xffc040, green: 0x60ff90, red: 0xff5050, white: 0xe8f4f8, dim: 0x6a8a98, dark: 0x04060a, panel: 0x070a10 };

const UIS = {
  menuSel: 0, create: null, invSel: 0, invTab: 0, shopTab: 0, shopSel: 0, shopScroll: 0, introT: 0, settingsFrom: null, endT: 0,
  draw(dt) {
    const s = Game.state;
    if (s === 'title') return this.title(dt);
    if (s === 'create') return this.creation(dt);
    if (s === 'intro') return this.intro(dt);
    if (s === 'settings') return this.settings(dt);
    if (s === 'ending') return this.ending(dt);
    if (s === 'controls') return this.controls(dt);
    // in-game screens draw over the HUD
    this.hud(dt);
    if (s === 'dialogue') Dialog.draw();
    else if (s === 'pause') this.pause(dt);
    else if (s === 'inventory') this.inventory(dt);
    else if (s === 'character') this.character(dt);
    else if (s === 'journal') this.journal(dt);
    else if (s === 'map') this.map(dt);
    else if (s === 'shop') Shop.draw(dt);
    else if (s === 'dead') this.dead(dt);
    else if (s === 'intro_card') this.card(dt);
  },
  // generic keyboard menu helper
  menu(items, x, y, w, opts = {}) {
    const n = items.length;
    if (Input.hit('ArrowDown') || Input.hit('KeyS')) { this.menuSel = (this.menuSel + 1) % n; Audio2.ui('move'); }
    if (Input.hit('ArrowUp') || Input.hit('KeyW')) { this.menuSel = (this.menuSel - 1 + n) % n; Audio2.ui('move'); }
    let chosen = -1;
    items.forEach((it, i) => {
      if (UI.inRect(x, y + i * (opts.gap || 1), w, 1) && !it.disabled) this.menuSel = i;
      if (UI.button(x, y + i * (opts.gap || 1), w, it.label, { selected: this.menuSel === i, disabled: it.disabled, right: it.right, hl: opts.hl })) chosen = i;
    });
    if ((Input.hit('Enter') || Input.hit('Space')) && items[this.menuSel] && !items[this.menuSel].disabled) { chosen = this.menuSel; Audio2.ui('click'); }
    if (chosen >= 0 && items[chosen].fn) items[chosen].fn();
    return chosen;
  },
  logo(y) {
    const w = LOGO[0].length, x = Math.floor((R.ucols - w) / 2);
    const cols = [0xff40c0, 0xe050e0, 0xb060ff, 0x7080ff, 0x40c0ff, 0x30e8ff];
    LOGO.forEach((l, j) => {
      const g = Math.random() < 0.03 ? randi(-3, 3) : 0;
      UI.text(x + g, y + j, l, cols[j]);
    });
    return x;
  },
  // ---------------- title ----------------
  title(dt) {
    const cx = R.ucols / 2;
    UI.fill(0, 0, R.ucols, R.urows, 0x000000, 0.35);
    const ly = Math.max(2, Math.floor(R.urows * 0.14));
    this.logo(ly);
    UI.center(ly + 7, 'K E S S L E R   S P R A W L', C.amber);
    UI.center(ly + 9, 'an ASCII first-person shooter RPG', C.dim);
    const save = Store.get('save');
    const items = [
      { label: 'NEW GAME', fn: () => { this.create = { step: 0, name: 'RUNNER', bg: 0, stats: { STR: 3, REF: 3, TEC: 3, VIT: 3, NRV: 3 }, pts: 6, diff: 1 }; Game.setState('create'); this.menuSel = 0; } },
      { label: save ? 'CONTINUE  (' + (LEVELS[save.level] ? LEVELS[save.level].name : '') + ')' : 'CONTINUE', disabled: !save, fn: () => { Game.loadSave(save); } },
      { label: 'CONTROLS', fn: () => { Game.setState('controls'); } },
      { label: 'SETTINGS', fn: () => { this.settingsFrom = 'title'; Game.setState('settings'); this.menuSel = 0; } }
    ];
    const mw = 34, mx = Math.floor(cx - mw / 2), my = ly + 12;
    UI.box(mx - 2, my - 1, mw + 4, items.length * 2 + 1, C.cyan, C.dark, 0.85);
    this.menu(items, mx, my, mw, { gap: 2 });
    UI.center(R.urows - 3, Audio2.ready ? 'Mouse + WASD. Click to capture the mouse. Headphones recommended.' : 'Click or press any key to enable sound.', C.dim);
    UI.center(R.urows - 2, 'Original game. Procedural visuals and audio. v1.0', 0x405060);
  },
  controls() {
    UI.fill(0, 0, R.ucols, R.urows, 0, 0.6);
    const w = 70, x = Math.floor((R.ucols - w) / 2), y = 3;
    UI.box(x, y, w, 30, C.cyan, C.dark, 0.95, 'CONTROLS');
    const rows = [['W A S D / Arrows', 'Move (arrows left/right turn)'], ['Mouse', 'Look and aim'], ['Left click', 'Fire / swing'], ['Shift', 'Sprint'], ['E', 'Talk, open doors, use terminals'], ['Space', 'Jump (hold + strafe to bunny hop)'], ['R', 'Reload'], ['1 - 7, wheel', 'Weapons by type: melee, pistol, shotgun, auto, rifle, energy, heavy'], ['Q', 'Background ability'], ['H', 'Quick-use medkit / stim'], ['I', 'Inventory: equip armor, weapons, use items'], ['C', 'Character: spend stat points, pick perks'], ['J', 'Journal: quests'], ['Tab / M', 'District map'], ['G', 'Toggle Solid Glyphs render mode'], ['Esc', 'Pause']];
    rows.forEach((r, i) => { UI.text(x + 3, y + 2 + i * 1.6, r[0], C.amber); UI.text(x + 24, y + 2 + i * 1.6, r[1], C.white); });
    UI.text(x + 3, y + 27, 'Dialogue: number keys or click. [STAT N] options need that stat.', C.dim);
    if (UI.button(x + w / 2 - 6, y + 28, 12, '  BACK', { selected: true }) || Input.hit('Escape') || Input.hit('Enter')) Game.setState(Game.player && !Game.preview ? 'pause' : 'title');
  },
  settings() {
    UI.fill(0, 0, R.ucols, R.urows, 0, 0.6);
    const S = Game.settings, w = 56, x = Math.floor((R.ucols - w) / 2), y = Math.floor(R.urows / 2) - 11;
    UI.box(x, y, w, 24, C.cyan, C.dark, 0.95, 'SETTINGS');
    const row = (i, label, val, dec, inc) => {
      const yy = y + 2 + i * 2;
      UI.text(x + 3, yy, label, C.white);
      if (UI.button(x + 28, yy, 3, '-')) dec();
      UI.text(x + 32, yy, String(val).padStart(6), C.amber);
      if (UI.button(x + 40, yy, 3, '+')) inc();
    };
    const pct = v => Math.round(v * 100) + '%';
    row(0, 'Master volume', pct(S.master), () => { S.master = clamp(S.master - 0.1, 0, 1); Game.applySettings(); }, () => { S.master = clamp(S.master + 0.1, 0, 1); Game.applySettings(); });
    row(1, 'Music volume', pct(S.music), () => { S.music = clamp(S.music - 0.1, 0, 1); Game.applySettings(); }, () => { S.music = clamp(S.music + 0.1, 0, 1); Game.applySettings(); });
    row(2, 'Effects & voices', pct(S.sfx), () => { S.sfx = clamp(S.sfx - 0.1, 0, 1); Game.applySettings(); }, () => { S.sfx = clamp(S.sfx + 0.1, 0, 1); Game.applySettings(); });
    row(3, 'Mouse sensitivity', S.sens.toFixed(1), () => { S.sens = clamp(S.sens - 0.1, 0.2, 3); Game.applySettings(); }, () => { S.sens = clamp(S.sens + 0.1, 0.2, 3); Game.applySettings(); });
    row(4, 'Render mode', S.solid ? 'SOLID' : 'GLYPH', () => { S.solid = !S.solid; Game.applySettings(); }, () => { S.solid = !S.solid; Game.applySettings(); });
    row(5, 'Invert mouse Y', S.invert ? 'ON' : 'OFF', () => { S.invert = !S.invert; Game.applySettings(); }, () => { S.invert = !S.invert; Game.applySettings(); });
    row(8, 'Field of view', (S.fov || 112) + '°', () => { S.fov = clamp((S.fov || 112) - 4, 90, 130); Game.applySettings(); }, () => { S.fov = clamp((S.fov || 112) + 4, 90, 130); Game.applySettings(); });
    const DET = ['NORMAL', 'HIGH', 'ULTRA'];
    row(6, 'Glyph detail', DET[S.detail ?? 1], () => { S.detail = clamp((S.detail ?? 1) - 1, 0, 2); Game.applySettings(); }, () => { S.detail = clamp((S.detail ?? 1) + 1, 0, 2); Game.applySettings(); });
    row(7, 'Edge outlines', S.edges ? 'ON' : 'OFF', () => { S.edges = !S.edges; Game.applySettings(); }, () => { S.edges = !S.edges; Game.applySettings(); });
    if (UI.button(x + w / 2 - 6, y + 21, 12, '  BACK', { selected: true }) || Input.hit('Escape')) Game.setState(this.settingsFrom || 'title');
  },
  // ---------------- character creation ----------------
  creation() {
    const c = this.create, W = Math.min(R.ucols - 4, 120), x = Math.floor((R.ucols - W) / 2);
    UI.fill(0, 0, R.ucols, R.urows, 0x000000, 0.55);
    const H = Math.min(R.urows - 2, 44), y = Math.floor((R.urows - H) / 2);
    UI.box(x, y, W, H, C.pink, C.dark, 0.95, 'CREATE YOUR RUNNER  ' + (c.step + 1) + '/4');
    const steps = ['NAME', 'BACKGROUND', 'ATTRIBUTES', 'DIFFICULTY'];
    steps.forEach((s, i) => UI.text(x + 3 + i * 18, y + 2, (i === c.step ? '► ' : '  ') + s, i === c.step ? C.amber : i < c.step ? C.green : C.dim));
    UI.hline(x + 2, y + 3, W - 4, 0x402040);
    const by = y + 5;
    const next = () => { c.step++; this.menuSel = 0; Audio2.ui('click'); };
    const back = () => { if (c.step === 0) Game.setState('title'); else c.step--; this.menuSel = 0; };
    if (c.step === 0) {
      UI.text(x + 4, by, 'What do they call you on the street?', C.white);
      for (const k of Input.typed) {
        if (k === 'Backspace') c.name = c.name.slice(0, -1);
        else if (k.length === 1 && /[a-z0-9 \-_.]/i.test(k) && c.name.length < 14) c.name += k.toUpperCase();
      }
      UI.box(x + 4, by + 2, 30, 3, C.cyan, 0x000000, 1, null, false);
      UI.text(x + 6, by + 3, c.name + (Math.floor(Game.t * 2) % 2 ? '_' : ' '), C.amber);
      UI.text(x + 4, by + 6, 'Type a name, then press Enter.', C.dim);
      if (Input.hit('Enter') && c.name.trim()) next();
    } else if (c.step === 1) {
      UI.text(x + 4, by, 'Who were you before the canal?', C.white);
      const n = BACKGROUNDS.length;
      if (Input.hit('ArrowDown') || Input.hit('KeyS')) c.bg = (c.bg + 1) % n;
      if (Input.hit('ArrowUp') || Input.hit('KeyW')) c.bg = (c.bg - 1 + n) % n;
      BACKGROUNDS.forEach((b, i) => {
        const yy = by + 2 + i * 2;
        if (UI.inRect(x + 4, yy, 30, 1)) c.bg = i;
        if (UI.button(x + 4, yy, 30, b.name, { selected: c.bg === i, hl: C.pink })) { c.bg = i; }
      });
      const b = BACKGROUNDS[c.bg], dx = x + 38, dw = W - 42;
      UI.box(dx, by + 1, dw, 16, C.pink, C.panel, 1, b.name.toUpperCase(), false);
      wrap(b.desc, dw - 4).forEach((l, i) => UI.text(dx + 2, by + 3 + i, l, C.white));
      UI.text(dx + 2, by + 7, 'Bonuses: ' + Object.keys(b.stats).map(k => `+${b.stats[k]} ${k}`).join('  '), C.green);
      UI.text(dx + 2, by + 8, 'Ability: ' + ABILITIES[b.ability].name + ' (Q)', C.amber);
      wrap(ABILITIES[b.ability].desc, dw - 4).forEach((l, i) => UI.text(dx + 4, by + 9 + i, l, C.dim));
      UI.text(dx + 2, by + 11, 'Starts with: ' + b.start.map(w => WEAPONS[w].name).join(', ') + ', ' + ARMOR[b.armor].name, C.white);
      UI.text(dx + 2, by + 13, b.tag, 0xb0a0ff);
      if (Input.hit('Enter')) next();
    } else if (c.step === 2) {
      const b = BACKGROUNDS[c.bg];
      UI.text(x + 4, by, `Distribute your attribute points. Points left: `, C.white); UI.text(x + 50, by, String(c.pts), c.pts ? C.amber : C.green);
      STATS.forEach((s, i) => {
        const yy = by + 2 + i * 3, bonus = b.stats[s] || 0, v = c.stats[s] + bonus;
        UI.text(x + 4, yy, s, C.amber); UI.text(x + 9, yy, STAT_INFO[s].name, C.white);
        if (UI.button(x + 22, yy, 3, '-', { disabled: c.stats[s] <= 1 })) { c.stats[s]--; c.pts++; }
        UI.bar(x + 26, yy, 10, v / 10, bonus ? C.green : C.cyan);
        UI.text(x + 37, yy, String(v).padStart(2) + (bonus ? ` (+${bonus})` : ''), C.white);
        if (UI.button(x + 46, yy, 3, '+', { disabled: c.pts <= 0 || c.stats[s] >= 8 })) { c.stats[s]++; c.pts--; }
        UI.text(x + 52, yy, STAT_INFO[s].desc.slice(0, W - 56), C.dim);
      });
      UI.text(x + 4, by + 18, 'Stats unlock dialogue options, weapon requirements and perks. You gain points on level up.', C.dim);
      if (Input.hit('Enter') && c.pts === 0) next();
      if (c.pts > 0) UI.text(x + 4, by + 20, 'Spend all points to continue.', C.amber);
    } else if (c.step === 3) {
      UI.text(x + 4, by, 'How hard is the Sprawl?', C.white);
      const D = [['STREET', 'Enemies deal 40% less damage and have less health. For the story.'], ['RUNNER', 'The intended balance.'], ['NIGHTMARE', 'Enemies hit 40% harder and soak more. Every medkit counts.']];
      if (Input.hit('ArrowDown') || Input.hit('KeyS')) c.diff = (c.diff + 1) % 3;
      if (Input.hit('ArrowUp') || Input.hit('KeyW')) c.diff = (c.diff + 2) % 3;
      D.forEach((d, i) => { if (UI.inRect(x + 4, by + 2 + i * 2, 20, 1)) c.diff = i; UI.button(x + 4, by + 2 + i * 2, 20, d[0], { selected: c.diff === i, hl: C.pink }); });
      UI.text(x + 28, by + 2 + c.diff * 2, D[c.diff][1], C.white);
      const b = BACKGROUNDS[c.bg];
      UI.text(x + 4, by + 10, `${c.name}, ${b.name}.  ` + STATS.map(s => `${s} ${c.stats[s] + (b.stats[s] || 0)}`).join('  '), C.amber);
      UI.text(x + 4, by + 12, 'Press Enter to wake up.', C.green);
      if (Input.hit('Enter')) {
        const st = {}; for (const s of STATS) st[s] = c.stats[s] + (b.stats[s] || 0);
        this.pendingCfg = { name: c.name, bg: b.id, stats: st, diff: c.diff };
        this.introT = 0; Game.setState('intro');
      }
    }
    if (UI.button(x + 3, y + H - 2, 10, ' BACK')) back();
    if (c.step > 0 && c.step < 3 && UI.button(x + W - 13, y + H - 2, 10, ' NEXT', { disabled: c.step === 2 && c.pts > 0 })) next();
    if (c.step === 3 && UI.button(x + W - 13, y + H - 2, 10, ' BEGIN')) { const st = {}; const b = BACKGROUNDS[c.bg]; for (const s of STATS) st[s] = c.stats[s] + (b.stats[s] || 0); this.pendingCfg = { name: c.name, bg: b.id, stats: st, diff: c.diff }; this.introT = 0; Game.setState('intro'); }
    if (Input.hit('Escape')) back();
  },
  intro(dt) {
    this.introT += dt;
    UI.fill(0, 0, R.ucols, R.urows, 0, 0.88);
    const w = Math.min(80, R.ucols - 6), x = Math.floor((R.ucols - w) / 2);
    let y = Math.floor(R.urows * 0.2), shown = Math.floor(this.introT * 40);
    for (const para of INTRO) {
      const lines = para ? wrap(para, w) : [''];
      for (const l of lines) { const s = l.slice(0, Math.max(0, shown)); shown -= l.length + 4; UI.text(x, y++, s, y === Math.floor(R.urows * 0.2) + 1 ? C.amber : C.white); if (s.length && s.length < l.length && Math.random() < 0.5) Audio2.ui('type'); }
    }
    const done = shown > 0;
    UI.center(R.urows - 3, done ? '[ENTER] wake up' : '[SPACE] skip', done ? C.green : C.dim);
    if (Input.hit('Space') && !done) this.introT = 999;
    else if ((Input.hit('Enter') || Input.hit('Space') || Input.clicked[0]) && done) Game.startNew(this.pendingCfg);
  },
  card(dt) {
    const def = Game.level.def, t = Game.cardT;
    const a = t < 2.4 ? 1 : 1 - (t - 2.4) / 0.8;
    UI.fill(0, 0, R.ucols, R.urows, 0, clamp(1 - t * 0.9, 0, 1));
    if (a > 0.3) {
      const y = Math.floor(R.urows * 0.36);
      UI.center(y, '═'.repeat(Math.min(60, Math.floor(t * 80))), C.pink);
      UI.center(y + 2, def.name.split('').join(' '), C.amber);
      UI.center(y + 4, def.subtitle, C.white);
      UI.center(y + 6, '═'.repeat(Math.min(60, Math.floor(t * 80))), C.pink);
      UI.center(y + 9, 'Checkpoint saved', C.dim);
    }
  },
  // ---------------- HUD ----------------
  hud(dt) {
    const p = Game.player; if (!p || Game.preview) return;
    const cols = R.ucols, rows = R.urows;
    const inGame = Game.state === 'play' || Game.state === 'dialogue' || Game.state === 'dead' || Game.state === 'intro_card';
    // floaters
    const v = new THREE.Vector3();
    for (const f of Game.floaters) {
      v.set(f.x, f.z, f.y).project(R.camera);
      if (v.z > 1 || v.z < -1) continue;
      const sx = Math.floor((v.x * 0.5 + 0.5) * cols), sy = Math.floor((-v.y * 0.5 + 0.5) * rows);
      UI.text(sx - Math.floor(f.text.length / 2), sy, f.text, f.col);
    }
    // ---- targeting overlay: subtle corner brackets + tag for far-off people and hostiles ----
    if (Game.state === 'play') {
      const used = [];
      const box3 = (e, col, tag) => {
        const top = new THREE.Vector3(e.x, e.z + (e.zOff || 0) + (e.h || 0.8), e.y).project(R.camera);
        const bot = new THREE.Vector3(e.x, e.z + (e.zOff || 0), e.y).project(R.camera);
        if (bot.z > 1 || bot.z < -1 || Math.abs(bot.x) > 0.95 || Math.abs(bot.y) > 0.95) return;
        const sx = Math.round((bot.x * 0.5 + 0.5) * cols), y0 = Math.round((-top.y * 0.5 + 0.5) * rows), y1 = Math.round((-bot.y * 0.5 + 0.5) * rows);
        const hh = Math.max(1, y1 - y0), hw = Math.max(1, Math.round(hh * 0.45));
        if (y1 >= rows - 5 || y0 < 1) return;
        const x0 = sx - hw, x1 = sx + hw + 1 + (tag ? tag.length : 0);
        if (used.some(u => x0 <= u[2] && x1 >= u[0] && y0 - 1 <= u[3] && y1 >= u[1])) return;
        used.push([x0, y0 - 1, x1, y1]);
        const c = mulCol(col, 0.6);
        UI.put(sx - hw, y0 - 1, '┌', c); UI.put(sx + hw, y0 - 1, '┐', c); UI.put(sx - hw, y1, '└', c); UI.put(sx + hw, y1, '┘', c);
        if (tag) UI.text(sx + hw + 1, y0 - 1, tag, mulCol(col, 0.48));
      };
      for (const e of Game.enemies) {
        if (e.dead || e.dormant || e.friendly) continue;
        const d = dist2(e.x, e.y, p.x, p.y); if (d < 8 || d > 30) continue;
        if (!Game.level.los(p.x, p.y, p.z + 0.6, e.x, e.y, e.z + 0.5)) continue;
        box3(e, e.state === 'idle' ? 0xff9060 : 0xff4040, `${(e.name || e.type).toUpperCase().slice(0, 12)} ${Math.round(d)}m`);
      }
      for (const n of Game.npcs) {
        if (n.dead || n.remove) continue;
        const d = dist2(n.x, n.y, p.x, p.y); if (d < 11 || d > 30) continue;
        if (!Game.level.los(p.x, p.y, p.z + 0.6, n.x, n.y, n.z + 0.5)) continue;
        box3(n, 0x60ff9a, null);
      }
    }
    // friendly markers over people (green chevron; name when close)
    if (Game.state === 'play') for (const n of Game.npcs) {
      if (n.dead || n.remove) continue;
      const d = dist2(n.x, n.y, p.x, p.y); if (d > 11) continue;
      v.set(n.x, n.z + n.h + 0.12, n.y).project(R.camera);
      if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue;
      if (!Game.level.los(p.x, p.y, p.z + 0.6, n.x, n.y, n.z + 0.6)) continue;
      const sx = Math.floor((v.x * 0.5 + 0.5) * cols), sy = Math.floor((-v.y * 0.5 + 0.5) * rows);
      const k = clamp(1.3 - d / 11, 0.35, 1);
      UI.put(sx, sy, '▼', mulCol(0x60ff9a, k));
      if (d < 4.5) UI.text(sx - Math.floor(n.name.length / 2), sy - 1, n.name, mulCol(0xb8ffd0, k), 0x000000, 0.4);
    }
    // crosshair
    if (Game.state === 'play') {
      const cx = Math.floor(cols / 2), cy = Math.floor(rows / 2);
      const it = Game.interactTarget;
      UI.put(cx, cy, '+', it ? C.green : 0xd0f0ff);
      if (Weap.reload > 0) UI.center(cy + 2, 'RELOADING', C.amber);
      if (!Input.locked && !Game.noLockHint) UI.center(cy - 4, 'Click to capture the mouse', C.amber, 0x000000, 0.6);
      if (it) UI.center(cy + 3, `[E] ${it.label}`, C.green, 0x000000, 0.6);
      // hurt direction
      if (p.hurtT2 > 0) {
        p.hurtT2 -= dt;
        const rel = angDiff(p.a, p.hurtFrom);
        const ax = Math.round(Math.sin(rel) * 6), ay = Math.round(-Math.cos(rel) * 3);
        UI.put(cx + ax, cy + ay, Math.abs(rel) < 0.6 ? '▲' : Math.abs(rel) > 2.5 ? '▼' : rel > 0 ? '►' : '◄', C.red);
      }
    }
    // ---- quest tracker (top left), messages under it ----
    const q = Object.entries(Game.quests).filter(([, q]) => !q.done).sort((a, b) => b[1].order - a[1].order)[0];
    let my = 1;
    if (q) {
      const txt = wrap(QUESTS[q[0]].stages[q[1].stage], 38).slice(0, 3);
      UI.text(2, 1, '■ ' + QUESTS[q[0]].title.toUpperCase(), C.amber);
      txt.forEach((l, i) => UI.text(4, 2 + i, l, 0xb0c8d0));
      my = 3 + txt.length;
    }
    Game.msgs.forEach((m, i) => { const k = m.t > 5 ? 1 - (m.t - 5) : 1; UI.text(2, my + 1 + i, m.text, mulCol(m.col, clamp(k, 0.2, 1)), 0x000000, 0.35 * k); });
    // ---- boss bar ----
    const boss = Game.enemies.find(e => e.boss && !e.dead && !e.dormant);
    if (boss) { const bw = Math.min(60, cols - 20), bx = Math.floor((cols - bw) / 2); UI.center(3, '[ ' + boss.name.toUpperCase() + ' ]', C.pink); UI.bar(bx, 4, bw, boss.hp / boss.maxHp, 0xff3080, 0x301020, '▌', '·'); }
    this.minimap(cols, rows);
    // ================= bottom HUD (Fallout-style: vitals left, radar compass centre, weapon right) =================
    const y = rows - 4;
    const G1 = 0x7affb0, GD = 0x2a6a50;
    // --- left: HP with bracket, level, status ---
    const hpW0 = clamp(Math.floor(cols * 0.16), 14, 26);
    UI.fill(1, y - 1, hpW0 + 6, 5, 0x020806, 0.6);
    { const rw0 = clamp(Math.floor(cols * 0.2), 22, 34); UI.fill(cols - rw0 - 4, y - 1, rw0 + 4, 5, 0x020806, 0.6); }
    const mh = P.maxHp(), hf = p.hp / mh;
    const hc = hf > 0.6 ? G1 : hf > 0.3 ? C.amber : C.red;
    const hpW = clamp(Math.floor(cols * 0.16), 14, 26);
    UI.text(2, y, 'HP', hc); UI.text(5, y, `${Math.ceil(p.hp)}/${mh}`, C.white);
    const ecgW = 8, rate = 1.2 + (1 - hf) * 3;
    for (let i = 0; i < ecgW; i++) { const ph = (Game.t * rate - i / ecgW) % 1, kk = ph < 0 ? ph + 1 : ph; UI.put(hpW + 4 - ecgW + i, y, p.dead ? '─' : kk < 0.08 ? '▲' : kk < 0.13 ? '▼' : '─', hc); }
    UI.put(2, y + 1, '[', GD); UI.put(hpW + 4, y + 1, ']', GD);
    UI.bar(3, y + 1, hpW, hf, hc, 0x16241c, '▌', '·');
    const res = DTYPES.map(d => Math.round(P.armorRes(d) * 100));
    UI.text(2, y + 2, `DR P${res[0]} E${res[1]} T${res[2]}`, 0x80a8a0);
    const xn = P.xpNext(p.level);
    UI.text(2, y - 1, `LVL ${p.level}`, p.statPoints + p.perkPoints > 0 ? C.amber : G1);
    UI.bar(9, y - 1, hpW - 5, p.xp / xn, 0xb070ff, 0x201830, '■', '·');
    if (p.statPoints + p.perkPoints > 0) UI.text(hpW + 6, y - 1, '[C] LEVEL UP', C.amber);
    let sy = y - 2;
    if (p.berserk > 0) UI.text(2, sy--, 'BERSERK', C.red);
    if (p.antitox > 0) UI.text(2, sy--, 'TOXIN IMMUNE', 0xb0ff40);
    // --- centre: radar compass bar ---
    this.compass(cols, rows);
    // --- right: weapon + ammo, ability (AP-style bar), creds, meds ---
    const rw = clamp(Math.floor(cols * 0.2), 22, 34), rx = cols - rw - 2;
    const w = Weap.cur();
    if (w) {
      const W = WEAPONS[w.id];
      const nm = P.weaponName(w).slice(0, rw);
      UI.text(cols - 2 - nm.length, y - 1, nm, QUALITY[w.q].col);
      if (W.melee) UI.text(cols - 2 - 5, y, 'MELEE', C.white);
      else {
        const am = `${w.mag}`, rs = ` / ${p.ammo[W.ammo]}`;
        UI.text(cols - 2 - am.length - rs.length, y, am, w.mag === 0 ? C.red : C.white); UI.text(cols - 2 - rs.length, y, rs, C.dim);
        UI.text(rx, y, AMMO[W.ammo].name, AMMO[W.ammo].color);
      }
      if (!P.meetsReq(W.req)) UI.text(rx, y - 1, '!REQ', C.red);
    }
    const ab = ABILITIES[p.ability]; const cdf = p.abilityCd > 0 ? 1 - p.abilityCd / (ab.cd * P.cdMul()) : 1;
    UI.put(rx - 1, y + 1, '[', GD); UI.put(cols - 2, y + 1, ']', GD);
    UI.bar(rx, y + 1, rw - 1, cdf, p.abilityCd > 0 ? 0x2a8aa0 : C.cyan, 0x10202a, '▌', '·');
    UI.text(rx, y + 2, '[Q] ' + ab.name, p.abilityCd > 0 ? C.dim : C.cyan);
    const mk = p.items.medkit || 0;
    const cr = `${p.creds} CR`; UI.text(cols - 2 - cr.length, y + 2, cr, 0xffe070);
    UI.text(rx, y + 3, `[H] MED x${mk}  STIM x${p.items.stim || 0}`, mk ? G1 : C.dim);
  },
  // radar compass: cardinal ticks, enemies (red), people (green), objectives (amber)
  compass(cols, rows) {
    const p = Game.player, L = Game.level;
    const cw = clamp(Math.floor(cols * 0.42), 40, 80), x0 = Math.floor((cols - cw) / 2), y = rows - 3;
    const G1 = 0x7affb0, GD = 0x2a6a50, half = Math.PI * 0.55;
    UI.fill(x0 - 1, y - 1, cw + 2, 3, 0x020806, 0.55);
    for (let i = 0; i < cw; i++) UI.put(x0 + i, y, '─', GD);
    UI.put(x0 - 1, y, '├', GD); UI.put(x0 + cw, y, '┤', GD);
    const toX = rel => x0 + Math.round((rel / half * 0.5 + 0.5) * (cw - 1));
    const card = [['N', -Math.PI / 2], ['NE', -Math.PI / 4], ['E', 0], ['SE', Math.PI / 4], ['S', Math.PI / 2], ['SW', Math.PI * 0.75], ['W', Math.PI], ['NW', -Math.PI * 0.75]];
    for (const [lab, b] of card) { const rel = angDiff(p.a, b); if (Math.abs(rel) > half) continue; const xx = toX(rel); UI.put(xx, y, '┴', G1); UI.text(xx - Math.floor(lab.length / 2), y - 1, lab, lab.length === 1 ? G1 : GD); }
    for (let k = 0; k < 24; k++) { const b = k / 24 * TAU; const rel = angDiff(p.a, b); if (Math.abs(rel) < half) { const xx = toX(rel); UI.put(xx, y, k % 3 ? '·' : '┼', GD); } }
    const blip = (ex, ey, ch, col, range) => {
      const dx = ex - p.x, dy = ey - p.y, d = Math.hypot(dx, dy); if (d > range || d < 0.3) return;
      const rel = angDiff(p.a, Math.atan2(dy, dx)); if (Math.abs(rel) > half) return;
      const k = clamp(1.2 - d / range, 0.35, 1);
      UI.put(toX(rel), y + 1, ch, mulCol(col, k));
    };
    for (const n of Game.npcs) if (!n.dead && !n.remove) blip(n.x, n.y, '▲', G1, 22);
    for (const e of Game.enemies) if (!e.dead && !e.dormant && !e.friendly) blip(e.x, e.y, e.state === 'idle' ? '▲' : '█', C.red, e.state === 'idle' ? 16 : 26);
    // objectives: exits
    if (!L._exits) { L._exits = []; for (let ty = 0; ty < L.h; ty++) for (let tx = 0; tx < L.w; tx++) { const t = L.T(tx, ty); if (t.exit && !L._exits.some(e => Math.abs(e.x - tx) + Math.abs(e.y - ty) < 3)) L._exits.push({ x: tx, y: ty }); } }
    for (const ex of L._exits) blip(ex.x + 0.5, ex.y + 0.5, '■', C.amber, 999);
    UI.put(toX(0), y - 1, '▼', C.white);
  },
  // area minimap (top right): north-up, 2 columns per tile
  minimap(cols, rows) {
    const L = Game.level, p = Game.player;
    const R0 = 6, mw = R0 * 4 + 2, mh = R0 * 2 + 1 + 2;
    const bx = cols - mw - 1, by = 1;
    UI.box(bx, by, mw, mh, 0x2a8a60, 0x020806, 0.93, L.def.name, false);
    const px = Math.floor(p.x), py = Math.floor(p.y);
    for (let j = -R0; j <= R0; j++) for (let i = -R0; i <= R0; i++) {
      const tx = px + i, ty = py + j;
      const sx = bx + 1 + (i + R0) * 2, sy = by + 1 + (j + R0);
      if (tx < 0 || ty < 0 || tx >= L.w || ty >= L.h) continue;
      if (Math.hypot(i, j * 1.0) > R0 + 0.5) continue;
      const known = Game.explored ? Game.explored[ty * L.w + tx] : 1;
      if (!known) continue;
      const t = L.T(tx, ty); let ch = ' ', col = 0x1a3028, ch2 = null;
      if (t.solid) { const sg = t.wall && t.wall.startsWith('sign'); ch = '▓'; col = sg ? (SIGN_COLS[t.wall] || C.pink) : 0x2a5a48; }
      else if (t.doorRef) { ch = '+'; col = t.doorRef.lock ? C.red : C.amber; }
      else if (t.exit) { ch = '■'; col = C.amber; }
      else if (t.liquid || t.hurt) { ch = '~'; col = t.hurt ? 0x80c030 : 0x3070a0; }
      else { ch = '·'; col = t.c === null || t.c === undefined ? 0x305848 : 0x407868; }
      UI.put(sx, sy, ch, col); UI.put(sx + 1, sy, ch2 || (ch === '■' || ch === '+' ? ' ' : ch), col);
    }
    const mark = (e, ch, col) => { const i = Math.floor(e.x) - px, j = Math.floor(e.y) - py; if (Math.hypot(i, j) > R0) return; UI.put(bx + 1 + (i + R0) * 2, by + 1 + (j + R0), ch, col); };
    for (const n of Game.npcs) if (!n.dead && !n.remove) mark(n, '•', 0x7affb0);
    for (const e of Game.enemies) if (!e.dead && !e.dormant && !e.friendly && e.state !== 'idle') mark(e, '•', C.red);
    const dirs = ['►', '▼', '◄', '▲']; const di = Math.round(((p.a % TAU) + TAU) % TAU / (Math.PI / 2)) % 4;
    UI.put(bx + 1 + R0 * 2, by + 1 + R0, dirs[di], 0xffffff);
    UI.text(bx + 2, by + mh - 1, ' N ▲ ', 0x2a8a60);
  },
  viewmodel(dt) {
    const w = Weap.cur(); if (!w) return;
    const W = WEAPONS[w.id], p = Game.player;
    const art = WART[W.art]; if (!art) return;
    const sc = R.urows >= 74 ? 2 : 1;
    const aw = art[0].length * sc, ah = art.length * sc;
    const bob = p.bobAmt || 0;
    let ox = Math.floor(R.ucols / 2 - aw / 2 + 6 * sc + Math.sin(p.bob || 0) * 2 * bob), oy = R.urows - 4 - ah + 1 + Math.round(Math.abs(Math.cos(p.bob || 0)) * bob * 1.2);
    if (Weap.recoil > 0) oy += Math.round(Weap.recoil * 2);
    if (Weap.swap > 0) oy += Math.round(Weap.swap * 30);
    if (Weap.reload > 0) oy += Math.round(Math.sin(clamp(Weap.reload / (W.reload || 1), 0, 1) * Math.PI) * ah * 0.7);
    if (Weap.swing > 0) { const s = Weap.swing; ox -= Math.round(Math.sin(s * Math.PI) * 18 * sc); oy -= Math.round(Math.sin(s * Math.PI) * 4 * sc) - Math.round((1 - s) * 2); }
    const pal = W.pal || {};
    const M = pal.M || 0x7a8490, A = pal.A || 0x404850, G = pal.G || 0x80f0ff, Wd = pal.W || 0x6a4428, S = 0x4a4038;
    const map = { M: ['█', M], m: ['▓', mulCol(M, 0.7)], n: ['▒', mulCol(M, 0.5)], A: ['█', A], a: ['▓', mulCol(A, 0.7)], G: ['█', G], g: ['▒', G], S: ['█', S], s: ['▓', mulCol(S, 0.7)], W: ['█', Wd], w: ['▓', mulCol(Wd, 0.7)], T: ['▀', M], L: ['▄', M], P: ['▌', M], Q: ['▐', M], t: ['▀', S], l: ['▄', S] };
    const t = Game.level.T(p.x, p.y), Lp = Game.level.L(p.x, p.y);
    const lb = hexToArr(t.lth || 0x909090); const lit = clamp((lb[0] + lb[1] + lb[2]) / 3 * 1.3 + (Lp[0] + Lp[1] + Lp[2]) * 0.3 + Weap.flash * 8, 0.45, 1.25);
    for (let j = 0; j < art.length; j++) for (let i = 0; i < art[j].length; i++) {
      const ch = art[j][i]; if (ch === ' ') continue;
      const m = map[ch] || [ch, M];
      const col = m[1] === G ? G : mulCol(m[1], lit * (0.75 + 0.25 * (1 - j / art.length)));
      for (let sy = 0; sy < sc; sy++) for (let sx = 0; sx < sc; sx++) UI.put(ox + i * sc + sx, oy + j * sc + sy, m[0], col);
    }
    if (Weap.flash > 0 && !W.melee) {
      const fx = ox + Math.floor(aw / 2) - Math.floor(FLASH_ART[0].length * sc / 2), fy = oy - FLASH_ART.length * sc + 1;
      const fc = W.dtype === 'energy' ? G : 0xffd070;
      FLASH_ART.forEach((l, j) => [...l].forEach((ch, i) => { if (ch !== ' ') for (let sy = 0; sy < sc; sy++) for (let sx = 0; sx < sc; sx++) UI.put(fx + i * sc + sx, fy + j * sc + sy, ch === 'G' ? '█' : '▒', ch === 'G' ? 0xffffff : fc); }));
    }
  },
  // ---------------- pause & panels ----------------
  panel(title, w, h) {
    UI.fill(0, 0, R.ucols, R.urows - 4, 0, 0.45);
    w = Math.min(w, R.ucols - 2); h = Math.min(h, R.urows - 5);
    const x = Math.floor((R.ucols - w) / 2), y = Math.max(0, Math.floor((R.urows - 4 - h) / 2));
    UI.box(x, y, w, h, C.cyan, C.dark, 0.95, title);
    // tab strip
    const tabs = [['inventory', 'I INVENTORY'], ['character', 'C CHARACTER'], ['journal', 'J JOURNAL'], ['map', 'M MAP']];
    let tx = x + w - 2;
    for (let i = tabs.length - 1; i >= 0; i--) { const [st, lab] = tabs[i]; tx -= lab.length + 3; if (UI.button(tx, y, lab.length + 2, lab, { selected: Game.state === st, bg: C.dark })) { Game.setState(st); } }
    if (Input.hit('Escape') || UI.button(x + w - 5, y + h - 1, 4, ' X')) { Game.setState('play'); Audio2.ui('close'); }
    return { x, y, w, h };
  },
  pause() {
    UI.fill(0, 0, R.ucols, R.urows, 0, 0.5);
    const w = 36, x = Math.floor((R.ucols - w) / 2), y = Math.floor(R.urows / 2) - 9;
    UI.box(x - 2, y - 2, w + 4, 20, C.cyan, C.dark, 0.95, 'PAUSED');
    const items = [
      { label: 'RESUME', fn: () => Game.setState('play') },
      { label: 'INVENTORY', right: 'I', fn: () => Game.setState('inventory') },
      { label: 'CHARACTER', right: 'C', fn: () => Game.setState('character') },
      { label: 'JOURNAL', right: 'J', fn: () => Game.setState('journal') },
      { label: 'MAP', right: 'M', fn: () => Game.setState('map') },
      { label: 'CONTROLS', fn: () => Game.setState('controls') },
      { label: 'SETTINGS', fn: () => { this.settingsFrom = 'pause'; Game.setState('settings'); } },
      { label: 'QUIT TO TITLE', fn: () => { Audio2.stopVoice(); Game.player = null; Game.loadLevel('rustline', { preview: true }); Game.setState('title'); this.menuSel = 0; } }
    ];
    this.menu(items, x, y, w, { gap: 2 });
    if (Input.hit('Escape')) Game.setState('play');
  },
  inventory() {
    const p = Game.player, B = this.panel('INVENTORY', 110, 40);
    const tabs = ['WEAPONS', 'ARMOR', 'ITEMS'];
    tabs.forEach((t, i) => { if (UI.button(B.x + 2 + i * 14, B.y + 2, 12, t, { selected: this.invTab === i, hl: C.pink })) { this.invTab = i; this.invSel = 0; } });
    if (Input.hit('ArrowRight') || Input.hit('KeyD')) { this.invTab = (this.invTab + 1) % 3; this.invSel = 0; }
    if (Input.hit('ArrowLeft') || Input.hit('KeyA')) { this.invTab = (this.invTab + 2) % 3; this.invSel = 0; }
    let list = [];
    if (this.invTab === 0) list = p.weapons.map((w, i) => ({ label: P.weaponName(w), right: i === p.cur ? 'EQUIPPED' : `[${WCAT[WEAPONS[w.id].cat]}]`, col: QUALITY[w.q].col, w, i }));
    if (this.invTab === 1) list = p.armorOwned.map(a => ({ label: ARMOR[a].name, right: p.armor[ARMOR[a].slot] === a ? 'WORN' : ARMOR[a].slot.toUpperCase(), a }));
    if (this.invTab === 2) list = Object.keys(p.items).map(k => ({ label: ITEMS[k].name + ' x' + p.items[k], right: ITEMS[k].type === 'key' ? 'KEY' : 'USE', it: k }));
    const lw = 44, ly = B.y + 4;
    if (list.length) {
      if (Input.hit('ArrowDown') || Input.hit('KeyS')) this.invSel = (this.invSel + 1) % list.length;
      if (Input.hit('ArrowUp') || Input.hit('KeyW')) this.invSel = (this.invSel - 1 + list.length) % list.length;
      this.invSel = clamp(this.invSel, 0, list.length - 1);
    }
    const maxRows = B.h - 7;
    const off = Math.max(0, this.invSel - maxRows + 1);
    let act = false;
    list.slice(off, off + maxRows).forEach((e, ii) => {
      const i = ii + off;
      if (UI.inRect(B.x + 2, ly + ii, lw, 1)) this.invSel = i;
      if (UI.button(B.x + 2, ly + ii, lw, e.label, { selected: this.invSel === i, right: e.right, fg: e.col })) act = true;
    });
    if (!list.length) UI.text(B.x + 3, ly, 'Nothing here.', C.dim);
    if (Input.hit('Enter') || Input.hit('KeyE')) act = true;
    const sel = list[this.invSel];
    const dx = B.x + lw + 5, dw = B.w - lw - 8;
    UI.box(dx, ly - 1, dw, B.h - 6, 0x2a6a80, C.panel, 1, 'DETAILS', false);
    let yy = ly + 1;
    const line = (t, c = C.white) => { wrap(t, dw - 4).forEach(l => UI.text(dx + 2, yy++, l, c)); };
    if (sel && sel.w) {
      const W = WEAPONS[sel.w.id], q = QUALITY[sel.w.q], m = P.weaponDmgMul(sel.w);
      line(P.weaponName(sel.w), q.col); yy++;
      line(W.desc, C.dim); yy++;
      const dps = W.melee ? W.dmg * m * W.rate : W.dmg * m * (W.pellets || 1) * W.rate;
      line(`Damage: ${Math.round(W.dmg * m)}${W.pellets ? ' x' + W.pellets : ''}  (${W.dtype})`);
      line(`Rate: ${W.rate}/s   DPS ~${Math.round(dps)}`);
      if (!W.melee) line(`Ammo: ${AMMO[W.ammo].name}${W.perShot ? ' (' + W.perShot + '/shot)' : ''}   Mag: ${W.mag}`);
      line(`Scales with: ${W.stat}`);
      if (W.pierce) line(`Pierces ${W.pierce > 5 ? 'everything' : W.pierce + ' target(s)'}`, C.cyan);
      if (W.stun) line('Chance to stun', C.cyan);
      if (W.arc) line('Chains between targets', C.cyan);
      if (W.proj && W.proj.splash) line(`Splash radius ${W.proj.splash}`, C.cyan);
      if (Object.keys(W.req).length) line(`Requires: ${P.reqText(W.req)}`, P.meetsReq(W.req) ? C.green : C.red);
      yy++; line(sel.i === p.cur ? 'Equipped.' : '[ENTER] Equip', C.amber);
      if (act && sel.i !== p.cur) { Weap.select(sel.i); Audio2.ui('click'); }
    } else if (sel && sel.a) {
      const A = ARMOR[sel.a];
      line(A.name, C.cyan); yy++; line(A.desc, C.dim); yy++;
      line(`Physical  ${Math.round(A.res.phys * 100)}%`); line(`Energy    ${Math.round(A.res.energy * 100)}%`); line(`Toxic     ${Math.round(A.res.toxic * 100)}%`);
      if (A.speed && A.speed !== 1) line(`Speed x${A.speed}`, A.speed < 1 ? C.amber : C.green);
      if (A.melee) line(`Melee +${A.melee * 100}%`, C.green);
      if (A.stealth) line('Enemies detect you much later', C.green);
      if (A.crit) line(`Crit +${A.crit * 100}%`, C.green);
      if (A.regen) line('Regenerates health', C.green);
      if (Object.keys(A.req).length) line(`Requires: ${P.reqText(A.req)}`, P.meetsReq(A.req) ? C.green : C.red);
      yy++;
      const worn = p.armor[A.slot] === sel.a;
      line(worn ? '[ENTER] Take off' : '[ENTER] Wear', C.amber);
      if (act) {
        if (worn) p.armor[A.slot] = null;
        else if (P.meetsReq(A.req)) { p.armor[A.slot] = sel.a; Audio2.play('armor'); }
        else { Audio2.ui('error'); Game.msg(`Needs ${P.reqText(A.req)}`, C.red); }
      }
    } else if (sel && sel.it) {
      const I = ITEMS[sel.it];
      line(I.name, C.cyan); yy++; line(I.desc, C.dim); yy++;
      if (I.type === 'use') { line('[ENTER] Use', C.amber); if (act) Game.useItem(sel.it); }
      else line('Key item.', C.dim);
    }
    // ammo summary
    let ax = B.x + 2; const ay = B.y + B.h - 2;
    for (const k in AMMO) { const s = `${AMMO[k].name} ${p.ammo[k]}/${P.ammoMax(k)}`; UI.text(ax, ay, s, AMMO[k].color); ax += s.length + 3; }
  },
  character() {
    const p = Game.player, B = this.panel('CHARACTER', 116, 42);
    const bg = BACKGROUNDS.find(b => b.id === p.bg);
    UI.text(B.x + 3, B.y + 2, `${p.name}`, C.amber); UI.text(B.x + 3 + p.name.length + 2, B.y + 2, `${bg.name}  ·  Level ${p.level}  ·  XP ${p.xp}/${P.xpNext(p.level)}`, C.white);
    UI.text(B.x + 3, B.y + 4, `ATTRIBUTES   (points: ${p.statPoints})`, p.statPoints ? C.amber : C.dim);
    STATS.forEach((s, i) => {
      const yy = B.y + 6 + i * 2;
      UI.text(B.x + 3, yy, s, C.amber); UI.text(B.x + 8, yy, STAT_INFO[s].name, C.white);
      UI.bar(B.x + 18, yy, 10, p.stats[s] / 10, C.cyan); UI.text(B.x + 29, yy, String(p.stats[s]), C.white);
      if (p.statPoints > 0 && p.stats[s] < 10 && UI.button(B.x + 32, yy, 3, '+')) { p.stats[s]++; p.statPoints--; Audio2.play('pickup'); if (s === 'VIT') p.hp += 11; }
    });
    let yy = B.y + 17;
    UI.text(B.x + 3, yy++, 'DERIVED', C.dim);
    const d = [`Max HP ${P.maxHp()}`, `Speed ${P.speed().toFixed(2)}`, `Crit ${Math.round(P.crit() * 100)}%  x${P.critMul()}`, `Prices x${P.priceMul().toFixed(2)}`, `Cooldowns x${P.cdMul().toFixed(2)}`, `Resist P${Math.round(P.armorRes('phys') * 100)} E${Math.round(P.armorRes('energy') * 100)} T${Math.round(P.armorRes('toxic') * 100)}`];
    d.forEach(t => UI.text(B.x + 4, yy++, t, C.white));
    yy++;
    UI.text(B.x + 3, yy++, 'REPUTATION', C.dim);
    UI.text(B.x + 4, yy++, `Lantern ${Game.rep.lantern || 0}   Ward ${Game.rep.ward || 0}   Bloomborn ${Game.rep.bloom || 0}`, C.white);
    yy++;
    UI.text(B.x + 3, yy++, 'ABILITY  ' + ABILITIES[p.ability].name, C.cyan);
    wrap(ABILITIES[p.ability].desc, 34).forEach(l => UI.text(B.x + 4, yy++, l, C.dim));
    if (p.mutated) UI.text(B.x + 3, yy++, 'MUTATED: Bloom regeneration active', 0xb0ff40);
    // perks
    const px = B.x + 42, pw = B.w - 45;
    UI.text(px, B.y + 4, `PERKS   (picks: ${p.perkPoints})`, p.perkPoints ? C.amber : C.dim);
    PERKS.forEach((pk, i) => {
      const step = (B.h - 9) >= PERKS.length * 2 ? 2 : 1;
      const y2 = B.y + 6 + i * step; if (y2 > B.y + B.h - 3) return;
      const own = p.perks.includes(pk.id), ok = P.meetsReq(pk.req);
      const lab = `${own ? '■' : ok ? '+' : '·'} ${pk.name.padEnd(16)} ${pk.desc}`.slice(0, pw - 12);
      const clicked = UI.button(px, y2, pw, lab, { right: own ? 'OWNED' : P.reqText(pk.req), disabled: !own && (!ok || p.perkPoints <= 0) && !own, fg: own ? C.green : ok ? C.white : 0x506070, rfg: ok ? C.green : C.red });
      if (clicked && !own && ok && p.perkPoints > 0) { p.perks.push(pk.id); p.perkPoints--; Audio2.play('levelup'); Game.msg('Perk: ' + pk.name, C.green); }
    });
  },
  journal() {
    const B = this.panel('JOURNAL', 100, 38);
    let yy = B.y + 2;
    const qs = Object.entries(Game.quests).sort((a, b) => (a[1].done - b[1].done) || (b[1].order - a[1].order));
    if (!qs.length) UI.text(B.x + 3, yy, 'No leads yet. Talk to people.', C.dim);
    for (const [id, q] of qs) {
      if (yy > B.y + B.h - 4) break;
      UI.text(B.x + 3, yy++, (q.done ? '✓ ' : '► ').replace('✓', '■') + QUESTS[id].title, q.done ? C.green : C.amber);
      wrap(QUESTS[id].stages[q.stage], B.w - 10).forEach(l => UI.text(B.x + 6, yy++, l, q.done ? C.dim : C.white));
      yy++;
    }
    UI.text(B.x + 3, B.y + B.h - 2, `Kills ${Game.stats.kills}   Time ${Math.floor(Game.stats.time / 60)}m`, C.dim);
  },
  map() {
    const L = Game.level, p = Game.player;
    const sx = (R.ucols - 6) / L.w >= 2 ? 2 : 1;
    const B = this.panel('MAP · ' + L.def.name, Math.min(R.ucols - 2, L.w * sx + 6), Math.min(R.urows - 5, L.h + 5));
    const ox = B.x + Math.floor((B.w - L.w * sx) / 2), oy = B.y + 2;
    const rowsAvail = B.h - 4; const yOff = clamp(Math.floor(p.y) - Math.floor(rowsAvail / 2), 0, Math.max(0, L.h - rowsAvail));
    for (let y = 0; y < Math.min(L.h, rowsAvail); y++) for (let x = 0; x < L.w; x++) {
      const ty = y + yOff; if (!Game.explored[ty * L.w + x]) continue;
      const t = L.T(x, ty); let ch = ' ', col = 0x303840;
      if (t.solid) { ch = t.wall && t.wall.startsWith('sign') ? '▓' : '█'; col = t.wall && t.wall.startsWith('sign') ? (SIGN_COLS[t.wall] || C.pink) : 0x3a4450; }
      else if (t.doorRef) { ch = '+'; col = t.doorRef.lock ? C.red : C.amber; }
      else if (t.exit) { ch = '>'; col = C.green; }
      else if (t.hurt) { ch = '~'; col = 0x80c030; }
      else if (t.liquid) { ch = '~'; col = 0x3070a0; }
      else { ch = '·'; col = t.c === null || t.c === undefined ? 0x506070 : 0x708090; }
      for (let k = 0; k < sx; k++) UI.put(ox + x * sx + k, oy + y, ch, col);
    }
    const mark = (e, ch, col) => { const yy = Math.floor(e.y) - yOff; if (yy < 0 || yy >= rowsAvail) return; if (!Game.explored[Math.floor(e.y) * L.w + Math.floor(e.x)]) return; UI.put(ox + Math.floor(e.x) * sx, oy + yy, ch, col); };
    for (const n of Game.npcs) mark(n, 'N', C.cyan);
    for (const pk of Game.pickups) mark(pk, '$', 0xffe070);
    const dirs = ['►', '▼', '◄', '▲']; const di = Math.round(((p.a % TAU) + TAU) % TAU / (Math.PI / 2)) % 4;
    mark(p, dirs[di], 0xffffff);
    UI.text(B.x + 2, B.y + B.h - 2, '► you   N people   + door (red: locked)   > exit   $ pickup   ~ liquid', C.dim);
  },
  dead(dt) {
    Game.deadT = (Game.deadT || 0) + dt;
    UI.fill(0, 0, R.ucols, R.urows, 0x200000, clamp(Game.deadT * 0.4, 0, 0.6));
    if (Game.deadT < 1.2) return;
    const y = Math.floor(R.urows * 0.35);
    UI.center(y, 'F L A T L I N E D', C.red);
    UI.center(y + 2, 'The Sprawl takes another one.', C.white);
    const w = 32, x = Math.floor((R.ucols - w) / 2);
    this.menu([
      { label: 'RETRY DISTRICT (checkpoint)', fn: () => { if (Game.levelSnap) Game.loadSave(Game.levelSnap); } },
      { label: 'QUIT TO TITLE', fn: () => { Game.player = null; Game.loadLevel('rustline', { preview: true }); Game.setState('title'); this.menuSel = 0; } }
    ], x, y + 5, w, { gap: 2 });
  },
  ending(dt) {
    this.endT += dt;
    UI.fill(0, 0, R.ucols, R.urows, 0, clamp(this.endT * 0.5, 0, 0.97));
    const ep = this._ep || (this._ep = Story.epilogue());
    const w = Math.min(84, R.ucols - 6), x = Math.floor((R.ucols - w) / 2);
    let y = 3;
    UI.center(y, ep.title.split('').join(' '), C.amber); y += 2;
    UI.center(y, '═'.repeat(Math.min(w, 50)), C.pink); y += 2;
    let shown = Math.floor(this.endT * 45);
    for (const para of ep.lines) {
      for (const l of wrap(para, w)) { if (y > R.urows - 8) break; UI.text(x, y++, l.slice(0, Math.max(0, shown)), C.white); shown -= l.length + 2; }
      y++;
    }
    if (shown > 0) {
      const p = Game.player;
      UI.center(R.urows - 6, `${p.name} · Level ${p.level} · ${Game.stats.kills} kills · ${Math.floor(Game.stats.time / 60)} minutes`, C.cyan);
      UI.center(R.urows - 4, 'THANK YOU FOR PLAYING NEON ROT', C.pink);
      UI.center(R.urows - 2, '[ENTER] return to title', C.dim);
      if (Input.hit('Enter') || Input.clicked[0]) { this._ep = null; this.endT = 0; Game.player = null; Game.loadLevel('rustline', { preview: true }); Game.setState('title'); }
    } else if (Input.hit('Space')) this.endT = 999;
  }
};

// ===================================================================
// Shops
// ===================================================================
const SHOPS = {
  guns: { name: 'GRINDER\'S ARMS', voice: 'grinder', stock: [
    { w: 'pistol', q: 2 }, { w: 'revolver', q: 1 }, { w: 'smg', q: 1 }, { w: 'shotgun', q: 1 }, { w: 'autoshotgun', q: 1 }, { w: 'nail', q: 1 }, { w: 'launcher', q: 1 }, { w: 'katana', q: 1 }, { w: 'baton', q: 2 }, { w: 'plasma', q: 0 },
    { ammo: 'bullets', n: 40, p: 24 }, { ammo: 'shells', n: 12, p: 30 }, { ammo: 'cells', n: 50, p: 40 }, { ammo: 'grenades', n: 4, p: 60 }, { ammo: 'gel', n: 30, p: 35 }] },
  armor: { name: 'PATCH\'S SECOND SKINS', voice: 'patch', stock: [
    { a: 'leathers' }, { a: 'kevlar' }, { a: 'riot' }, { a: 'insulated' }, { a: 'bioweave' }, { a: 'stealth' }, { a: 'exo' }, { a: 'riothelm' }, { a: 'gasmask' }, { a: 'visor' },
    { i: 'medkit' }, { i: 'stim' }, { i: 'antitox' }, { i: 'battery' }] },
  bar: { name: 'THE LAST LANTERN', voice: 'wen', stock: [
    { d: 'Rotgut', desc: 'Heals 20 HP. Burns going down.', p: 12, fn: () => { Game.heal(20); Audio2.play('drink'); } },
    { d: 'Clean Water', desc: 'Heals 40 HP. Rarer than gold.', p: 30, fn: () => { Game.heal(40); Audio2.play('drink'); } },
    { d: 'Blue Static', desc: 'Resets your ability cooldown.', p: 45, fn: () => { Game.player.abilityCd = 0; Audio2.play('ability'); } },
    { i: 'antitox' }, { i: 'stim' }] }
};
const Shop = {
  kind: null,
  open(kind) { this.kind = kind; UIS.shopTab = 0; UIS.shopSel = 0; Game.setState('shop'); Audio2.ui('open'); },
  price(e) {
    const m = P.priceMul();
    if (e.w) return Math.round(WEAPONS[e.w].price * QUALITY[e.q].price * m);
    if (e.a) return Math.round(ARMOR[e.a].price * m);
    if (e.i) return Math.round(ITEMS[e.i].price * m);
    if (e.ammo || e.d) return Math.round(e.p * m);
    return 0;
  },
  label(e) {
    if (e.w) return P.weaponName({ id: e.w, q: e.q });
    if (e.a) return ARMOR[e.a].name;
    if (e.i) return ITEMS[e.i].name;
    if (e.ammo) return `${AMMO[e.ammo].name} x${e.n}`;
    if (e.d) return e.d;
  },
  buy(e) {
    const p = Game.player, pr = this.price(e);
    if (p.creds < pr) { Audio2.ui('error'); Game.msg('Not enough creds.', C.red); return; }
    if (e.a && p.armorOwned.includes(e.a)) { Audio2.ui('error'); return; }
    if (e.ammo && p.ammo[e.ammo] >= P.ammoMax(e.ammo)) { Audio2.ui('error'); Game.msg('Ammo full.', C.red); return; }
    p.creds -= pr; Audio2.play('buy');
    if (e.w) Game.giveWeapon(e.w, e.q);
    if (e.a) { p.armorOwned.push(e.a); Game.msg('Bought ' + ARMOR[e.a].name + '. Equip in Inventory.', 0x80c0ff); }
    if (e.i) Game.giveItem(e.i, 1);
    if (e.ammo) Game.addAmmo(e.ammo, e.n);
    if (e.d) e.fn();
  },
  sellList() {
    const p = Game.player, out = [];
    p.weapons.forEach((w, i) => { if (i !== p.cur && p.weapons.length > 1) out.push({ sw: i, label: P.weaponName(w), price: Math.round(WEAPONS[w.id].price * QUALITY[w.q].price * 0.4) }); });
    p.armorOwned.forEach(a => { if (p.armor[ARMOR[a].slot] !== a) out.push({ sa: a, label: ARMOR[a].name, price: Math.round(ARMOR[a].price * 0.4) }); });
    Object.keys(p.items).forEach(k => { if (ITEMS[k].type === 'use') out.push({ si: k, label: ITEMS[k].name + ' x' + p.items[k], price: Math.round(ITEMS[k].price * 0.4) }); });
    return out;
  },
  sell(e) {
    const p = Game.player;
    if (e.sw !== undefined) { const cur = p.weapons[p.cur]; p.weapons.splice(e.sw, 1); p.cur = p.weapons.indexOf(cur); }
    if (e.sa) p.armorOwned = p.armorOwned.filter(a => a !== e.sa);
    if (e.si) Game.takeItem(e.si);
    p.creds += e.price; Audio2.play('creds');
  },
  draw() {
    const S = SHOPS[this.kind], p = Game.player;
    UI.fill(0, 0, R.ucols, R.urows - 4, 0, 0.45);
    const w = Math.min(R.ucols - 2, 110), h = Math.min(R.urows - 5, 38), x = Math.floor((R.ucols - w) / 2), y = Math.max(0, Math.floor((R.urows - 4 - h) / 2));
    UI.box(x, y, w, h, C.amber, C.dark, 0.95, S.name);
    UI.text(x + w - 22, y + 2, `CREDS: ${p.creds}`, 0xffe070);
    ['BUY', 'SELL'].forEach((t, i) => { if (UI.button(x + 2 + i * 10, y + 2, 8, t, { selected: UIS.shopTab === i, hl: C.amber })) { UIS.shopTab = i; UIS.shopSel = 0; } });
    if (Input.hit('ArrowRight') || Input.hit('ArrowLeft') || Input.hit('KeyA') || Input.hit('KeyD')) { UIS.shopTab = 1 - UIS.shopTab; UIS.shopSel = 0; }
    const list = UIS.shopTab === 0 ? S.stock : this.sellList();
    if (list.length) {
      if (Input.hit('ArrowDown') || Input.hit('KeyS')) UIS.shopSel = (UIS.shopSel + 1) % list.length;
      if (Input.hit('ArrowUp') || Input.hit('KeyW')) UIS.shopSel = (UIS.shopSel - 1 + list.length) % list.length;
      UIS.shopSel = clamp(UIS.shopSel, 0, list.length - 1);
    }
    const lw = 50, ly = y + 4, maxRows = h - 7, off = Math.max(0, UIS.shopSel - maxRows + 1);
    let act = Input.hit('Enter') || Input.hit('KeyE');
    list.slice(off, off + maxRows).forEach((e, ii) => {
      const i = ii + off;
      const lab = UIS.shopTab === 0 ? this.label(e) : e.label;
      const pr = UIS.shopTab === 0 ? this.price(e) : e.price;
      const owned = UIS.shopTab === 0 && e.a && p.armorOwned.includes(e.a);
      if (UI.inRect(x + 2, ly + ii, lw, 1)) UIS.shopSel = i;
      if (UI.button(x + 2, ly + ii, lw, lab, { selected: UIS.shopSel === i, right: owned ? 'OWNED' : (UIS.shopTab === 0 ? '' : '+') + pr + 'c', fg: e.w ? QUALITY[e.q].col : undefined, rfg: UIS.shopTab === 0 && pr > p.creds ? C.red : 0xffe070, hl: C.amber })) act = true;
    });
    if (!list.length) UI.text(x + 3, ly, 'Nothing to sell.', C.dim);
    const sel = list[UIS.shopSel];
    const dx = x + lw + 5, dw = w - lw - 8;
    UI.box(dx, ly - 1, dw, h - 6, 0x806020, C.panel, 1, 'DETAILS', false);
    let yy = ly + 1; const line = (t, c = C.white) => wrap(t, dw - 4).forEach(l => UI.text(dx + 2, yy++, l, c));
    if (sel && UIS.shopTab === 0) {
      if (sel.w) { const W = WEAPONS[sel.w]; line(this.label(sel), QUALITY[sel.q].col); yy++; line(W.desc, C.dim); yy++; line(`Damage ${Math.round(W.dmg * QUALITY[sel.q].mul)}${W.pellets ? ' x' + W.pellets : ''} ${W.dtype} · ${W.rate}/s`); if (!W.melee) line(`Ammo: ${AMMO[W.ammo].name}`); if (Object.keys(W.req).length) line('Requires ' + P.reqText(W.req), P.meetsReq(W.req) ? C.green : C.red); }
      else if (sel.a) { const A = ARMOR[sel.a]; line(A.name, C.cyan); yy++; line(A.desc, C.dim); yy++; line(`Resist P${Math.round(A.res.phys * 100)}% E${Math.round(A.res.energy * 100)}% T${Math.round(A.res.toxic * 100)}%`); if (A.speed && A.speed !== 1) line('Speed x' + A.speed, C.amber); if (Object.keys(A.req).length) line('Requires ' + P.reqText(A.req), P.meetsReq(A.req) ? C.green : C.red); }
      else if (sel.i) { line(ITEMS[sel.i].name, C.cyan); yy++; line(ITEMS[sel.i].desc, C.dim); }
      else if (sel.ammo) { line(this.label(sel), AMMO[sel.ammo].color); yy++; line(`You carry ${p.ammo[sel.ammo]} / ${P.ammoMax(sel.ammo)}`); }
      else if (sel.d) { line(sel.d, C.cyan); yy++; line(sel.desc, C.dim); }
      yy++; line(`Price: ${this.price(sel)}c   [ENTER] buy`, C.amber);
      if (act) this.buy(sel);
    } else if (sel) { line(sel.label, C.cyan); yy++; line(`Sells for ${sel.price}c   [ENTER] sell`, C.amber); if (act) { this.sell(sel); } }
    UI.text(x + 2, y + h - 2, `Prices adjusted by Nerve: x${P.priceMul().toFixed(2)}`, C.dim);
    if (Input.hit('Escape') || UI.button(x + w - 10, y + h - 2, 8, ' LEAVE')) { Game.setState('play'); Audio2.ui('close'); }
  }
};
