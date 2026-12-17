// ===================================================================
// Story: quests, flags, dialogue trees, terminals, endings
// ===================================================================
const QUESTS = {
  meds: { title: 'Medicine Run', stages: {
    start: 'Mama Okoro needs the medical crate the Rotters dragged into the flooded depot, east along the street.',
    key: 'The depot storage room is locked. Find the Depot Keycard, probably in the depot office.',
    got: 'You have the sealed crate. It ticks: a tracker. Bring it to Okoro, or sell it to Sgt. Vance at the Ward gate.',
    okoro: 'Okoro has her medicine. The clinic will keep the street alive a little longer.',
    vance: 'You gave the crate to the Ward. Okoro will not forget.' } },
  gate: { title: 'Through the Wall', stages: {
    start: 'The Ward checkpoint north-east of the street is the only way to the Neon Market. Sgt. Vance controls the gate.',
    open: 'The gate is open. The Neon Market lies beyond.' } },
  hush: { title: 'The Quiet One', stages: {
    start: 'A Rotter gang has cornered a Bloomborn mutant in the alley north of the street.',
    saved: 'You drove off the Rotters. The Bloomborn, Hush, wants to speak with you.',
    done: 'Hush gave you a Song-Stone. "Sing it to the Dreamer," it said.' } },
  bip: { title: 'Lost Bip', stages: {
    start: 'Pixel lost her toy drone Bip somewhere in the flooded depot.',
    got: 'You found Bip in the depot storage. Return it to Pixel.',
    done: 'Bip is home. Pixel is beaming.' } },
  drain: { title: 'Into the Drain', stages: {
    start: 'Find the fixer Tally Sixx in the Neon Market. Rook says Tally knows how to reach Helix.',
    saint: 'Dr. Ilse Marrow, a Helix defector, hides in the Drain. Saint Rot holds the hatch key, in the Rotter hideout east of the plaza.',
    key: 'You have a way through the Drain hatch, south-east of the plaza.',
    done: 'You went down into the Drain.' } },
  marrow: { title: 'The Defector', stages: {
    start: 'Find Dr. Marrow somewhere in the Drain. Her safe room should be north of the main tunnel.',
    met: 'Marrow gave you the Core override. She asks for a tissue sample from the Bloom Mother: with it, the Core can broadcast a cure instead of a kill signal.',
    done: 'You hold the Mother sample. The cure is possible.' } },
  mother: { title: 'The Dreamer Below', stages: {
    start: 'The Bloom Mother sleeps in the great chamber to the east. Her tissue seals the lift to Helix Tower.',
    calm: 'You sang the Mother to sleep. The lift is free.',
    killed: 'The Mother is dead. The lift tissue is withering.' } },
  tower: { title: 'The Spire', stages: {
    start: 'Climb Helix Tower. The Core sits beyond the executive door; you will need a Helix Black Card, kept in the research labs.',
    card: 'You have the Black Card. The executive door to the north leads to the Core.',
    kade: 'Director Kade waits at the Core.',
    done: 'The Core is yours. Choose what the city becomes.' } }
};

