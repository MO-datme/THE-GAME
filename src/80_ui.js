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
// Controls reference: [keys, action]. Edit freely; the screen sizes itself.
const CONTROLS_LIST = [
  ['W A S D / Arrows', 'Move (arrows left/right turn)'],
  ['Mouse', 'Look and aim'],
  ['Left click', 'Fire / swing'],
  ['Shift', 'Sprint'],
  ['Shift x2 (tap tap)', 'Dash in the direction you move'],
  ['Space', 'Jump (hold + strafe to bunny hop)'],
  ['C / Ctrl', 'Slide while moving (C standing still: Character)'],
  ['E', 'Talk, open doors, use terminals'],
  ['R', 'Reload'],
  ['1 - 7, wheel', 'Weapons by type: melee, pistol, shotgun, auto, rifle, energy, heavy'],
  ['Q', 'Background ability'],
  ['H', 'Quick-use medkit / stim'],
  ['I', 'Inventory: equip armor, weapons, use items'],
  ['K', 'Character: stats, perks, factions'],
  ['J', 'Journal: quests and memory shards'],
  ['M', 'District map'],
  ['Tab', 'Skip a line of an incoming call (map when no call)'],
  ['G', 'Toggle Solid Glyphs render mode'],
  ['Esc', 'Pause']
];
const C = { cyan: 0x40e0ff, pink: 0xff4fb0, amber: 0xffc040, green: 0x60ff90, red: 0xff5050, white: 0xe8f4f8, dim: 0x6a8a98, dark: 0x04060a, panel: 0x070a10 };

