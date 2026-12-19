// ===================================================================
// Story: quests, flags, reputation, beats, dialogue trees, terminals
// (w1) Content follows the NEON ROT story/lore design doc.
// Extended in 61_lore.js (shards, calls, terminals, gossip),
// 62_quests.js (new quests + characters), 63_endings.js (Core, epilogue).
// ===================================================================
const QUESTS = {
  meds: { title: 'Medicine Run', fin: ['okoro', 'vance'], stages: {
    start: 'Mama Okoro needs the medical crate the Rotters dragged into the flooded depot, east along the street.',
    key: 'The depot storage room is locked. Find the Depot Keycard, probably in the depot office.',
    got: 'You have the sealed crate. It ticks: a tracker. Bring it to Okoro, or sell it to Sgt. Vance at the Ward gate.',
    okoro: 'Okoro has her medicine. The clinic will keep the street alive a little longer.',
    vance: 'You gave the crate to the Ward. Okoro will not forget.' } },
  gate: { title: 'Through the Wall', fin: ['open'], stages: {
    start: 'The Ward checkpoint north-east of the street is the only way to the Neon Market. Sgt. Vance controls it. Pay, talk, hack the junction box at the west end, or shoot.',
    open: 'The gate is open. The Neon Market lies beyond.' } },
  lem: { title: 'Hold Me Till Morning', fin: ['stayed', 'left'], stages: {
    start: 'Twitchy Lem has started to turn, and Okoro was called away. He is in the clinic back room. Do not let him turn alone.',
    vigil: 'Stay close to Lem until his fever breaks. Something is clawing at the clinic shutters.',
    stayed: 'You held Lem through the night. He woke up glowing, and he woke up Lem.',
    left: 'Lem turned alone. You put down a shambler wearing his jacket.' } },
  hush: { title: 'The Quiet One', fin: ['done'], stages: {
    start: 'A Rotter gang has cornered a Bloomborn in the alley north of the street.',
    saved: 'You drove off the Rotters. The Bloomborn, Hush, wants to speak with you.',
    done: 'Hush gave you a Song-Stone. "Sing it to the Dreamer," she said.' } },
  bip: { title: 'Lost Bip', fin: ['done'], stages: {
    start: 'Pixel lost his toy drone Bip somewhere in the flooded depot.',
    got: 'You found Bip in the depot storage. Return him to Pixel.',
    done: 'Bip is home. Pixel is beaming.' } },
  fenn: { title: 'The Polite Man', fin: ['spared', 'killed', 'lost'], stages: {
    start: 'A Helix retrieval agent called Calloway Fenn is hunting you. He apologises before he hits.',
    market: 'Fenn found you again in the Market. Somebody is selling your location.',
    raid: 'Fenn is raiding Marrow\'s safe room. Break his squad before they reach her.',
    spared: 'You spared Fenn. He gave you Kade\'s executive code. It opens the Core door like a Black Card.',
    killed: 'Calloway Fenn, Courier 009, is dead. Retirement date: never.',
    lost: 'Your tracker is dead. Fenn has nothing left to follow.' } },
  communion: { title: 'Communion', fin: ['stopped', 'helped', 'swapped'], stages: {
    start: 'Brother Lumen wants his "Communion" vial slipped into the Evergreen shipment at the freight lift on the east side of the plaza. Help him, stop him, or look inside the cargo.',
    stopped: 'You destroyed Lumen\'s culture. The Ward is grateful. The Second Birth is not.',
    helped: 'Lumen\'s Communion rides the freight lift up to the Terrace.',
    swapped: 'You opened the Evergreen crate. Batch 3301 is farmed Bloom. You kept an ampoule.' } },
  ledger: { title: 'The Ledger Question', fin: ['broadcast', 'aubade', 'blackmail', 'kade'], stages: {
    start: 'Saint Rot\'s Ledger proves Helix pays the Rotters to steal its own medicine. Broadcast it from Old Wen\'s cellar, blackmail the Saint, give it to the board above the Wall, or keep it for Kade.',
    broadcast: 'The Ledger went out over the Lantern\'s pirate radio. The Rotters split. The Market burns a little.',
    aubade: 'Councillor Aubade has the Ledger. The board will strip Kade\'s Warden clearance.',
    blackmail: 'Saint Rot will send his crowns to the Tower lobby, or the Ledger goes public.',
    kade: 'You threw the Ledger in Kade\'s face.' } },
  drain: { title: 'Into the Drain', fin: ['done'], stages: {
    start: 'Find the fixer Tally Sixx in the Neon Market. Rook says Tally knows how to reach Helix.',
    saint: 'Dr. Ilse Marrow, a Helix defector, hides in the Drain. Saint Rot holds the hatch key, in the Rotter hideout east of the plaza.',
    key: 'You have a way through the Drain hatch, south-east of the plaza.',
    done: 'You went down into the Drain.' } },
  marrow: { title: 'The Defector', fin: ['done'], stages: {
    start: 'Find Dr. Marrow in the Drain. Her safe room is north of the main tunnel.',
    met: 'Marrow gave you the Data Spike. With a sample of the Mother\'s tissue, the Core can broadcast a cure instead of a kill signal.',
    done: 'You hold the Mother sample. The cure is possible.' } },
  juno: { title: 'Volunteer 01', fin: ['done'], stages: {
    start: 'A girl in a photo behind Okoro\'s drug cabinet. A name on a Lazarus roster. Find out who the Mother was.',
    known: 'The Mother is Juno Okoro, Mama Okoro\'s daughter. The Lantern radio in the Bloomborn camp can reach the clinic.',
    called: 'Okoro is coming down. She will meet you at the Mother\'s chamber.',
    done: 'A mother sang to her daughter. Thirty-one years late, but she sang.' } },
  mother: { title: 'The Dreamer Below', fin: ['calm', 'killed'], stages: {
    start: 'The Bloom Mother sleeps in the great chamber to the east. Her tissue seals the lift to Helix Tower.',
    calm: 'You sang the Mother back to sleep. The lift is free.',
    killed: 'The Mother is dead. The lift tissue is withering.' } },
  bridge: { title: 'The Bridge', fin: ['forgiven', 'rejected', 'killed', 'confessed'], stages: {
    start: 'Somebody fired the shot that put you in the canal. Your route log remembers. Rook avoids your eyes.',
    known: 'Rook shot you. He waits at the lift in Helix Tower.',
    forgiven: 'You forgave Rook. He holds the lift.',
    rejected: 'You did not forgive Rook. He holds the lift anyway, and says nothing more.',
    killed: 'Rook is dead. There is no lift now. Every way out is a climb.',
    confessed: 'Rook told you himself. What you do with it is yours.' } },
  terrace: { title: 'The Lid', fin: ['done'], stages: {
    start: 'The Wall lift in the Tower lobby rides up the outside of the Wall to the Terrace. Councillor Aubade is hosting a garden supper.',
    done: 'You have seen the world above the Wall. Nobody up there looks down.' } },
  tower: { title: 'The Spire', fin: ['done'], stages: {
    start: 'Climb Helix Tower. The Core sits beyond the executive door; you need a Helix Black Card from the research labs to the west, or a director\'s code.',
    card: 'You can open the executive door to the north. The Core is beyond it.',
    kade: 'Director Kade waits at the Core.',
    done: 'The Core is yours. Choose what the city becomes.' } }
};

// Safe wrappers around other workers' systems (all optional).
const SX = {
  call(c) {
    if (Game.flags.kade_line_dead && c.voice === 'kade') { Game.msg('Your chip clicks. The line is dead. Kade talks to nobody.', 0x40e0ff); return; }
    this.sting('call');
    if (typeof Comms !== 'undefined' && Comms && Comms.call) { try { Comms.call(c); return; } catch (e) { console.error(e); } }
    const lines = c.lines.slice(); let t = 0;
    for (const l of lines) { Story.later(() => Game.msg((c.name || 'CHIP') + ': ' + l, 0x40e0ff), t); t = 0.1; }
    if (c.onEnd) Story.later(c.onEnd, 0.2);
  },
  // flashback / cutscene. Falls back to a greyscale dialog chain if Overlay is missing.
  cine(lines, opts = {}) {
    if (typeof Overlay !== 'undefined' && Overlay && Overlay.cinematic) { try { Overlay.cinematic(lines, opts); return; } catch (e) { console.error(e); } }
    if (opts.desat) FX.desat = 1;
    const nodes = {};
    lines.forEach((l, i) => { nodes['n' + i] = { text: l, opts: i < lines.length - 1 ? [{ t: '...', go: 'n' + (i + 1) }] : [{ t: '[Wake]', go: null }] }; });
    Dialog.open({ name: opts.title || 'MEMORY', voice: 'terminal', start: 'n0', nodes, onClose: () => { FX.desat = 0; if (opts.onEnd) opts.onEnd(); } });
  },
  title(a, b) {
    if (typeof Overlay !== 'undefined' && Overlay && Overlay.title) { try { Overlay.title(a, b); return; } catch (e) { console.error(e); } }
    Game.msg(a + (b ? ' / ' + b : ''), 0xffd040);
  },
  sting(k) { if (typeof Audio2 !== 'undefined' && Audio2.sting) try { Audio2.sting(k); } catch (e) { } },
  lullaby() { if (typeof Audio2 !== 'undefined' && Audio2.lullaby) try { Audio2.lullaby(); } catch (e) { } },
  ally(type, x, y, o) {
    const e = Game.spawnEnemy(type, x, y, Object.assign({ ally: true, friendly: true }, o));
    if (e) { e.ally = true; e.friendly = true; if (o && o.name) e.name = o.name; }
    return e;
  }
};