const Story = {
  quest(id, stage) {
    const q = Game.quests[id] || (Game.quests[id] = { stage: null, done: false, order: Object.keys(Game.quests).length });
    if (q.stage === stage) return;
    q.stage = stage;
    const fin = ['okoro', 'vance', 'open', 'done', 'calm', 'killed'].includes(stage);
    q.done = fin;
    Game.msg((fin ? 'QUEST COMPLETE: ' : 'QUEST UPDATED: ') + QUESTS[id].title, fin ? 0x60ff90 : 0xffd040);
    Audio2.play('quest');
    if (fin) Game.gainXp(80);
  },
  flag(f, v = true) { Game.flags[f] = v; },
  rep(f, n) { Game.rep[f] = (Game.rep[f] || 0) + n; },
  onEnterLevel(id) {
    if (id === 'rustline') { if (!Game.quests.meds) { setTimeout(() => Game.msg('Talk to Mama Okoro. [E] to interact.', 0x80e0ff), 1500); } }
    if (id === 'market') { this.quest('gate', 'open'); if (!Game.quests.drain) this.quest('drain', 'start'); }
    if (id === 'drain') { if (Game.quests.drain && !Game.quests.drain.done) this.quest('drain', 'done'); this.quest('marrow', 'start'); }
    if (id === 'tower') { this.quest('tower', 'start'); }
  },
  onKill(e) {
    if (Game.level.def.id === 'rustline' && e.type !== 'shambler') {
      // alley punks surrounding Hush
      const alley = Game.enemies.filter(x => x.alley);
      if (alley.length && alley.every(x => x.dead) && !Game.flags.hush_saved) { this.flag('hush_saved'); this.quest('hush', 'saved'); }
    }
    if (e.npcKill === 'vance') { this.flag('vance_dead'); this.flag('gate_open'); Game.msg('Vance\'s override chip opens the gate.', 0xffd040); this.quest('gate', 'open'); Game.openLockedDoorsByFlag('gate_open'); }
    if (e.npcKill === 'saint') { this.flag('saint_dead'); Game.spawnPickup(e.x, e.y, { item: 'key_drain' }); Game.spawnPickup(e.x + 0.4, e.y, { item: 'ledger' }); }
    if (e.type === 'mother') { this.flag('mother_killed'); this.flag('mother_done'); this.quest('mother', 'killed'); Game.spawnPickup(e.x, e.y, { item: 'sample' }); Game.openLockedDoorsByFlag('mother_done'); Music.play('drain'); }
    if (e.type === 'warden') { this.flag('kade_dead'); this.quest('tower', 'done'); Music.play('tower'); Game.msg('Director Kade is finished. The Core terminal is open.', 0x60ff90); }
  },
  onPickup(item) {
    if (item === 'crate_meds') this.quest('meds', 'got');
    if (item === 'bip') this.quest('bip', 'got');
    if (item === 'key_drain') { this.flag('hatch_open'); this.quest('drain', 'key'); Game.openLockedDoorsByFlag('hatch_open'); }
    if (item === 'sample') this.quest('marrow', 'done');
    if (item === 'card_helix') { this.quest('tower', 'card'); }
    if (item === 'key_depot' && Game.quests.meds && Game.quests.meds.stage === 'start') this.quest('meds', 'key');
  },
  terminal(id) {
    const p = Game.player;
    if (id === 'rust_term') return Dialog.open({ name: 'WARD JUNCTION 7', voice: 'terminal', portrait: null, start: 'a', nodes: {
      a: { text: () => Game.flags.gate_open ? 'GATE 7: OPEN. Have a compliant day.' : 'WARD JUNCTION 7 // CHECKPOINT GATE CONTROL\nACCESS: RESTRICTED.', opts: [
        { t: 'Jack in and open the gate.', check: ['TEC', 5], show: () => !Game.flags.gate_open, go: 'b', act: () => { Audio2.play('hack'); this.flag('gate_open'); this.flag('gate_hacked'); this.quest('gate', 'open'); Game.openLockedDoorsByFlag('gate_open'); Game.gainXp(60); } },
        { t: 'Log off.', go: null }] },
      b: { text: 'OVERRIDE ACCEPTED. GATE 7 CYCLING. (Vance will not be pleased.)', opts: [{ t: 'Log off.', go: null }] } } });
    if (id === 'marrow_term') return Dialog.open({ name: 'MARROW // RESEARCH LOG', voice: 'terminal', start: 'a', nodes: {
      a: { text: 'LOG 31: The Bloom is not a disease. It is a language. The cells talk, and Helix built a gun that can make them stop listening forever.\nLOG 32: Kade calls it the Purge. I call it a genocide with a launch button.', opts: [{ t: 'Next entry.', go: 'b' }, { t: 'Log off.', go: null }] },
      b: { text: 'LOG 40: The Mother is the first host, Patient Zero. Her tissue is the key to a true cure: halt mutation, keep the mind. Without it, the Core can only kill.', opts: [{ t: 'Log off.', go: null }] } } });
    if (id === 'core') return Dialog.open(DIALOGS.core());
  },
  ending(kind) {
    Game.endingKind = kind;
    Game.setState('ending');
    Music.play('ending');
    Store.del('save');
  },
  epilogue() {
    const f = Game.flags, k = Game.endingKind, out = [];
    const titles = { cure: 'THE LONG DAWN', purge: 'CLEAN STREETS', bloom: 'THE CITY SINGS', sell: 'COMPANY MAN' };
    if (k === 'cure') out.push('The Core hums and the cure rides the Ward\'s own broadcast towers into every lung in Kessler Sprawl. Mutation halts overnight. The Bloomborn keep their minds and their strange beautiful skins. Helix stock collapses by noon.');
    if (k === 'purge') out.push('The kill signal goes out at 03:14. Every Bloom cell in the Sprawl stops at once. The shamblers fall in the streets. So do the Bloomborn, mid-sentence. The Ward calls it a victory and repaints the Wall.');
    if (k === 'bloom') out.push('You open the Core and let the Mother\'s song through. The Bloom does not stop; it listens. Across the city, the mutants pause, then turn toward the Tower like flowers to the sun. A new kind of city begins, and you are part of its chorus.');
    if (k === 'sell') out.push('You hand Kade the override and take the elevator up instead of down. The Purge goes out a week later on your signature. Your new apartment has real windows. You keep the blinds shut.');
    out.push(f.meds_okoro ? 'Mama Okoro\'s clinic stays open, stocked from your crate, and becomes the heart of the rebuilt Rustline.' : 'Without her medicine, Okoro\'s clinic closes that winter. The street remembers who sold it out.');
    if (f.bip_returned) out.push('Pixel rebuilds Bip with a lantern for a head. It follows her everywhere, beeping your name.');
    if (f.hush_saved) out.push(k === 'purge' ? 'Hush was singing when the signal hit.' : 'Hush leads the Bloomborn up out of the Drain, into the light, for the first time.');
    if (f.vance_dead) out.push('Sgt. Vance was buried with his badge. No one from the Ward came.'); else if (f.meds_vance) out.push('Vance got a promotion for recovering Helix property. He drinks alone at Wen\'s now.');
    if (f.saint_dead) out.push('With Saint Rot gone, the Rotter gangs split into a dozen warring crews.'); else if (f.rotter_peace) out.push('Saint Rot still rules the Market back alleys, and tells everyone you two go way back.');
    if (f.mother_calm) out.push('Deep below, the Mother sleeps, dreaming a slower dream.'); else if (f.mother_killed) out.push('The Mother\'s chamber is silent. The Bloomborn hold a vigil there every year.');
    if (f.mutated) out.push('The Bloom in your veins never stops humming. Some nights you can hear the whole city breathing.');
    return { title: titles[k] || 'THE END', lines: out };
  }
};