const UIS = {
  menuSel: 0, create: null, invSel: 0, invTab: 0, shopTab: 0, shopSel: 0, shopScroll: 0, introT: 0, settingsFrom: null, endT: 0,
  draw(dt) {
    this.frameNo++;
    const S = Game.settings;
    if (S && S.quality !== undefined && typeof R.quality === 'number' && R.quality !== S.quality) { if (R.setQuality) R.setQuality(S.quality); else R.quality = S.quality; }
    this.drawScreen(dt);
    this.wipe(dt);
    if (Game.state === 'play' && Game.player && !Game.preview) { Comms.update(dt); Comms.draw(); }
    Overlay.update(dt); Overlay.draw();
  },
  drawScreen(dt) {
    const s = Game.state;
    if (s === 'title') return this.title(dt);
    if (s === 'create') return this.creation(dt);
    if (s === 'intro') return this.intro(dt);
    if (s === 'settings') return this.settings(dt);
    if (s === 'ending') return this.ending(dt);
    if (s === 'controls') return this.controls(dt);
    // the in-game HUD belongs to the player's view only: full-screen menus, shops and dialogue hide it
    if (s === 'play' && !Overlay.blocking) this.hud(dt);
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
  // HD logotype: display face with a pink->cyan gradient, soft neon bloom, chromatic glitch bursts
  logo(y) {
    const g = HD.g, W = HD.W, ch = HD.ch, u = HD.u, t = Game.t;
    const size = Math.min(ch * 5.6, W * 0.11), sp = size * 0.08, cy = (y + 3) * ch;
    const s = 'NEON ROT', tw = HD.measure(s, size, 800, 2, sp), x = (W - tw) / 2 + sp / 2;
    const burst = (t % 4.7) < 0.18 || Math.random() < 0.006;
    g.save(); g.font = HD.font(size, 800, 2); g.textAlign = 'left'; g.textBaseline = 'middle'; HD.spacing(sp);
    if (burst) { const o = (Math.random() - 0.5) * size * 0.08; g.fillStyle = HD.css(0xff2a90, 0.55); g.fillText(s, x + o - size * 0.03, cy); g.fillStyle = HD.css(0x20d0ff, 0.55); g.fillText(s, x - o + size * 0.03, cy); }
    const gr = g.createLinearGradient(0, cy - size * 0.4, 0, cy + size * 0.4);
    gr.addColorStop(0, '#ff40c0'); gr.addColorStop(0.45, '#b060ff'); gr.addColorStop(1, '#30e8ff');
    g.shadowColor = HD.css(0xd050ff, 0.55); g.shadowBlur = size * 0.22;
    g.fillStyle = gr;
    if (burst) for (let k = 0; k < 4; k++) { g.save(); g.beginPath(); g.rect(0, cy - size * 0.5 + k * size / 4, W, size / 4); g.clip(); g.fillText(s, x + (Math.random() - 0.5) * size * 0.1, cy); g.restore(); }
    else g.fillText(s, x, cy);
    g.shadowBlur = 0;
    g.lineWidth = Math.max(1, size * 0.012); g.strokeStyle = HD.css(0xffffff, 0.35); g.strokeText(s, x, cy);
    // moving light band across the letters
    const bx = ((t * 0.35) % 1.6 - 0.3) * W, lg = g.createLinearGradient(bx - 80 * u, 0, bx + 80 * u, 0);
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,0.35)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = lg; g.fillText(s, x, cy); g.globalCompositeOperation = 'source-over';
    HD.spacing(0); g.restore();
    return Math.floor(x / HD.cw);
  },
  // static skyline layers rendered once per size into offscreen canvases
  buildSky(W, H, base) {
    const dpr = HD.dpr, u = HD.u;
    const mk = () => { const c = document.createElement('canvas'); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); const g = c.getContext('2d'); g.scale(dpr, dpr); return [c, g]; };
    const maxH = H * 0.34;
    const [back, bg] = mk(), [front, fg] = mk();
    // back blocks with warm windows
    let x = 0, b = 0;
    while (x < W) {
      const w = (28 + hash(b, 11) * 46) * u, h = (0.25 + hash(b, 12) * 0.75) * maxH * 1.3;
      const gr = bg.createLinearGradient(0, base - h, 0, base); gr.addColorStop(0, '#152234'); gr.addColorStop(1, '#0a121c');
      bg.fillStyle = gr; bg.fillRect(x, base - h, w - 2 * u, h);
      bg.fillStyle = 'rgba(120,160,220,0.12)'; bg.fillRect(x, base - h, w - 2 * u, 1.5);
      for (let wy = base - h + 8 * u; wy < base - 6 * u; wy += 9 * u) for (let wx = x + 5 * u; wx < x + w - 8 * u; wx += 8 * u) if (hash(Math.floor(wx), Math.floor(wy)) > 0.74) { bg.fillStyle = hash(wx, b) > 0.5 ? 'rgba(255,214,140,0.85)' : 'rgba(255,190,110,0.55)'; bg.fillRect(wx, wy, 3 * u, 4 * u); }
      x += w; b++;
    }
    // the Wall: ribbed levee dome
    const cx = W / 2, hw = W * 0.44, wh = H * 0.22;
    bg.beginPath(); bg.moveTo(cx - hw, base);
    for (let i = 0; i <= 120; i++) { const uu = -1 + i / 60, xx = cx + uu * hw, top = base - wh * Math.pow(Math.max(0, 1 - uu * uu), 0.35); bg.lineTo(xx, top); }
    bg.lineTo(cx + hw, base); bg.closePath();
    const dg = bg.createLinearGradient(0, base - wh, 0, base); dg.addColorStop(0, '#2a1c0c'); dg.addColorStop(1, '#0e0a05');
    bg.fillStyle = dg; bg.fill();
    bg.save(); bg.clip();
    bg.strokeStyle = 'rgba(120,80,30,0.45)'; bg.lineWidth = 1;
    for (let k = -12; k <= 12; k++) { const xx = cx + k / 12 * hw; bg.beginPath(); bg.moveTo(xx, base - wh); bg.lineTo(xx, base); bg.stroke(); }
    for (let yy = base - wh; yy < base; yy += 10 * u) { bg.strokeStyle = 'rgba(90,60,20,0.35)'; bg.beginPath(); bg.moveTo(cx - hw, yy); bg.lineTo(cx + hw, yy); bg.stroke(); }
    bg.restore();
    // front blocks, near-black with neon windows
    x = -10 * u; b = 0;
    while (x < W) {
      const w = (50 + hash(b, 23) * 80) * u, h = (0.25 + hash(b, 24) * 0.75) * maxH * 0.5;
      fg.fillStyle = '#04070c'; fg.fillRect(x, base - h, w - 3 * u, h + 2);
      fg.fillStyle = 'rgba(64,224,255,0.25)'; fg.fillRect(x, base - h, w - 3 * u, 1);
      const nc = hash(b, 4) > 0.5 ? '255,79,176' : '64,224,255';
      for (let wy = base - h + 8 * u; wy < base - 4 * u; wy += 10 * u) for (let wx = x + 6 * u; wx < x + w - 10 * u; wx += 11 * u) if (hash(Math.floor(wx) + 7, Math.floor(wy)) > 0.82) { fg.fillStyle = `rgba(${nc},0.9)`; fg.fillRect(wx, wy, 5 * u, 3 * u); }
      x += w; b++;
    }
    return { W, H, base, back, front, cx, hw, wh, maxH };
  },
  // title backdrop: vector skyline, the Wall, Helix Tower, searchlights, rain
  skyline() {
    const g = HD.g, W = HD.W, H = HD.H, u = HD.u, t = Game.t, base = H - 4 * HD.ch;
    if (!this._sky || this._sky.W !== W || this._sky.H !== H || this._sky.base !== base) this._sky = this.buildSky(W, H, base);
    const S = this._sky;
    const hz = g.createLinearGradient(0, base - H * 0.5, 0, base); hz.addColorStop(0, 'rgba(64,16,56,0)'); hz.addColorStop(1, 'rgba(90,30,70,0.55)');
    g.fillStyle = hz; g.fillRect(0, base - H * 0.5, W, H * 0.5);
    // searchlights from the Wall rim (behind everything)
    for (let k = 0; k < 2; k++) {
      const a = Math.sin(t * 0.35 + k * 2.1) * 0.55, ox = S.cx + (k ? S.hw * 0.55 : -S.hw * 0.55), oy = base - S.wh * 0.85;
      const len = H * 0.75, ex = ox + Math.sin(a) * len, ey = oy - Math.cos(a) * len, sw = len * 0.09;
      const lg = g.createLinearGradient(ox, oy, ex, ey); lg.addColorStop(0, 'rgba(255,240,200,0.28)'); lg.addColorStop(1, 'rgba(255,240,200,0)');
      g.fillStyle = lg; g.beginPath(); g.moveTo(ox, oy); g.lineTo(ex - Math.cos(a) * sw, ey - Math.sin(a) * sw); g.lineTo(ex + Math.cos(a) * sw, ey + Math.sin(a) * sw); g.closePath(); g.fill();
    }
    g.drawImage(S.back, 0, 0, W, H);
    // lit rim of the Wall with a travelling sweep
    const sweep = S.cx + Math.sin(t * 0.4) * 0.8 * S.hw;
    const rg = g.createLinearGradient(sweep - 160 * u, 0, sweep + 160 * u, 0); rg.addColorStop(0, 'rgba(255,176,64,0.55)'); rg.addColorStop(0.5, 'rgba(255,230,160,1)'); rg.addColorStop(1, 'rgba(255,176,64,0.55)');
    g.strokeStyle = rg; g.lineWidth = 2 * u; g.shadowColor = 'rgba(255,170,60,0.8)'; g.shadowBlur = 10 * u; g.beginPath();
    for (let i = 0; i <= 120; i++) { const uu = -1 + i / 60, xx = S.cx + uu * S.hw, top = base - S.wh * Math.pow(Math.max(0, 1 - uu * uu), 0.35); if (i) g.lineTo(xx, top); else g.moveTo(xx, top); }
    g.stroke(); g.shadowBlur = 0;
    for (let i = -10; i <= 10; i++) { if (Math.floor(t * 2 + i * 0.37) % 3 === 0) continue; const uu = i / 11, xx = S.cx + uu * S.hw, top = base - S.wh * Math.pow(Math.max(0, 1 - uu * uu), 0.35); HD.circle(xx, top + 8 * u, 1.6 * u, 0xffd070, 0.9); }
    // Helix Tower with a helix crawling up its face
    const tx = W * 0.74, th = H * 0.5, ttop = base - th, tw = 22 * u;
    const tg = g.createLinearGradient(tx - tw, 0, tx + tw, 0); tg.addColorStop(0, '#0e2222'); tg.addColorStop(0.5, '#123030'); tg.addColorStop(1, '#061212');
    g.fillStyle = tg; g.beginPath(); g.moveTo(tx - tw, base); g.lineTo(tx - tw, ttop + th * 0.2); g.lineTo(tx - tw * 0.5, ttop + th * 0.06); g.lineTo(tx, ttop); g.lineTo(tx + tw * 0.5, ttop + th * 0.06); g.lineTo(tx + tw, ttop + th * 0.2); g.lineTo(tx + tw, base); g.closePath(); g.fill();
    g.lineWidth = 1.6 * u; g.lineCap = 'round';
    for (let s2 = 0; s2 < 2; s2++) { g.strokeStyle = s2 ? 'rgba(26,106,64,0.9)' : 'rgba(64,255,144,0.95)'; g.beginPath(); for (let j = 0; j <= 80; j++) { const yy = base - j / 80 * th * 0.78, ph = Math.sin(j * 0.32 - t * 3 + s2 * Math.PI); const xx = tx + ph * tw * 0.8; if (j) g.lineTo(xx, yy); else g.moveTo(xx, yy); } g.stroke(); }
    g.lineCap = 'butt';
    g.fillStyle = 'rgba(48,192,128,0.9)'; g.fillRect(tx - tw * 1.8, ttop + th * 0.18, tw * 3.6, 2.5 * u);
    HD.circle(tx, ttop - 4 * u, 3 * u, Math.floor(t * 1.5) % 2 ? 0xff3030 : 0x401010, 1);
    g.drawImage(S.front, 0, 0, W, H);
    // street + rain
    const sg = g.createLinearGradient(0, base, 0, H); sg.addColorStop(0, '#05080d'); sg.addColorStop(1, '#010204');
    g.fillStyle = sg; g.fillRect(0, base, W, H - base);
    g.fillStyle = 'rgba(42,106,128,0.6)'; g.fillRect(0, base, W, 1.5);
    g.strokeStyle = 'rgba(80,140,200,0.28)'; g.lineWidth = 1; g.beginPath();
    for (let i = 0; i < 90; i++) { const xx = hash(i, 2) * W, yy = (hash(i, 5) * H + t * (380 + hash(i, 7) * 200) * u) % H; g.moveTo(xx, yy); g.lineTo(xx - 2 * u, yy + 14 * u); }
    g.stroke();
  },
  // ---------------- title ----------------
  title(dt) {
    this.titleT = (this.titleT || 0) + dt;
    const cx = R.ucols / 2;
    UI.fill(0, 0, R.ucols, R.urows, 0x000000, 0.62);
    this.skyline();
    const ly = Math.max(2, Math.floor(R.urows * 0.1));
    this.logo(ly);
    UI.center(ly + 7, 'K E S S L E R   S P R A W L   ·   Y E A R   3 1', C.amber);
    const tag = 'Everything down here is alive. Most of it is for sale.';
    const shown = Math.floor(Math.max(0, this.titleT - 0.6) * 30);
    UI.center(ly + 9, tag.slice(0, shown).padEnd(tag.length, ' '), 0xff8ac8);
    const save = Store.get('save');
    const items = [
      { label: 'NEW GAME', fn: () => { this.create = { step: 0, name: 'RUNNER', bg: 0, stats: { STR: 3, REF: 3, TEC: 3, VIT: 3, NRV: 3 }, pts: 6, diff: 1 }; Game.setState('create'); this.menuSel = 0; } },
      { label: save ? 'CONTINUE  (' + (LEVELS[save.level] ? LEVELS[save.level].name : '') + ')' : 'CONTINUE', disabled: !save, fn: () => { Game.loadSave(save); } },
      { label: 'CONTROLS', fn: () => { Game.setState('controls'); } },
      { label: 'SETTINGS', fn: () => { this.settingsFrom = 'title'; Game.setState('settings'); this.menuSel = 0; } }
    ];
    const mw = 34, mx = Math.floor(cx - mw / 2), my = ly + 12;
    UI.box(mx - 2, my - 1, mw + 4, items.length * 2 + 1, C.cyan, C.dark, 0.88);
    this.menu(items, mx, my, mw, { gap: 2 });
    UI.center(R.urows - 2, Audio2.ready ? 'Mouse + WASD. Click to capture the mouse. Headphones recommended.' : 'Click or press any key to enable sound.', 0x8aa0b0, 0x020407, 1);
    UI.text(R.ucols - 22, R.urows - 1, 'Original game · v3.0', 0x405060);
  },
  controls() {
    UI.fill(0, 0, R.ucols, R.urows, 0, 0.6);
    const rows = CONTROLS_LIST, step = R.urows >= 44 ? 1.5 : 1;
    const h = Math.min(R.urows - 2, Math.ceil(rows.length * step) + 7);
    const w = Math.min(96, R.ucols - 4), x = Math.floor((R.ucols - w) / 2), y = Math.max(1, Math.floor((R.urows - h) / 2));
    UI.box(x, y, w, h, C.cyan, C.dark, 0.95, 'CONTROLS');
    rows.forEach((r, i) => { const yy = y + 2 + Math.floor(i * step); UI.text(x + 3, yy, r[0], C.amber); UI.text(x + 24, yy, r[1], C.white); });
    UI.text(x + 3, y + h - 4, 'Dialogue: number keys or click. [STAT N] options need that stat.', C.dim);
    if (UI.button(x + w / 2 - 6, y + h - 2, 12, '  BACK', { selected: true }) || Input.hit('Escape') || Input.hit('Enter')) Game.setState(Game.player && !Game.preview ? 'pause' : 'title');
  },
  settings() {
    UI.fill(0, 0, R.ucols, R.urows, 0, 0.6);
    // two grouped columns: SOUND + CONTROLS on the left, DISPLAY on the right
    const S = Game.settings, cwid = 40, w = Math.min(R.ucols - 4, cwid * 2 + 8), h = 22;
    const x = Math.floor((R.ucols - w) / 2), y = Math.max(1, Math.floor((R.urows - h) / 2));
    UI.box(x, y, w, h, C.cyan, C.dark, 0.95, 'SETTINGS');
    const col = [x + 3, x + 5 + cwid], yy0 = y + 2, cy = [yy0, yy0];
    const head = (c, label) => {
      const X = col[c] * HD.cw, Y = (cy[c] + 0.5) * HD.ch;
      HD.txt(label, X, Y, HD.fs * 0.8, C.amber, 1, 'left', 800, 0, 0, 2.2 * HD.u, false);
      HD.rect(X + HD.measure(label, HD.fs * 0.8, 800, 0, 2.2 * HD.u) + 10 * HD.u, Y, (cwid - 2) * HD.cw - HD.measure(label, HD.fs * 0.8, 800, 0, 2.2 * HD.u) - 10 * HD.u, 1, C.cyan, 0.25);
      cy[c] += 2;
    };
    const row = (c, label, val, dec, inc) => {
      const xx = col[c], yy = cy[c]; cy[c] += 2;
      UI.text(xx, yy, label, C.white);
      if (UI.button(xx + cwid - 15, yy, 3, '-')) dec();
      UI.text(xx + cwid - 11, yy, String(val).padStart(7), C.amber);
      if (UI.button(xx + cwid - 3, yy, 3, '+')) inc();
    };
    const pct = v => Math.round(v * 100) + '%';
    head(0, 'SOUND');
    row(0, 'Master volume', pct(S.master), () => { S.master = clamp(S.master - 0.1, 0, 1); Game.applySettings(); }, () => { S.master = clamp(S.master + 0.1, 0, 1); Game.applySettings(); });
    row(0, 'Music volume', pct(S.music), () => { S.music = clamp(S.music - 0.1, 0, 1); Game.applySettings(); }, () => { S.music = clamp(S.music + 0.1, 0, 1); Game.applySettings(); });
    row(0, 'Effects & voices', pct(S.sfx), () => { S.sfx = clamp(S.sfx - 0.1, 0, 1); Game.applySettings(); }, () => { S.sfx = clamp(S.sfx + 0.1, 0, 1); Game.applySettings(); });
    head(0, 'CONTROLS');
    row(0, 'Mouse sensitivity', S.sens.toFixed(1), () => { S.sens = clamp(S.sens - 0.1, 0.2, 3); Game.applySettings(); }, () => { S.sens = clamp(S.sens + 0.1, 0.2, 3); Game.applySettings(); });
    row(0, 'Invert mouse Y', S.invert ? 'ON' : 'OFF', () => { S.invert = !S.invert; Game.applySettings(); }, () => { S.invert = !S.invert; Game.applySettings(); });
    head(1, 'DISPLAY');
    const RM = ['GLYPH', 'SOLID', 'PIXEL'], rm = S.pixel ? 2 : S.solid ? 1 : 0, setRM = n => { n = (n + 3) % 3; S.solid = n === 1; S.pixel = n === 2; Game.applySettings(); };
    row(1, 'Render mode', RM[rm], () => setRM(rm - 1), () => setRM(rm + 1));
    const DET = ['NORMAL', 'HIGH', 'ULTRA', 'EXTREME', 'MAX'];
    row(1, S.pixel ? 'Pixel resolution' : 'Glyph detail', S.pixel ? ([256, 320, 400, 480, 640][S.detail ?? 3] + ' px') : DET[S.detail ?? 3], () => { S.detail = clamp((S.detail ?? 3) - 1, 0, 4); Game.applySettings(); }, () => { S.detail = clamp((S.detail ?? 3) + 1, 0, 4); Game.applySettings(); });
    row(1, 'Edge outlines', S.edges ? 'ON' : 'OFF', () => { S.edges = !S.edges; Game.applySettings(); }, () => { S.edges = !S.edges; Game.applySettings(); });
    row(1, 'Field of view', (S.fov || 112) + '°', () => { S.fov = clamp((S.fov || 112) - 4, 90, 130); Game.applySettings(); }, () => { S.fov = clamp((S.fov || 112) + 4, 90, 130); Game.applySettings(); });
    // FX quality (post effects, particles); applied to R.quality every frame by UIS.draw
    const QN = ['LOW', 'MED', 'HIGH'], qv = S.quality ?? S.fx ?? (typeof R.quality === 'number' ? R.quality : 2);
    const setQ = v => { S.quality = clamp(v, 0, 2); S.fx = S.quality; if (typeof R.quality === 'number') { if (R.setQuality) R.setQuality(S.quality); else R.quality = S.quality; } Game.applySettings(); };
    row(1, 'Effects quality', QN[qv], () => setQ(qv - 1), () => setQ(qv + 1));
    const tg = () => { S.gunArt = S.gunArt === false; Game.applySettings(); };
    row(1, 'Weapon models', S.gunArt === false ? '3D' : 'SPRITE', tg, tg);
    // column divider
    HD.rect((x + 4 + cwid) * HD.cw, (y + 2) * HD.ch, 1, (h - 6) * HD.ch, C.cyan, 0.18);
    UI.center(y + h - 4, 'Lower effects quality or pixel resolution if the frame rate drops.', C.dim);
    if (UI.button(Math.floor(x + w / 2 - 6), y + h - 2, 12, '  BACK', { selected: true }) || Input.hit('Escape')) Game.setState(this.settingsFrom || 'title');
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
      const b = BACKGROUNDS[c.bg], dx = x + 38, dw0 = W - 42;
      UI.box(dx, by + 1, dw0, 16, C.pink, C.panel, 1, b.name.toUpperCase(), false);
      // generated headshot of the courier for this background, on the right of the panel
      const face = typeof Art !== 'undefined' && Art.head('bg_' + b.id);
      const fh = 14 * HD.ch, fw = fh * 0.8, fc = face && dw0 > 60 ? Math.ceil(fw / HD.cw) + 2 : 0, dw = dw0 - fc;
      if (fc) Portrait.card(face, (dx + dw) * HD.cw, (by + 2) * HD.ch, fw, fh, { col: C.pink, tag: 'COURIER' });
      wrap(b.desc, dw - 4).forEach((l, i) => UI.text(dx + 2, by + 3 + i, l, C.white));
      UI.text(dx + 2, by + 7, 'Bonuses: ' + Object.keys(b.stats).map(k => `+${b.stats[k]} ${k}`).join('  '), C.green);
      UI.text(dx + 2, by + 8, 'Ability: ' + ABILITIES[b.ability].name + ' (Q)', C.amber);
      wrap(ABILITIES[b.ability].desc, dw - 4).forEach((l, i) => UI.text(dx + 4, by + 9 + i, l, C.dim));
      wrap('Starts with: ' + b.start.map(w => WEAPONS[w].name).join(', ') + ', ' + ARMOR[b.armor].name, dw - 4).forEach((l, i) => UI.text(dx + 2, by + 11 + i, l, C.white));
      wrap(b.tag, dw - 4).forEach((l, i) => UI.text(dx + 2, by + 13 + i, l, 0xb0a0ff));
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
    const def = Game.level.def, t = Game.cardT, T = (typeof PACE !== 'undefined' && PACE.cardTime) || 3.2;
    const a = t < T - 0.8 ? 1 : clamp(1 - (t - (T - 0.8)) / 0.8, 0, 1);
    UI.fill(0, 0, R.ucols, R.urows, 0, clamp(1 - t * 0.9, 0, 1));
    if (a > 0.05) {
      const y = Math.floor(R.urows * 0.3), rule = Math.min(70, Math.floor(t * 120));
      UI.center(y - 2, '═'.repeat(rule), mulCol(C.pink, a));
      const nm = String(def.name).toUpperCase();
      HD.band((y - 3) * HD.ch, (y + 12) * HD.ch, 0.55 * a);
      let yy = y;
      if (BigText.fits(nm, 3)) { BigText.center(y, nm, { reveal: Math.min(1, t * 2.5) * a, seed: 11, glitch: t < 0.4 ? 0.5 : 0, shadow: mulCol(0x301020, a), col: j => mulCol([0xffe080, 0xffc040, 0xffa030, 0xff7a40, 0xff5070][j], a) }); yy = y + 6; }
      else { UI.center(y + 2, nm.split('').join(' '), mulCol(C.amber, a)); yy = y + 4; }
      UI.center(yy + 1, String(def.subtitle || '').slice(0, Math.floor(t * 50)), mulCol(C.white, a));
      UI.center(yy + 3, '═'.repeat(rule), mulCol(C.pink, a));
      UI.center(yy + 5, 'CHECKPOINT SAVED', mulCol(C.dim, a));
    }
  },
  // ---------------- HUD (HD layer, px layout from HUDL) ----------------
  hud(dt) {
    const p = Game.player; if (!p || Game.preview) return;
    const L = HUDL.calc(), g = HD.g, u = HD.u, W = HD.W, H = HD.H;
    // floaters (damage numbers / pickups)
    const v = this._fv || (this._fv = new THREE.Vector3());
    for (const f of Game.floaters) {
      v.set(f.x, f.z, f.y).project(R.camera);
      if (v.z > 1 || v.z < -1) continue;
      HD.txt(f.text, (v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H, 13 * u, f.col, 1, 'center', 800, 1);
    }
    // machine-vision target identification (brackets, ID cards, off-screen threat chevrons)
    // (suppressed while an act title card owns the centre of the screen)
    if (Game.state === 'play' && !Overlay.card) TargetID.draw(dt);
    if (Game.state === 'play') this.crosshair(dt);
    // ---- left column: quest tracker, then the event feed under it (newest at the bottom, at most 4) ----
    let my = this.objective();
    const msgW = Math.min(380 * u, W * 0.32), ms = Game.msgs.slice(-4);
    for (let i = 0; i < ms.length; i++) {
      const m = ms[i], k = clamp(m.t > 5 ? 1 - (m.t - 5) : 1, 0, 1) * (i < ms.length - 3 ? 0.6 : 1), fs = 13 * u;
      const tw = Math.min(HD.measure(m.text, fs, 600), msgW - 22 * u);
      HD.plateP(L.m, my, tw + 22 * u, 20 * u, 10 * u, 8 * u, 'br'); g.fillStyle = HD.css(0x02060a, 0.6 * k); g.fill(); g.lineWidth = 1; g.strokeStyle = HD.css(m.col, 0.35 * k); g.stroke();
      HD.circle(L.m + 6 * u, my + 10 * u, 2.2 * u, m.col, Math.max(0.2, k));
      HD.txt(m.text, L.m + 13 * u, my + 10.5 * u, fs, m.col, Math.max(0.2, k), 'left', 600, 0, tw, 0, false);
      my += 23 * u;
    }
    this._leftY = my;   // bottom of the left column: incoming calls dock under it
    // ---- boss bar: top centre, sized to the gap between the left column and the minimap so they never overlap ----
    const boss = Game.enemies.find(e => e.boss && !e.dead && !e.dormant);
    if (boss) {
      const side = Math.max(msgW, L.mm + 24 * u) + L.m + 28 * u;
      const bw = Math.max(160 * u, Math.min(620 * u, W - side * 2)), bx = (W - bw) / 2, by = L.m + 22 * u, f = clamp(boss.hp / boss.maxHp, 0, 1);
      HD.txt(boss.name.toUpperCase(), W / 2, by - 10 * u, 14 * u, C.pink, 1, 'center', 800, 2, bw, 4 * u);
      HD.bar(bx, by, bw, 9 * u, f, 0xff3cd0, 0x2a0820, 20);
      HD.brackets(bx - 6 * u, by - 5 * u, bw + 12 * u, 19 * u, 8 * u, C.pink, 0.9, 1.5 * u);
      HD.txt(Math.round(f * 100) + '%', W / 2, by + 20 * u, 11 * u, 0xffc0f0, 1, 'center', 700, 1);
    }
    // ---- wanted level: top centre (under the boss bar when there is one) ----
    if (typeof Wanted !== 'undefined' && Wanted.level > 0) {
      const wy = L.m + (boss ? 64 : 18) * u, hot = Wanted.calm < 1.5, blink = hot && Math.floor(Game.t * 4) % 2;
      HD.txt('WANTED', W / 2, wy, 11 * u, blink ? 0x6aa8ff : 0xff4040, 1, 'center', 800, 2, 0, 3 * u);
      HD.txt(Wanted.stars(), W / 2, wy + 17 * u, 18 * u, 0xffd040, 1, 'center', 700, 2, 0, 2 * u);
    }
    this.minimap();
    this.hudJuice(dt);
    if (Game.state === 'dialogue') return;   // the dialogue box owns the bottom of the screen
    // ================= bottom HUD: vitals left, compass centre, weapon right =================
    const G1 = 0x7affb0;
    // --- left: vitals ---
    const vx = L.vx, vy = L.vy, vw = L.vw, vh = L.vh;
    HD.plate(vx, vy, vw, vh, 0x40ffa0, 0x020a07, 0.66, { at: 'tr', label: 'VITALS' });
    const mh = P.maxHp(), hf = clamp(p.hp / mh, 0, 1), hc = hf > 0.6 ? G1 : hf > 0.3 ? C.amber : C.red;
    const xn = P.xpNext(p.level), lvlUp = p.statPoints + p.perkPoints > 0;
    // row 1: level + xp
    HD.txt('LVL', vx + 12 * u, vy + 14 * u, 9.5 * u, 0x6a9a88, 1, 'left', 700, 0, 0, 1.5 * u, false);
    HD.txt(String(p.level), vx + 36 * u, vy + 14 * u, 13 * u, lvlUp ? C.amber : G1, 1, 'left', 800, 1, 0, 0, false);
    HD.bar(vx + 58 * u, vy + 12 * u, vw - 70 * u - (lvlUp ? 96 * u : 0), 3.5 * u, p.xp / xn, 0xb070ff, 0x201830);
    if (lvlUp) { const kx = vx + vw - 104 * u; const kw = HD.key(kx, vy + 14 * u, 'K', C.amber, 9 * u); HD.txt('LEVEL UP', kx + kw + 5 * u, vy + 14 * u, 10 * u, C.amber, Math.floor(Game.t * 2) % 2 ? 1 : 0.6, 'left', 800, 0, 0, 1.5 * u, false); }
    // row 2: HP number + ECG
    HD.txt('HP', vx + 12 * u, vy + 40 * u, 10 * u, hc, 1, 'left', 800, 0, 0, 1.5 * u, false);
    HD.txt(String(Math.ceil(p.hp)), vx + 34 * u, vy + 39 * u, 26 * u, 0xffffff, 1, 'left', 700, 1, 0, 0, false);
    const nw = HD.measure(String(Math.ceil(p.hp)), 26 * u, 700, 1);
    HD.txt('/' + mh, vx + 36 * u + nw, vy + 43 * u, 12 * u, 0x8aa8a0, 1, 'left', 600, 1, 0, 0, false);
    { // ECG trace
      const ex = vx + vw - 130 * u, ew = 118 * u, ey = vy + 39 * u, rate = 1.2 + (1 - hf) * 3;
      const eg = g.createLinearGradient(ex, 0, ex + ew, 0); eg.addColorStop(0, HD.css(hc, 0)); eg.addColorStop(0.4, HD.css(hc, 0.9)); eg.addColorStop(1, HD.css(hc, 1));
      g.strokeStyle = eg; g.lineWidth = 1.5 * u; g.lineJoin = 'round'; g.beginPath();
      for (let i = 0; i <= 48; i++) {
        const fr = i / 48, ph = ((Game.t * rate - fr * 1.6) % 1 + 1) % 1;
        let yv = 0; if (!p.dead) { if (ph < 0.05) yv = -Math.sin(ph / 0.05 * Math.PI) * 13; else if (ph < 0.09) yv = Math.sin((ph - 0.05) / 0.04 * Math.PI) * 6; else if (ph > 0.3 && ph < 0.4) yv = -Math.sin((ph - 0.3) / 0.1 * Math.PI) * 2.5; }
        const xx = ex + fr * ew, yy = ey + yv * u * 0.8; if (i) g.lineTo(xx, yy); else g.moveTo(xx, yy);
      }
      g.stroke();
    }
    // row 3: HP bar
    HD.bar(vx + 12 * u, vy + 58 * u, vw - 24 * u, 9 * u, hf, hc, 0x0e1c16, 20);
    // row 4: resistances
    const res = DTYPES.map(d => Math.round(P.armorRes(d) * 100));
    let rx = vx + 12 * u; const ry = vy + 79 * u;
    HD.txt('RESIST', rx, ry, 9 * u, 0x5a8a78, 1, 'left', 700, 0, 0, 1.5 * u, false); rx += 50 * u;
    [['PHY', res[0], 0xd0d8e0], ['NRG', res[1], 0x60d0ff], ['TOX', res[2], 0xa8ff3c]].forEach(([k, v2, c2]) => { HD.txt(k, rx, ry, 9 * u, c2, 0.8, 'left', 700, 0, 0, 1 * u, false); HD.txt(v2 + '%', rx + 26 * u, ry, 10.5 * u, 0xe8f4f8, 1, 'left', 600, 1, 0, 0, false); rx += 70 * u; });
    // status chips: one row above the vitals plate, clear of its VITALS tab
    let sx = vx;
    const chip = (t, col, a = 1) => { const tw = HD.measure(t, 10 * u, 800, 0, 1.5 * u) + 14 * u, cy = vy - 34 * u; HD.rr(sx, cy, tw, 16 * u, 3 * u); g.fillStyle = HD.css(col, 0.22 * a); g.fill(); g.strokeStyle = HD.css(col, 0.85 * a); g.lineWidth = 1; g.stroke(); HD.txt(t, sx + 7 * u, cy + 8.5 * u, 10 * u, col, a, 'left', 800, 0, 0, 1.5 * u, false); sx += tw + 6 * u; };
    if (hf < 0.3 && !p.dead) chip('! CRITICAL', C.red, Math.floor(Game.t * 2) % 2 ? 1 : 0.55);
    if (p.berserk > 0) chip('BERSERK', 0xff7050);
    if (p.antitox > 0) chip('TOXIN IMMUNE', 0xb0ff40);
    // --- centre: compass ---
    this.compass();
    // --- right: weapon + ammo, ability, creds, meds ---
    const wx = L.wx, wy = L.wy, ww = L.vw;
    HD.plate(wx, wy, ww, vh, 0x40e0ff, 0x02070a, VM.use2d && VM.use2d() ? 0.46 : 0.66, { at: 'tl', label: 'ARMS', labelRight: true });   // lighter over the 2D gun's arm
    const w = Weap.cur(), R0 = wx + ww - 12 * u;
    if (w) {
      const Wd = WEAPONS[w.id];
      HD.txt(P.weaponName(w).toUpperCase(), R0, wy + 14 * u, 12 * u, QUALITY[w.q].col, 1, 'right', 700, 0, ww - 70 * u, 1 * u, false);
      if (!P.meetsReq(Wd.req)) HD.txt('! REQ', wx + 12 * u, wy + 14 * u, 10 * u, C.red, 1, 'left', 800, 0, 0, 1 * u, false);
      if (Wd.melee) HD.txt('MELEE', R0, wy + 40 * u, 22 * u, 0xffffff, 1, 'right', 700, 0, 0, 3 * u, false);
      else {
        const rs = '/ ' + p.ammo[Wd.ammo], rw = HD.measure(rs, 13 * u, 600, 1);
        HD.txt(rs, R0, wy + 43 * u, 13 * u, 0x8aa0a8, 1, 'right', 600, 1, 0, 0, false);
        HD.txt(String(w.mag), R0 - rw - 6 * u, wy + 39 * u, 28 * u, w.mag === 0 ? C.red : 0xffffff, 1, 'right', 700, 1, 0, 0, false);
        HD.txt(AMMO[Wd.ammo].name.toUpperCase(), wx + 12 * u, wy + 40 * u, 10 * u, AMMO[Wd.ammo].color, 1, 'left', 700, 0, 0, 1.5 * u, false);
        // magazine pips
        const mag = Wd.mag || 1, n = Math.min(mag, 30), pw = Math.min(5 * u, (ww * 0.42) / n - 1.5 * u);
        for (let i = 0; i < n; i++) { const on = i < Math.ceil(w.mag / mag * n); g.fillStyle = HD.css(on ? AMMO[Wd.ammo].color : 0x2a343a, on ? 0.9 : 0.8); g.fillRect(wx + 12 * u + i * (pw + 1.5 * u), wy + 49 * u, pw, 4 * u); }
      }
    }
    const ab = ABILITIES[p.ability], cdf = p.abilityCd > 0 ? 1 - p.abilityCd / (ab.cd * P.cdMul()) : 1;
    const kw = HD.key(wx + 12 * u, wy + 64 * u, 'Q', p.abilityCd > 0 ? 0x6a8a98 : C.cyan, 9 * u);
    HD.txt(ab.name.toUpperCase(), wx + 18 * u + kw, wy + 64 * u, 10.5 * u, p.abilityCd > 0 ? C.dim : C.cyan, 1, 'left', 700, 0, 0, 1 * u, false);
    HD.bar(wx + ww * 0.52, wy + 61.5 * u, ww * 0.48 - 12 * u, 5 * u, cdf, p.abilityCd > 0 ? 0x2a8aa0 : C.cyan, 0x10202a);
    const mk = p.items.medkit || 0;
    const kw2 = HD.key(wx + 12 * u, wy + 81 * u, 'H', mk ? G1 : 0x5a6a70, 9 * u);
    HD.txt(`MED ×${mk}   STIM ×${p.items.stim || 0}`, wx + 18 * u + kw2, wy + 81 * u, 10.5 * u, mk ? G1 : C.dim, 1, 'left', 600, 0, 0, 0, false);
    HD.txt(`${p.creds} CR`, R0, wy + 81 * u, 12 * u, 0xffe070, 1, 'right', 700, 1, 0, 0, false);
  },
  // radar compass: cardinal ticks, enemies (red), people (green), objectives (amber)
  compass() {
    const p = Game.player, Lv = Game.level, L = HUDL, g = HD.g, u = HD.u;
    const cw = L.cw, x0 = L.cx, y = L.cy, half = Math.PI * 0.55;
    const G1 = 0x7affb0, GD = 0x2a6a50;
    const bg = g.createLinearGradient(x0, 0, x0 + cw, 0); bg.addColorStop(0, HD.css(0x020806, 0)); bg.addColorStop(0.15, HD.css(0x020806, 0.6)); bg.addColorStop(0.85, HD.css(0x020806, 0.6)); bg.addColorStop(1, HD.css(0x020806, 0));
    g.fillStyle = bg; HD.rr(x0, y - 22 * u, cw, 40 * u, 20 * u); g.fill();
    { const eg = g.createLinearGradient(x0, 0, x0 + cw, 0); eg.addColorStop(0, HD.css(G1, 0)); eg.addColorStop(0.3, HD.css(G1, 0.25)); eg.addColorStop(0.7, HD.css(G1, 0.25)); eg.addColorStop(1, HD.css(G1, 0));
      g.strokeStyle = eg; g.lineWidth = 1; HD.rr(x0 + 0.5, y - 21.5 * u, cw - 1, 39 * u, 19.5 * u); g.stroke(); }
    const lg = g.createLinearGradient(x0, 0, x0 + cw, 0); lg.addColorStop(0, HD.css(G1, 0)); lg.addColorStop(0.5, HD.css(G1, 0.55)); lg.addColorStop(1, HD.css(G1, 0));
    g.fillStyle = lg; g.fillRect(x0, y, cw, 1);
    const toX = rel => x0 + (rel / half * 0.5 + 0.5) * cw;
    const fadeA = xx => clamp(1 - Math.abs((xx - (x0 + cw / 2)) / (cw / 2)) * 1.1, 0, 1) * 1.15;
    for (let k = 0; k < 72; k++) { const b = k / 72 * TAU, rel = angDiff(p.a, b); if (Math.abs(rel) > half) continue; const xx = toX(rel), big = k % 9 === 0; g.fillStyle = HD.css(big ? G1 : GD, fadeA(xx) * (big ? 0.9 : 0.8)); g.fillRect(Math.round(xx), y - (big ? 7 : 4) * u, 1, (big ? 7 : 4) * u); }
    const card = [['N', -Math.PI / 2], ['NE', -Math.PI / 4], ['E', 0], ['SE', Math.PI / 4], ['S', Math.PI / 2], ['SW', Math.PI * 0.75], ['W', Math.PI], ['NW', -Math.PI * 0.75]];
    for (const [lab, b] of card) { const rel = angDiff(p.a, b); if (Math.abs(rel) > half) continue; const xx = toX(rel); HD.txt(lab, xx, y - 15 * u, lab.length === 1 ? 13 * u : 10 * u, lab === 'N' ? C.amber : lab.length === 1 ? G1 : 0x5aa080, fadeA(xx), 'center', 800, 0, 0, 0, false); }
    const blip = (ex, ey, kind, col, range) => {
      const dx = ex - p.x, dy = ey - p.y, d = Math.hypot(dx, dy); if (d > range || d < 0.3) return;
      const rel = angDiff(p.a, Math.atan2(dy, dx)); if (Math.abs(rel) > half) return;
      const k = clamp(1.2 - d / range, 0.35, 1) * fadeA(toX(rel)), xx = toX(rel), yy = y + 9 * u;
      if (kind === 0) HD.tri(xx, yy, 4 * u, -Math.PI / 2, col, k);
      else if (kind === 1) { g.save(); g.translate(xx, yy); g.rotate(Math.PI / 4); g.fillStyle = HD.css(col, k); g.fillRect(-3.2 * u, -3.2 * u, 6.4 * u, 6.4 * u); g.restore(); }
      else { g.fillStyle = HD.css(col, k); g.fillRect(xx - 3.5 * u, yy - 3.5 * u, 7 * u, 7 * u); }
    };
    for (const n of Game.npcs) if (!n.dead && !n.remove) blip(n.x, n.y, 0, G1, 22);
    for (const e of Game.enemies) if (!e.dead && !e.dormant && !e.friendly) blip(e.x, e.y, e.state === 'idle' ? 0 : 1, e.state === 'idle' ? 0xffa030 : C.red, e.state === 'idle' ? 16 : 26);
    // objectives: exits
    if (!Lv._exits) { Lv._exits = []; for (let ty = 0; ty < Lv.h; ty++) for (let tx = 0; tx < Lv.w; tx++) { const t = Lv.T(tx, ty); if (t.exit && !Lv._exits.some(e => Math.abs(e.x - tx) + Math.abs(e.y - ty) < 3)) Lv._exits.push({ x: tx, y: ty }); } }
    for (const ex of Lv._exits) blip(ex.x + 0.5, ex.y + 0.5, 2, C.amber, 999);
    HD.tri(x0 + cw / 2, y - 27 * u, 5 * u, Math.PI / 2, 0xffffff, 0.95);
    // heading readout
    const hdg = Math.round(((p.a + Math.PI / 2) * 180 / Math.PI % 360 + 360) % 360);
    HD.txt(String(hdg).padStart(3, '0'), x0 + cw / 2, y + 22 * u, 10 * u, 0xb8e8d0, 0.9, 'center', 600, 1);
  },
  // area minimap (top right): north-up radar disc. Floors shaded by height, wall faces traced as glowing edges,
  // doors (locked red), hazards, exits, pickups, people and enemies with facing, a range ring, a sweep, a
  // bearing bezel with cardinal letters, and an edge pointer toward the nearest exit when it is off the disc.
  minimap() {
    const Lv = Game.level, p = Game.player, L = HUDL, g = HD.g, u = HD.u, t0 = Game.t || 0;
    const R0 = 9, n = R0 * 2 + 1, S = L.mm, ts = S / n, bx = L.mx, by = L.my, cx = bx + S / 2, cy = by + S / 2, rad = S / 2 - 3 * u;
    const G1 = 0x7affb0, EDGE = 0x6affc0;
    // disc body
    g.save();
    g.shadowColor = HD.css(0, 0.6); g.shadowBlur = 12 * u;
    HD.circle(cx, cy, S / 2 + 4 * u, 0x020806, 0.85); g.restore();
    const bgG = g.createRadialGradient(cx, cy, 0, cx, cy, rad); bgG.addColorStop(0, HD.css(0x07160f, 0.95)); bgG.addColorStop(1, HD.css(0x010604, 0.95));
    g.fillStyle = bgG; g.beginPath(); g.arc(cx, cy, rad, 0, TAU); g.fill();
    g.save(); g.beginPath(); g.arc(cx, cy, rad, 0, TAU); g.clip();
    const px = Math.floor(p.x), py = Math.floor(p.y), ox = (p.x - px - 0.5) * ts, oy = (p.y - py - 0.5) * ts;
    const known = (tx, ty) => tx >= 0 && ty >= 0 && tx < Lv.w && ty < Lv.h && (!Game.explored || Game.explored[ty * Lv.w + tx]);
    const open = (tx, ty) => known(tx, ty) && !Lv.T(tx, ty).solid;
    const walls = [];
    for (let j = -R0 - 1; j <= R0 + 1; j++) for (let i = -R0 - 1; i <= R0 + 1; i++) {
      const tx = px + i, ty = py + j; if (!known(tx, ty)) continue;
      const t = Lv.T(tx, ty), X = bx + (i + R0) * ts - ox, Y = by + (j + R0) * ts - oy;
      if (t.solid) {
        const sg = t.wall && t.wall.startsWith('sign');
        g.fillStyle = HD.css(sg ? (SIGN_COLS[t.wall] || C.pink) : 0x153a2e, sg ? 0.8 : 0.9); g.fillRect(X, Y, ts + 0.4, ts + 0.4);
        if (!sg) { g.fillStyle = HD.css(0x000000, 0.35); g.fillRect(X + ts * 0.25, Y + ts * 0.25, ts * 0.5, ts * 0.5); }   // hatch core
        walls.push([X, Y, tx, ty]);
        continue;
      }
      let col, a = 0.9;
      if (t.liquid || t.hurt) { col = t.hurt ? 0x5a9a20 : 0x1e5a8a; a = 0.55 + 0.2 * Math.sin(t0 * 3 + tx * 0.9 + ty * 0.7); }
      else { const hgt = clamp((t.f || 0) * 0.5, -0.3, 0.6); col = mulCol(t.c === null || t.c === undefined ? 0x0d2019 : 0x123026, 1 + hgt); }
      g.fillStyle = HD.css(col, a); g.fillRect(X, Y, ts + 0.4, ts + 0.4);
      if ((tx + ty) % 2 === 0) { g.fillStyle = HD.css(0xffffff, 0.018); g.fillRect(X, Y, ts, ts); }   // checker grain
      if (t.doorRef) { const dc = t.doorRef.lock ? C.red : C.amber, op = t.doorRef.open || 0, hz = open(tx - 1, ty) && open(tx + 1, ty);
        g.fillStyle = HD.css(dc, 0.95 - op * 0.5); if (hz) g.fillRect(X + ts * 0.42, Y, ts * 0.16, ts); else g.fillRect(X, Y + ts * 0.42, ts, ts * 0.16); }
      if (t.exit) { const pu = 0.5 + 0.5 * Math.sin(t0 * 4); g.strokeStyle = HD.css(C.amber, 0.5 + 0.4 * pu); g.lineWidth = 1.2 * u; g.strokeRect(X + 1.5, Y + 1.5, ts - 3, ts - 3); }
    }
    // faint grid
    g.strokeStyle = HD.css(G1, 0.045); g.lineWidth = 1; g.beginPath();
    for (let k = -R0 - 1; k <= R0 + 1; k++) { const X = bx + (k + R0) * ts - ox, Y = by + (k + R0) * ts - oy; g.moveTo(X, by); g.lineTo(X, by + S); g.moveTo(bx, Y); g.lineTo(bx + S, Y); }
    g.stroke();
    // wall faces: glowing edges wherever a wall meets explored floor
    g.save(); g.shadowColor = HD.css(EDGE, 0.9); g.shadowBlur = 4 * u; g.strokeStyle = HD.css(EDGE, 0.85); g.lineWidth = Math.max(1, 1.2 * u); g.lineCap = 'round'; g.beginPath();
    for (const [X, Y, tx, ty] of walls) {
      if (open(tx, ty - 1)) { g.moveTo(X, Y); g.lineTo(X + ts, Y); }
      if (open(tx, ty + 1)) { g.moveTo(X, Y + ts); g.lineTo(X + ts, Y + ts); }
      if (open(tx - 1, ty)) { g.moveTo(X, Y); g.lineTo(X, Y + ts); }
      if (open(tx + 1, ty)) { g.moveTo(X + ts, Y); g.lineTo(X + ts, Y + ts); }
    }
    g.stroke(); g.restore();
    const at = (e) => [cx + (e.x - p.x) * ts, cy + (e.y - p.y) * ts];
    // pickups: small yellow diamonds
    for (const pk of Game.pickups || []) { if (pk.remove || pk.dead) continue; const [X, Y] = at(pk); if (Math.hypot(X - cx, Y - cy) > rad) continue; g.save(); g.translate(X, Y); g.rotate(Math.PI / 4); g.fillStyle = HD.css(0xffe070, 0.85); g.fillRect(-1.6 * u, -1.6 * u, 3.2 * u, 3.2 * u); g.restore(); }
    // view cone
    const fov = 0.75, cg = g.createRadialGradient(cx, cy, 0, cx, cy, rad * 0.95); cg.addColorStop(0, HD.css(0xffffff, 0.18)); cg.addColorStop(1, HD.css(0xffffff, 0));
    g.fillStyle = cg; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, rad * 0.95, p.a - fov, p.a + fov); g.closePath(); g.fill();
    // radar sweep
    const sw = (t0 * 1.6) % TAU, sg2 = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
    sg2.addColorStop(0, HD.css(G1, 0.12)); sg2.addColorStop(1, HD.css(G1, 0.02));
    g.fillStyle = sg2; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, rad, sw - 0.5, sw); g.closePath(); g.fill();
    HD.line(cx, cy, cx + Math.cos(sw) * rad, cy + Math.sin(sw) * rad, G1, 0.35, 1);
    // range rings
    g.setLineDash([2 * u, 3 * u]); HD.circle(cx, cy, rad * 0.5, G1, 0.18, 1); g.setLineDash([]);
    // people (cyan, with a facing tick) and hostiles (red arrows; unalerted ones dim orange)
    for (const nn of Game.npcs) if (!nn.dead && !nn.remove) {
      const [X, Y] = at(nn); if (Math.hypot(X - cx, Y - cy) > rad) continue;
      HD.circle(X, Y, 3.2 * u, 0x003040, 0.9); HD.circle(X, Y, 2.3 * u, 0x40e8ff, 1);
      if (nn.faceA !== undefined) HD.line(X, Y, X + Math.cos(nn.faceA) * 4.5 * u, Y + Math.sin(nn.faceA) * 4.5 * u, 0x40e8ff, 0.8, 1);
    }
    for (const e of Game.enemies) if (!e.dead && !e.dormant && !e.friendly) {
      const [X, Y] = at(e), d = Math.hypot(X - cx, Y - cy); if (d > rad) continue;
      const idle = e.state === 'idle'; if (idle && d > rad * 0.7) continue;
      const col = e.ally ? 0x60ff90 : idle ? 0xffa030 : C.red;
      if (!idle && !e.ally) HD.circle(X, Y, (3.5 + 1.5 * Math.sin(t0 * 8)) * u, col, 0.25);
      HD.tri(X, Y, (e.boss ? 6 : 3.6) * u, e.faceA || 0, col, 1);
    }
    g.restore();
    // bezel: ring, bearing ticks, cardinal letters
    HD.circle(cx, cy, rad + 0.5, 0x40ffa0, 0.55, Math.max(1.2, 1.4 * u));
    HD.circle(cx, cy, rad + 4 * u, 0x40ffa0, 0.18, 1);
    for (let k = 0; k < 48; k++) { const b = k / 48 * TAU, big = k % 12 === 0, mid = k % 4 === 0, r0 = rad + (big ? 1 : 2) * u, r1 = rad + (big ? 7 : mid ? 5 : 3.5) * u;
      HD.line(cx + Math.cos(b) * r0, cy + Math.sin(b) * r0, cx + Math.cos(b) * r1, cy + Math.sin(b) * r1, big ? G1 : 0x3a8a6c, big ? 0.9 : 0.6, 1); }
    for (const [lab, b] of [['N', -Math.PI / 2], ['E', 0], ['S', Math.PI / 2], ['W', Math.PI]]) {
      const lx = cx + Math.cos(b) * (rad - 8 * u), ly = cy + Math.sin(b) * (rad - 8 * u);
      HD.circle(lx, ly, 6 * u, 0x010604, 0.75); HD.txt(lab, lx, ly + 0.5 * u, 8.5 * u, lab === 'N' ? C.amber : G1, 0.95, 'center', 800, 0, 0, 0, false);
    }
    // nearest exit beyond the disc: amber pointer on the rim
    if (Lv._exits && Lv._exits.length) {
      let best = null, bd = 1e9; for (const ex of Lv._exits) { const d = (ex.x + 0.5 - p.x) ** 2 + (ex.y + 0.5 - p.y) ** 2; if (d < bd) { bd = d; best = ex; } }
      if (best && Math.sqrt(bd) * ts > rad) { const b = Math.atan2(best.y + 0.5 - p.y, best.x + 0.5 - p.x); HD.tri(cx + Math.cos(b) * (rad + 5 * u), cy + Math.sin(b) * (rad + 5 * u), 5 * u, b, C.amber, 0.6 + 0.4 * Math.sin(t0 * 5)); }
    }
    // player arrow with a dark outline
    HD.tri(cx, cy, 7.5 * u, p.a, 0x000000, 0.7); HD.tri(cx, cy, 6 * u, p.a, 0xffffff, 1);
    // area name plate + grid readout
    const name = String(Lv.def.name).toUpperCase(), fs = 10 * u, nw = HD.measure(name, fs, 700, 0, 2 * u) + 22 * u;
    HD.plateP(cx - nw / 2, by - 15 * u, nw, 15 * u, 7.5 * u, 0, 'tr'); g.fillStyle = HD.css(0x020806, 0.88); g.fill(); g.lineWidth = 1; g.strokeStyle = HD.css(0x40ffa0, 0.6); g.stroke();
    HD.txt(name, cx, by - 7 * u, fs, G1, 1, 'center', 700, 0, S, 2 * u, false);
    HD.txt(`${String(px).padStart(3, '0')}·${String(py).padStart(3, '0')}`, cx, by + S + 9 * u, 8.5 * u, 0x5aa080, 0.9, 'center', 600, 1, 0, 1 * u, false);
  },
  // ---------------- pause & panels ----------------
  panel(title, w, h) {
    UI.fill(0, 0, R.ucols, R.urows, 0, 0.55);
    // keep a clear margin on every side so the frame, title chip and tab row are never clipped
    w = Math.min(w, R.ucols - 4); h = Math.min(h, R.urows - 3);
    const x = Math.max(2, Math.floor((R.ucols - w) / 2)), y = Math.max(1, Math.floor((R.urows - h) / 2));
    UI.box(x, y, w, h, C.cyan, C.dark, 0.95, title);
    // tab strip
    const tabs = [['inventory', 'I INVENTORY'], ['character', 'K CHARACTER'], ['journal', 'J JOURNAL'], ['map', 'M MAP']];
    let tx = x + w - 2;
    for (let i = tabs.length - 1; i >= 0; i--) { const [st, lab] = tabs[i]; tx -= lab.length + 3; if (UI.button(tx, y, lab.length + 2, lab, { selected: Game.state === st, bg: C.dark })) { Game.setState(st); } }
    if (Input.hit('Escape') || UI.button(x + w - 5, y + h - 1, 4, ' X')) { Game.setState('play'); Audio2.ui('close'); }
    return { x, y, w, h };
  },
  pause() {
    UI.fill(0, 0, R.ucols, R.urows, 0, 0.5);
    const w = 36, x = Math.floor((R.ucols - w) / 2), y = Math.floor(R.urows / 2) - 9;
    UI.box(x - 2, y - 2, w + 4, 19, C.cyan, C.dark, 0.95, 'PAUSED');
    const items = [
      { label: 'RESUME', fn: () => Game.setState('play') },
      { label: 'INVENTORY', right: 'I', fn: () => Game.setState('inventory') },
      { label: 'CHARACTER', right: 'K', fn: () => Game.setState('character') },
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
    const maxRows = B.h - 9;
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
    const footRows = Math.ceil(Object.keys(AMMO).length / Math.max(1, Math.min(Object.keys(AMMO).length, Math.floor((B.w - 4) / 19))));
    UI.box(dx, ly - 1, dw, B.h - 5 - footRows, 0x2a6a80, C.panel, 1, 'DETAILS', false);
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
    // ammo summary: even columns across the panel foot, wrapping to a second row when they do not fit
    const ak = Object.keys(AMMO), cols = Math.max(1, Math.min(ak.length, Math.floor((B.w - 4) / 19))), arows = Math.ceil(ak.length / cols), cwA = Math.floor((B.w - 4) / cols);
    ak.forEach((k, i) => { const s = `${AMMO[k].name} ${p.ammo[k]}/${P.ammoMax(k)}`; UI.text(B.x + 2 + (i % cols) * cwA, B.y + B.h - 1 - arows + Math.floor(i / cols), s.slice(0, cwA - 1), AMMO[k].color); });
  },
  character() {
    const p = Game.player, B = this.panel('CHARACTER', 116, 42);
    const bg = BACKGROUNDS.find(b => b.id === p.bg);
    UI.text(B.x + 3, B.y + 2, `${p.name}`, C.amber); UI.text(B.x + 3 + p.name.length + 2, B.y + 2, `${bg.name}  ·  Level ${p.level}  ·  XP ${p.xp}/${P.xpNext(p.level)}`, C.white);
    const ctabs = ['STATS & PERKS', 'FACTIONS'];
    let tx = B.x + B.w - 3;
    for (let i = ctabs.length - 1; i >= 0; i--) { tx -= ctabs[i].length + 3; if (UI.button(tx, B.y + 2, ctabs[i].length + 2, ctabs[i], { selected: (this.charTab || 0) === i, hl: C.pink })) this.charTab = i; }
    if (Input.hit('ArrowRight') || Input.hit('ArrowLeft') || Input.hit('KeyF')) { this.charTab = 1 - (this.charTab || 0); Audio2.ui('move'); }
    if (this.charTab === 1) return this.factions(B);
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
    UI.text(B.x + 3, yy++, 'REPUTATION   (F: details)', C.dim);
    { let rx = B.x + 4; for (const [k, f] of this.factionList()) { const tr = this.tierOf(k); const s1 = (f.short || f.name).replace(/^The /, '') + ' '; UI.text(rx, yy, s1, f.col); UI.text(rx + s1.length, yy, tr.name, tr.col); rx += s1.length + tr.name.length + 2; if (rx > B.x + 38) { rx = B.x + 4; yy++; } } if (rx > B.x + 4) yy++; }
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
      const lab = `${own ? '■' : ok ? '+' : '·'} ${pk.name}`;
      const clicked = UI.button(px, y2, pw, lab, { col2: { text: pk.desc, at: 15 }, right: own ? 'OWNED' : P.reqText(pk.req), disabled: !own && (!ok || p.perkPoints <= 0) && !own, fg: own ? C.green : ok ? C.white : 0x506070, rfg: ok ? C.green : C.red });
      if (clicked && !own && ok && p.perkPoints > 0) { p.perks.push(pk.id); p.perkPoints--; Audio2.play('levelup'); Game.msg('Perk: ' + pk.name, C.green); }
    });
  },
  journal() {
    const B = this.panel('JOURNAL', 116, 42), p = Game.player;
    const lw = Math.floor(B.w * 0.6), rx = B.x + lw + 2, rw = B.w - lw - 4;
    let yy = B.y + 2;
    const all = Object.entries(Game.quests).filter(([id]) => typeof QUESTS !== 'undefined' && QUESTS[id]);
    const act = all.filter(([, q]) => !q.done).sort((a, b) => b[1].order - a[1].order);
    const done = all.filter(([, q]) => q.done).sort((a, b) => b[1].order - a[1].order);
    UI.text(B.x + 3, yy, 'ACTIVE', C.amber); UI.text(B.x + 10, yy, `(${act.length})`, C.dim); yy += 2;
    if (!act.length) UI.text(B.x + 4, yy++, 'No leads right now. Talk to people.', C.dim);
    act.forEach(([id, q], i) => {
      if (yy > B.y + B.h - 8) return;
      const Q = QUESTS[id];
      UI.text(B.x + 3, yy, i === 0 ? '►' : '·', i === 0 ? C.amber : C.dim);
      UI.text(B.x + 5, yy++, Q.title.toUpperCase(), i === 0 ? 0xffe0a0 : C.amber);
      wrap(String(Q.stages[q.stage] ?? ''), lw - 8).slice(0, 4).forEach(l => UI.text(B.x + 6, yy++, l, C.white));
      yy++;
    });
    if (yy < B.y + B.h - 4) {
      UI.hline(B.x + 3, yy, lw - 4, 0x1a3040); yy++;
      UI.text(B.x + 3, yy++, `COMPLETED (${done.length})`, C.green);
      for (const [id] of done) { if (yy > B.y + B.h - 3) { UI.text(B.x + 5, yy, '...', C.dim); break; } UI.text(B.x + 4, yy, '■', 0x2a8a50); UI.text(B.x + 6, yy++, QUESTS[id].title, 0x70a080); }
    }
    // right column: memory shards + street record
    HD.rect((rx - 1.5) * HD.cw, (B.y + 2) * HD.ch, 1, (B.h - 3) * HD.ch, 0x1a3040, 1);
    let ry = B.y + 2;
    const shards = [1, 2, 3, 4, 5, 6].map(i => 'shard' + i), have = shards.filter(k => p.items && p.items[k]);
    UI.text(rx, ry, 'MEMORY SHARDS', 0xb0a0ff); UI.text(rx + 14, ry, `${have.length}/6`, have.length === 6 ? C.green : C.dim); ry += 2;
    shards.forEach((k, i) => {
      if (ry > B.y + B.h - 10) return;
      const got = p.items && p.items[k], I = typeof ITEMS !== 'undefined' ? ITEMS[k] : null;
      const nm = got && I ? I.name.replace(/^Memory Shard \d+:\s*/, '') : 'Not recovered';
      UI.text(rx, ry, '■', got ? 0xc0a0ff : 0x2a3040); UI.text(rx + 2, ry, String(i + 1), got ? C.white : 0x404858); UI.text(rx + 4, ry++, nm.slice(0, rw - 5), got ? 0xe0d8ff : 0x506070);
      if (got && I && I.desc) { wrap(I.desc, rw - 6).slice(0, 2).forEach(l => UI.text(rx + 4, ry++, l, C.dim)); }
    });
    if (have.length === 6) UI.text(rx, ry++, 'You remember everything now.', C.green);
    ry += 1;
    if (ry < B.y + B.h - 6) {
      UI.text(rx, ry++, 'STREET RECORD', C.cyan);
      const st = Game.stats || {};
      [['Kills', st.kills || 0], ['Time', Math.floor((st.time || 0) / 60) + 'm'], ['Creds', p.creds], ['Level', p.level]].forEach(([k, v]) => { if (ry < B.y + B.h - 1) { UI.text(rx + 1, ry, k, C.dim); UI.text(rx + 10, ry++, String(v), C.white); } });
    }
  },
  factionList() {
    const F = typeof FACTIONS !== 'undefined' ? FACTIONS : { lantern: { name: 'The Lantern', col: 0xffb040 }, ward: { name: 'The Ward', col: 0xffd040 }, bloom: { name: 'The Bloomborn', col: 0xa8ff3c }, rotters: { name: 'The Rotters', col: 0xff4fb0 } };
    return Object.entries(F);
  },
  tierOf(k) {
    const T = typeof REP_TIERS !== 'undefined' ? REP_TIERS : [{ id: 'hunted', name: 'Hunted', min: -100 }, { id: 'wary', name: 'Wary', min: -50 }, { id: 'neutral', name: 'Neutral', min: -10 }, { id: 'trusted', name: 'Trusted', min: 11 }, { id: 'sworn', name: 'Sworn', min: 51 }];
    const v = clamp((Game.rep && Game.rep[k]) || 0, -100, 100);
    let t = null;
    if (typeof repTier === 'function') { const r = repTier(k); t = typeof r === 'string' ? T.find(x => x.id === r) : r; }
    if (!t) { t = T[0]; for (const x of T) if (v >= x.min) t = x; }
    const DEF = { hunted: 0xff3030, wary: 0xffa040, neutral: 0xb0b8c0, trusted: 0x60ff90, sworn: 0x40e0ff };
    return { id: t.id, name: t.name || t.id, min: t.min, col: t.col || DEF[t.id] || 0xb0b8c0, v, tiers: T };
  },
  factions(B) {
    const HINT = {
      hunted: 'Squads hunt you on sight. Their vendors refuse service.',
      wary: 'Prices +25%. Some dialogue options are locked.',
      neutral: 'They watch you. Nothing more, nothing less.',
      trusted: 'Prices -15%. Side quests and safe routes open.',
      sworn: 'They will send fighters to the Lobby Stand.'
    };
    const ABOUT = { lantern: 'Rook\'s safe houses, Okoro\'s clinic, Wen\'s radio.', ward: 'Helix\'s police. Order, pensions, never the Drain.', bloom: 'The ones who turned and kept their minds.', rotters: 'Saint Rot\'s Market gangs. Everything is for sale.' };
    let yy = B.y + 5;
    UI.text(B.x + 3, yy, 'Who in the Sprawl owes you, and who wants you dead.', C.dim); yy += 2;
    const bw = Math.min(50, B.w - 50);
    for (const [k, f] of this.factionList()) {
      if (yy > B.y + B.h - 6) break;
      const t = this.tierOf(k);
      UI.text(B.x + 3, yy, (f.name || k).toUpperCase(), f.col);
      UI.text(B.x + 3 + 18, yy, t.name.toUpperCase(), t.col);
      UI.text(B.x + 3 + 28, yy, (t.v > 0 ? '+' : '') + t.v, C.white);
      const bx = B.x + 38;
      { // -100..100 standing bar: fill from the centre, tier ticks, marker
        const X = bx * HD.cw, Y = yy * HD.ch + HD.ch * 0.3, Wd = bw * HD.cw, Hh = HD.ch * 0.4, mid = X + Wd / 2, vx = X + (t.v + 100) / 200 * Wd, g = HD.g;
        g.fillStyle = HD.css(0x18222a, 0.9); g.fillRect(X, Y, Wd, Hh);
        const fx = Math.min(mid, vx), fw = Math.abs(vx - mid);
        const gr = g.createLinearGradient(mid, 0, vx, 0); gr.addColorStop(0, HD.css(t.col, 0.35)); gr.addColorStop(1, HD.css(t.col, 1));
        g.fillStyle = gr; g.fillRect(fx, Y, fw, Hh);
        for (const x of t.tiers) if (x.min > -100) HD.rect(X + (x.min + 100) / 200 * Wd, Y - 2, 1, Hh + 4, 0x6a7a88, 0.8);
        HD.rect(mid - 0.5, Y - 4, 1.5, Hh + 8, 0xc0c8d0, 0.9);
        HD.tri(vx, Y - 6, 5 * HD.u, Math.PI / 2, 0xffffff, 1);
        g.lineWidth = 1; g.strokeStyle = HD.css(t.col, 0.35); g.strokeRect(X - 0.5, Y - 0.5, Wd + 1, Hh + 1);
      }
      UI.text(B.x + 5, yy + 1, ABOUT[k] || '', 0x8090a0);
      UI.text(B.x + 5, yy + 2, HINT[t.id] || '', t.col);
      if (typeof repPriceMul === 'function') { const m = repPriceMul(k); const s = !isFinite(m) ? 'vendors: closed to you' : `vendor prices x${m.toFixed(2)}`; UI.text(bx + bw - s.length, yy + 2, s, !isFinite(m) ? C.red : C.dim); }
      yy += 5;
    }
    // tier legend
    let lx = B.x + 3; const ly = B.y + B.h - 3;
    for (const x of this.tierOf('lantern').tiers) { const c = this.tierOf('x').col; const tc = x.col || { hunted: 0xff3030, wary: 0xffa040, neutral: 0xb0b8c0, trusted: 0x60ff90, sworn: 0x40e0ff }[x.id] || c; const s = `${x.name} ${x.min > -100 ? '>=' + x.min : ''}`; UI.text(lx, ly, '■', tc); UI.text(lx + 2, ly, s, C.dim); lx += s.length + 5; }
    UI.text(B.x + 3, ly + 1, 'Helix is not tracked: only the crate, the Ledger and the Mother move them.', 0x506070);
  },
  // district map: vector tiles fitted to the panel (scrolls around the player only if the level is huge)
  map() {
    const L = Game.level, p = Game.player, g = HD.g, u = HD.u;
    const B = this.panel('MAP · ' + L.def.name, R.ucols - 4, R.urows - 3);
    const cw = HD.cw, ch = HD.ch;
    const AX = (B.x + 2) * cw, AY = (B.y + 2) * ch, AW = (B.w - 4) * cw, AH = (B.h - 5) * ch;
    // frame what has been explored (plus a margin) so a fresh district is not a speck in an empty panel
    let x0 = L.w, y0 = L.h, x1 = 0, y1 = 0;
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (Game.explored[y * L.w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < x0) { x0 = 0; y0 = 0; x1 = L.w - 1; y1 = L.h - 1; }
    x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(L.w - 1, x1 + 2); y1 = Math.min(L.h - 1, y1 + 2);
    const ew = x1 - x0 + 1, eh = y1 - y0 + 1;
    const ts = Math.max(5 * u, Math.min(AW / ew, AH / eh, 34 * u));
    const mw = ew * ts, mh = eh * ts;
    const ox = (mw <= AW ? AX + (AW - mw) / 2 : clamp(AX + AW / 2 - (p.x - x0) * ts, AX + AW - mw, AX)) - x0 * ts;
    const oy = (mh <= AH ? AY + (AH - mh) / 2 : clamp(AY + AH / 2 - (p.y - y0) * ts, AY + AH - mh, AY)) - y0 * ts;
    g.save(); g.beginPath(); g.rect(AX, AY, AW, AH); g.clip();
    const seen = (x, y) => Game.explored[y * L.w + x];
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      if (!seen(x, y)) continue;
      const t = L.T(x, y), X = ox + x * ts, Y = oy + y * ts;
      if (X > AX + AW || Y > AY + AH || X + ts < AX || Y + ts < AY) continue;
      let col, a = 1;
      if (t.solid) { const sg = t.wall && t.wall.startsWith('sign'); col = sg ? (SIGN_COLS[t.wall] || C.pink) : 0x34404c; a = sg ? 0.8 : 1; }
      else if (t.hurt) { col = 0x5a8a20; a = 0.7; }
      else if (t.liquid) { col = 0x23507a; a = 0.75; }
      else { col = t.c === null || t.c === undefined ? 0x0f1a20 : 0x16242c; }
      g.fillStyle = HD.css(col, a); g.fillRect(X, Y, ts + 0.5, ts + 0.5);
      if (t.doorRef) { const dc = t.doorRef.lock ? C.red : C.amber; g.fillStyle = HD.css(dc, 0.95); g.fillRect(X + ts * 0.15, Y + ts * 0.35, ts * 0.7, ts * 0.3); }
      else if (t.exit) { g.strokeStyle = HD.css(C.green, 0.95); g.lineWidth = Math.max(1, ts * 0.12); g.strokeRect(X + ts * 0.2, Y + ts * 0.2, ts * 0.6, ts * 0.6); }
    }
    // wall edges: thin bright outline where solid meets explored floor (reads as architecture, not blocks)
    g.fillStyle = HD.css(0x6a8aa0, 0.55);
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      if (!seen(x, y) || !L.T(x, y).solid) continue;
      const X = ox + x * ts, Y = oy + y * ts, open = (i, j) => i >= 0 && j >= 0 && i < L.w && j < L.h && seen(i, j) && !L.T(i, j).solid;
      if (open(x, y - 1)) g.fillRect(X, Y, ts, 1); if (open(x, y + 1)) g.fillRect(X, Y + ts - 1, ts, 1);
      if (open(x - 1, y)) g.fillRect(X, Y, 1, ts); if (open(x + 1, y)) g.fillRect(X + ts - 1, Y, 1, ts);
    }
    const at = e => seen(Math.floor(e.x), Math.floor(e.y)) ? [ox + e.x * ts, oy + e.y * ts] : null;
    for (const pk of Game.pickups) { const q = at(pk); if (q) HD.circle(q[0], q[1], Math.max(2, ts * 0.2), 0xffe070, 0.95); }
    for (const n of Game.npcs) { if (n.dead || n.remove) continue; const q = at(n); if (q) { HD.circle(q[0], q[1], Math.max(2.5, ts * 0.28), 0x000000, 0.6); HD.circle(q[0], q[1], Math.max(2, ts * 0.22), C.cyan, 1); } }
    { const q = [ox + p.x * ts, oy + p.y * ts]; HD.circle(q[0], q[1], Math.max(8, ts * 0.8), 0xffffff, 0.12); HD.tri(q[0], q[1], Math.max(6, ts * 0.55), p.a, 0xffffff, 1); }
    g.restore();
    // legend with the same vector marks
    let lx = (B.x + 2) * cw; const ly = (B.y + B.h - 2) * ch + ch / 2, fs = HD.fs * 0.85;
    const item = (draw, label) => { draw(lx + 6 * u, ly); lx += 16 * u; HD.txt(label, lx, ly, fs, C.dim, 1, 'left', 600, 0, 0, 0, false); lx += HD.measure(label, fs, 600) + 22 * u; };
    item((x, y) => HD.tri(x, y, 6 * u, 0, 0xffffff, 1), 'You');
    item((x, y) => HD.circle(x, y, 4 * u, C.cyan, 1), 'People');
    item((x, y) => HD.rect(x - 6 * u, y - 2 * u, 12 * u, 4 * u, C.amber, 1), 'Door');
    item((x, y) => HD.rect(x - 6 * u, y - 2 * u, 12 * u, 4 * u, C.red, 1), 'Locked');
    item((x, y) => { g.strokeStyle = HD.css(C.green, 1); g.lineWidth = 1.5 * u; g.strokeRect(x - 5 * u, y - 5 * u, 10 * u, 10 * u); }, 'Exit');
    item((x, y) => HD.circle(x, y, 3.5 * u, 0xffe070, 1), 'Pickup');
    item((x, y) => HD.rect(x - 6 * u, y - 5 * u, 12 * u, 10 * u, 0x23507a, 1), 'Water');
    item((x, y) => HD.rect(x - 6 * u, y - 5 * u, 12 * u, 10 * u, 0x5a8a20, 1), 'Sludge');
  },
  dead(dt) {
    Game.deadT = (Game.deadT || 0) + dt;
    UI.fill(0, 0, R.ucols, R.urows, 0x200000, clamp(Game.deadT * 0.4, 0, 0.6));
    if (Game.deadT < 1.2) return;
    const y = Math.floor(R.urows * 0.3), k = clamp((Game.deadT - 1.2) * 2, 0, 1);
    HD.band((y - 5) * HD.ch, (y + 10) * HD.ch, 0.6 * k);
    if (BigText.fits('FLATLINED')) BigText.center(y - 4, 'FLATLINED', { reveal: k, seed: 5, glitch: 0.05, shadow: 0x200000, col: j => mulCol([0xff6060, 0xff4040, 0xe03030, 0xc02020, 0xa01818][j], 0.6 + 0.4 * Math.sin(Game.t * 3 + j)) });
    else UI.center(y, 'F L A T L I N E D', C.red);
    UI.center(y + 2, 'The Sprawl takes another one.', C.white);
    const w = 32, x = Math.floor((R.ucols - w) / 2);
    this.menu([
      { label: 'RETRY DISTRICT (checkpoint)', fn: () => { if (Game.levelSnap) Game.loadSave(Game.levelSnap); } },
      { label: 'QUIT TO TITLE', fn: () => { Game.player = null; Game.loadLevel('rustline', { preview: true }); Game.setState('title'); this.menuSel = 0; } }
    ], x, y + 5, w, { gap: 2 });
  },
  // ---------------- ending: title card -> epilogue slides -> stats & credits ----------------
  ending(dt) {
    this.endT += dt;
    const E = this._end || (this._end = this.prepEnding());
    const M = E.mood, cols = R.ucols, rows = R.urows, t = this.endT;
    UI.fill(0, 0, cols, rows, M.bg, clamp(t * 0.6, 0, 0.96));
    this.endParticles(M, t, dt);
    if (E.phase === 'slides') this.endHorizon(M, t);
    const adv = Input.hit('Enter') || Input.hit('Space') || Input.clicked[0];
    E.pt += dt;
    if (E.phase === 'title') {
      const y = Math.floor(rows * 0.28), a = clamp(E.pt / 1.2, 0, 1);
      UI.center(y - 3, M.tag.split('').join(' '), mulCol(M.b, a));
      const used = BigText.block(y, E.title, { reveal: a, seed: 17, shadow: mulCol(M.bg2, 1), col: j => mulCol(M.grad[j], 0.4 + 0.6 * a) });
      UI.center(y + used + 2, '═'.repeat(Math.min(60, Math.floor(E.pt * 50))), mulCol(M.b, a));
      UI.center(y + used + 4, 'Broadcast time 03:14', mulCol(0x8090a0, a));
      if (E.pt > 1.5) UI.center(rows - 3, '[ENTER] continue', Math.floor(t * 2) % 2 ? M.a : mulCol(M.a, 0.5));
      if ((adv && E.pt > 0.6) || E.pt > 6) { E.phase = 'slides'; E.i = 0; E.pt = 0; }
    } else if (E.phase === 'slides') {
      const sl = E.slides[E.i], col = sl.col || M.a;
      const w = Math.min(76, cols - 10), x = Math.floor((cols - w) / 2), y = Math.floor(rows * 0.3);
      // small title strip + slide counter
      UI.center(3, E.title.toUpperCase().split('').join(' '), mulCol(M.a, 0.55));
      const dots = E.slides.map((_, i) => i === E.i ? '■' : i < E.i ? '•' : '·').join(' ');
      UI.center(rows - 5, dots, mulCol(M.b, 0.8));
      const fadeIn = clamp(E.pt / 0.4, 0, 1);
      if (sl.head) { const hs = 15 * HD.u, hy = (y - 1.6) * HD.ch; HD.txt(String(sl.head).toUpperCase(), x * HD.cw, hy, hs, col, fadeIn, 'left', 800, 0, 0, 3 * HD.u); const hw2 = HD.measure(String(sl.head).toUpperCase(), hs, 800, 0, 3 * HD.u); const gl = HD.g.createLinearGradient(x * HD.cw, 0, x * HD.cw + hw2 + 120 * HD.u, 0); gl.addColorStop(0, HD.css(col, 0.8 * fadeIn)); gl.addColorStop(1, HD.css(col, 0)); HD.g.fillStyle = gl; HD.g.fillRect(x * HD.cw, hy + hs * 0.9, hw2 + 120 * HD.u, 1.2); }
      const fsz = Math.max(16, 20 * HD.u), lines = HD.wrap(String(sl.text || ''), w * HD.cw, fsz, 500), total = String(sl.text || '').length;
      E.typed = Math.min(total + lines.length, E.typed + dt * 55);
      let left = Math.floor(E.typed);
      lines.forEach((l, i) => { const s2 = l.slice(0, Math.max(0, left)); left -= l.length + 1; const yy = (y + 1.2) * HD.ch + i * fsz * 1.5; if (s2) HD.txt(s2, x * HD.cw, yy, fsz, 0xe8f4f8, 1, 'left', 500); if (s2.length < l.length && s2.length > 0) HD.rect(x * HD.cw + HD.measure(s2, fsz, 500) + 3, yy - fsz * 0.5, 2 * HD.u, fsz, col, 0.9); });
      if (E.typed < total && Math.random() < 0.3) Audio2.ui('type');
      const doneTyping = E.typed >= total;
      UI.center(rows - 3, doneTyping ? (E.i < E.slides.length - 1 ? '[ENTER] next' : '[ENTER] continue') : '[SPACE] reveal', doneTyping ? M.a : C.dim);
      if (adv) { if (!doneTyping) E.typed = 1e9; else { E.i++; E.pt = 0; E.typed = 0; Audio2.ui('move'); if (E.i >= E.slides.length) { E.phase = 'credits'; E.pt = 0; } } }
    } else {
      const p = Game.player || { name: 'RUNNER', level: 1, creds: 0, items: {} }, st = Game.stats || {};
      const shards = [1, 2, 3, 4, 5, 6].filter(i => p.items && p.items['shard' + i]).length;
      const stats = [
        ['RUNNER', p.name], ['ENDING', E.title], ['LEVEL', String(p.level)], ['KILLS', String(st.kills || 0)],
        ['TIME', `${Math.floor((st.time || 0) / 60)}m ${Math.floor((st.time || 0) % 60)}s`], ['MEMORY SHARDS', `${shards} / 6`], ['CREDS', String(p.creds)]
      ];
      const credits = ['', 'N E O N   R O T', '', 'An original ASCII shooter RPG', 'Design, code, art and music: procedural, made for this game', 'Sound effects: Kenney (kenney.nl), CC0', 'Rendering: three.js', '', 'Kessler Sprawl is fiction. The rain is real.', '', 'THANK YOU FOR PLAYING'];
      const y0 = Math.max(2, Math.floor(rows * 0.12)), a = clamp(E.pt / 0.8, 0, 1);
      UI.center(y0, 'S T R E E T   R E C O R D', mulCol(M.a, a));
      const sx = Math.floor(cols / 2) - 20;
      stats.forEach(([k, v], i) => { if (E.pt * 6 < i) return; UI.text(sx, y0 + 2 + i, k, mulCol(M.b, a)); UI.text(sx + 18, y0 + 2 + i, String(v).slice(0, 26), 0xe8f4f8); });
      // credits rise from below
      const cy = Math.floor(rows - (E.pt - 1) * 4);
      credits.forEach((l, i) => { const yy = Math.max(y0 + 11 + i, cy + i); if (yy < rows - 3 && E.pt > 1) UI.center(yy, l, i === 1 || i === credits.length - 1 ? M.a : l.startsWith('Sound') ? 0xffe0a0 : 0xa0b0b8); });
      if (E.pt > 2) UI.center(rows - 2, '[ENTER] return to title', Math.floor(t * 2) % 2 ? M.a : C.dim);
      if (adv && E.pt > 1) { if (E.pt < 4) E.pt = 4; else { this._end = null; this.endT = 0; Game.player = null; Game.loadLevel('rustline', { preview: true }); Game.setState('title'); } }
    }
  },
  prepEnding() {
    let ep = null; try { ep = Story.epilogue(); } catch (e) { console.error(e); }
    ep = ep || { title: 'THE END', lines: [] };
    const kind = ep.kind || Game.endingKind || 'nosignal';
    const MOODS = {
      cure: { tag: 'DAWN', a: 0xffc860, b: 0xff8a50, bg: 0x0c0602, bg2: 0x301808, grad: [0xfff0b0, 0xffd070, 0xffb050, 0xff9040, 0xff7040], p: 'rise', ch: ['·', '•', '°'], pc: 0xffc060 },
      purge: { tag: 'CLEAN', a: 0xd0d8e0, b: 0x788088, bg: 0x060708, bg2: 0x181c20, grad: [0xffffff, 0xd8dee4, 0xb0b8c0, 0x909aa2, 0x707880], p: 'fall', ch: ['.', '·', ','], pc: 0x8a9098 },
      bloom: { tag: 'THE CITY SINGS', a: 0x90ff90, b: 0xff70c0, bg: 0x030a05, bg2: 0x0c2a14, grad: [0xd0ffb0, 0xa0ff90, 0x70f0a0, 0xff90d0, 0xff60b0], p: 'rise', ch: ['°', '·', '*'], pc: 0x90ff90 },
      sell: { tag: 'COMPANY MAN', a: 0x90b8ff, b: 0x4a6aa8, bg: 0x02040a, bg2: 0x0a1428, grad: [0xe0f0ff, 0xb0d0ff, 0x90b8ff, 0x7090d8, 0x5070b0], p: 'blinds', ch: ['|'], pc: 0x2a4060 },
      nosignal: { tag: 'NO SIGNAL', a: 0xd8d8d8, b: 0x40e0ff, bg: 0x040404, bg2: 0x141414, grad: [0xffffff, 0xd0d0d0, 0xa0a0a0, 0x40e0ff, 0x2090b0], p: 'static', ch: ['░', '▒', '·'], pc: 0x505050 }
    };
    const mood = MOODS[kind] || MOODS.nosignal;
    let slides = Array.isArray(ep.slides) && ep.slides.length ? ep.slides : (ep.lines || []).map(l => ({ head: '', text: l }));
    if (!slides.length) slides = [{ head: '', text: 'The rain keeps falling on Kessler Sprawl.' }];
    return { title: String(ep.title || 'THE END'), kind, mood, slides, phase: 'title', pt: 0, i: 0, typed: 0 };
  },
  // the city skyline at the bottom, lit in the ending's mood
  // the city skyline at the bottom, lit in the ending's mood (HD vector)
  endHorizon(M, t) {
    const g = HD.g, W = HD.W, H = HD.H, u = HD.u, base = H - 7 * HD.ch, Hh = H * 0.2, kind = M.tag;
    if (kind === 'DAWN') { // a sun rising behind the city
      const r = H * 0.17, rise = Math.min(1, t * 0.08), sy = base - Hh * 0.2 + (1 - rise) * r * 0.6;
      const glow = g.createRadialGradient(W / 2, sy, r * 0.5, W / 2, sy, r * 3); glow.addColorStop(0, 'rgba(255,140,60,0.45)'); glow.addColorStop(1, 'rgba(255,100,40,0)');
      g.fillStyle = glow; g.fillRect(0, sy - r * 3, W, r * 6);
      const sg = g.createLinearGradient(0, sy - r, 0, sy + r); sg.addColorStop(0, '#fff0b0'); sg.addColorStop(0.6, '#ffc060'); sg.addColorStop(1, '#ff7a40');
      g.fillStyle = sg; g.beginPath(); g.arc(W / 2, sy, r, 0, TAU); g.fill();
      g.fillStyle = HD.css(M.bg, 0.35); for (let k = 0; k < 5; k++) g.fillRect(W / 2 - r, sy + r * (0.15 + k * 0.17), r * 2, r * 0.04 * (k + 1));
    } else if (kind === 'THE CITY SINGS') { // aurora ribbons
      g.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        const col = k === 1 ? 0xff70c0 : 0x70ff90;
        g.strokeStyle = HD.css(col, 0.55 - k * 0.12); g.lineWidth = (10 - k * 3) * u; g.shadowColor = HD.css(col, 0.7); g.shadowBlur = 18 * u;
        g.beginPath(); for (let i = 0; i <= 80; i++) { const xx = i / 80 * W, yy = base - Hh - (2 + k * 2) * HD.ch + Math.sin(i * 0.25 + t * (0.8 + k * 0.3) + k) * 2 * HD.ch; if (i) g.lineTo(xx, yy); else g.moveTo(xx, yy); } g.stroke();
      }
      g.shadowBlur = 0; g.lineCap = 'butt';
    }
    // tower
    const tx = W * 0.72, th = H * 0.3, tw = 9 * u;
    g.fillStyle = HD.css(mulCol(M.bg2, 0.9), 1); g.beginPath(); g.moveTo(tx - tw, base); g.lineTo(tx - tw, base - th * 0.9); g.lineTo(tx, base - th); g.lineTo(tx + tw, base - th * 0.9); g.lineTo(tx + tw, base); g.closePath(); g.fill();
    HD.circle(tx, base - th - 4 * u, 2.5 * u, kind === 'NO SIGNAL' ? 0x202020 : kind === 'COMPANY MAN' && Math.floor(t) % 2 ? 0xffffff : 0xff3030, 1);
    // blocks with mood-lit windows
    const bwid = 6 * HD.cw;
    for (let b = 0; b * bwid < W; b++) {
      const x = b * bwid, h = (2 + Math.floor(hash(b, 41) * (Hh / HD.ch))) * HD.ch;
      g.fillStyle = HD.css(mulCol(M.bg2, 0.6), 1); g.fillRect(x, base - h, bwid - 2 * u, h);
      for (let j = 1; j * HD.ch * 0.9 < h - 4 * u; j += 2) for (let i = 1; i < 5; i++) {
        if (hash(b * 7 + i, j) < 0.7) continue;
        const lit = kind === 'NO SIGNAL' ? hash(i + b, j + Math.floor(t * 0.3)) > 0.6 : kind === 'COMPANY MAN' ? (b === 12 && j === 3 && i === 2) : true;
        if (lit) { g.fillStyle = HD.css(M.a, 0.8); g.fillRect(x + i * bwid / 5.5, base - j * HD.ch * 0.9 - 4 * u, 4 * u, 3 * u); }
      }
    }
    g.fillStyle = HD.css(M.bg, 1); g.fillRect(0, base, W, H - base);
    HD.rect(0, base, W, 1.5, M.b, 0.45);
  },
  endParticles(M, t, dt) {
    const g = HD.g, W = HD.W, H = HD.H, u = HD.u, n = 70;
    if (M.p === 'blinds') { g.fillStyle = HD.css(0x14203a, 0.55); for (let y = 2 * HD.ch; y < H - 2 * HD.ch; y += 3 * HD.ch) g.fillRect(0, y, W, 1.5 * u); }
    if (M.p === 'static') { for (let i = 0; i < n * 2; i++) { g.fillStyle = HD.css(M.pc, rand(0.15, 0.6)); g.fillRect(Math.random() * W, Math.random() * H, rand(1, 3) * u, 1 * u); } return; }
    for (let i = 0; i < n; i++) {
      const sp = (1.5 + hash(i, 9) * 3) * HD.ch, x0 = hash(i, 1) * W;
      const y = M.p === 'rise' ? H - ((hash(i, 2) * H + t * sp) % H) : (hash(i, 2) * H + t * sp * (M.p === 'blinds' ? 8 : 1)) % H;
      const x = x0 + Math.sin(t * 0.7 + i) * (M.p === 'blinds' ? 0 : 2 * HD.cw);
      HD.circle(x, y, (1 + hash(i, 4) * 1.8) * u, M.pc, 0.3 + hash(i, 3) * 0.5);
    }
  }

};

