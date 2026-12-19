// ===================================================================
// Lore (w1): memory shards, Kade's chip calls, terminals, street gossip,
// new NPC definitions.
// ===================================================================

// ---------------- new NPCs ----------------
Object.assign(NPC_DEFS, {
  fenn: { name: 'Calloway Fenn', voice: 'fenn', spr: { kind: 'humanoid', skin: '#c8a080', cloth: '#3a4048', cloth2: '#1a1c20', coat: '#5a5048', bulk: 1.05, hair: '#3a3028', collar: '#e0e0e0', eyes: '#202020', headShape: 'long', belt: '#202020', gun: 'pistol' } },
  lem2: { name: 'Lem (Bloomborn)', voice: 'lem', spr: { kind: 'humanoid', skin: '#8a80a0', cloth: '#5a5040', cloth2: '#3a3020', bulk: 0.9, spots: '#c0ff60', eyes: '#d0ff80', hood: '#4a4030', headShape: 'wedge' } },
  okoro2: { name: 'Mama Okoro', voice: 'okoro', spr: NPC_DEFS.okoro.spr },
  aubade: { name: 'Councillor Aubade', voice: 'aubade', spr: { kind: 'humanoid', skin: '#f0d8c8', cloth: '#e8e4d8', cloth2: '#c8c0b0', coat: '#f4f0e8', bulk: 0.9, hair: '#f0f0f0', collar: '#d0b060', eyes: '#3a3a3a', headShape: 'long', scarf: '#d0b060' } },
  pharmacist: { name: 'Evergreen Pharmacist', voice: 'resident', spr: { kind: 'humanoid', skin: '#f0d0b8', cloth: '#f0f8f4', cloth2: '#a0c0b0', coat: '#ffffff', bulk: 0.95, hair: '#202020', visor: '#40ffa0', headShape: 'box' } },
  resident1: { name: 'Terrace Resident', voice: 'resident', spr: { kind: 'humanoid', skin: '#f0d8c0', cloth: '#d8d0e8', cloth2: '#a090b0', bulk: 1.0, hat: '#e8e0f0', eyes: '#303030', headShape: 'dome', scarf: '#c0a0ff' } },
  resident2: { name: 'Terrace Resident', voice: 'resident', spr: { kind: 'humanoid', skin: '#e8d0c0', cloth: '#e0e8d0', cloth2: '#90a080', bulk: 1.1, hair: '#e0e0e0', eyes: '#303030', headShape: 'skull', coat: '#c8d0b8' } },
  resident3: { name: 'Supper Guest', voice: 'resident', spr: { kind: 'humanoid', skin: '#f4e0d0', cloth: '#f0e0d0', cloth2: '#b09080', bulk: 0.9, hair: '#ffe0a0', eyes: '#303030', headShape: 'wedge', collar: '#ffffff' } },
  gardener: { name: 'Gardener', voice: 'citizen1', spr: { kind: 'humanoid', skin: '#7a4a32', cloth: '#4a5a30', cloth2: '#2a3020', bulk: 1.0, hat: '#6a6040', eyes: '#202020', headShape: 'box', apron: '#5a4030' } }
});
NPC_DEFS.preacher.name = 'Brother Lumen';
NPC_DEFS.beggar.voice = 'lem';
NPC_DEFS.elder.voice = 'elder';
for (const k of ['resident1', 'resident2', 'gardener']) NPC_DEFS[k].wander = true;
CROWD_LINES.push('lanterns lit lanterns lit', 'the rinse runs downhill', 'stillies went up again', 'she was held, she came back', 'second siren is early', 'don\'t turn alone');