// ------------------------------------------------------------------
// Dialogue system with typed text and grunt-voice playback
// ------------------------------------------------------------------
const Dialog = {
  cur: null, node: null, shown: 0, t: 0, sel: 0, speaker: null,
  open(tree, speakerEnt = null) {
    this.cur = tree; this.speaker = speakerEnt; this.sel = 0;
    this.portrait = speakerEnt && speakerEnt.frames ? Game.asciiPortrait(speakerEnt) : null;
    this.go(typeof tree.start === 'function' ? tree.start() : tree.start);
    Game.setState('dialogue');
    Audio2.ui('open');
  },
  go(id) {
    if (id === null || id === undefined) return this.close();
    const n = this.cur.nodes[id];
    if (!n) return this.close();
    if (n.enter) n.enter();
    this.nodeId = id; this.node = n;
    this.text = typeof n.text === 'function' ? n.text() : n.text;
    this.shown = 0; this.t = 0; this.sel = 0;
    const prof = (this.speaker && this.speaker.voiceProf) || VOICES[this.cur.voice] || VOICES.citizen1;
    this.speed = prof.speed || 15;
    Audio2.speak(this.text, prof, null);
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
    this.shown = Math.min(this.text.length, Math.floor(this.t * this.speed * 1.05));
    const opts = this.options();
    const full = this.shown >= this.text.length;
    if (Input.hit('Space') || Input.hit('Enter') || Input.hit('KeyE')) {
      if (!full) { this.t = 999; } else if (opts.length) this.choose(opts[this.sel]);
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
    const C = R.ucols, Rw = R.urows;
    const w = Math.min(C - 4, 110), x = Math.floor((C - w) / 2);
    const opts = this.options();
    const lines = wrap(this.text.slice(0, this.shown), w - (this.portrait ? 28 : 6));
    const h = Math.min(Rw - 2, Math.max(lines.length + opts.length + 7, this.portrait ? 22 : 12));
    const y = Rw - h - 1;
    UI.box(x, y, w, h, 0x40e0ff, 0x04060a, 0.94, this.cur.name);
    let tx = x + 3;
    if (this.portrait) {
      const p = this.portrait;
      for (let j = 0; j < p.length; j++) for (let i = 0; i < p[j].length; i++) { const c = p[j][i]; if (c[0] !== ' ') UI.put(x + 2 + i, y + 2 + j, c[0], c[1]); }
      tx = x + 26;
      UI.hline(x + 2, y + 2 + p.length, 22, 0x204050);
    }
    lines.forEach((l, i) => UI.text(tx, y + 2 + i, l, 0xe8f4f8));
    if (this.shown >= this.text.length) {
      let oy = y + h - opts.length - 2;
      if (!opts.length) UI.text(tx, y + h - 2, '[SPACE] continue', 0x60a0b0);
      opts.forEach((o, i) => {
        const ok = (!o.check || P.check(o.check[0], o.check[1])) && (!o.cost || Game.player.creds >= o.cost);
        let lab = `${i + 1}. `;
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
  shop: (kind) => ({ t: 'Show me what you have.', go: null, act: () => setTimeout(() => Shop.open(kind), 50) }),
  bye: (t = 'Later.') => ({ t, go: null })
};

const DIALOGS = {
  okoro: () => ({ name: 'MAMA OKORO', voice: 'okoro', start: () => {
      const f = Game.flags;
      if (!f.met_okoro) return 'intro';
      if (Game.hasItem('crate_meds')) return 'crate';
      if (f.meds_okoro || f.meds_vance) return 'after';
      return 'remind';
    }, nodes: {
      intro: { enter: () => { Story.flag('met_okoro'); }, text: () => `Easy, easy. You were half drowned in the gutter when Rook carried you in. ${Game.player.bg === 'medic' ? 'And you were wearing a medic\'s sash. One of us, then.' : 'No ID, no memory, and a Helix chip behind your ear.'} Welcome to Rustline, child.`, opts: [
        { t: 'What is this place?', go: 'place' }, { t: 'A Helix chip?', go: 'chip' }, { t: 'What do you need?', go: 'job' }] },
      place: { text: 'The bottom of Kessler Sprawl. Below the Wall, below the law. Thirty-one years since Helix BioDyne\'s Bloom leaked, and the Ward still treats us like the spill.', opts: [{ t: 'A Helix chip?', go: 'chip' }, { t: 'What do you need?', go: 'job' }] },
      chip: { text: 'Courier implant. Helix couriers carry things in their heads. Whatever you carried, someone tried very hard to drown it. Rook thinks the answers are up the Tower.', opts: [{ t: 'What do you need?', go: 'job' }] },
      job: { text: 'Medicine. The Rotter gang hijacked our supply crate and holed up in the flooded depot down the street. It is full of Bloom now. Bring my crate back and you will never pay for a stitch in this district.', opts: [
        { t: 'I\'ll get your crate.', go: 'yes', act: () => { Story.quest('meds', 'start'); } },
        { t: '[NRV 4] And what do I get besides stitches?', check: ['NRV', 4], go: 'haggle', act: () => { Story.quest('meds', 'start'); Story.flag('okoro_pay'); } }] },
      haggle: { text: 'Hah! A negotiator. Fine: two hundred creds and my best medkits. Now go, before I change my mind.', opts: [D.bye('Deal.')] },
      yes: { text: 'Take this, you will need it. The depot is east, past the noodle stand. Mind the water: the Bloom loves the water.', enter: () => { Game.giveItem('medkit', 1); }, opts: [D.bye('On it.')] },
      remind: { text: 'The depot, child. East along the street. My patients are running out of time.', opts: [D.bye('Going.')] },
      crate: { text: 'You found it! Oh, bless your stubborn heart. Give it here.', opts: [
        { t: 'Hand over the crate.', go: 'thanks', act: () => { Game.takeItem('crate_meds'); Story.flag('meds_okoro'); Story.quest('meds', 'okoro'); Story.rep('lantern', 2); Game.giveItem('medkit', 3); if (Game.flags.okoro_pay) Game.addCreds(200); Game.player.statPoints++; Game.msg('+1 stat point (Okoro\'s gratitude)', 0x60ff90); } },
        { t: 'It ticks. Someone is tracking it.', go: 'tracker' }, D.bye('Not yet.')] },
      tracker: { text: 'A Helix tracker. Of course. Vance will smell it from his gate. Let him come. Give it here and I will cut the tracker out myself.', opts: [{ t: 'Hand over the crate.', go: 'thanks', act: () => { Game.takeItem('crate_meds'); Story.flag('meds_okoro'); Story.quest('meds', 'okoro'); Story.rep('lantern', 2); Game.giveItem('medkit', 3); if (Game.flags.okoro_pay) Game.addCreds(200); Game.player.statPoints++; Game.msg('+1 stat point (Okoro\'s gratitude)', 0x60ff90); } }, D.bye('Not yet.')] },
      thanks: { text: 'Bless you. Here, three of my best kits. Rook wants a word, he thinks you can get into the Tower. And child: the Ward gate north-east is the way out of Rustline.', opts: [D.bye('Thank you, Mama.')] },
      after: { text: () => Game.flags.meds_okoro ? 'The fevers are breaking. You did good. Go find your answers, child.' : 'You sold my patients to the Ward. Get out of my clinic.', opts: [{ t: 'Patch me up?', show: () => !!Game.flags.meds_okoro, go: 'heal', act: () => { Game.heal(999); Audio2.play('health'); } }, D.bye()] },
      heal: { text: 'Hold still. There. Good as new, or as good as Rustline gets.', opts: [D.bye('Thanks.')] }
    } }),
  rook: () => ({ name: 'ROOK', voice: 'rook', start: () => Game.flags.met_rook ? 'again' : 'intro', nodes: {
      intro: { enter: () => Story.flag('met_rook'), text: 'You\'re awake. Good. I\'m Rook, I run the Lantern: scavengers, smugglers, people who still believe the Sprawl can be saved. I pulled you out of the canal with a Helix tracker screaming in your skull.', opts: [{ t: 'Why save me?', go: 'why' }, { t: 'What is the Lantern after?', go: 'lantern' }] },
      why: { text: 'Because Helix wanted you dead, and anything Helix wants dead I want alive. Whatever is in your head, it scared them.', opts: [{ t: 'What is the Lantern after?', go: 'lantern' }] },
      lantern: { text: 'The Tower. Helix is planning something they call the Purge. If you want answers, the road goes Rustline, the Market, the Drain, then up. Help Okoro first; the street needs her.', opts: [{ t: 'Any advice?', go: 'advice' }, D.bye('I\'ll see you around.')] },
      advice: { text: 'Check the ammo you carry, not just the gun. Mutants shrug off toxins, Ward drones fry on energy, Helix troops wear plate. And talk to people: half this city opens with words, not bullets.', opts: [D.bye('Got it.')] },
      again: { text: () => Game.flags.meds_okoro ? 'Okoro\'s singing your praises. Head north-east, through the Ward gate. Find a fixer called Tally Sixx in the Neon Market.' : 'The depot is east. Bring Okoro her crate.', opts: [D.bye()] }
    } }),
  vance: () => ({ name: 'SGT. VANCE', voice: 'vance', start: () => Game.flags.gate_open ? 'open' : (Game.flags.met_vance ? 'again' : 'intro'), nodes: {
      intro: { enter: () => { Story.flag('met_vance'); if (!Game.quests.gate) Story.quest('gate', 'start'); }, text: 'Halt. Checkpoint Seven is closed to Rustline residents by order of the Ward and our partners at Helix BioDyne. Turn around, citizen.', opts: [{ t: 'I need to get to the Market.', go: 'need' }] },
      again: { text: 'You again. Gate\'s still closed.', opts: [{ t: 'Let\'s talk about that.', go: 'need' }, D.bye()] },
      need: { text: 'Everybody needs something. Helix needs a certain medical crate back. Stolen property. Bring it to me and the gate opens, plus a finder\'s fee.', opts: [
        { t: 'Hand over the med crate.', show: () => Game.hasItem('crate_meds'), go: 'took', act: () => { Game.takeItem('crate_meds'); Story.flag('meds_vance'); Story.quest('meds', 'vance'); Game.addCreds(250); Story.rep('ward', 2); Story.rep('lantern', -2); Story.flag('gate_open'); Story.quest('gate', 'open'); Game.openLockedDoorsByFlag('gate_open'); } },
        { t: 'Badge 4471, Sarge. We went through the academy together.', tag: 'Ex-Ward', show: () => Game.player.bg === 'cop', go: 'cop', act: () => { Story.flag('gate_open'); Story.quest('gate', 'open'); Game.openLockedDoorsByFlag('gate_open'); } },
        { t: 'How about creds instead?', cost: 220, go: 'bribe', act: () => { Story.flag('gate_open'); Story.quest('gate', 'open'); Game.openLockedDoorsByFlag('gate_open'); } },
        { t: 'Rustline is burning while you guard a door. Open it, or explain the riot to your bosses.', check: ['NRV', 6], go: 'talk', act: () => { Story.flag('gate_open'); Story.quest('gate', 'open'); Game.openLockedDoorsByFlag('gate_open'); } },
        { t: 'Open the gate or I open you.', go: 'fight' },
        D.bye('I\'ll think about it.')] },
      took: { text: 'Smart citizen. Helix thanks you, and so does my pension. Gate\'s open. Don\'t make me regret it.', opts: [D.bye()] },
      cop: { text: 'Four-four-seven-one. Hell. They said you went bad. ...Go on. I never saw you.', opts: [D.bye('Thanks, Sarge.')] },
      bribe: { text: 'Customs fee, received. Move along, citizen.', opts: [D.bye()] },
      talk: { text: '...Fine. Fine! If anyone asks, you had papers. Go.', opts: [D.bye()] },
      fight: { text: 'Wrong answer. Drones: weapons free!', opts: [{ t: 'Draw.', go: null, act: () => { Story.flag('ward_hostile'); Game.npcToEnemy('vance', 'trooper', { name: 'Sgt. Vance', hpMul: 1.3, npcKill: 'vance' }); } }] },
      open: { text: () => Game.flags.ward_hostile ? '...' : 'Gate\'s open. Keep walking.', opts: [D.bye()] }
    } }),
  hush: () => ({ name: 'HUSH', voice: 'hush', start: () => Game.flags.hush_done ? 'after' : Game.flags.hush_saved ? 'saved' : 'scared', nodes: {
      scared: { enter: () => { if (!Game.quests.hush) Story.quest('hush', 'start'); }, text: 'Hhh... soft one, are you... like them? The loud ones with guns... they want my skin for their drums.', opts: [D.bye('Stay down. I\'ll deal with them.')] },
      saved: { text: 'You chased the loud ones away. Hhhh... thank you. I am Hush. Bloomborn. We are not the shamblers you shoot. We are... the ones who woke up.', opts: [{ t: 'Woke up?', go: 'woke' }, { t: 'What do you know about Helix?', go: 'helix' }] },
      woke: { text: 'The Bloom eats most minds. Some it... sings to instead. Deep in the Drain the Dreamer sleeps, the first of us, the Mother. When she dreams badly the Bloom goes mad above.', opts: [{ t: 'What do you know about Helix?', go: 'helix' }] },
      helix: { text: 'Helix built a quiet-gun. A song that stops every Bloom heart at once. Ours too. Take this stone. If you meet the Mother... sing it, instead of shooting. Please.', opts: [{ t: 'Take the Song-Stone.', go: 'take', act: () => { Game.giveItem('song', 1); Story.flag('hush_done'); Story.quest('hush', 'done'); Story.rep('bloom', 3); } }] },
      take: { text: 'We will remember your kindness, soft one. Find us below.', opts: [D.bye('Be safe, Hush.')] },
      after: { text: 'The stone hums for you. Hhhh.', opts: [D.bye()] }
    } }),
  pixel: () => ({ name: 'PIXEL', voice: 'pixel', start: () => Game.flags.bip_returned ? 'after' : Game.hasItem('bip') ? 'found' : Game.flags.met_pixel ? 'again' : 'intro', nodes: {
      intro: { enter: () => Story.flag('met_pixel'), text: 'Hey! Hey you with the gun! Have you seen Bip? Little yellow drone, goes beep-boop, scared of rain? He flew into the old depot after a noodle cart and never came back.', opts: [{ t: 'I\'ll keep an eye out.', go: 'thx', act: () => Story.quest('bip', 'start') }, D.bye('Not my problem, kid.')] },
      thx: { text: 'Really?! You\'re the best. I\'ll give you my lucky battery if you find him! Don\'t tell Okoro I went near the depot.', opts: [D.bye()] },
      again: { text: 'Any sign of Bip? He\'s probably stuck somewhere dry. He hates water.', opts: [{ t: 'I\'ll find him.', go: null, act: () => Story.quest('bip', 'start') }, D.bye()] },
      found: { text: 'BIP! You found him! Oh no, his shell is cracked... I can fix that. Here, take my lucky battery, and these creds I, um, found.', opts: [{ t: 'Give Bip back.', go: 'after', act: () => { Game.takeItem('bip'); Story.flag('bip_returned'); Story.quest('bip', 'done'); Game.giveItem('battery', 1); Game.addCreds(60); Story.rep('lantern', 1); } }] },
      after: { text: 'Bip says beep. That means thank you. Mostly.', opts: [D.bye('Beep.')] }
    } }),
  noodle: () => ({ name: 'NOODLE VENDOR SUN', voice: 'citizen1', start: 'a', nodes: {
      a: { text: 'Hot noodles! Real synthpork! Fifteen creds a bowl, heals the body, ruins the soul.', opts: [{ t: 'One bowl. (+30 HP)', cost: 15, go: 'eat', act: () => { Game.heal(30); Audio2.play('drink'); } }, { t: 'Heard anything?', go: 'rumor' }, D.bye()] },
      eat: { text: 'Enjoy! Do not ask what the pork is.', opts: [D.bye()] },
      rumor: { text: () => pick(['The Rotters run the depot now. Them and whatever crawled out of the water.', 'Vance takes bribes. Everybody knows. Two hundred, minimum.', 'There is a Ward junction box at the west end of the street. Netrunners say it talks to the gate.', 'The alley north? Rotters cornered one of the talking mutants there. Poor thing.']), opts: [{ t: 'Anything else?', go: 'rumor' }, D.bye()] }
    } }),
  beggar: () => ({ name: 'TWITCHY LEM', voice: 'citizen2', start: 'a', nodes: {
      a: { text: 'Spare a cred, spare a cred? The Bloom\'s in my arm but not my head, not yet, not yet.', opts: [{ t: 'Here. (5 creds)', cost: 5, go: 'b', act: () => { Story.rep('lantern', 1); } }, { t: 'Your arm... how long?', go: 'c' }, D.bye('Sorry.')] },
      b: { text: 'Kind, kind. Tip for you: barrels by the water go BOOM. Shoot them when the shamblers huddle.', opts: [D.bye()] },
      c: { text: 'Six months. Okoro keeps it slow. Without her meds I\'m a shambler by spring. So bring her that crate, eh?', opts: [D.bye()] }
    } }),
  grinder: () => ({ name: 'GRINDER // WEAPONS', voice: 'grinder', start: 'a', nodes: {
      a: { text: 'Grinder\'s Arms. If it shoots, cuts, burns or bangs, I got it or I can get it. Credit only, no refunds, no crying.', opts: [D.shop('guns'), { t: 'Any advice?', go: 'b' }, D.bye()] },
      b: { text: 'Shotguns for Shamblers. Energy for drones. Grenades for anything in a group. And respect the requirements: a weapon you can\'t handle hits like a wet noodle.', opts: [D.shop('guns'), D.bye()] }
    } }),
  patch: () => ({ name: 'PATCH // ARMOR & MEDS', voice: 'patch', start: 'a', nodes: {
      a: { text: 'Patch\'s Second Skins! Plate, mesh, hazmat, the works. Going into the Drain? Then you want bio-weave and a gas mask, trust me.', opts: [D.shop('armor'), D.bye()] }
    } }),
  wen: () => ({ name: 'OLD WEN', voice: 'wen', start: 'a', nodes: {
      a: { text: 'Welcome to the Last Lantern. Drinks are cheap, information is not. What\'ll it be?', opts: [D.shop('bar'), { t: 'Information.', go: 'info' }, { t: 'Who runs the Market?', go: 'who' }, D.bye()] },
      who: { text: 'Tally Sixx sells secrets, Grinder sells guns, Patch sells armor, and Saint Rot sells... fear. The Rotters squat in the east alleys. They took the key to the old Drain hatch.', opts: [{ t: 'Information.', go: 'info' }, D.bye()] },
      info: { text: 'Forty creds and I\'ll tell you something useful.', opts: [{ t: 'Pay.', cost: 40, go: 'tip' }, D.bye('Maybe later.')] },
      tip: { text: () => pick(['Saint Rot can be bought. Three hundred creds. Or scared, if you\'ve got the arms for it.', 'The Drain hatch lock is ancient Ward tech. A good netrunner could bypass it.', 'In the Drain, the deep water slows you down. Stay on the walkways.', 'Helix Tower turrets fry when hit with energy. Bring cells.']), opts: [{ t: 'Another.', cost: 40, go: 'tip' }, D.bye()] }
    } }),
  tally: () => ({ name: 'TALLY SIXX', voice: 'tally', start: () => Game.flags.met_tally ? 'again' : 'intro', nodes: {
      intro: { enter: () => Story.flag('met_tally'), text: 'Oh, look, Rook\'s mystery courier. Yes, I know who you are; knowing things is the business. You want into Helix. Everyone who wants into Helix ends up dead or employed. Usually both.', opts: [{ t: 'How do I get in?', go: 'how' }] },
      how: { text: 'The front door is suicide. But there\'s a Helix defector, Dr. Ilse Marrow, hiding in the Drain under our feet. She knows the Tower\'s guts. The only hatch down is south-east of the plaza, and Saint Rot has the key.', opts: [{ t: 'Where do I find Saint Rot?', go: 'saint', act: () => Story.quest('drain', 'saint') }] },
      saint: { text: 'Rotter hideout, east alleys. Their door is barred. I can ping them that you\'re coming as a friend of Sixx, which keeps their trigger fingers lazy. Or you can kick the door in. Your style.', opts: [
        { t: 'Ping them. I\'ll talk first.', go: 'ping', act: () => { Story.flag('rot_door'); Story.flag('rotter_peace'); Game.openLockedDoorsByFlag('rot_door'); } },
        { t: 'I\'ll make my own entrance.', go: 'own' }] },
      ping: { text: 'Done. Door\'s unbarred. Don\'t touch his crown, he\'s sensitive about the crown.', opts: [D.bye()] },
      own: { text: 'Your funeral. The door\'s hackable if you\'ve got the skull for it.', opts: [D.bye()] },
      again: { text: 'Still alive? Excellent, you\'re appreciating in value.', opts: [{ t: 'Ping the Rotters for me.', show: () => !Game.flags.rot_door && !Game.flags.saint_dead, go: 'ping', act: () => { Story.flag('rot_door'); Story.flag('rotter_peace'); Game.openLockedDoorsByFlag('rot_door'); } }, D.bye()] }
    } }),
  saint: () => ({ name: 'SAINT ROT', voice: 'saint', start: () => Game.flags.hatch_open ? 'done' : 'intro', nodes: {
      intro: { text: () => `Well well. ${Game.player.bg === 'fighter' ? 'The cage champion of Rustline, in MY church. I lost a hundred creds on your last fight, you know.' : 'Sixx\'s pet. Kneel when you address the Saint.'} You want my key to the Drain. Everybody wants something from the Saint.`, opts: [
        { t: 'Name your price.', go: 'price' },
        { t: 'You\'re skimming Helix money. Give me the key and I keep quiet.', check: ['NRV', 6], go: 'bluff', act: () => { Game.giveItem('key_drain', 1); Story.onPickup('key_drain'); } },
        { t: 'Give me the key before I fold you in half.', check: ['STR', 6], go: 'scared', act: () => { Game.giveItem('key_drain', 1); Story.onPickup('key_drain'); } },
        { t: 'Remember me from the cage? Want a rematch?', tag: 'Pit Fighter', show: () => Game.player.bg === 'fighter', go: 'fan', act: () => { Game.giveItem('key_drain', 1); Story.onPickup('key_drain'); } },
        { t: 'I\'ll take it off your corpse.', go: 'fight' }] },
      price: { text: 'Three hundred creds. Hallelujah.', opts: [{ t: 'Pay.', cost: 300, go: 'paid', act: () => { Game.giveItem('key_drain', 1); Story.onPickup('key_drain'); } }, { t: 'Too rich.', go: 'intro' }] },
      paid: { text: 'Bless you, child. The hatch is south-east. The Drain eats people. Hallelujah.', opts: [D.bye()] },
      bluff: { text: '...You\'ve been talking to Wen. Fine. Take it. And if Helix hears a word, I\'ll know who sang.', opts: [D.bye()] },
      scared: { text: 'Easy! Easy. The Saint is merciful. Take your key.', opts: [D.bye()] },
      fan: { text: 'HA! No, no, no rematch, my ribs still click. Take the key, champ. For old times.', opts: [D.bye()] },
      fight: { text: 'Brothers! Sisters! We have a heretic!', opts: [{ t: 'Fight.', go: null, act: () => { Game.flags.rotter_peace = false; Game.npcToEnemy('saint', 'gunner', { name: 'Saint Rot', hpMul: 3.5, npcKill: 'saint' }); for (const e of Game.enemies) if (e.tag === 'rotter') e.alert(); } }] },
      done: { text: 'You got what you came for. Go with the Saint\'s blessing. Or curse. I forget which.', opts: [D.bye()] }
    } }),
  walker: () => ({ name: (Dialog.speaker && Dialog.speaker.name || 'LOCAL').toUpperCase(), voice: 'citizen1', start: 'a', nodes: { a: { text: () => pick(WALKER_LINES), opts: [{ t: 'Seen anything strange lately?', go: 'b' }, D.bye()] }, b: { text: () => pick(WALKER_RUMORS), opts: [D.bye('Thanks.')] } } }),
  citizenA: () => ({ name: 'MARKET LOCAL', voice: 'citizen1', start: 'a', nodes: { a: { text: () => pick(['Grinder\'s prices went up again. Says the Ward is taxing bullets now.', 'You\'re the one who came through the Rustline gate? Brave or stupid.', 'Stay out of the east alleys unless Saint Rot likes you.']), opts: [D.bye()] } } }),
  citizenB: () => ({ name: 'MARKET LOCAL', voice: 'citizen2', start: 'a', nodes: { a: { text: () => pick(['They say Helix Tower glows at night because it\'s full of Bloom. They\'re farming it.', 'My cousin went into the Drain for scrap. He came back... different. Purple.', 'Old Wen\'s bar has the only clean water in the Market.']), opts: [D.bye()] } } }),
  preacher: () => ({ name: 'BLOOM PREACHER', voice: 'wen', start: 'a', nodes: {
      a: { text: 'The Bloom is not a plague, it is a second birth! Below us sleeps the Mother of the New Flesh, and when she wakes, the Wall will fall like wheat!', opts: [{ t: 'And the shamblers?', go: 'b' }, D.bye('Right.')] },
      b: { text: 'The unworthy. Those who fought the song. Listen to it, friend, and you will not shamble. You will SING.', opts: [D.bye()] }
    } }),
  drunk: () => ({ name: 'SNORING PATRON', voice: 'grinder', start: 'a', nodes: {
      a: { text: 'Zzzhhhkkk... wha... leave me \'lone... zzzkk...', opts: [{ t: 'Check his pockets.', check: ['REF', 5], go: 'b', show: () => !Game.flags.drunk_robbed, act: () => { Story.flag('drunk_robbed'); Game.addCreds(55); } }, D.bye()] },
      b: { text: 'Zzzhh... *snort*... (You lift 55 creds. He doesn\'t stir.)', opts: [D.bye()] }
    } }),
  marrow: () => ({ name: 'DR. ILSE MARROW', voice: 'marrow', start: () => Game.flags.met_marrow ? (Game.hasItem('sample') ? 'sample' : 'again') : 'intro', nodes: {
      intro: { enter: () => Story.flag('met_marrow'), text: 'Stop! Lower the weapon. You\'re... you\'re the courier. Kade\'s courier. Do you know what you carried? The override key for the Tower Core. I put it in your head myself, the night I ran.', opts: [{ t: 'Explain. Slowly.', go: 'core' }] },
      core: { text: 'The Core is a broadcast engine. Helix built it to send the Purge: a signal that stops every Bloom cell in the city. Every shambler dies. So does every Bloomborn, every infected child in Rustline. Thousands.', opts: [{ t: 'Is there another way?', go: 'cure' }] },
      cure: { text: 'With a sample of the Mother, the original host, I can rewrite the signal into a cure: halt mutation, spare the mind. The Mother sleeps east of here. Her tissue has sealed the lift to the Tower.', opts: [{ t: 'Give me what I need.', go: 'spike', act: () => { Game.giveItem('dataspike', 1); Story.quest('marrow', 'met'); Story.quest('mother', 'start'); Game.giveItem('medkit', 2); } }] },
      spike: { text: 'This data spike unlocks the Core once you\'re there. And take these medkits. Whatever you do down there, courier, remember: the city is listening.', opts: [{ t: 'What if I can\'t get the sample?', go: 'nosample' }, D.bye('I\'ll be back.')] },
      nosample: { text: 'Then the Core can only kill. Or... you could listen to the Bloomborn. They say the Mother can be reasoned with. I am a scientist; I think that is mysticism. I hope I am wrong.', opts: [D.bye()] },
      again: { text: 'The Mother\'s chamber is far east. The Bloomborn camp is south. Be careful.', opts: [D.bye()] },
      sample: { text: 'Is that... yes. Yes! I can work with this. Take it to the Core. Choose the cure, courier. Please.', opts: [D.bye('We\'ll see.')] }
    } }),
  elder: () => ({ name: 'ELDER SOUGH', voice: 'elder', start: () => Game.flags.met_elder ? 'again' : 'intro', nodes: {
      intro: { enter: () => Story.flag('met_elder'), text: () => Game.flags.hush_saved ? 'Hhhhhh... the soft one who saved Hush. Our camp is yours. We have heard of your coming in the water.' : 'Hhhh. A soft one with a gun. Speak quickly, before the young ones decide you are food.', opts: [{ t: 'Tell me about the Mother.', go: 'mother' }, { t: 'Who are the Bloomborn?', go: 'who' }] },
      who: { text: 'Those the Bloom sang to instead of ate. We remember being human. Some of us still miss it. Most of us do not.', opts: [{ t: 'Tell me about the Mother.', go: 'mother' }] },
      mother: { text: 'She dreams, and her dreams are the Bloom. When the Ward burns the Drain she dreams in fire, and the shamblers rise. Kill her and the Bloom goes silent and wild. Sing to her, and she gives freely.', opts: [
        { t: 'I have a Song-Stone from Hush.', show: () => Game.hasItem('song'), go: 'stone' },
        { t: 'I need a Song-Stone. Please.', check: ['NRV', 6], show: () => !Game.hasItem('song'), go: 'give', act: () => { Game.giveItem('song', 1); Story.rep('bloom', 2); } },
        { t: 'Give me a stone, or I take one.', check: ['STR', 7], show: () => !Game.hasItem('song'), go: 'give', act: () => { Game.giveItem('song', 1); Story.rep('bloom', -2); } },
        { t: 'I\'ll do what I have to.', go: 'warn' }] },
      stone: { text: 'Then go to her chamber and hold the stone high. She will hear. Hhhh... and if she offers you the Gift, think carefully. It cannot be returned.', opts: [D.bye()] },
      give: { text: 'Take it. It was carved from her first tooth. Do not make us regret this.', opts: [D.bye()] },
      warn: { text: 'Then you will make an enemy of a dreaming god. Go, soft one.', opts: [D.bye()] },
      again: { text: 'The Mother waits east. The water knows your steps.', opts: [D.bye()] }
    } }),
  bloomkin: () => ({ name: 'BLOOMBORN', voice: 'hush', start: 'a', nodes: { a: { text: () => pick(['Hhhh... soft one. You smell of rain and gunsmoke.', 'Do not step on the pods. They are our children.', 'The Ward poured fire down the pipes last winter. We remember.', 'The Mother turned in her sleep today. Something above frightens her.']), opts: [D.bye()] } } }),
  hush2: () => ({ name: 'HUSH', voice: 'hush', start: () => Game.flags.hush_gift ? 'after' : 'a', nodes: {
      a: { text: () => Game.flags.hush_saved ? 'Soft one! You came down to us. Hhhh. Take this: we grew it for you. It bites what you point it at.' : 'Hhhh... you left me with the loud ones. Others saved me. I do not trust you, soft one.', opts: [
        { t: 'Thank you, Hush.', show: () => !!Game.flags.hush_saved, go: 'after', act: () => { Story.flag('hush_gift'); Game.giveWeapon('bio', 2); Game.addAmmo('gel', 60); } }, D.bye()] },
      after: { text: 'Feed it gel and it will purr. Hhhh.', opts: [D.bye()] }
    } }),
  mother: () => ({ name: 'THE BLOOM MOTHER', voice: 'mother', start: () => Game.hasItem('song') ? 'a' : 'nostone', nodes: {
      nostone: { text: 'HHHHHHHHHHHH... (The Mother\'s hundred eyes open. The chamber begins to tremble.)', opts: [{ t: 'Fight.', go: null, act: () => Game.wakeBoss() }] },
      a: { text: 'HHHHHHHMMMMMMMMMMMM... (A pressure in your skull. The Song-Stone burns cold in your hand. She is listening.)', opts: [
        { t: 'Raise the Song-Stone and sing.', go: 'sung', act: () => { Game.takeItem('song'); Story.flag('mother_calm'); Story.flag('mother_done'); Story.quest('mother', 'calm'); Game.openLockedDoorsByFlag('mother_done'); Story.rep('bloom', 4); Game.gainXp(400); } },
        { t: 'Attack.', go: null, act: () => Game.wakeBoss() }] },
      sung: { text: 'MMMMMMMMMMMmmmmmm... (The tremor fades. A tendril unfurls before you, offering a bulb of glowing tissue. Another tendril hovers near your neck, waiting.)', opts: [
        { t: 'Take the tissue sample.', go: 'gift', act: () => { Game.giveItem('sample', 1); Story.onPickup('sample'); } }] },
      gift: { text: 'mmmmmm... (The second tendril waits. The Gift. Mutation: toxin resistance, regeneration, the Spore Burst. But the Bloom will be in you forever.)', opts: [
        { t: 'Accept the Gift.', go: 'mutate', act: () => Game.mutate() },
        { t: 'Refuse, gently.', go: 'refuse' }] },
      mutate: { text: '(It feels like drowning in warm light. When it passes, you can hear the city breathing. Press Q to unleash the Spore Burst.)', opts: [D.bye('...')] },
      refuse: { text: 'mmmm... (The tendril withdraws. The Mother sinks back into her dream. The lift tissue to the north is withering.)', opts: [D.bye()] }
    } }),
  rook2: () => ({ name: 'ROOK', voice: 'rook', start: () => Game.flags.rook_tower ? 'again' : 'a', nodes: {
      a: { enter: () => { Story.flag('rook_tower'); Game.giveItem('medkit', 2); Game.addAmmo('cells', 60); Game.addAmmo('bullets', 60); }, text: 'Took you long enough. Lantern\'s been sneaking into this lobby for a week. Take these supplies. The labs west hold the Black Card for the executive door. Kade is waiting at the Core, north.', opts: [{ t: 'What will you do?', go: 'b' }] },
      b: { text: 'Hold the lift. If this goes bad, I want a way out for both of us. Whatever you choose up there... make it count for Rustline.', opts: [D.bye('I will.')] },
      again: { text: 'Go. I\'ve got the lift.', opts: [D.bye()] }
    } }),
  kade: () => ({ name: 'DIRECTOR KADE', voice: 'kade', start: 'a', enter: null, nodes: {
      a: { enter: () => Story.quest('tower', 'kade'), text: 'My courier, home at last. You have something of mine in your head and Marrow\'s little spike in your pocket. Let\'s skip the drama. Hand me the override and I will make you the richest person below the clouds.', opts: [
        { t: 'Why the Purge?', go: 'why' },
        { t: 'Your Rotters\' ledger says otherwise. You fund the gangs that steal your own meds.', show: () => Game.hasItem('ledger'), go: 'ledger' },
        { t: 'Deal. Give me a corner office.', go: 'sell' },
        { t: 'No deal.', go: 'fight' }] },
      why: { text: 'Because a city that sings cannot be owned. The Bloom made them a people. People unionize. People vote. A signal fixes all that by Tuesday. It is not personal; it is quarterly.', opts: [{ t: 'Deal. Give me a corner office.', go: 'sell' }, { t: 'No deal.', go: 'fight' }] },
      ledger: { text: '...Where did you get that. (His guards glance at each other. Two of them lower their rifles and back away.)', opts: [{ t: 'It\'s over, Kade.', go: 'fight', act: () => Story.flag('kade_exposed') }] },
      sell: { text: 'Excellent. A sensible courier. Give me the spike... There. The elevator is to your left. Your new life starts on floor ninety.', opts: [{ t: 'Take the elevator.', go: null, act: () => Story.ending('sell') }] },
      fight: { text: 'Pity. Warden protocol: engage.', opts: [{ t: 'Fight.', go: null, act: () => Game.kadeFight() }] }
    } })
};
DIALOGS.core = () => ({ name: 'HELIX CORE // BROADCAST ENGINE', voice: 'terminal', start: () => Game.flags.kade_dead ? 'a' : 'locked', nodes: {
  locked: { text: 'CORE LOCKED. DIRECTOR AUTHORIZATION REQUIRED.', opts: [D.bye('Log off.')] },
  a: { text: () => `OVERRIDE SPIKE DETECTED. CORE READY.\nPAYLOADS AVAILABLE: ${['PURGE', Game.hasItem('sample') ? 'CURE' : null, (Game.flags.mutated || Game.flags.mother_calm) ? 'SONG' : null].filter(Boolean).join(' / ')}\nThis choice will reach every living cell in Kessler Sprawl.`, opts: [
    { t: 'Broadcast the Cure. Halt the Bloom, spare the minds.', show: () => Game.hasItem('sample'), go: null, act: () => Story.ending('cure') },
    { t: 'Broadcast the Purge. Kill every Bloom cell in the city.', go: 'confirm' },
    { t: 'Open the channel to the Mother. Let the Bloom sing.', show: () => !!(Game.flags.mutated || Game.flags.mother_calm), go: null, act: () => Story.ending('bloom') },
    D.bye('Not yet.')] },
  confirm: { text: 'CONFIRM PURGE? ESTIMATED CASUALTIES: 41,882 (BLOOMBORN INCLUDED).', opts: [{ t: 'Confirm.', go: null, act: () => Story.ending('purge') }, { t: 'Cancel.', go: 'a' }] }
} });