const Story = {
  q: [],
  // run fn once play resumes (after dialogs / cards / cinematics), optionally after a delay in seconds of play
  later(fn, delay = 0) { this.q.push({ fn, t: delay }); },
  objective(text) { Game.msg('> ' + text, 0x80e0ff); },
  quest(id, stage) {
    const Q = QUESTS[id]; if (!Q) return;
    const q = Game.quests[id] || (Game.quests[id] = { stage: null, done: false, order: Object.keys(Game.quests).length });
    if (q.stage === stage) return;
    q.stage = stage;
    const fin = (Q.fin || []).includes(stage);
    q.done = fin;
    Game.msg((fin ? 'QUEST COMPLETE: ' : 'QUEST UPDATED: ') + Q.title, fin ? 0x60ff90 : 0xffd040);
    Audio2.play('quest'); Bus.emit('quest', id, stage); if (!fin) SX.sting('quest');
    if (fin) Game.gainXp(80);
    if (id === 'meds' && stage === 'start' && !Game.flags.act1) { Game.flags.act1 = true; this.later(() => SX.title('ACT I', 'Rustline: Nobody Turns Alone'), 0.5); }
  },
  stage(id) { return Game.quests[id] && Game.quests[id].stage; },
  flag(f, v = true) { Game.flags[f] = v; },
  rep(f, n) {
    if (!Game.rep) Game.rep = {};
    const before = repTier(f);
    Game.rep[f] = clamp((Game.rep[f] || 0) + n, -100, 100);
    const after = repTierObj(f);
    if (n) Game.msg(`${FACTIONS[f].short} ${n > 0 ? '+' : ''}${n}`, n > 0 ? FACTIONS[f].col : 0xff6060);
    if (after.id !== before) { Game.msg(`${FACTIONS[f].name}: you are now ${after.name.toUpperCase()}.`, after.col); Bus.emit('rep', f, Game.rep[f], after.id); }
  },
  bg(id) { const b = Game.player && Game.player.bg; return b === id || ({ ex_ward: 'cop', netrunner: 'runner', pit_fighter: 'fighter' })[id] === b; },
  name() { return (Game.player && Game.player.name) || 'child'; },
  ensureRep() { if (!Game.rep) Game.rep = {}; for (const k in FACTIONS) if (typeof Game.rep[k] !== 'number') Game.rep[k] = 0; },
  onEnterLevel(id) {
    this.q.length = 0;
    this.ensureRep();
    const f = Game.flags;
    // conditional NPCs: remove those whose story condition fails
    Game.npcs = Game.npcs.filter(n => { const c = NPC_COND[n.npc]; if (c && !c()) { n.destroy(); return false; } return true; });
    // dead enemies stay dead on re-entry (Tower <-> Terrace trips)
    const dead = (f.deadAt || {})[id];
    if (dead) Game.enemies = Game.enemies.filter(e => { if (!e.boss && dead.includes(Math.round(e.home.x * 2) + ',' + Math.round(e.home.y * 2))) { e.destroy(); return false; } return true; });
    this.applyRep(id);
    if (id === 'rustline') {
      if (!f.act_prologue) { f.act_prologue = true; this.later(() => this.shard(1), 0.4); this.later(() => SX.title('PROLOGUE', 'The Canal'), 0.1); this.later(() => this.objective('Talk to Mama Okoro. [E] to interact.'), 1.5); }
      else if (!Game.quests.meds) this.later(() => this.objective('Talk to Mama Okoro. [E] to interact.'), 1);
    }
    if (id === 'market') {
      this.quest('gate', 'open'); if (!Game.quests.drain) this.quest('drain', 'start');
      if (!f.act2) { f.act2 = true; this.later(() => SX.title('ACT II', 'Glasswater: Everybody Is Paid By Somebody'), 0.3); this.later(() => this.objective('Find Tally Sixx in the fixer booth, north-east.'), 3); }
    }
    if (id === 'drain') {
      if (Game.quests.drain && !Game.quests.drain.done) this.quest('drain', 'done');
      if (!Game.quests.marrow) this.quest('marrow', 'start');
      if (!f.act3) { f.act3 = true; this.later(() => SX.title('ACT III', 'The Undercroft: The Monster Was A Girl'), 0.3); this.later(() => this.kadeCall('fact'), 14); }
    }
    if (id === 'tower') {
      if (!Game.quests.tower) this.quest('tower', 'start');
      if (f.card_helix && this.stage('tower') === 'start') this.quest('tower', 'card');
      if (!f.act4) { f.act4 = true; this.later(() => SX.title('ACT IV', 'The Spire: The Bill Comes Due'), 0.3); this.later(() => this.lobbyStand(), 1.5); this.later(() => this.kadeCall('bargain'), 10); if (!Game.quests.terrace) this.later(() => this.quest('terrace', 'start'), 6); }
    }
    if (id === 'terrace') {
      if (!f.terrace_seen) { f.terrace_seen = true; this.later(() => this.wallLift(), 0.2); }
    }
    if (this.onEnterExtra) this.onEnterExtra(id);
  },
  // Hunted factions turn hostile on sight in their districts; Wary/Trusted flavour.
  applyRep(id) {
    const f = Game.flags;
    if (repTier('ward') === 'hunted' && id !== 'terrace') { f.ward_hostile = true; }
    if (repTier('rotters') === 'hunted' && id === 'market') { f.rotter_peace = false; if (!f.rot_hunt_msg) { f.rot_hunt_msg = true; this.later(() => Game.msg('Rotter crowns are watching you from every stall. You are HUNTED here.', 0xff4fb0), 2); } }
    if (repTier('bloom') === 'hunted' && id === 'drain') {
      for (const n of Game.npcs.slice()) if (n.npc === 'bloomkin') Game.npcToEnemy('bloomkin', 'spitter', { name: 'Angry Bloomborn' });
    }
    if (repTier('ward') === 'hunted' && id === 'market' && !f.ward_squad_market) {
      f.ward_squad_market = true;
      this.later(() => { for (let i = 0; i < 3; i++) { const e = Game.spawnEnemy('drone', 22.5 + i, 26.5); e.alert(); } Game.msg('Ward drones sweep the plaza. Searchlights find you fast.', 0xffd040); }, 4);
    }
    if (repTier('lantern') === 'hunted' && id === 'rustline' && !f.lantern_squad) {
      f.lantern_squad = true;
      this.later(() => { for (let i = 0; i < 2; i++) { const e = Game.spawnEnemy('punk', 20.5 + i * 2, 13.5, { name: 'Lantern Runner', spr: LANTERN_SPR, sprKey: 'lantern_runner' }); e.alert(); } Game.msg('"Lantern\'s out for you." Two runners in rain capes cut off the street.', 0xffb040); }, 3);
    }
  },
  onKill(e) {
    const f = Game.flags, lid = Game.level.def.id;
    if (e.home && !e.boss) { const d = f.deadAt || (f.deadAt = {}); (d[lid] || (d[lid] = [])).push(Math.round(e.home.x * 2) + ',' + Math.round(e.home.y * 2)); }
    if (lid === 'rustline' && e.type !== 'shambler' && e.alley) {
      const alley = Game.enemies.filter(x => x.alley);
      if (alley.length && alley.every(x => x.dead) && !f.hush_saved) { this.flag('hush_saved'); this.quest('hush', 'saved'); this.rep('bloom', 20); this.rep('rotters', -15); this.objective('Hush is safe. Talk to her in the alley.'); }
    }
    if (e.tag === 'rotter' && !e.npcKill && !f.rot_kill_rep) { f.rot_kill_rep = true; this.rep('rotters', -10); }
    if (e.npcKill === 'vance') { this.flag('vance_dead'); this.flag('vance_state', 'dead'); this.flag('gate_open'); if (!f.wall_method) this.flag('wall_method', 'kill'); this.rep('ward', -40); Game.msg('Vance\'s override chip opens the gate.', 0xffd040); this.quest('gate', 'open'); Game.openLockedDoorsByFlag('gate_open'); this.later(() => this.fennChase(true), 4); }
    if (e.npcKill === 'saint') { this.flag('saint_dead'); this.flag('saint_rot_state', 'killed'); this.rep('rotters', -40); Game.spawnPickup(e.x, e.y, { item: 'key_drain' }); if (!Game.hasItem('ledger')) Game.spawnPickup(e.x + 0.4, e.y, { item: 'ledger' }); }
    if (e.type === 'mother') {
      this.flag('mother_killed'); this.flag('mother_done'); this.flag('mother_state', 'killed'); this.quest('mother', 'killed'); this.rep('bloom', -60);
      Game.spawnPickup(e.x, e.y, { item: 'sample' }); Game.openLockedDoorsByFlag('mother_done'); Music.play(Game.level.def.music);
      const s = Game.npcs.find(n => n.npc === 'elder'); if (s) { s.destroy(); Game.npcs = Game.npcs.filter(n => n !== s); }
      this.flag('elder_gone'); this.flag('sough_dead');
      this.later(() => Game.msg('Somewhere in the camp, Elder Sough stops breathing mid-sentence.', 0xb090d0), 2);
    }
    if (e.type === 'warden') { this.flag('kade_dead'); this.quest('tower', 'done'); Music.play(Game.level.def.music); Game.msg('Director Kade is finished. The Core terminal is open.', 0x60ff90); this.later(() => this.shard(6), 1.2); }
    if (e.isFenn) this.fennDown(e, true);
    if (e.isLemShambler) { this.flag('lem_put_down'); }
    if (e.npcKill === 'rook') { this.flag('rook_state', 'killed'); this.quest('bridge', 'killed'); this.rep('lantern', -50); }
    if (e.faction === 'mutant' && lid === 'drain' && e.type === 'shambler' && Game.npcs.some(n => (n.npc === 'bloomkin' || n.npc === 'elder') && dist2(n.x, n.y, e.x, e.y) < 6) && !f.shambler_rep) { f.shambler_rep = true; this.rep('bloom', -5); }
    if (this.onKillExtra) this.onKillExtra(e);
  },
  onPickup(item) {
    if (item === 'crate_meds') { this.quest('meds', 'got'); this.later(() => this.kadeCall('offer'), 2.5); }
    if (item === 'bip') this.quest('bip', 'got');
    if (item === 'key_drain') { this.flag('hatch_open'); this.quest('drain', 'key'); Game.openLockedDoorsByFlag('hatch_open'); }
    if (item === 'sample') this.quest('marrow', 'done');
    if (item === 'card_helix') { this.flag('card_helix'); if (this.stage('tower') !== 'kade' && this.stage('tower') !== 'done') this.quest('tower', 'card'); }
    if (item === 'key_depot' && Game.quests.meds && Game.quests.meds.stage === 'start') this.quest('meds', 'key');
    if (item === 'ledger' && !Game.quests.ledger) this.quest('ledger', 'start');
    const m = /^shard(\d)$/.exec(item); if (m) this.later(() => this.shard(+m[1]), 0.15);
    if (item === 'badge') this.later(() => Game.msg('"Ward issue. Someone patient has scratched the number off."', 0xc0c0c0), 0.3);
  },
  terminal(id) {
    const T = TERMINALS[id];
    if (T) { Audio2.play('terminal'); return Dialog.open(typeof T === 'function' ? T() : T); }
    if (id === 'core') return Dialog.open(DIALOGS.core());
  },
  ending(kind) {
    Game.endingKind = kind; this.flag('ending', kind); Bus.emit('ending', kind);
    Game.setState('ending');
    Music.play('ending');
    Store.del('save');
  },
  update(dt) {
    if (this.q.length) {
      const it = this.q[0]; it.t -= dt;
      if (it.t <= 0) { this.q.shift(); try { it.fn(); } catch (e) { console.error(e); window.lastError = String(e && e.stack || e); } }
    }
    if (this.tick) this.tick(dt);
  }
};
Bus.on('update', dt => Story.update(dt));