// ===================================================================
// Shops
// ===================================================================
const SHOPS = {
  guns: { name: 'GRINDER\'S ARMS', voice: 'grinder', stock: [
    { w: 'pistol', q: 2 }, { w: 'revolver', q: 1 }, { w: 'smg', q: 1 }, { w: 'shotgun', q: 1 }, { w: 'autoshotgun', q: 1 }, { w: 'nail', q: 1 }, { w: 'launcher', q: 1 }, { w: 'katana', q: 1 }, { w: 'baton', q: 2 }, { w: 'plasma', q: 0 },
    { w: 'spitgland', q: 1 }, { w: 'gutburst', q: 1 }, { w: 'hivelash', q: 1 }, { w: 'sporemortar', q: 1 }, { w: 'chitinclaw', q: 1 },
    { ammo: 'bullets', n: 40, p: 24 }, { ammo: 'shells', n: 12, p: 30 }, { ammo: 'cells', n: 50, p: 40 }, { ammo: 'grenades', n: 4, p: 60 }, { ammo: 'gel', n: 30, p: 35 }, { ammo: 'acid', n: 40, p: 30 }, { ammo: 'goo', n: 10, p: 35 }, { ammo: 'spores', n: 4, p: 55 }] },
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
  faction() { const map = (typeof SHOP_FACTION !== 'undefined' && SHOP_FACTION) || { guns: 'rotters', armor: 'lantern', bar: 'lantern' }; return map[this.kind] || 'lantern'; },
  repMul() { if (typeof repPriceMul !== 'function') return 1; const m = repPriceMul(this.faction()); return typeof m === 'number' && !isNaN(m) ? m : 1; },
  price(e) {
    const rm = this.repMul(), m = P.priceMul() * (isFinite(rm) ? rm : 1);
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
    if (!isFinite(this.repMul())) { Audio2.ui('error'); Game.msg('They won\'t sell to you.', C.red); return; }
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
    UI.fill(0, 0, R.ucols, R.urows, 0, 0.55);
    const w = Math.min(R.ucols - 4, 110), h = Math.min(R.urows - 3, 38), x = Math.max(2, Math.floor((R.ucols - w) / 2)), y = Math.max(1, Math.floor((R.urows - h) / 2));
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
      if (sel.w) { const W = WEAPONS[sel.w]; line(this.label(sel), QUALITY[sel.q].col); yy++;
        const wi = typeof Art !== 'undefined' && Art.icon(sel.w);   // generated weapon art, pixel-crisp
        if (wi) { const iw = Math.min((dw - 4) * HD.cw, 200 * HD.u), ih = iw * wi.naturalHeight / wi.naturalWidth, g = HD.g; g.save(); g.imageSmoothingEnabled = false; g.drawImage(wi, (dx + 2) * HD.cw, yy * HD.ch, iw, ih); g.restore(); yy += Math.ceil(ih / HD.ch) + 1; } line(W.desc, C.dim); yy++; line(`Damage ${Math.round(W.dmg * QUALITY[sel.q].mul)}${W.pellets ? ' x' + W.pellets : ''} ${W.dtype} · ${W.rate}/s`); if (!W.melee) line(`Ammo: ${AMMO[W.ammo].name}`); if (Object.keys(W.req).length) line('Requires ' + P.reqText(W.req), P.meetsReq(W.req) ? C.green : C.red); }
      else if (sel.a) { const A = ARMOR[sel.a]; line(A.name, C.cyan); yy++; line(A.desc, C.dim); yy++; line(`Resist P${Math.round(A.res.phys * 100)}% E${Math.round(A.res.energy * 100)}% T${Math.round(A.res.toxic * 100)}%`); if (A.speed && A.speed !== 1) line('Speed x' + A.speed, C.amber); if (Object.keys(A.req).length) line('Requires ' + P.reqText(A.req), P.meetsReq(A.req) ? C.green : C.red); }
      else if (sel.i) { line(ITEMS[sel.i].name, C.cyan); yy++; line(ITEMS[sel.i].desc, C.dim); }
      else if (sel.ammo) { line(this.label(sel), AMMO[sel.ammo].color); yy++; line(`You carry ${p.ammo[sel.ammo]} / ${P.ammoMax(sel.ammo)}`); }
      else if (sel.d) { line(sel.d, C.cyan); yy++; line(sel.desc, C.dim); }
      yy++; line(`Price: ${this.price(sel)}c   [ENTER] buy`, C.amber);
      if (act) this.buy(sel);
    } else if (sel) { line(sel.label, C.cyan); yy++; line(`Sells for ${sel.price}c   [ENTER] sell`, C.amber); if (act) { this.sell(sel); } }
    { const rm = this.repMul(), F = typeof FACTIONS !== 'undefined' ? FACTIONS[this.faction()] : null; const fn = F ? (F.short || F.name) : this.faction().toUpperCase();
      UI.text(x + 2, y + h - 2, `Nerve x${P.priceMul().toFixed(2)}  ·  ${fn} standing ` + (isFinite(rm) ? `x${rm.toFixed(2)}` : 'REFUSED'), isFinite(rm) ? C.dim : C.red);
      if (!isFinite(rm)) UI.center(y + 1, ' THEY WILL NOT SELL TO YOU ', 0x05070c, C.red, 1, x + w / 2); }
    if (Input.hit('Escape') || UI.button(x + w - 10, y + h - 2, 8, ' LEAVE')) { Game.setState('play'); Audio2.ui('close'); }
  }
};