// ---------------- memory shards ----------------
const SHARDS = {
  1: { title: 'SHARD 1 // THE CANAL', lines: () => [
    'Cold. That is the first thing. Cold, and falling.',
    'The water closes over you like a door.',
    'Above you a paper lantern swings on a bridge rail. Red. Then dark. Then red.',
    'Behind your ear, something blinks.',
    'A shape breaks the surface. Hands. A rain cape spreading like a wing. A face you can\'t make out.',
    'Somebody is saying one word over and over. Breathe. Breathe. Breathe.'] },
  2: { title: 'SHARD 2 // THE OFFICE', lines: () => [
    'Floor ninety. Carpet so thick your boots go quiet.',
    'Director Kade doesn\'t look up. "Courier 114. Sit."',
    '"A quiet one. Cold samples, from Dr. Marrow\'s lab to a Ward field post below the Wall. In and out."',
    ({ cop: 'He reads your file aloud like a weather report. "Badge 4471. Refused a lawful burn order. I like people who once said no. Nobody believes them twice."', medic: 'He reads your file aloud like a weather report. "Four hundred Stillwater, skimmed over a year, for an unlicensed clinic. I know. Keep doing it. I like owning a reason."', runner: 'He reads your file aloud like a weather report. "Firmware intrusion, three counts. Helix doesn\'t prosecute talent. It hires it."', fighter: 'He reads your file aloud like a weather report. "Glasswater champion. You lost one fight in twelve years. The one I paid you to."' })[Game.player.bg] || 'He reads your file aloud like a weather report.',
    'Behind him, the blinds are shut. You wonder what the window faces.',
    '"It isn\'t personal," he says, to someone on another line. "It\'s quarterly."'] },
  3: { title: 'SHARD 3 // THE LAB', lines: () => [
    'Marrow\'s lab smells of burnt coffee and bleach.',
    'She pours you a cup. Her hands shake. She won\'t meet your eye.',
    '"Long night," she says. "Drink. It\'s cold out there."',
    'It tastes like pennies. The room tilts, politely.',
    'Something slides in behind your ear, cold, like a key into a lock.',
    'Very far away: "You\'re the only thing that crosses the Wall unscanned. I\'m so sorry. Rook will explain."'] },
  4: { title: 'SHARD 4 // THE GATE', lines: () => [
    'The bridge post. Rain like static on a dead channel.',
    Story.bg('cop') ? 'Sgt. Vance leans out of the booth with a tin of beans. "Four-four-seven-one. Hell." He knows your face. You were partners, once.' : 'Sgt. Vance leans out of the booth with a tin of beans. He looks at your face, and he knows it.',
    'He waves you through. He doesn\'t log it.',
    'Behind you, his pager buzzes. He reads it, and doesn\'t look at you again.',
    'Ahead, the bridge. A paper lantern on the rail. Someone waiting by it.'] },
  5: { title: 'SHARD 5 // THE BRIDGE', lines: () => [
    'Midnight. Mid-bridge. The canal is loud underneath you.',
    'A figure in a rain cape waits by the lantern. You know the way he stands: between you and the way out.',
    'Behind your ear, the chip flashes. Green. Green. Green. You didn\'t call anyone.',
    'He sees it. You watch him understand the wrong thing.',
    '"I\'m sorry," says Rook. And fires.',
    'The rail. The water. The lantern, swinging. Then hands. He comes in after you.'] },
  6: { title: 'SHARD 6 // THE LOG', lines: () => [
    'HELIX // DIRECTOR\'S LOG // 23:51 // Theft detected. Marrow lab. Cold store.',
    '23:58 // Remote ping to every courier on tonight\'s lab roster. 031. 077. 114.',
    '00:02 // 114 responds. Location: Bridge 6. Dispatch retrieval.',
    '00:04 // Shot registered on Bridge 6. Tracker degraded. Key bound to living courier. Retrieve. Do not kill.',
    'You never called anyone. Kade rang the bell, and Rook answered it.',
    'You never betrayed anybody.'] }
};
Object.assign(Story, {
  shardCount() { let n = 0; for (let i = 1; i <= 6; i++) if (Game.flags['shard' + i + '_seen']) n++; return n; },
  shard(n, onEnd) {
    const f = Game.flags;
    if (!Game.hasItem('shard' + n)) { Game.player.items['shard' + n] = 1; Game.flags['got_shard' + n] = true; }
    if (f['shard' + n + '_seen']) { if (onEnd) onEnd(); return; }
    f['shard' + n + '_seen'] = true; f.shards = this.shardCount();
    SX.sting(n === 5 || n === 6 ? 'reveal' : 'shard');
    FX.desat = 1; FX.warp = Math.max(FX.warp || 0, 0.6);
    const S = SHARDS[n];
    SX.cine(S.lines(), { title: S.title, desat: true, onEnd: () => {
      FX.desat = 0;
      Game.msg(`MEMORY SHARD ${n}/6 RECOVERED`, 0xc0c0c0);
      if (n === 5) this.learnRook('shard5');
      if (n === 6) { this.flag('shard6_seen'); Game.msg('You never betrayed anybody.', 0xffffff); }
      if (onEnd) onEnd();
    } });
  },
  learnRook(src) {
    const f = Game.flags;
    if (!f.rook_truth_source) { f.rook_truth_source = src; this.quest('bridge', 'known'); }
    (f.rook_sources || (f.rook_sources = {}))[src] = true;
  },
  // ---------------- Kade's chip calls: one per district ----------------
  kadeCall(kind) {
    const f = Game.flags; if (f['kcall_' + kind]) return; f['kcall_' + kind] = true;
    const bgLine = ({
      cop: ['You were Ward once. Badge 4471. You refused to burn a turning room, and Sergeant Vance took the commendation you lost.', 'I hire people who once said no. They are so easy to discredit.'],
      medic: ['You skimmed Stillwater from my cargo for a year. For Okoro\'s clinic. I knew from the first pill.', 'I let it run. Leverage is a kind of trust, 114.'],
      runner: ['You cracked my implant firmware at sixteen and spoofed your own tracker for eight months. Clever.', 'Marrow chose you because of the spoof. The night it failed was the night I needed it to.'],
      fighter: ['You threw the Glasswater title fight because I asked you to. Saint Rot bet everything on you.', 'His debt is how the Rotters came to work for me. You built my gang, 114. Thank you.']
    })[Game.player.bg] || ['You were nobody, and I made you a courier.', 'Remember who signed for you.'];
    const C = {
      offer: ['Courier 114. Director Kade, Helix BioDyne. You\'ve had a difficult week.', 'You are carrying company property, and I would like it back. That\'s all this is.', 'Walk to any Ward post, say your number, and this becomes a misunderstanding. Medical, back pay, a clean record.', 'Come home. All is forgiven. I\'ll call again.'],
      threat: ['114. You didn\'t come home. That\'s disappointing, and I don\'t enjoy being disappointed. It\'s bad for the quarter.', 'I\'ve hired a man named Fenn to collect you. He\'s very polite. He apologises.', 'He\'ll start with the clinic on Rustline. Mama Okoro, isn\'t it? Lovely woman. Unlicensed.', 'Think about who pays for your choices.'],
      fact: ['Down in the sewers, 114? Then let me tell you who you were, since nobody else will.'].concat(bgLine, ['Everybody has a price. I just keep the receipts.']),
      bargain: [`${Story.name()}. You see? I can learn a name, when it\'s worth it.`, 'There is a corner office on floor ninety with real windows. An Evergreen subscription. A long life. A very long one.', 'Bring me the key. Everybody gets bought. I\'m offering you the good price.', 'The Core is north. I\'ll be waiting. I\'m always waiting.']
    }[kind];
    SX.call({ name: 'DIRECTOR KADE // CHIP LINE', voice: 'kade', emo: 'smug', portrait: 'kade', lines: C, onEnd: () => {
      if (kind === 'offer' || kind === 'threat') this.later(() => this.chipMenu(), 0.6);
      if (kind === 'threat' && !f.kade_line_dead) this.later(() => this.quest('fenn', this.stage('fenn') ? this.stage('fenn') : 'start'), 1);
    } });
    if (Game.level && Game.level.def.id && (Game.npcs || []).some(n => (n.npc === 'rook' || n.npc === 'okoro' || n.npc === 'wen') && dist2(n.x, n.y, Game.player.x, Game.player.y) < 4)) {
      if (!f.kade_overheard) { f.kade_overheard = true; this.later(() => { Game.msg('Someone from the Lantern watches you take the call. Their face closes.', 0xffb040); this.rep('lantern', -5); }, 1); }
    }
  },
  // after a call: the chip menu. Netrunners can trace or kill Kade's line.
  chipMenu() {
    const f = Game.flags;
    if (!this.bg('runner') || f.kade_line_dead || f.chip_menu_done) return;
    f.chip_menu_done = true;
    Dialog.open({ name: 'CHIP // LINE TRACE', voice: 'terminal', start: 'a', nodes: {
      a: { text: 'CARRIER: HELIX EXEC 90-01. ENCRYPTION: QUARTERLY (LOL).\nThe line is still open in your skull. Your fingers itch.', opts: [
        { t: 'Kill the line. Burn the tracker while I\'m at it.', tag: 'Netrunner', go: 'kill', act: () => { f.kade_line_dead = true; f.tracker_dead = true; this.quest('fenn', 'lost'); Game.gainXp(60); } },
        { t: 'Trace it. Leave it open and follow it home.', tag: 'Netrunner', go: 'trace', act: () => { f.kade_traced = true; Game.gainXp(60); } },
        { t: 'Leave it.', go: null }] },
      kill: { text: 'CARRIER LOST. TRACKER: FLATLINED. The blinking behind your ear stops for the first time since the canal. It is very, very quiet.', opts: [D.bye('Good.')] },
      trace: { text: 'TRACE COMPLETE. ROUTE: HELIX TOWER // FLOOR 90 // DIRECTOR // CORE MAINTENANCE BUS. You now know a back door to the Core. Kade does not know you know.', opts: [D.bye('Good.')] }
    } });
  }
});