// NPCs that only exist when their story condition holds (checked on level entry)
const NPC_COND = {
  hush: () => !Game.flags.hush_left_rustline,
  beggar: () => !Game.flags.lem_held,
  lem2: () => Game.flags.lem_held === 'stayed',
  saint: () => !Game.flags.saint_dead,
  drunk: () => !Game.flags.patron_gone,
  preacher: () => !Game.flags.lumen_gone
};
const LANTERN_SPR = { kind: 'humanoid', skin: '#a07050', cloth: '#5a4a30', cloth2: '#2a2a2a', bulk: 0.95, hood: '#3a4a3a', coat: '#3a4a3a', scarf: '#ffb040', gun: 'pistol', eyes: '#ffffff', headShape: 'box' };
// ------------------------------------------------------------------
// Dialogue system with typed text and grunt-voice playback
// ------------------------------------------------------------------
const Dialog = {
  cur: null, node: null, shown: 0, t: 0, sel: 0, speaker: null,
  open(tree, speakerEnt = null) {
    this.cur = tree; this.speaker = speakerEnt; this.sel = 0;
    this.portrait = speakerEnt && speakerEnt.spr ? Portrait.forEnt(speakerEnt) : null;
    this.go(typeof tree.start === 'function' ? tree.start() : tree.start);
    Game.setState('dialogue');
    Audio2.ui('open');
    Bus.emit('dialog', tree.name || '');
  },
  go(id) {
    if (id === null || id === undefined) return this.close();
    const n = this.cur.nodes[id];
    if (!n) return this.close();
    if (n.enter) n.enter();
    this.nodeId = id; this.node = n;
    this.fullText = String((typeof n.text === 'function' ? n.text() : n.text) ?? '');
    // one or two sentences per text box: long lines are paged, SPACE turns the page, choices show on the last one
    this.pages = Dialog.paginate(this.fullText); this.page = 0;
    // emotion tag for this line (65_voice_lines.js, or n.emo); 'emo@voice' hands the line to another speaker
    const tag = (typeof Voice !== 'undefined') ? Voice.parseTag(n.emo || Voice.tagFor(this.cur.key, id)) : {};
    this.tag = tag;
    this.prof = (tag.voice && VOICES[tag.voice]) || (this.speaker && this.speaker.voiceProf) || VOICES[this.cur.voice] || VOICES.citizen1;
    this.speed = this.prof.speed || 15;
    this.emo = tag.emo || null;
    this.showPage();
  },
  showPage() {
    const n = this.node, tag = this.tag, prof = this.prof;
    this.text = this.pages[this.page] || '';
    this.shown = 0; this.t = 0; this.sel = 0;
    // the voice plan also times the typewriter, so each character appears as it is spoken (signature sound on the first page only)
    this.plan = prof.npc_id ? Voice.plan(this.text, prof.npc_id, tag.emo, { sig: this.page === 0 && tag.sig, emphasis: n.emph }) : null;
    if (this.page > 0) Audio2.stopVoice();
    Audio2.speak(this.text, prof, null, tag.emo, this.plan);
  },
  lastPage() { return !this.pages || this.page >= this.pages.length - 1; },
  // split text into pages of at most two sentences (one if two would run long)
  paginate(text, maxS = 2, maxC = 190) {
    const parts = [];
    const re = /[^.!?]*?(?:[.!?]+|\u2026)["'\u201d\u2019)\]]*(?=\s+["'\u201c\u2018(\[]?[A-Z0-9]|\s*$)|[^.!?]+$/g;
    let m, last = 0;
    while ((m = re.exec(text)) && m[0].length) { parts.push(m[0].trim()); last = re.lastIndex; }
    if (last < text.length && text.slice(last).trim()) parts.push(text.slice(last).trim());
    // glue splits after common abbreviations back on
    const sent = [];
    for (const p of parts) { if (!p) continue; if (sent.length && /\b(Dr|Mr|Mrs|Ms|St|No|vs|Mt)\.$/.test(sent[sent.length - 1])) sent[sent.length - 1] += ' ' + p; else sent.push(p); }
    if (sent.length <= 1) return [text];
    const pages = []; let cur = [];
    for (const s of sent) {
      if (cur.length && (cur.length >= maxS || (cur.join(' ') + ' ' + s).length > maxC)) { pages.push(cur.join(' ')); cur = []; }
      cur.push(s);
    }
    if (cur.length) pages.push(cur.join(' '));
    return pages;
  },
  close() {
    Audio2.stopVoice();
    const after = this.cur && this.cur.onClose;
    this.cur = null; this.node = null;
    if (Game.state === 'dialogue') Game.setState('play');
    Audio2.ui('close');
    if (after) after();
  },
  options() {
    if (!this.node) return [];
    return (this.node.opts || []).filter(o => !o.show || o.show());
  },
  choose(o) {
    if (o.check && !P.check(o.check[0], o.check[1])) { Audio2.ui('error'); return; }
    if (o.cost && Game.player.creds < o.cost) { Audio2.ui('error'); Game.msg('Not enough creds.', 0xff6060); return; }
    if (o.cost) { Game.player.creds -= o.cost; Audio2.play('buy'); }
    if (o.check) Game.gainXp(25);
    Audio2.ui('click');
    const next = o.go;
    if (o.act) o.act();
    if (this.cur) this.go(typeof next === 'function' ? next() : next);
  },
  update(dt) {
    if (!this.node) return;
    this.t += dt;
    if (this.plan) { const T = this.plan.charT; let k = 0; while (k < T.length && T[k] <= this.t) k++; this.shown = k; }
    else this.shown = Math.min(this.text.length, Math.floor(this.t * this.speed * 1.05));
    const last = this.lastPage();
    const opts = last ? this.options() : [];
    const full = this.shown >= this.text.length;
    if (Input.hit('Space') || Input.hit('Enter') || Input.hit('KeyE') || (!last && full && Input.clicked[0])) {
      if (!full) { this.t = 999; } else if (!last) { this.page++; this.showPage(); Audio2.ui('move'); return; } else if (opts.length) this.choose(opts[this.sel]);
      else this.close();
    }
    if (Input.hit('Escape')) { this.close(); return; }
    if (full && opts.length) {
      if (Input.hit('ArrowDown') || Input.hit('KeyS')) { this.sel = (this.sel + 1) % opts.length; Audio2.ui('move'); }
      if (Input.hit('ArrowUp') || Input.hit('KeyW')) { this.sel = (this.sel - 1 + opts.length) % opts.length; Audio2.ui('move'); }
      for (let i = 0; i < Math.min(9, opts.length); i++) if (Input.hit('Digit' + (i + 1))) { this.choose(opts[i]); return; }
    }
  },
  draw() {
    if (!this.node) return;
    const C = R.ucols, Rw = R.urows, cw = HD.cw, chh = HD.ch, u = HD.u;
    const w = Math.min(C - 4, 112), x = Math.floor((C - w) / 2);
    const lastPg = this.lastPage();
    const opts = lastPg ? this.options() : [];
    const sp = this.speaker, fk = sp && (sp.npc ? (NPC_FACTION[sp.npc] || (sp.D && sp.D.walk ? 'civ' : null)) : sp.faction);
    const fcol = FACTION_COL[fk] || 0x40e0ff, flab = FACTION_LABEL[fk] || '';
    const pc = this.portrait ? 21 : 0;
    const tx = x + 3 + pc, twc = w - (tx - x) - 3;
    const fs = HD.fs * 1.08;
    const lines = HD.wrap(this.text, twc * cw, fs, 500);   // wrap the whole line once: no reflow while typing
    const h = Math.min(Rw - 2, Math.max(lines.length + this.options().length + 7, this.portrait ? 19 : 10));
    const y = Rw - h - 1;
    UI.box(x, y, w, h, 0x40e0ff, 0x04070b, 0.9, null);
    if (this.portrait) Portrait.card(this.portrait, (x + 2) * cw, (y + 1.6) * chh, (pc - 1) * cw, (h - 3.2) * chh, { col: fcol, name: this.cur.name, sub: flab, tag: 'ID ' + String((sp && sp.id || 0) * 7919 % 99991).padStart(5, '0') });
    // speaker header
    const ny = (y + 1.6) * chh;
    HD.txt(String(this.cur.name || '').toUpperCase(), tx * cw, ny, fs * 1.25, 0xffffff, 1, 'left', 700, 0, 0, 0.8 * u, false);
    if (flab) { const nw = HD.measure(String(this.cur.name || '').toUpperCase(), fs * 1.25, 700, 0, 0.8 * u); HD.txt(flab, tx * cw + nw + 14 * u, ny + 1, fs * 0.72, fcol, 0.95, 'left', 700, 0, 0, 1.8 * u, false); }
    HD.rect(tx * cw, (y + 2.5) * chh, twc * cw, 1, 0x40e0ff, 0.22);
    let left = this.shown;
    lines.forEach((l, i) => {
      const s2 = l.slice(0, Math.max(0, left)); left -= l.length + 1;
      if (s2) HD.txt(s2, tx * cw, (y + 3.6 + i) * chh, fs, 0xe8f4f8, 1, 'left', 500, 0, 0, 0, false);
    });
    if (this.shown >= this.text.length) {
      // choices sit right under the text (one blank row), not pinned to the bottom with a gap in between
      let oy = Math.min(y + h - opts.length - 2, Math.ceil(y + 3.6 + lines.length + 0.6));
      if (!opts.length) { const kw = HD.key(tx * cw, (y + h - 1.5) * chh, 'SPACE', 0x60a0b0, HD.fs * 0.8); HD.txt(lastPg ? 'continue' : 'more', tx * cw + kw + 8 * u, (y + h - 1.5) * chh, HD.fs * 0.95, 0x60a0b0, 1, 'left', 600, 0, 0, 0, false); }
      if (this.pages && this.pages.length > 1) HD.txt((this.page + 1) + ' / ' + this.pages.length, (x + w - 3) * cw, (y + h - 1.5) * chh, HD.fs * 0.85, 0x60a0b0, 0.9, 'right', 600, 0, 0, 0, false);
      opts.forEach((o, i) => {
        const ok = (!o.check || P.check(o.check[0], o.check[1])) && (!o.cost || Game.player.creds >= o.cost);
        let lab = `${i + 1}.  `;
        if (o.check) lab += `[${o.check[0]} ${o.check[1]}] `;
        if (o.cost) lab += `[${o.cost}c] `;
        if (o.tag) lab += `[${o.tag}] `;
        lab += o.t;
        const ow = w - (tx - x) - 3;
        if (UI.inRect(tx, oy + i, ow, 1)) this.sel = i;
        const sel = this.sel === i;
        if (UI.button(tx, oy + i, ow, lab, { selected: sel, disabled: !ok, fg: o.check ? 0xffd070 : o.tag ? 0xb0a0ff : 0xd8f6ff })) this.choose(o);
      });
    }
  }
};


// helper builders
const D = {
  shop: (kind) => ({ t: 'Show me what you have.', go: () => repTier(SHOP_FACTION[kind]) === 'hunted' ? 'refuse_shop' : null, act: () => { if (repTier(SHOP_FACTION[kind]) !== 'hunted') Story.later(() => Shop.open(kind), 0.05); } }),
  bye: (t = 'Later.') => ({ t, go: null }),
  refuse: (t) => ({ refuse_shop: { text: t || 'Not to you. Not after what you did. Walk.', opts: [D.bye('...')] } })
};

// ------------------------------------------------------------------
// Dialogue trees: the original cast, rewritten for the new canon
// ------------------------------------------------------------------
const F = () => Game.flags;
const giveCrateOkoro = () => {
  Game.takeItem('crate_meds'); Story.flag('meds_okoro'); Story.flag('crate_to', 'okoro'); Story.quest('meds', 'okoro'); Story.rep('lantern', 20);
  Game.giveItem('medkit', 3); if (F().okoro_pay) Game.addCreds(200); Game.player.statPoints++; Game.msg('+1 stat point (Okoro\'s gratitude)', 0x60ff90);
  Story.later(() => Story.startLem('okoro'), 1.2);
};
const DIALOGS = {
  okoro: () => ({ name: 'MAMA OKORO', voice: 'okoro', start: () => {
      const f = F();
      if (!f.met_okoro) return 'intro';
      if (Game.hasItem('crate_meds')) return 'crate';
      if (f.meds_vance) return 'shun';
      if (f.meds_okoro) return 'after';
      return 'remind';
    }, nodes: {
      intro: { enter: () => Story.flag('met_okoro'), text: () => `Easy, easy. Rook fished you out of the canal three nights ago with a bullet's kiss across your skull. ${Story.bg('medic') ? 'And a medic\'s sash. I taught you to stitch when you were fourteen, child. You don\'t remember me, do you?' : 'No ID, no memory, and a Helix chip blinking behind your ear.'} First things first. What do they call you?`, opts: [
        { t: `"${Story.name()}."`, go: 'named' },
        { t: '"...Courier. One-one-four?"', go: 'barcode' }] },
      barcode: { text: () => `That's a barcode, not a name. Your jacket has a name stitched inside the collar: ${Story.name()}. We'll use that one.`, opts: [{ t: 'Fine.', go: 'named' }] },
      named: { enter: () => Story.flag('named'), text: () => `${Story.name()}. Good. A name is a door, and now I know which one to knock on. Welcome back to Rustline, child.`, opts: [
        { t: 'What is this place?', go: 'place' }, { t: 'A Helix chip?', go: 'chip' }, { t: 'What do you need?', go: 'job' }] },
      place: { text: 'The bottom of Kessler Sprawl. Below the Wall, below the law. Thirty-one years since the Spill, and Helix still rinses its rot down on us and calls it weather.', opts: [{ t: 'A Helix chip?', go: 'chip' }, { t: 'What do you need?', go: 'job' }] },
      chip: { text: 'Courier implant. Couriers are the only ones born down here who may cross the Wall; the chip is the passport. Whatever you carried, someone tried very hard to drown it. And it blinks. I don\'t like things that blink.', opts: [{ t: 'What do you need?', go: 'job' }] },
      job: { text: 'Medicine. The Rotters hijacked our Stillwater crate and holed up in the flooded depot down the street. Bring it back and you will never pay for a stitch in this district.', opts: [
        { t: 'I\'ll get your crate.', go: 'yes', act: () => Story.quest('meds', 'start') },
        { t: 'And what do I get besides stitches?', check: ['NRV', 4], go: 'haggle', act: () => { Story.quest('meds', 'start'); Story.flag('okoro_pay'); } }] },
      haggle: { text: 'Hah! A negotiator. Fine: two hundred creds and my best kits. Now go, before I change my mind.', opts: [D.bye('Deal.')] },
      yes: { text: 'Take this. The depot is east, past Sun\'s noodle stand. Mind the water, child. The Bloom loves the water.', enter: () => { Game.giveItem('medkit', 1); Story.objective('Find the crate in the flooded depot, east.'); }, opts: [D.bye('On it.')] },
      remind: { text: () => Game.hasItem('key_depot') ? 'You have the keycard? Then the storage room, child. My patients are counting hours.' : 'The depot, child. East along the street. My patients are running out of time.', opts: [D.bye('Going.')] },
      crate: { text: 'You found it! Oh, bless your stubborn heart. Give it here.', opts: [
        { t: 'Hand over the crate.', go: 'thanks', act: giveCrateOkoro },
        { t: 'It ticks. Someone is tracking it.', go: 'tracker' }, D.bye('Not yet.')] },
      tracker: { text: 'A Helix tracker. Of course. Vance will smell it from his gate. Let him. Give it here and I\'ll cut the tracker out myself. I have very steady hands.', opts: [{ t: 'Hand over the crate.', go: 'thanks', act: giveCrateOkoro }, D.bye('Not yet.')] },
      thanks: { text: 'Bless you. Three of my best kits. Now listen: Lem\'s fever started. I\'m called to the docks, twins, one coming feet first. Sit with him for me. Don\'t let him turn alone.', opts: [{ t: 'Why does that matter?', go: 'why_alone' }, D.bye('I\'ll sit with him.')] },
      why_alone: { text: 'Because I\'ve held forty people through the fever, and thirty-eight woke up themselves. The Ward makes people lock their doors and turn alone. It isn\'t love that fails them, child. It\'s the law.', opts: [D.bye('I\'ll sit with him.')] },
      shun: { text: 'You sold my patients to the Ward for a gate key. I patched your skull with my own hands. Get out of my clinic.', opts: [{ t: 'Lem needs someone.', show: () => Story.stage('lem') === 'start', go: 'shun_lem' }, D.bye('...')] },
      shun_lem: { text: 'Then for once do the decent thing. He\'s in the back room. Don\'t you dare leave him.', opts: [D.bye()] },
      after: { text: () => {
          const f = F();
          if (f.lem_held === 'stayed') return 'Lem told me. All night, you stayed. He glows a little now, and he still owes Sun money. That\'s my Lem. Thank you, child.';
          if (f.lem_held === 'left') return 'I came back to an empty bed and a jacket in the street. I don\'t blame you. I blame the law. ...Mostly the law.';
          return pick(['The fevers are breaking. Go find your answers, child.', 'You hum when you think nobody hears. I wonder who taught you that.', 'Rook brought you in at four in the morning, soaking, and wouldn\'t say where he\'d been. That man.']);
        }, opts: [
          { t: 'Patch me up?', go: 'heal', act: () => { Game.heal(999); Audio2.play('health'); } },
          { t: 'Who is the girl in the photo behind the cabinet?', show: () => !!F().photo_seen && !F().asked_photo, go: 'photo', act: () => { Story.flag('asked_photo'); if (!Game.quests.juno) Story.quest('juno', 'start'); } },
          { t: 'Pixel\'s been coughing. He hides it from you.', show: () => !!F().pixel_infected_found && !F().pixel_told, go: 'pixel', act: () => Story.flag('pixel_told') },
          { t: 'Lem?', show: () => Story.stage('lem') === 'start', go: 'lem' },
          D.bye()] },
      heal: { text: 'Hold still. There. Good as new, or as good as Rustline gets.', opts: [D.bye('Thanks, Mama.')] },
      lem: { text: 'Back room. Sit where he can see you. Talk about anything. Noodles, rain, the price of filters. The Bloom listens to what he hears.', opts: [D.bye()] },
      photo: { text: 'My daughter. Juno. Seventeen. She signed up for a Helix trial to pay for my clinic licence, and the Spill took her the same week. Thirty-one years. Don\'t look at me like that, child. Go on.', opts: [D.bye('...I\'m sorry.')] },
      pixel: { text: '...I know. I hear him through two walls. He thinks if nobody says it, it isn\'t true. Thank you for telling me, child. I\'ll keep a bed ready, and I won\'t make the face.', opts: [D.bye()] }
    } }),
  rook: () => ({ name: 'ROOK', voice: 'rook', start: () => F().met_rook ? 'again' : 'intro', nodes: {
      intro: { enter: () => Story.flag('met_rook'), text: 'You\'re up. Good. Rook. I run the Lantern: safe houses, scavengers, people who keep a light on. I pulled you out of the canal. Your chip was screaming.', opts: [{ t: 'Why save me?', go: 'why' }, { t: 'Where did you find me?', go: 'where' }, { t: 'What is the Lantern after?', go: 'lantern' }] },
      why: { text: 'Helix wanted you gone. Anything Helix wants gone, I want breathing. ...And you were sinking.', opts: [{ t: 'Where did you find me?', go: 'where' }, { t: 'What is the Lantern after?', go: 'lantern' }] },
      where: { text: '(He looks at the door, not at you.) Canal. Under the old bridge. ...I don\'t go up on bridges. Ask me something else.', opts: [{ t: 'What is the Lantern after?', go: 'lantern' }] },
      lantern: { text: 'Helix has a thing called the Purge. A signal that stops the Bloom by stopping everyone who has it. Road to the answers goes Market, Drain, Tower. First help Okoro. Street needs her.', opts: [{ t: 'Any advice?', go: 'advice' }, D.bye('See you around.')] },
      advice: { text: 'Shotguns for the meat, energy for the drones, plate-breakers for Helix. Most of this city opens with words. And if someone chalks a lantern on a door, you can sleep there.', opts: [D.bye('Got it.')] },
      again: { text: () => {
          const f = F();
          if (f.meds_vance) return 'You gave Okoro\'s crate to Vance. (A long silence.) Gate\'s north-east. Go.';
          if (f.lem_held === 'stayed') return 'You sat with Lem. All night. (He nods once.) That\'s the whole Lantern, right there. Ward gate\'s north-east. Find Tally Sixx in the Market.';
          if (f.meds_okoro) return 'Okoro\'s singing your praises. Head north-east, through the Ward gate. Find a fixer called Tally Sixx.';
          return 'Depot\'s east. Bring Okoro her crate.';
        }, opts: [{ t: 'You flinched at that gunshot by the canal.', show: () => !!F().met_okoro && !F().rook_flinch, go: 'flinch', act: () => Story.flag('rook_flinch') }, D.bye()] },
      flinch: { text: 'Water carries sound. Makes a pistol sound like a cannon. (He checks the door again.) Go on. Okoro needs you more than I need questions.', opts: [D.bye()] }
    } }),
  vance: () => ({ name: 'SGT. VANCE', voice: 'vance', start: () => F().gate_open ? 'open' : (F().met_vance ? 'again' : 'intro'), nodes: {
      intro: { enter: () => { Story.flag('met_vance'); if (!Game.quests.gate) Story.quest('gate', 'start'); }, text: () => Story.bg('cop') ? '(He stops chewing.) ...Huh. Of all the faces. Checkpoint Seven is closed, citizen. Even to you. Especially to you.' : 'Halt. Checkpoint Seven is closed to Rustline residents by order of the Ward and our partners at Helix BioDyne. Turn around, citizen.', opts: [{ t: 'I need to get to the Market.', go: 'need' }] },
      again: { text: 'You again. Gate\'s still closed. My knees are still bad. The beans are still cold.', opts: [{ t: 'Let\'s talk about that.', go: 'need' }, { t: 'Were you on the bridge post three nights ago?', check: ['NRV', 5], show: () => !F().vance_bridge, go: 'bridge', act: () => Story.flag('vance_bridge') }, D.bye()] },
      need: { text: 'Everybody needs something. Helix needs a certain medical crate back. Stolen property. Bring it to me and the gate opens, plus a finder\'s fee.', opts: [
        { t: 'Hand over the med crate.', show: () => Game.hasItem('crate_meds'), go: 'took', act: () => { Game.takeItem('crate_meds'); Story.flag('meds_vance'); Story.flag('crate_to', 'vance'); Story.flag('wall_method', 'crate'); Story.quest('meds', 'vance'); Game.addCreds(250); Story.rep('ward', 20); Story.rep('lantern', -25); Story.flag('gate_open'); Story.quest('gate', 'open'); Game.openLockedDoorsByFlag('gate_open'); Story.later(() => Story.startLem('self'), 3); } },
        { t: 'Badge 4471, Sarge. We went through the academy together.', tag: 'Ex-Ward', show: () => Story.bg('cop'), go: 'cop', act: () => { Story.flag('wall_method', 'badge'); Story.flag('vance_owes'); Story.flag('gate_open'); Story.quest('gate', 'open'); Game.openLockedDoorsByFlag('gate_open'); Story.rep('ward', 5); } },
        { t: 'How about creds instead?', cost: 220, go: 'bribe', act: () => { Story.flag('wall_method', 'bribe'); Story.flag('gate_open'); Story.quest('gate', 'open'); Game.openLockedDoorsByFlag('gate_open'); Story.rep('ward', 10); } },
        { t: 'Rustline is burning while you guard a door. Open it, or explain the riot to your bosses.', check: ['NRV', 6], go: 'talk', act: () => { Story.flag('wall_method', 'persuade'); Story.flag('gate_open'); Story.quest('gate', 'open'); Game.openLockedDoorsByFlag('gate_open'); } },
        { t: 'Open the gate or I open you.', go: 'fight' },
        D.bye('I\'ll think about it.')] },
      took: { text: 'Smart citizen. Helix thanks you, and so does my pension. Gate\'s open. Don\'t make me regret it. (He doesn\'t look at the clinic.)', opts: [D.bye()] },
      cop: { text: 'Four-four-seven-one. Hell. You were the one who wouldn\'t burn the turning room. They gave me your commendation, you know. Framed it. ...Go on. I never saw you. That makes twice.', opts: [{ t: 'Twice?', go: 'twice' }, D.bye('Thanks, Sarge.')] },
      twice: { text: '(He goes very interested in his tin of beans.) Figure of speech. Move along, citizen.', opts: [D.bye()] },
      bridge: { text: 'Bridge post\'s a boring post. Nothing happens on it. Nothing I logged, anyway. (He chews. He swallows. He doesn\'t look up.)', opts: [D.bye()] },
      bribe: { text: 'Customs fee, received. Move along, citizen. And buy some noodles, you look like a drowned rat.', opts: [D.bye()] },
      talk: { text: '...Fine. Fine! If anyone asks, you had papers. Go before I remember I\'m a cop.', opts: [D.bye()] },
      fight: { text: 'Wrong answer. Drones: weapons free!', opts: [{ t: 'Draw.', go: null, act: () => { Story.flag('ward_hostile'); Game.npcToEnemy('vance', 'trooper', { name: 'Sgt. Vance', hpMul: 1.3, npcKill: 'vance' }); } }] },
      open: { text: () => F().ward_hostile ? '...' : F().wall_method === 'hack' ? 'Gate cycled on its own. Junction glitch. Happens. (He squints at you.) Keep walking.' : 'Gate\'s open. Keep walking. And hey: a polite man in a good coat was asking about you. I told him nothing. Mostly.', opts: [D.bye()] }
    } }),
  hush: () => ({ name: 'HUSH', voice: 'hush', start: () => F().hush_done ? 'after' : F().hush_saved ? 'saved' : 'scared', nodes: {
      scared: { enter: () => { if (!Game.quests.hush) Story.quest('hush', 'start'); }, text: 'Hhh... soft one, are you... like them? The loud ones with guns... they want my skin for their drums.', opts: [D.bye('Stay down. I\'ll deal with them.')] },
      saved: { text: 'You chased the loud ones away. Hhhh... thank you. I am Hush. Bloomborn. We are not the shamblers you shoot. We are... the ones who were held.', opts: [{ t: 'Held?', go: 'woke' }, { t: 'What do you know about Helix?', go: 'helix' }] },
      woke: { text: 'When the fever comes, the Bloom listens. If you are alone and afraid, it learns fear, and you are gone. If someone holds your hand and talks... it learns you. Someone held me. We remember her.', opts: [{ t: 'What do you know about Helix?', go: 'helix' }] },
      helix: { text: 'Helix built a quiet-gun. A song that stops every Bloom heart at once. Ours too. Take this stone. If you meet the Mother... sing it, instead of shooting. Please.', opts: [{ t: 'Take the Song-Stone.', go: 'take', act: () => { Game.giveItem('song', 1); Story.flag('hush_done'); Story.flag('song_stone_source', 'hush'); Story.quest('hush', 'done'); Story.rep('bloom', 10); } }] },
      take: { text: 'It hums near your ear. The hum is a word. You almost know it. Find us below, soft one. Speak slowly.', opts: [D.bye('Be safe, Hush.')] },
      after: { text: 'The stone hums for you. Hhhh. Mama Okoro... tell her the hood says hello. She will know.', opts: [D.bye()] }
    } }),
  pixel: () => ({ name: 'PIXEL', voice: 'pixel', start: () => F().bip_returned ? 'after' : Game.hasItem('bip') ? 'found' : F().met_pixel ? 'again' : 'intro', nodes: {
      intro: { enter: () => Story.flag('met_pixel'), text: 'Hey! Hey you with the gun! Have you seen Bip? Little yellow drone, goes beep-boop, scared of rain? He chased a noodle cart into the old depot and never came back. *cough* Sorry. Rain dust.', opts: [{ t: 'I\'ll keep an eye out.', go: 'thx', act: () => Story.quest('bip', 'start') }, D.bye('Not my problem, kid.')] },
      thx: { text: 'Really?! You\'re the best. I\'ll give you my lucky battery! Don\'t tell Okoro I went near the depot. She makes a face.', opts: [D.bye()] },
      again: { text: 'Any sign of Bip? He\'s probably stuck somewhere dry. He hates water. Same, buddy. Same.', opts: [{ t: 'I\'ll find him.', go: null, act: () => Story.quest('bip', 'start') }, D.bye()] },
      found: { text: 'BIP! You found him! Oh no, his shell is cracked... I can fix that. Here, take my lucky battery, and these creds I, um, found.', opts: [{ t: 'Give Bip back.', go: 'cam', act: () => { Game.takeItem('bip'); Story.flag('bip_returned'); Story.quest('bip', 'done'); Game.giveItem('battery', 1); Game.addCreds(60); Story.rep('lantern', 10); } }] },
      cam: { text: 'Wait, his camera\'s still rolling. Look: depot, two nights ago. A Rotter handing a Ward guy a fat envelope. That\'s weird, right? They\'re supposed to hate each other.', opts: [{ t: 'Very weird. Keep that safe.', go: 'after', act: () => Story.flag('ledger_hint') }] },
      after: { text: () => F().pixel_told ? 'Okoro gave me a bed and some gross tea and she didn\'t even make the face. Bip says beep.' : 'Bip says beep. That means thank you. Mostly. *cough* *cough*', opts: [
        { t: 'That cough. How long, Pixel?', check: ['VIT', 5], show: () => !F().pixel_infected_found, go: 'cough', act: () => Story.flag('pixel_infected_found') },
        { t: 'That\'s not rain dust. Let me see your hands.', tag: 'Street Medic', show: () => Story.bg('medic') && !F().pixel_infected_found, go: 'cough', act: () => Story.flag('pixel_infected_found') },
        D.bye('Beep.')] },
      cough: { text: '...Two weeks. It\'s nothing. It\'s the rain. Don\'t tell Okoro, okay? If she knows, it\'s real. If nobody says it, it\'s just a cough. Please.', opts: [D.bye('...Okay, Pixel.')] }
    } }),
  noodle: () => ({ name: 'NOODLE VENDOR SUN', voice: 'citizen1', start: () => (F().fenn_near && !F().sun_warned) ? 'warn' : 'a', nodes: {
      a: { text: 'Hot noodles! Real synthpork! Fifteen creds a bowl. Ward eats free, Lantern eats free, everyone else pays. That\'s peace.', opts: [{ t: 'One bowl. (+30 HP)', cost: 15, go: 'eat', act: () => { Game.heal(30); Audio2.play('drink'); } }, { t: 'Heard anything?', go: 'rumor' }, D.bye()] },
      eat: { text: 'Enjoy! Do not ask what the pork is. The pork does not ask about you.', opts: [D.bye()] },
      warn: { enter: () => Story.flag('sun_warned'), text: 'Psst. Eat slow, look at your bowl. A polite man in a good coat asked about you. Paid for his noodles, said sorry for the trouble. Nobody says sorry for nothing.', opts: [D.bye('Thanks, Sun.')] },
      rumor: { text: () => pick(storyRumors('rustline').concat(['Vance takes bribes. Everybody knows. Two hundred, minimum.', 'There is a Ward junction box at the west end of the street. Netrunners say it talks to the gate.'])), opts: [{ t: 'Anything else?', go: 'rumor' }, D.bye()] }
    } }),
  beggar: () => ({ name: 'TWITCHY LEM', voice: 'lem', start: () => Story.stage('lem') === 'start' ? 'turning' : 'a', nodes: {
      a: { text: 'Spare a cred, spare a cred? The Bloom\'s in my arm but not my head, not yet, not yet. Okoro holds my hand when it gets bad. Don\'t tell the Ward.', opts: [{ t: 'Here. (5 creds)', cost: 5, go: 'b', act: () => { if (!F().lem_tip) { Story.flag('lem_tip'); Story.rep('lantern', 3); } } }, { t: 'Your arm... how long?', go: 'c' }, D.bye('Sorry.')] },
      b: { text: 'Kind, kind. Tip for you: barrels by the water go BOOM. Shoot them when the shamblers huddle.', opts: [D.bye()] },
      c: { text: 'Day forty. Okoro sits with me when it flares. Talks about noodles. Stupid noodles. Keeps me me. So bring her that crate, eh?', opts: [D.bye()] },
      turning: { text: 'It\'s... it\'s starting. Everything sounds like singing. Okoro\'s gone to the docks. Please. Don\'t let me be by myself. Not behind a locked door. Please.', opts: [
        { t: 'I\'m here. I\'ll stay till morning.', go: null, act: () => Story.beginVigil() },
        { t: 'Let me look at you. I can slow this down.', tag: 'Street Medic', show: () => Story.bg('medic'), go: null, act: () => { Story.flag('lem_medic'); Story.beginVigil(); } },
        { t: 'I can\'t. I\'m sorry.', go: null, act: () => Story.leaveLem() }] }
    } }),
  grinder: () => ({ name: 'GRINDER // WEAPONS', voice: 'grinder', start: 'a', nodes: Object.assign(D.refuse('Your creds smell like dead Rotters. Saint\'s orders: no guns for you. Walk.'), {
      a: { text: () => repAtLeast('bloom', 'trusted') ? 'Grinder\'s Arms. (The voice box crackles, then clicks off. Underneath, softer:) ...Hhh. Hush says you are kind. For kind soft ones, I keep the back shelf.' : 'Grinder\'s Arms. If it shoots, cuts, burns or bangs, I got it or I can get it. Credit only, no refunds, no crying.', opts: [D.shop('guns'), { t: 'Show me the back shelf.', show: () => repAtLeast('bloom', 'trusted') && !F().grinder_bio, go: 'bio' }, { t: 'Your voice. It\'s a box, isn\'t it?', show: () => !F().grinder_box, go: 'box', act: () => Story.flag('grinder_box') }, { t: 'Any advice?', go: 'b' }, D.bye()] },
      b: { text: 'Shotguns for shamblers. Energy for drones. Grenades for anything in a group. Respect the requirements: a gun you can\'t handle hits like a wet noodle.', opts: [D.shop('guns'), D.bye()] },
      box: { text: 'Makes a mutant sound like a man who smokes. Works the other way too. (A pause.) Patch held my hand through the fever. Eleven hours. Don\'t tell the Saint. Rotters pay double for Bloomborn skin.', opts: [D.shop('guns'), D.bye('Your secret\'s safe.')] },
      bio: { text: 'Bloom Spitter. Grown, not made. It purrs when you feed it. For you, four hundred. For anybody else, it doesn\'t exist.', opts: [{ t: 'I\'ll take it.', cost: 400, go: null, act: () => { Story.flag('grinder_bio'); Game.giveWeapon('bio', 2); Game.addAmmo('gel', 45); } }, D.bye('Not today.')] }
    }) }),
  patch: () => ({ name: 'PATCH // ARMOR & MEDS', voice: 'patch', start: 'a', nodes: Object.assign(D.refuse('Saint says you\'re poison. I like breathing. Shop\'s closed, for you.'), {
      a: { text: () => F().grinder_box ? 'He told you, huh? (Patch grins.) Eleven hours, and he called me ugly for ten of them. Best night of my life. Now: plate, mesh, hazmat?' : 'Patch\'s Second Skins! Plate, mesh, hazmat, the works. Going into the Drain? Then you want bio-weave and a gas mask, trust me.', opts: [D.shop('armor'), D.bye()] }
    }) }),
  wen: () => ({ name: 'OLD WEN', voice: 'wen', start: () => F().met_wen ? 'a' : 'first', nodes: Object.assign(D.refuse('Lantern\'s out for you, love. I can\'t pour for you and keep my lights on. Go.'), {
      first: { enter: () => Story.flag('met_wen'), text: () => `Welcome to the Last Lantern. (She wipes a glass that is already clean.) ${F().lem_held === 'stayed' ? 'You\'re the one who sat with Lem. First drink\'s free, and don\'t argue.' : F().meds_vance ? 'Heard you sold Okoro\'s crate to the Ward. Drinks are full price. Information is double.' : 'Drinks are cheap, information is not.'}`, opts: [{ t: 'Thanks.', go: 'a' }] },
      a: { text: 'Tips five. Truth fifty. Don\'t ask for both. What\'ll it be?', opts: [D.shop('bar'), { t: 'Information.', go: 'info' }, { t: 'Who runs the Market?', go: 'who' },
        { t: 'About this Ledger...', show: () => Game.hasItem('ledger') && !F().ledger_use, go: 'ledger' },
        { t: 'Why is the bar called the Last Lantern?', show: () => repAtLeast('lantern', 'trusted') && !F().wen_radio, go: 'name', act: () => Story.flag('wen_radio') },
        D.bye()] },
      who: { text: 'Tally sells secrets, Grinder sells guns, Patch sells armour, and Saint Rot sells... fear. Rotters squat in the east alleys. They hold the key to the old Drain hatch.', opts: [{ t: 'Information.', go: 'info' }, D.bye()] },
      info: { text: 'Forty creds and I\'ll tell you something useful.', opts: [{ t: 'Pay.', cost: 40, go: 'tip' }, D.bye('Maybe later.')] },
      tip: { text: () => pick(['Saint Rot can be bought. Three hundred creds. Or scared, if you\'ve got the arms for it.', 'The Drain hatch lock is ancient Ward tech. A good netrunner could bypass it.', 'Rotters hit another med run. Funny how they never get caught.', 'Tally sold an address last week. Felt bad about it. Kept the money. Ask him about the Drain.', 'Helix Tower turrets fry when hit with energy. Bring cells.']), opts: [{ t: 'Another.', cost: 40, go: 'tip' }, D.bye()] },
      name: { text: 'The Lantern took its name from my bar, love, not the other way. (She taps the floor with her heel.) There\'s a radio in my cellar that reaches every speaker in the Sprawl. We use it for curfew warnings. And for anything else that needs saying.', opts: [D.bye()] },
      ledger: { enter: () => Story.patronWakes(), text: () => F().patron_heard ? '(Behind you, the snoring stops. A chair scrapes. The Snoring Patron is suddenly, alarmingly awake, and leaving.) ...Not here, love. Cellar. Now.' : 'Not here, love. Cellar.', opts: [
        { t: 'Broadcast it. Every speaker in the Sprawl.', go: 'cast', act: () => Story.useLedger('broadcast') },
        { t: 'Not yet.', go: null }] },
      cast: { text: 'Then we do it at 03:14, when the Ward changes shift. (Downstairs, a microphone clicks on. Her voice, steady:) "This is the Last Lantern. Lantern\'s lit. Here\'s who pays the Rot."', opts: [D.bye('...')] }
    }) }),
  tally: () => ({ name: 'TALLY SIXX', voice: 'tally', start: () => F().met_tally ? 'again' : 'intro', nodes: {
      intro: { enter: () => { Story.flag('met_tally'); Story.later(() => Story.kadeCall('threat'), 3); }, text: 'Oh look, Rook\'s mystery courier. Yes, I know who you are. Knowing things is the business. You want into Helix? Everyone who wants into Helix ends up dead or employed. Usually both.', opts: [{ t: 'How do I get in?', go: 'how' }] },
      how: { text: 'The front door is suicide. But there\'s a Helix defector, Dr. Ilse Marrow, hiding in the Drain under our feet. The only hatch down is south-east of the plaza, and Saint Rot has the key.', opts: [{ t: 'Where do I find Saint Rot?', go: 'saint', act: () => Story.quest('drain', 'saint') }] },
      saint: { text: 'Rotter hideout, east alleys. Door\'s barred. I can ping them that you\'re a friend of Sixx, which keeps trigger fingers lazy. Or you kick the door in. Your style.', opts: [
        { t: 'Ping them. I\'ll talk first.', go: 'ping', act: () => { Story.flag('rot_door'); Story.flag('rotter_peace'); Story.rep('rotters', 10); Game.openLockedDoorsByFlag('rot_door'); } },
        { t: 'I\'ll make my own entrance.', go: 'own' }] },
      ping: { text: 'Done. Door\'s unbarred. Don\'t touch his crown. He\'s sensitive about the crown.', opts: [D.bye()] },
      own: { text: 'Your funeral. The door\'s hackable if you\'ve got the skull for it.', opts: [D.bye()] },
      again: { text: () => pick(['Still alive? Excellent, you\'re appreciating in value.', 'Questions are free. Answers have a price list. Want the price list?', 'You look like someone who wants to know something. Do you? Do I?']), opts: [
        { t: 'Ping the Rotters for me.', show: () => !F().rot_door && !F().saint_dead, go: 'ping', act: () => { Story.flag('rot_door'); Story.flag('rotter_peace'); Story.rep('rotters', 10); Game.openLockedDoorsByFlag('rot_door'); } },
        { t: 'Who shot me?', show: () => !F().rook_truth_source, go: 'who_shot' },
        { t: 'Who did you sell Marrow\'s address to?', show: () => !!F().tally_term_read && !F().tally_unsold, go: 'sold' },
        D.bye()] },
      who_shot: { text: 'Oh, that one\'s premium. One-fifty. And you won\'t like it. Nobody ever likes the premium ones. Do you want to like things, or know things?', opts: [{ t: 'Pay.', cost: 150, go: 'shot', act: () => Story.learnRook('tally') }, D.bye('Not yet.')] },
      shot: { text: 'The man who carried you out of the canal is the man who put you in it. Rook. He thought your chip was calling Helix. It was. Just not by you. (He eats a noodle, slowly.) Told you.', opts: [D.bye('...')] },
      sold: { text: 'Polite man, courier haircut. Paid well, said sorry. Felt bad. Kept the money. ...You want it unsold? Unselling is very expensive.', opts: [
        { t: 'Unsell it. (300 creds)', cost: 300, go: 'unsold', act: () => { Story.flag('tally_unsold'); Story.rep('lantern', 10); } },
        { t: 'Unsell it, or I unsell your teeth.', check: ['STR', 6], go: 'unsold', act: () => { Story.flag('tally_unsold'); Story.rep('rotters', -5); } },
        D.bye('Later.')] },
      unsold: { text: 'Fine! Fine. I\'ll tell him the safe room flooded. Rats, mould, very sad. He\'ll believe it, he\'s polite. (Quieter.) She makes good coffee, Marrow. Mostly.', opts: [D.bye()] }
    } }),
  saint: () => ({ name: 'SAINT ROT', voice: 'saint', start: () => F().hatch_open ? 'done' : 'intro', nodes: {
      intro: { text: () => `Well well. ${Story.bg('fighter') ? 'The cage champion, in MY church. You threw that title fight, champ, and the Saint lost everything he had. Everything.' : 'Sixx\'s pet. Kneel when you address the Saint.'} You want my key to the Drain. Everybody wants something from the Saint.`, opts: [
        { t: 'Name your price.', go: 'price' },
        { t: 'You\'re skimming Helix money. Give me the key and I keep quiet.', check: ['NRV', 6], go: 'bluff', act: () => { Story.flag('saint_rot_state', 'bluffed'); Game.giveItem('key_drain', 1); Story.onPickup('key_drain'); } },
        { t: 'Give me the key before I fold you in half.', check: ['STR', 6], go: 'scared', act: () => { Story.flag('saint_rot_state', 'intimidated'); Story.rep('rotters', -10); Game.giveItem('key_drain', 1); Story.onPickup('key_drain'); } },
        { t: 'Remember me from the cage? Want a rematch?', tag: 'Pit Fighter', show: () => Story.bg('fighter'), go: 'fan' },
        { t: 'I\'ll take it off your corpse.', go: 'fight' }] },
      price: { text: 'Three hundred creds. Hallelujah.', opts: [{ t: 'Pay.', cost: 300, go: 'paid', act: () => { Story.flag('saint_rot_state', 'paid'); Story.rep('rotters', 15); Game.giveItem('key_drain', 1); Story.onPickup('key_drain'); } }, { t: 'Too rich.', go: 'intro' }] },
      paid: { text: 'Bless you, child. The hatch is south-east. The Drain eats people. Hallelujah, amen, mind the stairs.', opts: [{ t: 'Lift the Ledger off his desk while he counts.', check: ['REF', 6], show: () => !Game.hasItem('ledger'), go: 'lift', act: () => { Game.giveItem('ledger', 1); Story.onPickup('ledger'); } }, D.bye()] },
      lift: { text: '(He licks his thumb and counts. He counts again. The fat book under his elbow is in your coat before he reaches two hundred.)', opts: [D.bye()] },
      bluff: { text: '...You\'ve been talking to Wen. Fine. Take it. If Helix hears a word, I\'ll know who sang, I\'ll know who rang, I\'ll... take the key.', opts: [D.bye()] },
      scared: { text: 'Easy! Easy. The Saint is merciful, the Saint is wise, the Saint is not stupid. Take your key.', opts: [D.bye()] },
      fan: { text: 'A rematch? HA! In the pit? No guns, no crowns, no Helix money? ...You know what, champ. Yes. For the crowd.', opts: [
        { t: 'Into the pit. Fists only.', check: ['STR', 5], go: 'rematch', act: () => { Story.flag('saint_rot_state', 'rematch'); Story.rep('rotters', 30); Game.giveItem('key_drain', 1); Story.onPickup('key_drain'); Game.gainXp(120); } },
        { t: 'Just give me the key, old friend.', go: 'fan2', act: () => { Story.flag('saint_rot_state', 'fan'); Story.rep('rotters', 15); Game.giveItem('key_drain', 1); Story.onPickup('key_drain'); } }] },
      rematch: { text: '(Six rounds. The crowd screams your name, then his, then yours. He goes down in the sixth and laughs from the floor.) My ribs! Still clicking! Take the key, champ. And this time I bet on you.', opts: [D.bye()] },
      fan2: { text: 'Old friend. Hah. Take it, champ. For old times. You owe me a fight.', opts: [D.bye()] },
      fight: { text: 'Brothers! Sisters! We have a heretic!', opts: [{ t: 'Fight.', go: null, act: () => { Game.flags.rotter_peace = false; Game.npcToEnemy('saint', 'gunner', { name: 'Saint Rot', hpMul: 3.5, npcKill: 'saint' }); for (const e of Game.enemies) if (e.tag === 'rotter') e.alert(); } }] },
      done: { text: () => F().ledger_use === 'broadcast' ? 'You. YOU. Half my crowns quit this morning. They didn\'t know who paid them. Neither did I, really. ...Get out of my church.' : 'You got what you came for. Go with the Saint\'s blessing. Or curse. I forget which.', opts: [
        { t: 'About your crown. It\'s a Ward helmet.', show: () => !F().saint_crown, go: 'crown', act: () => Story.flag('saint_crown') },
        { t: 'I have your Ledger. Your crowns go to the Tower lobby when I call, or it goes on the radio.', show: () => Game.hasItem('ledger') && !F().ledger_use, go: 'blackmail', act: () => Story.useLedger('blackmail') },
        D.bye()] },
      crown: { text: '(He goes very still.) My brother\'s. Red Night. The Ward sent him into the Undercroft with a torch and the Bloom sent him back in pieces. I wear it so they have to look at it. Now get, get, get, before I rhyme.', opts: [D.bye()] },
      blackmail: { text: '...You absolute saint. Fine. FINE. When the Tower lights up, my crowns will be in the lobby. And after that you and me are square, and friends, and I tell everyone we go way back.', opts: [D.bye('We go way back.')] }
    } }),
  walker: () => ({ name: (Dialog.speaker && Dialog.speaker.name || 'LOCAL').toUpperCase(), voice: 'citizen1', start: 'a', nodes: { a: { text: () => pick(storyGreetings()), opts: [{ t: 'Seen anything strange lately?', go: 'b' }, D.bye()] }, b: { text: () => pick(storyRumors(Game.level.def.id)), opts: [{ t: 'Anything else?', go: 'b' }, D.bye('Thanks.')] } } }),
  citizenA: () => ({ name: 'MARKET LOCAL', voice: 'citizen1', start: 'a', nodes: { a: { text: () => pick(storyRumors('market')), opts: [D.bye()] } } }),
  citizenB: () => ({ name: 'MARKET LOCAL', voice: 'citizen2', start: 'a', nodes: { a: { text: () => pick(['They say Helix Tower glows at night because it\'s full of Bloom. They\'re farming it.', 'Stillies went up again. Saint Rot says it\'s Helix. Helix says it\'s Saint Rot.', 'Old Wen\'s bar has the only clean water in the Market.'].concat(storyRumors('market'))), opts: [D.bye()] } } }),
  drunk: () => ({ name: 'SNORING PATRON', voice: 'grinder', start: 'a', nodes: {
      a: { text: 'Zzzhhhkkk... wha... leave me \'lone... zzzkk...', opts: [{ t: 'Check his pockets.', check: ['REF', 5], go: 'b', show: () => !F().drunk_robbed, act: () => { Story.flag('drunk_robbed'); Game.addCreds(55); Story.flag('patron_pager'); } }, { t: 'Say "Ledger" in his ear.', show: () => !F().patron_heard, go: 'c', act: () => Story.patronWakes(true) }, D.bye()] },
      b: { text: 'Zzzhh... *snort*... (55 creds. And a Ward pager, still warm. Last message: "COURIER IN MARKET. BAR. -S". He doesn\'t stir. He doesn\'t need to.)', opts: [D.bye()] },
      c: { text: '(One eye opens. It is perfectly sober.) ...Wrong bar, friend. (He is up, coat on, and out the door before you finish blinking.)', opts: [D.bye()] }
    } })
};
