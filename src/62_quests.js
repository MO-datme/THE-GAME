// ===================================================================
// Quests & characters (w1): Hold Me Till Morning, Calloway Fenn,
// Communion, the Ledger Question, Juno, Rook at the lift, the Lobby
// Stand, the Wall lift and the Terrace.
// ===================================================================
const npcById = id => Game.npcs.find(n => n.npc === id && !n.remove);
const spawnNpc = (id, x, y) => { const n = new NPC(id, x, y); Game.npcs.push(n); return n; };
const removeNpc = id => { const n = npcById(id); if (n) { n.destroy(); Game.npcs = Game.npcs.filter(o => o !== n); } };
const nearPlayer = (x, y, r) => Game.player && dist2(Game.player.x, Game.player.y, x, y) < r;
const SECOND_BIRTH_SPR = { kind: 'humanoid', skin: '#a09080', cloth: '#2a4a20', cloth2: '#1a2a14', coat: '#3a5a20', bulk: 1.0, spots: '#c0ff60', eyes: '#c0ff60', hood: '#2a3a1a', headShape: 'long' };
const WARD_SPR = { kind: 'humanoid', skin: '#c09070', cloth: '#d0a020', cloth2: '#202020', bulk: 1.1, helmet: '#303030', visor: '#ffd040', vest: '#2a2a2a', gun: 'rifle', pads: '#d0a020', headShape: 'box' };
const ROTTER_SPR = ENEMY_TYPES.punk.spr;