// ---------------- readable terminals and objects ----------------
const term = (name, pages, extra = {}) => () => {
  const nodes = {};
  pages.forEach((p, i) => { nodes['p' + i] = { text: p, opts: i < pages.length - 1 ? [{ t: 'Next.', go: 'p' + (i + 1) }, D.bye('Log off.')] : [D.bye('Log off.')] }; });
  return Object.assign({ name, voice: 'terminal', start: 'p0', nodes }, extra);
};
const TERMINALS = {
  rust_term: () => ({ name: 'WARD JUNCTION 7', voice: 'terminal', start: 'a', nodes: {
    a: { text: () => Game.flags.gate_open ? 'GATE 7: OPEN. Have a compliant day.' : 'WARD JUNCTION 7 // CHECKPOINT GATE CONTROL\nACCESS: RESTRICTED.\nCURFEW IN 10 MINUTES. STAY INSIDE. STAY ALONE. STAY SAFE.', opts: [
      { t: 'Jack in and open the gate.', check: ['TEC', 5], show: () => !Game.flags.gate_open, go: 'b', act: () => { Audio2.play('hack'); Story.flag('gate_open'); Story.flag('gate_hacked'); Story.flag('wall_method', 'hack'); Story.quest('gate', 'open'); Game.openLockedDoorsByFlag('gate_open'); Game.gainXp(60); } },
      D.bye('Log off.')] },
    b: { text: 'OVERRIDE ACCEPTED. GATE 7 CYCLING. FAULT LOGGED AS: WEATHER. (The Ward will never know.)', opts: [D.bye('Log off.')] } } }),
  depot_term: term('DEPOT TERMINAL // MANIFEST', ['CRATE 7-M: STILLWATER x400.\nTRACKER FITTED PER DIR. K.\nLET IT WALK.', 'NOTE (handwritten in the margin, in Rotter green): "they told us where it would be. they ALWAYS tell us where it\'ll be. who tells them??"']),
  okoro_cabinet: () => ({ name: 'OKORO\'S DRUG CABINET', voice: 'terminal', start: 'a', nodes: {
    a: { enter: () => { Story.flag('photo_seen'); if (!Game.hasItem('casebook')) { Game.player.items.casebook = 1; Game.msg('Got Okoro\'s Case Book', 0x80ff80); } }, text: 'Stillwater, gauze, a bottle of something labelled DON\'T. Behind the shelf, a photo taped face-in: a girl of seventeen in a clinic coat three sizes too big, laughing at whoever holds the camera.', opts: [{ t: 'Read the case book.', go: 'b' }, D.bye('Close the cabinet.')] },
    b: { text: '"Lem, day 40. Held his hand through the fever again. Still him. Do not write down why."\n"Ada, eleven years ago. Held her all night. She woke up purple and asked for soup. She visits in a hood. I pretend not to know her."', opts: [D.bye('Close the cabinet.')] } } }),
  tally_term: () => ({ name: 'TALLY\'S DECK', voice: 'terminal', start: 'a', nodes: {
    a: { enter: () => Story.flag('tally_term_read'), text: 'SALES LOG:\n"Sold: one Drain address. Buyer: polite man, courier haircut. Felt bad. Kept the money."\n"Sold: one rumour (courier, bridge, who fired). Price: premium."', opts: [
      { t: 'Plug your skull into his deck and decrypt your own route log.', tag: 'Netrunner', show: () => Story.bg('runner') && !Game.flags.shard5_seen, go: null, act: () => { Story.learnRook('netrunner'); Story.later(() => Story.shard(5), 0.2); } },
      D.bye('Log off.')] } } }),
  pitboard: term('GLASSWATER PIT BOARD', ['TONIGHT: THE CROWN vs WHOEVER\'S STUPID.\nODDS ON REQUEST.', () => Game.flags.saint_rot_state === 'rematch' ? 'CHALKED OVER, BIGGER: "THE CHAMP IS BACK. THE CROWN STILL CLICKS."' : 'SCRAWLED UNDERNEATH: "pit fighter threw that title fight. everybody knows. nobody says."']),
  marrow_term: () => ({ name: 'MARROW // RESEARCH LOG', voice: 'terminal', start: 'a', nodes: {
    a: { text: 'LOG 31: The Bloom is not a disease. It is a language. The cells talk, and Helix built a gun that can make them stop listening forever.\nLOG 32: Kade calls it the Purge. I call it a genocide with a launch button.', opts: [{ t: 'Next entry.', go: 'b' }, D.bye('Log off.')] },
    b: { text: 'LOG 40: The Mother is the first host. Her tissue is the original grammar: halt mutation, keep the mind. Without it, the Core can only kill.\n[ARCHIVE: LAZARUS / SEALED]', opts: [
      { t: 'Crack the sealed archive.', check: ['TEC', 4], go: 'c' },
      { t: 'Use the Data Spike\'s keys on the archive.', show: () => Game.hasItem('dataspike'), go: 'c' },
      D.bye('Log off.')] },
    c: { enter: () => Story.flag('log7_read'), text: 'LOG 7 (YEAR 9): Turners held by another person keep cognition at 94%. Alone, 3%. Recommend we do not publish. Countersigned: K.\n\n(Year 9. They knew. The curfew law came the year after.)', opts: [{ t: 'Open the Lazarus roster.', go: 'd' }, D.bye('Log off.')] },
    d: { enter: () => Story.junoClue('roster'), text: 'PROJECT LAZARUS // TRIAL ROSTER // YEAR 0\nVol. 01. Okoro, J. Age 17. Fee: 4,000 cr. Guardian absent. Approved.\nEnrolling physician: I. Marrow. Finance sign-off: D. Kade.', opts: [D.bye('...')] } } }),
  safe_note: term('NOTE ON THE SAFE ROOM WALL', ['Pinned with a scalpel, in Marrow\'s neat hand:\n"Rook, if the courier wakes up, tell them before I do. You owe them that."']),
  pump_plaque: term('BRASS PLAQUE', ['LAZARUS PUMP 3.\nCOMMISSIONED YEAR -1.\nNOBODY DIES HERE.', 'Underneath, scratched with something sharp, in Bloomborn script that glows faintly:\nSHE WAS SEVENTEEN.']),
  pipe_scratch: term('SCRATCHED INTO A PIPE', ['"Hush now, the rain is only rain."\n\n(Somebody hummed while they carved this. The grooves are uneven, like a tune.)']),
  // pirate radio sets: retune the area music to one of the spare tracks (combat still cuts in, then returns here)
  radio: () => {
    const ST = [['grind', 'KESSLER 88.1 // GRIND'], ['industrial', 'IRONWORKS 91.4 // INDUSTRIAL'], ['void', 'UNDERCROFT 94.0 // VOID'], ['dnb', 'GUTTER BASS 97.7 // FIGHT'], ['rave', 'STATIC RAVE 101.3 // RAVE']];
    const local = Game.level.def.music, now = Music.name === 'combat' ? Music.home : Music.name, cur = ST.find(x => x[0] === now);
    const tune = id => { Audio2.play('terminal'); Music.play(id, 1.2); };
    return { name: 'PIRATE RADIO', voice: 'terminal', start: 'a', nodes: { a: {
      text: () => 'A battered set wired to a car battery, dial lit amber. NOW PLAYING: ' + (cur ? cur[1] : 'LOCAL FEED') + '.',
      opts: [{ t: 'Back to the local feed.', show: () => now !== local, act: () => tune(local) },
        ...ST.filter(x => x[0] !== now).map(x => ({ t: 'Tune to ' + x[1] + '.', act: () => tune(x[0]) })),
        D.bye('Leave it.')] } } };
  },
  lantern_radio: () => ({ name: 'LANTERN RADIO // RELAY 3', voice: 'terminal', start: 'a', nodes: {
    a: { text: () => Game.flags.okoro_called ? 'RELAY 3: LINE OPEN. Okoro is on her way down. She asked for a lantern and her good shoes.' : 'A Lantern relay box, hung from a pipe with a chalked lantern on it. Old Wen\'s frequency, straight to the clinic.', opts: [
      { t: 'Call the clinic. Tell Okoro about Juno.', show: () => !!Game.flags.juno_known && !Game.flags.okoro_called && !Game.flags.mother_killed, go: 'b', act: () => Story.callOkoro() },
      { t: 'Call the clinic. Ask Okoro about the girl in the photo.', show: () => !Game.flags.juno_known && !!Game.flags.photo_seen && !Game.flags.okoro_called, go: 'c' },
      D.bye('Hang up.')] },
    b: { text: '"...Juno?" (A long, long silence on the line. Then something falls over in the clinic.) "Where. Tell me where, child. No. Don\'t tell me. I\'ll find her. I\'m coming down."', opts: [D.bye('We\'ll be at the chamber.')] },
    c: { text: '"The photo? Child, I\'m stitching a man\'s ear back on. That\'s my Juno. She\'s been gone thirty-one years. Why are you asking me this from a sewer?"', opts: [D.bye('No reason. Yet.')] } } }),
  kade_desk: term('DIRECTOR KADE\'S DESK', ['MEMO: Reminder: the Bloom is a supply problem, not a moral one.', 'COURIER CONTRACT (one of two hundred, filed alphabetically by leverage):\n"Courier 114. Below-Wall origin. Leverage: see file. Recruited personally."', 'A framed photo: the Lazarus launch, Year -1. A younger Kade cuts a ribbon. Someone beside him has been cut out with scissors. Only a hand in a clinic coat remains.', 'EVERGREEN // SUBSCRIBER: KADE, D. // AGE: 94 // STATUS: RENEWED']),
  lab_term: () => ({ name: 'HELIX LAB 4 // BATCH CONTROL', voice: 'terminal', start: 'a', nodes: {
    a: { text: 'EVERGREEN BATCH 3301: WATERMARK VERIFIED. PURGE-SAFE. SHIP TO TERRACE.', opts: [{ t: 'Dig under the batch notes.', check: ['TEC', 6], go: 'b' }, { t: 'Read the Purge spec with the Data Spike.', show: () => Game.hasItem('dataspike'), go: 'b' }, D.bye('Log off.')] },
    b: { enter: () => Story.flag('evergreen_known'), text: 'PURGE SPEC 9.2: SIGNAL SKIPS WATERMARKED TISSUE. EVERGREEN SUBSCRIBERS UNAFFECTED.\n\n(Evergreen is farmed Bloom. The Purge doesn\'t end the Bloom. It ends the free Bloom and keeps the owned one.)', opts: [D.bye('Log off.')] } } }),
  fenn_locker: term('LOCKER // FENN, C.', ['COURIER 009. RETIREMENT DATE: PENDING.', 'Taped inside the door: a brochure for a Terrace garden flat. Someone has circled the word "dry" three times.']),
  lobby_screen: term('LOBBY SCREEN', ['HELIX BIODYNE. WE MAKE TOMORROW LAST.', 'STAFF NOTICE: QUARTERLY TARGETS ARE A KINDNESS TO YOUR FUTURE SELF.', 'WALL LIFT (WEST): TERRACE ACCESS FOR RESIDENTS AND STAFF. COURIERS USE THE SERVICE ENTRANCE.']),
  railing_sign: term('RAILING SIGN', ['RESIDENTS ARE KINDLY ASKED NOT TO LOOK OVER THE WALL.', '(You look over the Wall. Far below, the rinse falls on Rustline. You can see the clinic\'s green sign from here. Somebody up here could always see it.)']),
  pharmacy: () => ({ name: 'EVERGREEN PHARMACY BOARD', voice: 'terminal', start: 'a', nodes: {
    a: { text: 'EVERGREEN, MONTHLY. RENEW BEFORE YOU NOTICE.\nNOW WITH 30% MORE TOMORROW.', opts: [{ t: 'Query the supply chain.', check: ['TEC', 6], go: 'b' }, D.bye('Log off.')] },
    b: { enter: () => Story.flag('evergreen_known'), text: 'SOURCE: HELIX TISSUE FARM, LAZARUS PUMP 3 (SUB-WALL). TISSUE ORIGIN: VOL. 01 DERIVATIVE LINE.\n\n(They are selling her. A slice at a time, monthly, to people who never look down.)', opts: [D.bye('Log off.')] } } }),
  complaints: term('RESIDENT COMPLAINTS TERMINAL', ['TICKET 0019: "Ambient singing from below during the Red Night." RESOLVED: rain increased.', 'TICKET 2211: "Gardener hums while working. Tune is catchy. Please advise." RESOLVED: gardener reassigned.']),
  invitation: term('A CARD ON THE GATE', ['Garden supper. Dress: dry.\n- I. Aubade']),
  bench: term('UNDER A BENCH', ['Very small, in chalk, where no resident would ever bend down to see it:\nLANTERN\'S LIT']),
  freight: () => DIALOGS.freight()
};