Object.assign(Story, {
  // ---------------- Hold Me Till Morning ----------------
  startLem(src) {
    const f = Game.flags; if (f.lem_held || this.stage('lem')) return;
    const n = npcById('beggar'); if (!n) return;
    this.quest('lem', 'start');
    n.x = n.home.x = 5.5; n.y = n.home.y = 28.5; n.walk = false; n.D = Object.assign({}, n.D, { wander: false });
    this.objective(src === 'okoro' ? 'Lem is in the clinic back room. Sit with him.' : 'Lem staggers into the clinic back room, alone. Okoro is at the docks.');
  },
  beginVigil() {
    const f = Game.flags, n = npcById('beggar'); if (!n || f.vigil) return;
    n.x = n.home.x = 5.5; n.y = n.home.y = 28.5; n.walk = false;
    const p = Game.player; p.x = 6.5; p.y = 27.5; p.a = Math.atan2(n.y - p.y, n.x - p.x);
    f.vigil = { t: 0, dur: f.lem_medic ? 22 : 40, away: 0, spawnT: 2.5, spawned: 0, line: 0, warned: false };
    this.quest('lem', 'vigil');
    this.objective(f.lem_medic ? 'Keep his fever down. Stay by Lem.' : 'Stay close to Lem until morning. Don\'t leave the room.');
    FX.vignette = Math.max(FX.vignette || 0, 0.6);
    SX.sting('danger');
  },
  vigilTick(dt) {
    const f = Game.flags, v = f.vigil; if (!v || v.done) return;
    if (Game.level.def.id !== 'rustline') return;
    const n = npcById('beggar'); if (!n) { v.done = true; return; }
    v.t += dt; v.spawnT -= dt;
    FX.vignette = Math.max(FX.vignette || 0, 0.35);
    const LINES = ['Talk to me. About anything. Noodles. Talk about noodles.', 'It\'s singing. It wants to know what I\'m scared of. I\'m scared of the dark.', 'You\'re still there? ...You\'re still there.', 'My mum used to say the rain is only rain. Stupid. It\'s only rain.', 'I owe Sun eleven creds. If I go wrong, don\'t tell him.', 'It\'s asking who I am. I\'m telling it. I\'m Lem. I\'m Lem. I\'m Lem.'];
    if (v.t > v.line * 6.5 + 1 && v.line < LINES.length) { const l = LINES[v.line++]; Game.msg('LEM: ' + l, 0xd0ff80); if (Audio2.speak) Audio2.speak(l, VOICES.lem, n, v.line < 3 ? 'scared' : 'pleading'); }
    if (v.spawnT <= 0 && v.spawned < (f.lem_medic ? 4 : 7)) {
      v.spawnT = f.lem_medic ? 5 : 4.2; v.spawned++;
      const sx = pick([7.5, 8.5, 9.5]), e = Game.spawnEnemy(v.spawned % 3 === 2 ? 'skitter' : 'shambler', sx, 16.5, { name: 'Shambler at the Shutters' });
      e.alert(); if (v.spawned === 1) Game.msg('Something is clawing at the clinic shutters.', 0xff8060);
    }
    const d = dist2(Game.player.x, Game.player.y, n.x, n.y);
    if (d > 6.5 && !f.lem_medic) {
      v.away += dt;
      if (!v.warned) { v.warned = true; Game.msg('LEM: Where are you going? Don\'t. Please don\'t.', 0xff8080); }
      if (v.away > 4) { this.leaveLem(); return; }
    } else v.away = Math.max(0, v.away - dt * 0.5);
    if (v.t >= v.dur) { v.done = true; this.lemWakes(); }
  },
  lemWakes() {
    const f = Game.flags, n = npcById('beggar');
    f.lem_held = 'stayed'; f.vigil = null; this.quest('lem', 'stayed'); this.rep('bloom', 15); this.rep('lantern', 10); Game.gainXp(150);
    let x = 5.5, y = 28.5; if (n) { x = n.x; y = n.y; removeNpc('beggar'); }
    f.beggar_gone = true;
    spawnNpc('lem2', x, y);
    for (const e of Game.enemies) if (!e.dead && e.name === 'Shambler at the Shutters') { e.state = 'flee'; e.timer = 6; }
    SX.sting('reveal'); FX.flash = 0.5; FX.flashCol = [0.7, 1, 0.4];
    this.later(() => SX.cine(['Grey light under the shutters. The scratching stops.', 'Lem\'s hand is still in yours. It glows faintly, green under the skin, like a radio dial.', '"...Did it work? Everything\'s purple. Am I purple?"', '"I\'m still me. I\'m still Lem. You stayed."', 'Care decides. The law makes people turn alone. Tonight, nobody did.'], { title: 'MORNING', onEnd: () => this.objective('Lem is Bloomborn now. Rustline\'s Ward gate is north-east.') }), 0.6);
  },
  leaveLem() {
    const f = Game.flags; if (f.lem_held) return;
    f.lem_held = 'left'; if (f.vigil) f.vigil.done = true; f.vigil = null;
    this.quest('lem', 'left'); this.rep('lantern', -5);
    Game.msg('Behind you, Lem stops talking. Then he stops sounding like Lem.', 0xff6060);
    this.later(() => { if (!npcById('beggar')) return; Game.npcToEnemy('beggar', 'shambler', { name: 'Shambler in Lem\'s jacket', hpMul: 1.4 }); const e = Game.enemies[Game.enemies.length - 1]; if (e) e.isLemShambler = true; }, 2.5);
  },
  // ---------------- Calloway Fenn ----------------
  fennChase(early) {
    const f = Game.flags; if (f.fenn_rust_done || f.tracker_dead || Game.level.def.id !== 'rustline') return;
    f.fenn_rust_done = true; f.fenn_seen = true;
    const p = Game.player; let fx = p.x + 3, fy = 14.5; if (fx > 45) fx = p.x - 3; fx = clamp(fx, 2, 45);
    spawnNpc('fenn', fx, fy);
    if (!Game.quests.fenn) this.quest('fenn', 'start');
    SX.sting('danger');
    const n = npcById('fenn'); Dialog.speaker = n; Dialog.open(DIALOGS.fenn_rust(), n);
  },
  fennSquad(x, y, n, name = 'Helix Retrieval') {
    const out = [];
    for (let i = 0; i < n; i++) { const e = Game.spawnEnemy(i === 2 ? 'drone' : 'trooper', x + (i % 2 ? 1 : -1) * (0.6 + i * 0.3), y + (i > 1 ? 0.8 : 0), { name, hpMul: 0.7 }); e.faction = 'helix'; e.friendly = false; e.alert(); e.fennSquad = true; out.push(e); }
    return out;
  },
  fennWithdraw(line) { const n = npcById('fenn'); if (n) { Game.msg('FENN: ' + (line || 'I\'ll catch up. I always do. Sorry about the mess.'), 0xc0c8d0); removeNpc('fenn'); } },
  fennMarket() {
    const f = Game.flags; if (f.fenn_market_done || f.tracker_dead && !f.patron_heard) return;
    f.fenn_market_done = true; f.fenn_seen = true; this.quest('fenn', 'market');
    spawnNpc('fenn', 19.5, 4.5);
    SX.sting('danger');
    const n = npcById('fenn'); Dialog.speaker = n; Dialog.open(DIALOGS.fenn_market(), n);
  },
  fennRaid() {
    const f = Game.flags; if (f.raid || f.tally_unsold) return;
    f.raid = { t: 0, done: false };
    this.quest('fenn', 'raid'); SX.sting('danger');
    const boss = Game.spawnEnemy('trooper', 17.5, 11.5, { name: 'Calloway Fenn', hpMul: 3.2, spr: NPC_DEFS.fenn.spr, sprKey: 'npc_fenn' });
    boss.isFenn = true; boss.faction = 'helix'; boss.friendly = false; boss.alert();
    this.fennSquad(16.5, 12.5, 2, 'Fenn\'s Retrieval Team').forEach(e => e.raider = true);
    Game.msg('FENN: "Dr. Marrow. Courier. I\'m so sorry about the door."', 0xc0c8d0);
    this.objective('Fenn\'s team is breaching the safe room. Stop them before they reach Marrow!');
  },
  raidTick(dt) {
    const f = Game.flags, r = f.raid; if (!r || r.done || Game.level.def.id !== 'drain') return;
    r.t += dt;
    const raiders = Game.enemies.filter(e => e.raider && !e.dead);
    if (!raiders.length) { r.done = true; Game.msg('The retrieval team is down. Marrow is breathing hard, but breathing.', 0x60ff90); return; }
    if (r.t > 20 && !r.warn) { r.warn = true; Game.msg('MARROW: "They\'re at the door! Courier!"', 0xff8080); }
    if (r.t > 32 && npcById('marrow')) {
      r.done = true; f.marrow_dead = true; f.marrow_alive = 'no';
      const m = npcById('marrow'); if (m) Game.blood && Game.blood(m.x, m.y, m.z + 0.5, 16, [0.6, 0.05, 0.05]);
      removeNpc('marrow'); f.marrow_gone = true;
      Game.msg('A shot from the doorway. Marrow folds over her terminal, still apologising.', 0xff4040);
      SX.sting('reveal');
    }
  },
  fennDown(e, dead) {
    const f = Game.flags; if (f.fenn_state) return;
    if (dead) { f.fenn_state = 'killed'; this.quest('fenn', 'killed'); return; }
    if (e.dead) return;
    const x = e.x, y = e.y; e.dead = true; e.hp = 0; e.destroy(); Game.enemies = Game.enemies.filter(o => o !== e);
    const n = spawnNpc('fenn', x, y);
    this.later(() => { Dialog.speaker = n; Dialog.open(DIALOGS.fenn_down(), n); }, 0.1);
  },
  // ---------------- Ledger, patron, Juno ----------------
  useLedger(kind) {
    const f = Game.flags; if (f.ledger_use && kind !== 'kade') return;
    f.ledger_use = kind;
    if (kind !== 'kade') Game.takeItem('ledger');
    this.quest('ledger', kind);
    if (kind === 'broadcast') {
      this.rep('rotters', -30); this.rep('lantern', 25); this.rep('ward', -10); f.rotter_peace = false;
      this.later(() => { Game.msg('03:14. Every speaker in the Sprawl crackles. Old Wen reads the Ledger, line by line.', 0xffb040); SX.sting('reveal'); }, 0.5);
      this.later(() => { Game.msg('Riot in the plaza! Half the Rotters are fighting the other half.', 0xff4fb0); for (let i = 0; i < 3; i++) { const e = Game.spawnEnemy('punk', 20.5 + i * 2, 24.5, { tag: 'rotter', name: 'Furious Crown' }); e.alert(); } }, 4);
    }
    if (kind === 'blackmail') { this.rep('rotters', 5); f.rotter_stand = true; }
    if (kind === 'aubade') { this.rep('ward', 5); }
  },
  patronWakes(direct) {
    const f = Game.flags; const n = npcById('drunk');
    if (!n || f.patron_heard) return;
    if (!direct && !nearPlayer(n.x, n.y, 9)) return;
    f.patron_heard = true;
    this.later(() => { removeNpc('drunk'); f.patron_gone = true; Game.msg('The Snoring Patron is gone. His drink is still full.', 0xc0c0c0); }, 0.2);
  },
  junoClue(src) {
    const f = Game.flags; const c = f.juno_clues || (f.juno_clues = {});
    c[src] = true;
    if (!Game.quests.juno) this.quest('juno', 'start');
    if (!f.juno_known && (src === 'mother' || (c.roster && (f.photo_seen || f.asked_photo)) || c.roster)) {
      f.juno_known = true; this.quest('juno', 'known'); SX.sting('reveal');
      this.later(() => Game.msg('Okoro, J. Age 17. The Mother has a name. Her mother is stitching wounds in Rustline.', 0xe0c0ff), 0.3);
    }
  },
  callOkoro() {
    const f = Game.flags; f.okoro_called = true; this.quest('juno', 'called');
    if (!npcById('okoro2')) spawnNpc('okoro2', 39.5, 26.5);
    this.objective('Meet Mama Okoro outside the Mother\'s chamber, east.');
  },
  // ---------------- Lobby Stand ----------------
  lobbyStand() {
    const f = Game.flags; if (f.lobby_stand) return; f.lobby_stand = true;
    const squads = [];
    const sworn = k => repTier(k) === 'sworn';
    const wardJoins = sworn('ward') || (this.bg('cop') && repAtLeast('ward', 'trusted')) || (f.vance_owes && repAtLeast('ward', 'trusted'));
    if (sworn('lantern') || f.ledger_use === 'broadcast') squads.push('lantern');
    if (wardJoins && !f.vance_dead) squads.push('ward');
    if (sworn('bloom') || f.lem_held === 'stayed' && repAtLeast('bloom', 'trusted')) squads.push('bloom');
    if (sworn('rotters') || f.ledger_use === 'blackmail' || f.saint_rot_state === 'rematch' && repAtLeast('rotters', 'trusted')) squads.push('rotters');
    f.stand_squads = squads.slice();
    if (!squads.length) { this.later(() => Game.msg('The lobby is yours alone. Nobody from below came. Maybe nobody was asked.', 0x9090a0), 0.5); return; }
    SX.title('THE LOBBY STAND', squads.map(s => FACTIONS[s].short).join(' + '));
    SX.sting('quest');
    const X = [22.5, 23.5, 26.5, 27.5];
    let i = 0;
    for (const s of squads) {
      const y = 34.5 + (i % 2), x0 = X[i % 4];
      if (s === 'lantern') { for (let k = 0; k < 3; k++) SX.ally('punk', x0, y + k * 0.4, { name: 'Lantern Runner', spr: LANTERN_SPR, sprKey: 'lantern_runner' }); this.later(() => Game.msg('ROOK\'S PEOPLE: "Lantern\'s lit! Rain capes up!"', 0xffb040), 1); }
      if (s === 'ward') { for (let k = 0; k < 2; k++) SX.ally('trooper', x0, y + k * 0.5, { name: 'Ward Officer', spr: WARD_SPR, sprKey: 'ward_officer' }); if (!f.vance_dead) SX.ally('trooper', x0 + 0.5, y, { name: 'Sgt. Vance', spr: NPC_DEFS.vance.spr, sprKey: 'npc_vance', hpMul: 1.3 }); this.later(() => Game.msg(this.bg('cop') ? 'VANCE: "Four-four-seven-one. Call it square, partner."' : 'VANCE: "Ward\'s here. Don\'t make it weird."', 0xffd040), 1.5); }
      if (s === 'bloom') { SX.ally('spitter', x0, y, { name: 'Bloomborn' }); SX.ally('brute', x0, y + 0.8, { name: 'Bloomborn' }); if (f.lem_held === 'stayed') SX.ally('spitter', x0 + 0.6, y, { name: 'Lem', spr: NPC_DEFS.lem2.spr, sprKey: 'npc_lem2' }); this.later(() => Game.msg(f.lem_held === 'stayed' ? 'LEM: "I\'m purple and I\'m HERE! Soft ones, duck!"' : 'BLOOMBORN: "Hhhh. We speak slowly. We fight fast."', 0xa8ff3c), 2); }
      if (s === 'rotters') { SX.ally('punk', x0, y, { name: 'Rotter Crown' }); SX.ally('gunner', x0, y + 0.7, { name: 'Rotter Crown' }); this.later(() => Game.msg(f.ledger_use === 'blackmail' ? 'SAINT ROT (megaphone): "The Saint pays his debts! Reluctantly! CROWNS, FORWARD!"' : 'ROTTERS: "For the champ! For the crown!"', 0xff4fb0), 2.5); }
      i++;
    }
    if (sworn('ward')) {
      for (const e of Game.enemies) if (!e.dead && !e.boss && !e.ally && e.y > 23 && e.y < 32) { e.destroy(); e.dead = true; }
      Game.enemies = Game.enemies.filter(e => !e.remove);
      this.later(() => Game.msg('The Ward stands down Helix security. The hall ahead is empty.', 0xffd040), 3);
    } else {
      const n = 1 + squads.length * 2;
      for (let k = 0; k < n; k++) { const e = Game.spawnEnemy('trooper', 21.5 + (k * 1.7) % 8, 25.5 + (k % 3), { name: 'Helix Security' }); e.alert(); }
      this.later(() => Game.msg('Helix security pours out of the hall. The lobby becomes a street fight.', 0xff8040), 2);
    }
  },
  // ---------------- Wall lift ----------------
  wallLift() {
    SX.cine(['The Wall lift is a glass box bolted to the outside of the levee.', 'It climbs. Rustline drops away under you: container stacks, the clinic\'s green sign, the canal like a cut.', 'Sixty metres. The rinse falls past the glass, and then, for the first time in your life, it falls below you.', 'The doors open on silence. Fountains. String music. Somebody\'s roses.', 'Nobody here looks down.'], { title: 'THE WALL LIFT', onEnd: () => { SX.title('THE TERRACE', 'Above the Wall'); this.objective('Councillor Aubade\'s garden supper is to the west.'); } });
  },
  tick(dt) {
    const f = Game.flags, id = Game.level && Game.level.def.id; if (!Game.player || Game.preview) return;
    if (f.vigil) this.vigilTick(dt);
    if (f.raid) this.raidTick(dt);
    if (id === 'rustline') {
      if (!f.fenn_near && (f.meds_okoro || f.meds_vance) && f.lem_held && !f.tracker_dead) f.fenn_near = true;
      if (f.fenn_near && !f.fenn_rust_done && nearPlayer(22.5, 12.5, 4.5) && Game.state === 'play' && !f.vigil) this.fennChase(false);
    }
    if (id === 'market' && f.met_tally && !f.fenn_market_done && Game.state === 'play') {
      const p = Game.player; if (p.x > 14 && p.x < 26 && p.y > 0.5 && p.y < 5.8 && (!f.tracker_dead || f.patron_heard)) this.fennMarket();
    }
    if (id === 'tower' && f.kade_traced && !f.trace_door) { f.trace_door = true; f.card_helix = true; Game.openLockedDoorsByFlag('card_helix'); this.later(() => Game.msg('Your trace hums: the Core maintenance bus. The executive door will open for you.', 0x40e0ff), 3); }
  }
});
// deferred: never destroy an enemy inside its own damage() call
Bus.on('hit', (e) => { if (e && e.isFenn && !e.dead && !e.fennYield && e.hp < e.maxHp * 0.3) { e.fennYield = true; Story.later(() => { if (!e.dead) Story.fennDown(e, false); }, 0); } });