// ---------------- street gossip that reads your flags ----------------
function storyGreetings() {
  const f = Game.flags, out = ['Keep your head down, the Ward is sweeping tonight.', 'Rain tastes like batteries again. The rinse runs downhill.', 'You buying or just looking?', 'Watch the puddles. Some of them glow.'];
  if (f.lem_held === 'stayed') out.push('You\'re the one who sat with Lem? Lantern\'s lit for you, friend.');
  if (f.meds_vance) out.push('(They look at you, then at the clinic, and spit.)');
  if (f.vance_dead) out.push('Is it true you shot Vance? I won\'t tell. I didn\'t like his beans.');
  if (Game.player && Game.player.mutated) out.push('You... hum. Did you know you hum?');
  if (repTier('ward') === 'hunted') out.push('Don\'t stand near me. The drones look for your face.');
  return out;
}
function storyRumors(district) {
  const f = Game.flags, out = [];
  const add = (...l) => out.push(...l);
  // what you did
  if (f.meds_okoro) add('Okoro\'s got Stillwater again. Somebody brought her crate back. Somebody with a hole in their head.');
  if (f.meds_vance) add('Heard some courier sold Okoro\'s crate to the Ward. For a gate. A GATE.');
  if (f.lem_held === 'stayed') add('Twitchy Lem turned last night and woke up glowing. Somebody held him. Still owes me money.');
  if (f.lem_held === 'left') add('They found Lem\'s jacket on a shambler. Poor Lem. Nobody should turn alone.');
  if (f.vance_dead) add('Vance is dead. The Ward\'s saying Lantern did it. Lantern\'s saying nothing.');
  if (f.wall_method === 'hack') add('Gate Seven opened itself the other night. Ward\'s calling it weather.');
  if (f.wall_method === 'badge') add('Vance let somebody through with an old badge number. Vance never lets anybody through.');
  if (f.hush_saved) add('Rotters lost a fight to one person over a Bloomborn girl. A Bloomborn! The Saint is furious.');
  if (f.bip_returned) add('Pixel\'s drone is back. It beeps at the rain like it\'s winning.');
  if (f.saint_dead) add('Saint Rot is dead and the crowns are fighting over his chair. Good. Bad. I don\'t know.');
  if (f.saint_rot_state === 'rematch') add('The champ came back and beat the Saint in the pit. Clean. Fists. The Saint laughed!');
  if (f.ledger_use === 'broadcast') add('Did you hear the radio at 03:14? Helix pays the Rotters! Half the crowns quit before breakfast.');
  if (f.communion === 'stopped') add('Brother Lumen\'s gone quiet. Someone smashed his holy vial. The Ward bought that someone a drink.');
  if (f.communion === 'helped') add('Lumen says the Communion has gone up. Up where? He won\'t stop smiling.');
  if (f.fenn_seen) add('Polite man in a good coat. Says sorry before he hits you. If he says sorry, run.');
  if (f.kade_line_dead) add('Your ear\'s stopped blinking. Good. Blinking things get found.');
  if (Game.player && Game.player.mutated) add('They say someone took the Gift from the Mother. Hears the whole city breathing.');
  if (f.mother_killed) add('The Drain\'s gone silent. Bloomborn are holding a vigil. Shamblers are wilder than ever.');
  // the district's own truth
  if (district === 'rustline') add('My cousin was held. Woke up glowing. Still owes me money.', 'Second siren\'s early tonight. Somebody up there\'s nervous.', 'Report turning, they say. A reported neighbour is a burned neighbour.', 'Stillwater\'s twenty-eight a strip now. One more week with the people you love.');
  if (district === 'market') add('Rotters hit another med run. Funny how they never get caught.', 'Stillies went up again. Saint Rot says it\'s Helix. Helix says it\'s Saint Rot.', 'Pit Fighter threw that title fight. Everybody knows. Nobody says.', 'Brother Lumen says they rinse their sins down on us and call it weather. He\'s not wrong, he\'s just loud.');
  if (district === 'drain') add('She\'s dreaming quieter tonight. Someone\'s coming down.', 'Speak slowly. The young ones are scared of fast voices.');
  if (district === 'tower') add('If it\'s a cure, why are we wearing masks?', 'Marrow\'s mug is still on her desk. Nobody wants to move it.');
  if (district === 'terrace') add('Downstairs? I hear it\'s very lively.', 'Grandmother turns 140 on Sunday. She\'s thinking of having children.');
  return out.length ? out : ['Quiet night. Too quiet. I hate quiet.'];
}