// ------------------------------------------------------------------
// Dialogue: new and reworked characters
// ------------------------------------------------------------------
Object.assign(DIALOGS, {
  fenn_rust: () => ({ name: 'CALLOWAY FENN', voice: 'fenn', start: 'a', nodes: {
    a: { text: () => `Courier 114? Calloway Fenn, Helix retrieval. ${Game.flags.sun_warned ? 'I see Sun warned you. Good man. Good noodles.' : 'Sergeant Vance was kind enough to tell me where you sleep.'} I\'m sorry about this. Truly. Will you come quietly? It\'s raining and I\'m told you\'re worth more alive.`, opts: [
      { t: 'Who are you, really?', go: 'who' },
      { t: 'Kade will flip your kill-switch the day you\'re done.', check: ['NRV', 6], go: 'doubt', act: () => Story.flag('fenn_doubt') },
      { t: 'No.', go: 'run' }] },
    who: { text: 'Courier 009, once. Same chip as you, same little light. Now I collect the ones who wander. Nothing personal. I have a retirement date.', opts: [{ t: 'Kade will flip your kill-switch the day you\'re done.', check: ['NRV', 6], go: 'doubt', act: () => Story.flag('fenn_doubt') }, { t: 'No.', go: 'run' }] },
    doubt: { text: '(For a moment the politeness slips.) ...He wouldn\'t. I have a date. (He adjusts his cuffs.) Go on, then. Today I didn\'t see you. Tomorrow I will.', opts: [{ t: 'Go.', go: null, act: () => Story.fennWithdraw('Tomorrow, courier.') }] },
    run: { text: () => Game.hasItem('bip') ? 'Pity. (Bip\'s little red light blinks in your pocket like a beacon.) Ah. Your drone is very loyal to me, apparently. Team: gently, please.' : 'Pity. Team: gently, please. They\'re worth more breathing.', opts: [{ t: 'Fight your way to the gate.', go: null, act: () => { const p = Game.player; Story.fennSquad(p.x + 2.5, 13.5, Game.hasItem('bip') ? 3 : 2); Story.fennWithdraw(); Story.objective('Break Fenn\'s team, then get through the Ward gate.'); } }] }
  } }),
  fenn_market: () => ({ name: 'CALLOWAY FENN', voice: 'fenn', start: 'a', nodes: {
    a: { text: () => `Hello again. ${Game.flags.patron_heard ? 'Your sleepy friend by the window sold you for the price of a drink.' : 'A man who snores for the Ward sent me a page.'} I\'m sorry. I\'d buy you one, but I\'m working.`, opts: [
      { t: 'Your locker says "retirement pending". It always will.', check: ['NRV', 5], show: () => !!Game.flags.fenn_doubt, go: 'doubt' },
      { t: 'Wen, get down!', go: 'fight' }] },
    doubt: { text: '(He looks at his hands for a long time.) ...Next time, then. If there is a next time. (He leaves his drink untouched.)', opts: [{ t: 'Let him go.', go: null, act: () => Story.fennWithdraw('Next time.') }] },
    fight: { text: 'Polite to the end. Team?', opts: [{ t: 'Fight.', go: null, act: () => { Story.fennSquad(19.5, 5.5, Game.flags.patron_heard ? 3 : 2); Story.fennWithdraw('I\'ll see you downstairs, courier.'); } }] }
  } }),
  fenn_down: () => ({ name: 'CALLOWAY FENN', voice: 'fenn', start: 'a', nodes: {
    a: { text: 'Hah. (He sits down hard against the wall, hand pressed to his side.) Well. That\'s the job done, I suppose. One way or the other. I\'m sorry about the door, Doctor.', opts: [
      { t: 'You\'re a courier too, Fenn. Same chip. Same leash.', go: 'same' },
      { t: 'Finish it.', go: 'kill' }] },
    same: { text: '...Courier 009. I carried hearts for the Terrace hospitals. Literal ones, in boxes. I was going to retire somewhere dry. (He laughs, and it hurts.) He\'s going to flip my switch, isn\'t he.', opts: [
      { t: 'Walk away. Go somewhere he can\'t find you.', go: 'spare', act: () => { Story.flag('fenn_state', 'spared'); Story.quest('fenn', 'spared'); Game.giveItem('exec_code', 1); Story.flag('card_helix'); Story.rep('lantern', 5); } },
      { t: 'Finish it.', go: 'kill' }] },
    spare: { text: 'Then take this. Kade\'s executive code, from the last job I did him right. It opens the Core door, no Black Card, no swipe log. (He stands, carefully.) Thank you, courier. Nobody\'s said no to me in years.', opts: [D.bye('Go.')], enter: () => {} },
    kill: { text: '(He nods, like you\'ve agreed on a fee.) Fair. Sorry about all of it.', opts: [{ t: '...', go: null, act: () => { Story.flag('fenn_state', 'killed'); Story.quest('fenn', 'killed'); Game.npcToEnemy('fenn', 'trooper', { name: 'Calloway Fenn', hpMul: 0.05 }); const e = Game.enemies[Game.enemies.length - 1]; if (e) e.damage(999, 'phys', 'player'); } }] }
  }, onClose: () => { if (Game.flags.fenn_state === 'spared') removeNpc('fenn'); } }),
  preacher: () => ({ name: 'BROTHER LUMEN', voice: 'lumen', start: () => Game.flags.communion ? 'after' : Game.flags.met_lumen ? 'ask' : 'a', nodes: {
    a: { enter: () => Story.flag('met_lumen'), text: 'They rinse their sins down on us and call it WEATHER! The Bloom is not a plague, friend, it is a second birth! Below us sleeps the Mother, and when she wakes, the Wall falls like wheat!', opts: [{ t: 'And the shamblers?', go: 'b' }, { t: 'What do you want, Brother?', go: 'ask' }, D.bye('Right.')] },
    b: { text: 'The unheld. The ones the Ward locked in alone. Do not blame the song for the cage, friend. Listen to it with someone\'s hand in yours, and you will not shamble. You will SING.', opts: [{ t: 'What do you want, Brother?', go: 'ask' }, D.bye()] },
    ask: { text: () => `Communion. The Evergreen freight goes up through the lift on the east side of the plaza. Medicine for the Lid. One vial of ours in their crate, Messenger${Game.player.mutated ? ', Prophet' : ''}, and the Terrace learns to sing like we do.`, opts: [
      { t: 'Give me the vial.', show: () => !Game.hasItem('culture') && !Game.flags.communion, go: 'take', act: () => { Game.giveItem('culture', 1); Story.quest('communion', 'start'); } },
      { t: 'Hand that vial over. You\'re not poisoning anyone.', check: ['STR', 5], go: 'stop', act: () => Story.communion('stopped') },
      D.bye('Not today.')] },
    take: { text: 'Bless you. East side of the plaza, the freight terminal with the green light. They\'ll never look. Nobody up there ever looks.', opts: [D.bye()] },
    stop: { text: '(You crush the wax in your fist. Green runs between your fingers and dies in the rain.) You... You have killed a hymn. The Second Birth will remember your face, Messenger.', opts: [D.bye()] },
    after: { text: () => ({ helped: 'It rises. Do you feel it? Up, up, into their gardens. Hallelujah.', swapped: 'Water. You gave them WATER. (He sniffs it.) ...And you kept something, didn\'t you. I can smell it on you.', stopped: '...' })[Game.flags.communion] || '...', opts: [D.bye()] }
  } }),
  freight: () => ({ name: 'FREIGHT LIFT // TERRACE LINE', voice: 'terminal', start: 'a', nodes: {
    a: { text: () => Game.flags.communion ? 'SHIPMENT SEALED. NEXT LIFT: 03:14.' : 'FREIGHT TAG: EVERGREEN / TERRACE / DO NOT OPEN / DO NOT LOOK.\nThe crates are cold to the touch and hum faintly.', opts: [
      { t: 'Slip Lumen\'s vial into the shipment.', show: () => Game.hasItem('culture') && !Game.flags.communion, go: 'help', act: () => Story.communion('helped') },
      { t: 'Open an Evergreen crate and swap the vial for water.', check: ['TEC', 5], show: () => Game.hasItem('culture') && !Game.flags.communion, go: 'swap', act: () => Story.communion('swapped') },
      { t: 'Smash the vial on the deck.', show: () => Game.hasItem('culture') && !Game.flags.communion, go: 'stop', act: () => Story.communion('stopped') },
      D.bye('Leave.')] },
    help: { text: 'The vial goes in between two cold ampoules. Nobody up there ever looks.', opts: [D.bye()] },
    swap: { text: 'You crack a crate. EVERGREEN BATCH 3301. Under the label, something green moves, slow and familiar. It\'s Bloom. Tamed, farmed, watermarked Bloom. You pocket an ampoule and leave water in its place.', opts: [D.bye('...')] },
    stop: { text: 'Green glass, green rain. A Ward drone hovering by the lift blinks approvingly and logs your face as "helpful".', opts: [D.bye()] }
  } }),
  marrow: () => ({ name: 'DR. ILSE MARROW', voice: 'marrow', start: () => Game.flags.met_marrow ? (Game.hasItem('sample') ? 'sample' : 'again') : 'intro', nodes: {
    intro: { enter: () => Story.flag('met_marrow'), text: 'Stop! Lower the weapon. ...You\'re the courier. Kade\'s courier. Do you know what you carried? The override key for the Tower Core. I put it in your head myself. I put something in your coffee first.', opts: [{ t: 'You drugged me.', go: 'drug' }, { t: 'Explain. Slowly.', go: 'core' }] },
    drug: { text: 'Yes. And I didn\'t ask. A courier\'s implant is the only thing that crosses the Wall unscanned, and I was out of time. I am sorry. I\'ll be sorry in data, later, at length. (Your chip clicks. A sealed note unlocks.)', opts: [{ t: 'Play the note.', go: 'note' }] },
    note: { text: '(Her own voice, recorded, behind your ear:) "If you\'re hearing this, you made it, and you hate me. Fair. Rook was meant to bring you to me so I could explain. The key is bound to you alive. Don\'t let them take you dead."', opts: [{ t: 'Explain the key.', go: 'core' }] },
    core: { text: 'The Core is a broadcast engine. The Purge stops every Bloom cell in the city. Every shambler. Every Bloomborn. Every infected child in Rustline. The confirm screen says 41,882. It only counts the registered.', opts: [{ t: 'Is there another way?', go: 'cure' }] },
    cure: { text: 'With tissue from the Mother, the original grammar, I can tune the signal into a cure: stop the translation, keep the mind. Her tissue has sealed the lift to the Tower. She sleeps east.', opts: [
      { t: 'You knew turners keep their minds if they\'re held. Log 7.', show: () => !!Game.flags.log7_read, go: 'log7' },
      { t: 'You enrolled Juno Okoro.', show: () => !!Game.flags.juno_known, go: 'juno' },
      { t: 'Give me what I need.', go: 'spike', act: () => { Game.giveItem('dataspike', 1); Story.quest('marrow', 'met'); Story.quest('mother', 'start'); Game.giveItem('medkit', 2); } }] },
    log7: { text: 'Year nine. Ninety-four percent held, three percent alone. Kade countersigned "do not publish". The curfew law came the next year. I wrote the number down. I didn\'t say it out loud. That is the whole of my crime, and it is enough.', opts: [{ t: 'Give me what I need.', go: 'spike', act: () => { Game.giveItem('dataspike', 1); Story.quest('marrow', 'met'); Story.quest('mother', 'start'); Game.giveItem('medkit', 2); } }] },
    juno: { text: 'I did. Seventeen. Fee four thousand. Guardian absent: her mother was working a double at a clinic with no licence. I signed her in with this hand. Everything since is me trying to pay it back.', opts: [{ t: 'Give me what I need.', go: 'spike', act: () => { Game.giveItem('dataspike', 1); Story.quest('marrow', 'met'); Story.quest('mother', 'start'); Game.giveItem('medkit', 2); } }] },
    spike: { text: 'The Data Spike. It opens the Core. It also holds the rest of your route log; it will play when your implant\'s ready. (She hesitates.) When it does... Rook was my partner. Is. Please let him explain.', opts: [{ t: 'What if I can\'t get the sample?', go: 'nosample' }, D.bye('I\'ll be back.')] },
    nosample: { text: 'Then the Core can only kill. Or listen to the Bloomborn: they say the Mother can be sung to. I am a scientist. I think that is mysticism. I very much hope I am wrong.', opts: [D.bye()] },
    again: { text: () => Game.flags.rook_truth_source ? 'You know about the bridge. (She takes off her glasses.) He went into December water after you. He hasn\'t slept since. That doesn\'t fix it. It\'s just true.' : 'The Mother\'s chamber is far east. The Bloomborn camp is south. Be careful, courier.', opts: [D.bye()] },
    sample: { text: 'Is that... yes. Yes! I can work with this. Take it to the Core. Choose the cure. Please. I\'ll meet you up there, one way or another.', opts: [D.bye('We\'ll see.')] }
  }, onClose: () => { if (Game.hasItem('dataspike') && !Game.flags.spike_beat) { Game.flags.spike_beat = true; Story.later(() => Story.shard(5, () => Story.later(() => Story.fennRaid(), 0.8)), 0.5); } } }),
  elder: () => ({ name: 'ELDER SOUGH', voice: 'elder', start: () => Game.flags.met_elder ? 'again' : 'intro', nodes: {
    intro: { enter: () => Story.flag('met_elder'), text: () => Game.flags.hush_saved ? 'Hhhhhh... the soft one who saved Hush. Our camp is yours. We heard your steps in the water days ago.' : 'Hhhh. A soft one with a gun. Speak slowly, before the young ones decide you are food.', opts: [{ t: 'Tell me about the Mother.', go: 'mother' }, { t: 'Who are the Bloomborn?', go: 'who' }, { t: 'Who were you?', go: 'past' }] },
    who: { text: 'Those who were held when they turned. We remember being soft. Some of us miss it. We wear cloth masks so you do not have to look at what you would become.', opts: [{ t: 'Tell me about the Mother.', go: 'mother' }, { t: 'Who were you?', go: 'past' }] },
    past: { text: 'I was a technician at Lazarus Pump 3. Year zero. I was afraid, and alone, and dying in the flood. She held me. I was the first one she held. I was very young then. I was many things.', opts: [{ t: 'Who is she, Sough?', go: 'name' }, { t: 'Tell me about the Mother.', go: 'mother' }] },
    name: { text: () => Game.flags.juno_known ? 'You know already. Juno. Seventeen. Her mother sits at strangers\' bedsides three districts up and does not know. I never told her. I was afraid of what a mother does with that.' : 'She was a girl with a laugh too big for the lab. That is all I will say. Some names should be given back by the one who carries them.', opts: [{ t: 'Tell me about the Mother.', go: 'mother' }] },
    mother: { text: 'She dreams, and her dreams are the Bloom. Thirty-one years asleep, because waking means hearing everyone at once. When the Ward burns the Drain she dreams in fire, and shamblers rise. Kill her and the Bloom goes wild. Sing to her, and she gives freely.', opts: [
      { t: 'I have a Song-Stone from Hush.', show: () => Game.hasItem('song'), go: 'stone' },
      { t: 'The Bloomborn trust me. May I have a stone?', show: () => !Game.hasItem('song') && repAtLeast('bloom', 'trusted'), go: 'give', act: () => { Game.giveItem('song', 1); Story.flag('song_stone_source', 'sough'); } },
      { t: 'I need a Song-Stone. Please.', check: ['NRV', 6], show: () => !Game.hasItem('song'), go: 'give', act: () => { Game.giveItem('song', 1); Story.flag('song_stone_source', 'sough'); Story.rep('bloom', 10); } },
      { t: 'Give me a stone, or I take one.', check: ['STR', 7], show: () => !Game.hasItem('song'), go: 'give', act: () => { Game.giveItem('song', 1); Story.flag('song_stone_source', 'sough'); Story.rep('bloom', -15); } },
      { t: 'I\'ll do what I have to.', go: 'warn' }] },
    stone: { text: 'Then go to her chamber and hold the stone high. She will hear. Hhhh... and if she offers you the Gift, think. It is forever. I would know.', opts: [D.bye()] },
    give: { text: 'Take it. A word of her grammar, carved from her chamber. Warm. It hums near your ear. Do not make us regret this.', opts: [D.bye()] },
    warn: { text: 'Then you will make an enemy of a dreaming girl. Go, soft one.', opts: [D.bye()] },
    again: { text: () => Game.flags.mother_calm ? 'She sleeps quieter. I was ready to die beside her. I am... surprised to be ready to live.' : 'The Mother waits east. The water knows your steps.', opts: [{ t: 'Who were you?', show: () => !Game.flags.sough_past, go: 'past', act: () => Story.flag('sough_past') }, D.bye()] }
  } }),
  bloomkin: () => ({ name: 'BLOOMBORN', voice: 'hush', start: 'a', nodes: { a: { text: () => pick(['Hhhh... soft one. You smell of rain and gunsmoke.', 'Do not step on the pods. They are our children.', 'The Ward poured fire down the pipes on the Red Night. We remember.', 'She\'s dreaming quieter tonight. Someone\'s coming down.', Game.flags.lem_held === 'stayed' ? 'The new one, Lem, will not stop talking. We like him. Please make him stop.' : 'SOFT ONES WELCOME. SPEAK SLOWLY. We wrote it on the wall for you.']), opts: [D.bye()] } } }),
  lem2: () => ({ name: 'LEM', voice: 'lem', start: 'a', nodes: { a: { text: () => Game.level.def.id === 'drain' ? 'Hey! HEY! It\'s you! I came down with the Bloomborn. Everything sings down here, but it\'s like a radio in another room. I can turn it down. You stayed, so I can turn it down.' : 'I\'m purple. Mostly. Okoro says I\'ll get used to it. I still owe Sun eleven creds. Don\'t tell him I\'m alive.', opts: [D.bye('Good to see you, Lem.')] } } }),
  hush2: () => ({ name: 'HUSH', voice: 'hush', start: () => Game.flags.hush_gift ? 'after' : 'a', nodes: {
    a: { text: () => Game.flags.hush_saved ? 'Soft one! You came down to us. Hhhh. Take this: we grew it for you. It bites what you point it at.' : 'Hhhh... you left me with the loud ones. Others came. I do not trust you, soft one.', opts: [
      { t: 'Thank you, Hush.', show: () => !!Game.flags.hush_saved, go: 'after', act: () => { Story.flag('hush_gift'); Game.giveWeapon('bio', 2); Game.addAmmo('gel', 60); } }, D.bye()] },
    after: { text: 'Feed it gel and it will purr. Hhhh.', opts: [{ t: 'Who were you, Hush? Before?', show: () => !!Game.flags.hush_saved && !Game.flags.hush_ada, go: 'ada', act: () => Story.flag('hush_ada') }, D.bye()] },
    ada: { text: 'Eleven years ago I was a Rustline girl called Ada. I turned in a cupboard. Mama Okoro found me and held my hand until morning. I still go to the clinic, in a hood. She pretends not to know me. Hhh. She knows. We... I... am a person. Thank you for asking.', opts: [D.bye()] }
  } }),
  okoro2: () => ({ name: 'MAMA OKORO', voice: 'okoro', start: () => Game.flags.mother_calm ? 'after' : Game.flags.mother_killed ? 'grave' : 'a', nodes: {
    a: { enter: () => { Story.flag('okoro_down'); if (!Game.flags.song_stone_source || Game.flags.song_stone_source === 'none') Story.flag('song_stone_source', 'okoro'); }, text: 'Thirty-one years I sat at every bedside in Rustline but hers. (Her hands are shaking. She makes them stop.) Is she in there, child? Does she hurt?', opts: [
      { t: 'She\'s tired. She hears everyone at once. Sing to her.', go: 'sing' },
      { t: 'Wait here. I\'ll go first.', go: null }] },
    sing: { text: 'Then I\'ll sing what I sang when she had fevers. I don\'t need a stone. I\'m her mother.', opts: [{ t: 'Go with her into the chamber.', go: null, act: () => { const m = Game.enemies.find(e => e.type === 'mother' && !e.dead); if (m) Story.later(() => { Dialog.speaker = m; Dialog.open(DIALOGS.mother('okoro'), m); }, 0.2); } }] },
    after: { text: () => Game.flags.okoro_met_juno ? 'She said "mama". After thirty-one years she said it like I\'d gone to the shop. (She laughs and it breaks in the middle.) Go on up, child. I\'m staying a while.' : 'She\'s sleeping. Good. Sleep is good for fevers.', opts: [D.bye()] },
    grave: { text: '(Okoro kneels in the dead tissue and does not look up. She is humming. She does not stop when you speak.)', opts: [D.bye()] }
  } }),
  mother: (via) => ({ name: 'THE BLOOM MOTHER', voice: 'mother', start: () => via === 'okoro' ? 'okoro' : Game.hasItem('song') ? 'a' : 'nostone', nodes: {
    nostone: { text: 'HHHHHHHHHHHH... (Her hundred eyes open. The chamber trembles. It is so LOUD in here.)', opts: [
      { t: 'Bring Okoro in. Let her mother sing.', show: () => !!npcById('okoro2'), go: 'okoro' },
      { t: 'Fight.', go: null, act: () => Game.wakeBoss() }] },
    a: { text: 'HHHHHHHMMMMMMMMMMMM... (A pressure in your skull, like a hundred radios. The Song-Stone burns cold in your hand. She is listening.)', opts: [
      { t: 'Raise the Song-Stone and sing.', go: 'sung', act: () => Story.motherCalm('stone') },
      { t: 'Let Okoro sing.', show: () => !!npcById('okoro2'), go: 'okoro' },
      { t: 'Attack.', go: null, act: () => Game.wakeBoss() }] },
    okoro: { enter: () => { SX.lullaby(); Story.motherCalm('okoro'); }, text: '(Okoro walks past you into the chamber. She doesn\'t hold up a stone. She just hums: "Hush now, the rain is only rain..." The hundred voices falter, one by one, until there is only one.)', opts: [{ t: '...', go: 'juno_okoro' }] },
    juno_okoro: { enter: () => { Story.flag('okoro_met_juno'); Story.quest('juno', 'done'); Story.rep('lantern', 10); }, text: '"...Mama? You came down. You never came down." / "I\'m here, baby. I\'m here. I\'m sorry it took me so long." / "It\'s okay. It\'s quieter when you sing. Can I sleep now? Will you stay?" / "I\'ll stay."', opts: [{ t: 'Wait. Let them have this.', go: 'sung' }] },
    sung: { enter: () => Story.junoClue('mother'), text: () => Game.flags.okoro_met_juno ? 'mmmmm... (Juno\'s voice, alone at last, sleepy:) "You brought her. Thank you, courier. Take what you need. Make it stop for everyone." (A tendril unfurls, offering a bulb of glowing tissue. Another hovers near your neck.)' : '...mmm. (Through the chorus, one voice, seventeen and scared and a little funny:) "Who are you? It\'s so loud. My name was Juno. I just wanted the fee for my mum\'s clinic." (A tendril offers a bulb of glowing tissue. Another hovers near your neck.)', opts: [
      { t: 'Take the tissue sample.', go: 'gift', act: () => { Game.giveItem('sample', 1); Story.onPickup('sample'); Story.flag('sample_taken'); } }] },
    gift: { text: 'mmmmmm... (The second tendril waits. The Gift: toxin resistance, regeneration, the Spore Burst. You would hear the city breathing. And the Bloom would be in you forever.)', opts: [
      { t: 'Accept the Gift.', go: 'mutate', act: () => { Game.mutate(); Story.flag('gift_taken'); Story.rep('bloom', 15); } },
      { t: 'Refuse, gently.', go: 'refuse', act: () => Story.flag('gift_refused') }] },
    mutate: { text: '(It feels like drowning in warm light. When it passes, you can hear the city breathing, all of it, at once. Somewhere in it, a girl says your name. Press Q for the Spore Burst.)', opts: [D.bye('...')] },
    refuse: { text: 'mmmm... (The tendril withdraws, unoffended. She sinks back into a slower dream. The lift tissue to the north withers open.)', opts: [D.bye()] }
  } }),
  rook2: () => ({ name: 'ROOK', voice: 'rook', start: () => { const f = Game.flags; if (f.rook_state) return 'again'; return f.rook_truth_source ? 'know' : 'confess'; }, nodes: {
    know: { enter: () => Story.rookSupplies(), text: '(He is standing between you and the lift. Of course he is.) ...You know. I can see it. You\'re looking at me like the bridge.', opts: [{ t: 'Why, Rook?', go: 'why' }] },
    confess: { enter: () => { Story.rookSupplies(); Story.flag('rook_truth_source', 'none'); Story.quest('bridge', 'confessed'); }, text: 'Before you go up. Marrow said tell them before she did. I didn\'t. So. Out loud. (He makes himself look at you.) I shot you. On Bridge 6. I\'m the one who put you in the canal.', opts: [{ t: 'Why?', go: 'why' }] },
    why: { text: 'Your chip lit green on the bridge. Six years in Helix security, I know what green means. I thought you\'d sold Marrow. I fired before I thought. Then I knew the key was in your head, and I went in after you. That\'s all of it.', opts: [
      { t: 'You came in after me. That counts. I forgive you.', go: 'forgive', act: () => { Story.flag('rook_state', 'forgiven'); Story.quest('bridge', 'forgiven'); Story.rep('lantern', 10); } },
      { t: 'You don\'t get forgiven. Hold the lift.', go: 'reject', act: () => { Story.flag('rook_state', 'rejected'); Story.quest('bridge', 'rejected'); } },
      { t: 'You put me in the canal. I\'m putting you down.', go: 'kill' }] },
    forgive: { text: '(Something in his shoulders lets go.) ...Okay. Okay. I\'ll hold the lift. Labs west for the Black Card. Kade\'s at the Core, north. Whatever you choose up there, I\'m on your side of it.', opts: [{ t: 'Sit with me a minute first.', show: () => repAtLeast('lantern', 'trusted'), go: 'ladder' }, D.bye('Hold the lift.')] },
    ladder: { text: '(A Wall maintenance ladder, above the lobby glass. The rinse falls below you for once. Neither of you says anything for a while. He doesn\'t stand between you and anything.)', opts: [
      { t: 'Lean your shoulder against his.', go: 'ladder2', act: () => Story.flag('rook_tender', 'close') },
      { t: 'Bump his fist.', go: 'ladder2', act: () => Story.flag('rook_tender', 'friend') }] },
    ladder2: { text: () => Game.flags.rook_tender === 'close' ? '(He leans back. Just a little. "Lantern\'s lit," he says, very quietly, like it means something else.)' : '(He bumps back, solemn as an oath. "Lantern\'s lit," he says. It sounds like a promise.)', opts: [D.bye('Time to go up.')] },
    reject: { text: '(He nods. He doesn\'t argue. He turns to face the lift doors and does not say another word.)', opts: [D.bye()] },
    kill: { text: '(He doesn\'t draw. Then, when you do, he does. Old reflex.) "...I\'m sorry," he says. Again.', opts: [{ t: 'Fire.', go: null, act: () => { Game.npcToEnemy('rook2', 'punk', { name: 'Rook', hpMul: 4, npcKill: 'rook', spr: NPC_DEFS.rook2.spr, sprKey: 'npc_rook2' }); } }] },
    again: { text: () => ({ forgiven: 'Go. I\'ve got the lift. I\'ve got you.', rejected: '(He keeps his eyes on the lift doors.)' })[Game.flags.rook_state] || '...', opts: [D.bye()] }
  } }),
  kade: () => ({ name: 'DIRECTOR KADE', voice: 'kade', start: 'a', nodes: {
    a: { enter: () => { Story.quest('tower', 'kade'); if (Game.flags.fenn_state === 'spared' && !Game.flags.fenn_switched) { Story.flag('fenn_switched'); Story.flag('fenn_dead_core'); } }, text: () => `${Game.flags.fenn_switched && !Game.flags.fenn_line_seen ? '(Kade lowers a finger from his cuff. Somewhere far below, a polite man stops mid-step.) Mr. Fenn has retired. ' : ''}Courier 114, home at last. You have something of mine in your head and Marrow\'s little spike in your pocket. Let\'s skip the drama. Hand me the override and I\'ll make you the richest person below the clouds.`, opts: [
      { t: 'Why the Purge?', go: 'why' },
      { t: 'You signed Juno Okoro\'s consent form.', show: () => !!Game.flags.juno_known, go: 'juno' },
      { t: 'You\'re ninety-four. Evergreen. The Purge spares your Bloom.', show: () => !!Game.flags.evergreen_known, go: 'evergreen' },
      { t: 'Your Rotters\' Ledger. You fund the gangs that steal your own meds.', show: () => Game.hasItem('ledger'), go: 'ledger' },
      { t: 'Deal. Give me a corner office.', go: 'sell' },
      { t: 'No deal.', go: 'fight' }] },
    why: { text: 'Because a city that sings cannot be owned. The Bloom made them a people. People unionise. People vote. A signal fixes all that by Tuesday. It is not personal; it is quarterly.', opts: [{ t: 'Deal. Give me a corner office.', go: 'sell' }, { t: 'No deal.', go: 'fight' }] },
    juno: { text: 'I sign a great many things. She was a line item. A remarkably productive one: thirty-one years of yield. Her mother should be proud.', opts: [{ t: 'Deal. Give me a corner office.', go: 'sell' }, { t: 'No deal.', go: 'fight' }] },
    evergreen: { text: 'Ninety-four, and I\'ve never looked better. Do you see now? The Purge doesn\'t end the Bloom. It ends the free Bloom. The rest has a subscription.', opts: [{ t: 'Deal. Give me a corner office.', go: 'sell' }, { t: 'No deal.', go: 'fight' }] },
    ledger: { enter: () => { if (!Game.flags.ledger_use) Story.useLedger('kade'); }, text: '...Where did you get that. (His guards glance at each other. Two of them lower their rifles and back away.)', opts: [{ t: 'It\'s over, Kade.', go: 'fight', act: () => Story.flag('kade_exposed') }] },
    sell: { text: 'Excellent. A sensible courier. Give me the spike... There. The elevator is to your left. Your new life starts on floor ninety. The blinds are very good.', opts: [{ t: 'Take the elevator.', go: null, act: () => { Story.flag('kade_deal', 'accepted'); Story.ending('sell'); } }] },
    fight: { text: () => Game.flags.ledger_use === 'aubade' ? 'Pity. Warden protocol: eng-- (a red light blinks on his cuff) ...The board has restricted my clearance? AUBADE. Fine. Half a Warden is plenty.' : 'Pity. Warden protocol: engage.', opts: [{ t: 'Fight.', go: null, act: () => { Story.flag('kade_deal', 'refused'); Game.kadeFight(); Story.weakenWarden(); } }] }
  } }),
  // ---------------- the Terrace ----------------
  aubade: () => ({ name: 'COUNCILLOR AUBADE', voice: 'aubade', start: () => Game.flags.met_aubade ? 'b' : 'a', nodes: {
    a: { enter: () => { Story.flag('met_aubade'); Story.quest('terrace', 'done'); }, text: 'Oh! A guest from downstairs. How thrilling. Ines Aubade. Do sit, the soup is cold on purpose. You must be Kade\'s missing courier. You look exactly as damp as I imagined.', opts: [{ t: 'Downstairs?', go: 'down' }, { t: 'You\'re on Helix\'s board.', go: 'board' }] },
    down: { text: 'The Sprawl, darling. I\'ve never been. One hundred and thirty-one years and never once below the Wall. I hear it\'s very lively.', opts: [{ t: 'You\'re on Helix\'s board.', go: 'board' }] },
    board: { text: 'One of seven. Kade is another. He wants the Purge for the quarter. I want his chair for the century. We are, you see, natural allies, you and I. Bring me something that ends him and I\'ll do the rest.', opts: [{ t: 'Something else.', go: 'b' }] },
    b: { text: 'More wine? It\'s from a vineyard that\'s been dead for forty years. We keep it alive. We keep everything alive.', opts: [
      { t: 'Here. Saint Rot\'s Ledger. Helix pays the Rotters to rob its own medicine.', show: () => Game.hasItem('ledger') && (!Game.flags.ledger_use || Game.flags.ledger_use === 'kade'), go: 'ledger', act: () => { Game.flags.ledger_use = null; Story.useLedger('aubade'); } },
      { t: 'I have an Evergreen ampoule. I know what\'s in it.', show: () => Game.hasItem('evergreen') && !Game.flags.aubade_leverage, go: 'leverage', act: () => { Story.flag('aubade_leverage'); Story.flag('card_helix'); Story.flag('evergreen_known'); Game.openLockedDoorsByFlag('card_helix'); } },
      { t: 'What is Evergreen made of?', show: () => !Game.flags.aubade_eg, go: 'eg', act: () => { Story.flag('aubade_eg'); Story.flag('evergreen_known'); } },
      { t: 'Come to the railing. Look down. Once.', check: ['NRV', 6], show: () => !Game.flags.aubade_looked, go: 'look', act: () => Story.flag('aubade_looked') },
      D.bye('Enjoy your supper.')] },
    ledger: { text: '(She reads three pages, very slowly, and smiles like a cat at a closed door.) Oh, Kade. Oh, you dear tedious man. The board meets in ten minutes. His Warden clearance will be gone in eleven. Go and have your little fight, darling.', opts: [D.bye()] },
    leverage: { text: '...Put that away before the guests see. (Quick, cold, then gracious again.) Here. The board\'s override for the Core door. Consider it a gift between friends who will never mention this.', opts: [D.bye()] },
    eg: { text: 'Bloom, darling. Tamed, farmed, watermarked. Everyone up here knows and nobody says. The Purge skips the watermark. Did you think it was medicine? It\'s real estate.', opts: [{ t: 'Something else.', go: 'b' }] },
    look: { text: '(She comes to the railing. She looks. For a long moment the gracious face does nothing at all.) ...It\'s very wet. (She goes back to her table. She doesn\'t touch her wine again.)', opts: [D.bye()] }
  } }),
  pharmacist: () => ({ name: 'EVERGREEN PHARMACIST', voice: 'resident', start: 'a', nodes: { a: { text: () => pick(['Renew before you notice! Is your subscription current? You look... current-adjacent.', 'Evergreen, monthly. Side effects include: more months.', 'We don\'t carry Stillwater, sorry. That\'s a downstairs product.']), opts: [{ t: 'What\'s actually in it?', check: ['NRV', 5], go: 'b' }, D.bye()] }, b: { enter: () => Story.flag('evergreen_known'), text: '(She checks that nobody is listening.) Tissue. From a farm under Pump 3. Don\'t ask me whose. I don\'t ask. I renew.', opts: [D.bye()] } } }),
  resident1: () => ({ name: 'TERRACE RESIDENT', voice: 'resident', start: 'a', nodes: { a: { text: () => pick(['Downstairs? I hear it\'s very lively.', 'Grandmother turns 140 on Sunday. She\'s thinking of having children.', 'Do you need an umbrella? Nobody here has been rained on in thirty years. We all still carry one.']), opts: [D.bye()] } } }),
  resident2: () => ({ name: 'TERRACE RESIDENT', voice: 'resident', start: 'a', nodes: { a: { text: () => pick(['The Wall keeps us well. It says so on the poster, and the poster is very well made.', 'Ambient singing from below again last night. I filed a ticket. They increased the rain. Lovely service.', 'Windows face inward here. To the gardens. Why would anyone face out?']), opts: [D.bye()] } } }),
  resident3: () => ({ name: 'SUPPER GUEST', voice: 'resident', start: 'a', nodes: { a: { text: () => pick(['Ines collects people. Last month it was a cellist. You\'re much damper than the cellist.', 'Kade? Ghastly man. Wonderful returns.', 'Funerals up here are catered. You simply must come to one, they\'re so rare.']), opts: [D.bye()] } } }),
  gardener: () => ({ name: 'GARDENER', voice: 'citizen1', start: 'a', nodes: {
    a: { text: () => repAtLeast('lantern', 'trusted') ? 'Water the roses, not the people. (Lower:) Lantern\'s lit, friend. Chalk under the bench, east side. Take these, I nick them from the pharmacy.' : 'Water the roses, not the people. That\'s the rule up here. I come up on the service lift at five and go down at nine. Twelve hours of not looking down.', opts: [{ t: 'Thanks.', show: () => repAtLeast('lantern', 'trusted') && !Game.flags.gardener_gift, go: null, act: () => { Story.flag('gardener_gift'); Game.giveItem('medkit', 2); } }, D.bye()] }
  } })
});
Object.assign(Story, {
  communion(kind) {
    const f = Game.flags; if (f.communion) return;
    f.communion = kind; Game.takeItem('culture'); this.quest('communion', kind);
    if (kind === 'stopped') { this.rep('ward', 15); f.second_birth_hostile = true; this.later(() => { const n = npcById('preacher'); if (n) { Game.npcToEnemy('preacher', 'punk', { name: 'Brother Lumen', spr: NPC_DEFS.preacher.spr, sprKey: 'npc_preacher', hpMul: 1.5 }); for (let i = 0; i < 2; i++) { const e = Game.spawnEnemy('punk', n.x + i - 0.5, n.y + 1, { name: 'Second Birth Zealot', spr: SECOND_BIRTH_SPR, sprKey: 'second_birth' }); e.alert(); } f.lumen_gone = true; Game.msg('LUMEN: "Heretic! Brothers, sisters, she wakes, WE RISE!"', 0xc0ff60); } }, 1); }
    if (kind === 'helped') { this.rep('bloom', 5); this.rep('ward', -10); }
    if (kind === 'swapped') { Game.giveItem('evergreen', 1); f.evergreen_known = true; Game.gainXp(80); }
  },
  rookSupplies() { if (Game.flags.rook_tower) return; Story.flag('rook_tower'); Game.giveItem('medkit', 2); Game.addAmmo('cells', 60); Game.addAmmo('bullets', 60); },
  motherCalm(src) {
    const f = Game.flags; if (f.mother_calm) return;
    if (src === 'stone') Game.takeItem('song');
    f.mother_calm = true; f.mother_done = true; f.mother_state = 'sung'; if (src === 'okoro') f.song_stone_source = 'okoro';
    this.quest('mother', 'calm'); Game.openLockedDoorsByFlag('mother_done'); this.rep('bloom', 25); Game.gainXp(400);
    const m = Game.enemies.find(e => e.type === 'mother' && !e.dead); if (m) m.friendly = true;
    FX.flash = 0.4; FX.flashCol = [0.8, 1, 0.5];
  },
  weakenWarden() {
    const w = Game.enemies.find(e => e.type === 'warden' && !e.dead); if (!w) return;
    if (Game.flags.ledger_use === 'aubade') { w.maxHp = Math.round(w.maxHp * 0.5); w.hp = Math.min(w.hp, w.maxHp); w.name = 'Helix Warden (HALF POWER)'; }
  }
});
