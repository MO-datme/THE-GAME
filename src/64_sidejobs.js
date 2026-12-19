// ===================================================================
// Side activities and deeper NPC conversations.
//   Courier runs     timed deliveries for Sun (Rustline), Old Wen (Market) and the
//                    Evergreen counter (Terrace). Late parcels still pay, minus the tip.
//   Lantern contracts  bounty work from Rook, Old Wen and Elder Sough; the targets are
//                    spawned as a pack somewhere in the district, paid over the chip.
//   Pit Night        three escalating rounds in the Market pit, run by Tally Sixx.
//                    Cash out between rounds or let it ride.
//   Bones            a dice game with Old Wen or Sgt. Vance (three dice, triples win).
//   Lantern stashes  hidden supply caches, three per district, each with a Lantern note.
//                    Pixel's Bip and Old Wen can point you at the nearest one.
//   Night talks      optional heart-to-hearts with Rook, Okoro, Wen, Tally and Sun.
//   Chip check-ins   friends call when you reach a new district.
// Every new line has an emotion tag in 65_voice_lines.js (tools/test_voice.js checks it).
// Tested by tools/test_sidejobs.js.
// ===================================================================

ITEMS.lantern_stash = { name: 'Lantern Stash', type: 'key', desc: 'A tin box with a lantern chalked on the lid.' };

// add options to a tree's nodes (before a trailing goodbye), and extra nodes
const SJ = {
  extend(key, fn) { const base = DIALOGS[key]; if (!base) return; DIALOGS[key] = (...a) => { const t = base(...a); try { fn(t); } catch (e) { console.error(e); } return t; }; },
  inject(t, nodeIds, opts) {
    for (const id of nodeIds) {
      const n = t.nodes[id]; if (!n) continue;
      const o = (n.opts || []).slice(), last = o[o.length - 1];
      const at = last && last.go === null && !last.act ? o.length - 1 : o.length;
      o.splice(at, 0, ...opts); n.opts = o;
    }
  },
  here() { return Game.level && Game.level.def.id; },
  rng: Math.random,
  // walking distance in tiles from (x, y) to every tile, ignoring locked doors (BFS, no cap)
  flowFrom(x, y) {
    const L = Game.level, W = L.w, H = L.h, f = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H);
    let qh = 0, qt = 0; const s = Math.floor(y) * W + Math.floor(x); f[s] = 0; q[qt++] = s;
    while (qh < qt) {
      const c = q[qh++], cx = c % W, cy = (c / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = ny * W + nx; if (f[n] >= 0) continue;
        const t = L.T(nx, ny); if (t.solid || (t.doorRef && t.doorRef.lock)) continue;
        f[n] = f[c] + 1; q[qt++] = n;
      }
    }
    return f;
  },
  // "ahead", "to your left", ... relative to where the player is looking
  rel(x, y) {
    const p = Game.player; let a = Math.atan2(y - p.y, x - p.x) - p.a;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    const d = Math.abs(a);
    if (d < 0.5) return 'dead ahead';
    if (d > 2.6) return 'behind you';
    const side = a > 0 ? 'right' : 'left';
    return d < 1.2 ? `ahead, a little to your ${side}` : d < 2 ? `to your ${side}` : `behind you, off to the ${side}`;
  },
  nearestNpcName(x, y) {
    let best = null, bd = 1e9;
    for (const n of Game.npcs) { if (n.remove || n.D.walk) continue; const d = dist2(n.x, n.y, x, y); if (d < bd) { bd = d; best = n; } }
    return best && bd < 100 ? best.name : null;
  },
  pay(n) { if (n > 0) Game.addCreds(n); },
  // set a quest stage without the main-quest XP and fanfare (for repeatable work)
  board(id, stage, text) {
    const Q = QUESTS[id]; if (!Q) return;
    if (text) Q.stages[stage] = text;
    const q = Game.quests[id] || (Game.quests[id] = { stage: null, done: false, order: Object.keys(Game.quests).length });
    q.stage = stage; q.done = (Q.fin || []).includes(stage);
  }
};

Object.assign(QUESTS, {
  run: { title: 'Courier Runs', fin: ['done'], stages: { go: 'Deliver the parcel.', done: 'No parcel in hand. Ask Sun, Old Wen or the Evergreen counter for another run.' } },
  contract: { title: 'Lantern Contracts', fin: ['done'], stages: { hunt: 'Clear the contract.', done: 'Contract paid. Rook, Old Wen and Elder Sough have more work.' } },
  pit: { title: 'Pit Night', fin: ['done'], stages: { fight: 'Win the round in the Market pit.', wait: 'Talk to Tally: cash out, or go again.', done: 'You walked out of the pit.' } },
  stash: { title: 'Lantern Stashes', fin: ['done'], stages: { look: 'The Lantern hides supply tins in every district. Pixel\'s Bip or Old Wen can point you at one.', done: 'You found every Lantern stash in the city.' } }
});

// ===================================================================
// Courier runs
// ===================================================================
const RUNS = {
  rustline: { giver: 'noodle', from: 'Sun', what: 'a hot bowl of noodles', cold: 'The noodles have gone cold. Deliver them anyway.', to: ['okoro', 'rook', 'vance', 'pixel', 'lem2', 'beggar'] },
  market: { giver: 'wen', from: 'Old Wen', what: 'a sealed Lantern parcel', cold: 'You\'re late. The parcel still counts, the tip doesn\'t.', to: ['grinder', 'patch', 'tally', 'saint', 'preacher', 'citizenA'] },
  terrace: { giver: 'pharmacist', from: 'the Evergreen counter', what: 'a chilled Evergreen dose', cold: 'The dose has warmed. Somebody up here will notice.', to: ['resident1', 'resident2', 'resident3', 'aubade'] }
};
// what each recipient says when the parcel arrives (on time / late)
const RUN_LINES = {
  okoro: ['Synthpork, for me? Sun spoils me. Tell him the stitches in his thumb are healing nicely.', 'Cold noodles. Well. Cold noodles and a warm heart, child. Sit, eat half.'],
  rook: ['(He checks the bowl like it might be armed.) ...Still hot. You\'re fast. Good to know.', '(He eats it cold without comment. He has eaten worse in worse places.)'],
  vance: ['Noodles from Sun. Beans for breakfast, noodles for dinner. That\'s the Ward life, citizen.', 'Cold. Like my pension. Like my feet. Like this whole posting.'],
  pixel: ['NOODLES! Bip, look, real noodles! He can\'t eat. He just likes the steam.', 'They\'re cold but that\'s fine, cold noodles are basically salad. Thanks!'],
  lem2: ['From Sun? Did he say anything about the eleven creds? ...Don\'t answer that. Thank you.', 'Cold? I glow now, I\'ll warm them up. (He can\'t.) Still good.'],
  beggar: ['For me? From Sun? He never... (His hands shake around the bowl.) Kind, kind.', 'Cold is fine. Cold is food. Kind.'],
  grinder: ['A parcel from Wen. (He shakes it next to his voice box.) Firing pins. Good girl, Wen.', 'Late. Wen\'s parcels are never late. Don\'t make it a habit, runner.'],
  patch: ['From Wen? Hup! Bandage rolls and gossip. She always tucks gossip in the bandages.', 'Late, but who\'s counting? Me. I\'m counting. Hup, it\'s fine.'],
  tally: ['A Lantern parcel. Sealed. (He weighs it, smiling.) You didn\'t peek. I can tell. That\'s worth a tip.', 'Late. Do you know what late costs, in my business? It costs THIS much. (No tip.)'],
  saint: ['A gift from the Lantern to the Saint! Tribute! I knew they loved me deep down. HA!', 'Late tribute is still tribute. The Saint is merciful. Barely.'],
  preacher: ['Bandages and bread from Old Wen. Even the unbelievers feed the faithful. The Bloom provides.', 'The bread is stale. The Bloom does not mind. The Bloom does not eat bread.'],
  citizenA: ['Oh! Wen remembered my mum\'s filters. Tell her thank you, from all four of us.', 'Late? Nah, you\'re fine. Filters don\'t go off. Thanks, runner.'],
  resident1: ['From downstairs? How quaint. One forgets the doses are carried by... people.', 'It\'s warm. I specifically asked for it cold. I shall be speaking to someone.'],
  resident2: ['Lovely. Put it on the tray. No, the other tray. Thank you, dear.', 'It\'s warm. Do you know what a warm dose does? Nothing. It does nothing. Go away.'],
  resident3: ['My monthly! Darling, you\'ve saved supper. I was going to have to look my age.', 'Warm? Oh, tragic. I suppose I\'ll be sixty-one for a week.'],
  aubade: ['A courier from downstairs, carrying my medicine. There is a poem in that, and I shan\'t write it.', 'Warm, and late. How very downstairs of you. I\'m teasing. Mostly.']
};
Object.assign(Story, {
  runFrom() { return RUNS[SJ.here()]; },
  runTargets() {
    const R = this.runFrom(); if (!R) return [];
    return R.to.filter(id => { const n = npcById(id); return n && !n.hostile && (!Game.flags.job || Game.flags.job.to !== id); });
  },
  startRun() {
    const R = this.runFrom(), giver = R && npcById(R.giver), tg = this.runTargets(); if (!R || !giver || !tg.length) return;
    const last = Game.flags.lastRunTo, pool = tg.length > 1 ? tg.filter(id => id !== last) : tg;
    const to = pick(pool), n = npcById(to), p = Game.player;
    const f = SJ.flowFrom(n.x, n.y), steps = Math.max(6, f[Math.floor(p.y) * Game.level.w + Math.floor(p.x)] || Math.ceil(Math.sqrt(dist2(n.x, n.y, p.x, p.y))) * 2);
    const limit = Math.round(steps / (P.speed() * 0.62) + 10);
    Game.flags.job = { lvl: SJ.here(), to, t: limit, limit, steps, late: false, warn: 0, name: n.name };
    const text = `Take ${R.what} from ${R.from} to ${n.name} in ${limit} seconds.`;
    SJ.board('run', 'go', text);
    this.objective(`${n.name}. ${limit} seconds. Run!`);
    SX.sting('quest');
  },
  runTick(dt) {
    const j = Game.flags.job; if (!j) return;
    if (j.lvl !== SJ.here()) { Game.flags.job = null; SJ.board('run', 'done'); Game.msg('You left the district. The delivery is off.', 0xff8060); return; }
    if (j.late) return;
    j.t -= dt;
    const left = Math.ceil(j.t);
    for (const m of [30, 15, 5]) if (left <= m && j.warn < m && j.limit > m + 4) { j.warn = 1e9; j.warnAt = m; Game.msg(`${left}s left on the delivery to ${j.name}.`, 0xffd040); break; }
    if (j.warnAt && left > 0) { const nxt = [15, 5].find(m => m < j.warnAt && left <= m); if (nxt) { j.warnAt = nxt; Game.msg(`${left}s left on the delivery to ${j.name}.`, 0xffd040); } }
    if (j.t <= 0) { j.late = true; Game.msg(this.runFrom() ? this.runFrom().cold : 'You\'re late.', 0xff8060); }
  },
  finishRun(to) {
    const f = Game.flags, j = f.job; if (!j || j.to !== to) return;
    f.job = null; f.lastRunTo = to;
    const base = 18 + Math.round(j.steps * 1.1), tip = j.late ? 0 : Math.round(base * (0.4 + 0.8 * clamp(j.t / j.limit, 0, 1)));
    SJ.pay(base + tip);
    if (!j.late && j.t / j.limit > 0.45) Game.msg('Lightning run. The street will talk about that.', 0x60ff90);
    f.runs = (f.runs || 0) + 1; f.runsFast = (f.runsFast || 0) + (j.late ? 0 : 1);
    Game.gainXp(j.late ? 10 : 25);
    if (SJ.here() !== 'terrace' && f.runs <= 8) this.rep('lantern', 2);
    if (SJ.here() === 'terrace' && !f.run_terrace_rep) { f.run_terrace_rep = true; this.rep('lantern', -3); }
    SJ.board('run', 'done');
    if (f.runs === 5 && !f.runs_bonus) { f.runs_bonus = true; Game.player.statPoints++; this.later(() => Game.msg('Five deliveries. Your legs remember the job now. +1 stat point.', 0x60ff90), 0.5); }
  }
});
// the giver's offer, and a delivery node on every possible recipient
const RUN_GIVER_LINES = {
  noodle: { offer: 'Need a runner? Bowls go cold fast and Sun\'s legs are old. Pay by the street, tip by the clock.', go: () => { const j = Game.flags.job; return j ? `${j.name}! ${j.limit} seconds, then it\'s soup. Go go go!` : 'Go go go!'; }, busy: 'You already have a bowl, runner. Feet, not mouth!' },
  wen: { offer: 'The Lantern moves its post by hand, love. Radios get listened to. Feet don\'t. Want a parcel?', go: () => { const j = Game.flags.job; return j ? `For ${j.name}. ${j.limit} seconds, and don\'t open it.` : 'Don\'t open it.'; }, busy: 'You\'ve got one of mine already. Off you go.' },
  pharmacist: { offer: 'We\'re short a carrier. The doses must arrive chilled, and the residents do notice. Downstairs rates, of course.', go: () => { const j = Game.flags.job; return j ? `${j.name}. ${j.limit} seconds. Do not run on the lawn.` : 'Do not run on the lawn.'; }, busy: 'You are already carrying a dose. Please do not drop it.' }
};
for (const g in RUN_GIVER_LINES) SJ.extend(g === 'noodle' ? 'noodle' : g, t => {
  const L = RUN_GIVER_LINES[g];
  t.nodes.run_offer = { text: L.offer, opts: [{ t: 'Give me the run.', show: () => !Game.flags.job, go: 'run_go', act: () => Story.startRun() }, D.bye('Not now.')] };
  t.nodes.run_go = { text: L.go, opts: [D.bye('Running.')] };
  t.nodes.run_busy = { text: L.busy, opts: [D.bye()] };
  const ids = Object.keys(t.nodes).filter(k => !k.startsWith('run_') && !k.startsWith('refuse') && !k.startsWith('deliv'));
  SJ.inject(t, ids.slice(0, 1).concat(g === 'wen' ? ['a'] : []).filter((v, i, a) => a.indexOf(v) === i), [
    { t: 'Need a runner?', tag: 'Courier Run', show: () => !!RUNS[SJ.here()] && RUNS[SJ.here()].giver === g && Story.runTargets().length > 0, go: () => Game.flags.job ? 'run_busy' : 'run_offer' }]);
});
for (const id in RUN_LINES) SJ.extend(id, t => {
  const s0 = t.start;
  t.nodes.deliv = { text: () => RUN_LINES[id][Game.flags.job && Game.flags.job.late ? 1 : 0], enter: () => Story.later(() => Story.finishRun(id), 0.05),
    opts: [{ t: 'Anything else?', go: s0 }, D.bye()] };
  t.start = () => (Game.flags.job && Game.flags.job.to === id) ? 'deliv' : (typeof s0 === 'function' ? s0() : s0);
});

// ===================================================================
// Lantern contracts
// ===================================================================
const CONTRACTS = {
  rustline: { giver: 'rook', faction: 'lantern', name: 'ROOK', voice: 'rook', emo: 'warm', list: [
    { id: 'canal', title: 'Canal Rot', types: ['shambler'], n: 5, pay: 90, brief: 'Shamblers keep crawling out of the canal at the docks end. Five of them. Gently, if you can. Quickly, if you can\'t.', done: 'Canal\'s quiet. Creds are on your chip. ...Thanks.' },
    { id: 'toll', title: 'Toll Collectors', types: ['punk'], n: 4, pay: 130, tag: 'tollman', brief: 'Four Rotters are charging a toll on the water pumps. The water isn\'t theirs. Make them understand.', done: 'Pumps are free again. Okoro says the queue was singing.' },
    { id: 'butcher', title: 'The Butcher of Pier Four', types: ['brute', 'shambler', 'shambler'], n: 3, pay: 260, boss: { name: 'The Butcher of Pier Four', hpMul: 1.6 }, brief: 'Something big has been dragging people off Pier Four. Folks call it the Butcher. It turned alone, behind a locked door. Nobody held it.', done: 'The Butcher\'s down. Nobody held it. We\'ll do better. Creds sent.' }] },
  market: { giver: 'wen', faction: 'lantern', name: 'OLD WEN', voice: 'wen', emo: 'warm', list: [
    { id: 'nest', title: 'Skitter Nest', types: ['skitter'], n: 6, pay: 110, brief: 'Skitters are nesting under the noodle stalls again. Six of the little horrors. Squash them before they find the babies.', done: 'Stalls are clean. I\'ve put creds on your chip, love.' },
    { id: 'crowns', title: 'Crowns Gone Bad', types: ['gunner', 'punk', 'punk'], n: 3, pay: 180, tag: 'renegade', brief: 'Three of Saint\'s crowns went freelance and started robbing my regulars. Saint won\'t miss them. Neither will I.', done: 'The freelancers are done freelancing. Drinks are on the house. Creds too.' },
    { id: 'widow', title: 'The Glass Widow', types: ['stalker', 'skitter', 'skitter'], n: 3, pay: 320, boss: { name: 'The Glass Widow', hpMul: 2 }, brief: 'Something you can\'t see has been taking drunks on the walk home. The Glass Widow, they call it. Shoot where the rain bends.', done: 'The Widow\'s gone. My regulars can walk home drunk again, as God intended.' }] },
  drain: { giver: 'elder', faction: 'bloom', name: 'ELDER SOUGH', voice: 'elder', emo: 'gentle', list: [
    { id: 'rest', title: 'Give Them Rest', types: ['shambler'], n: 5, pay: 100, items: { antitox: 2 }, brief: 'Hhhh. The lost ones who wander too near the camp. They cannot be held anymore. Give them rest, soft one. Five.', done: 'They rest. We sang for each one. Take these, for the poisoned water.' },
    { id: 'hunters', title: 'Hunters in the Pipes', types: ['stalker'], n: 3, pay: 200, brief: 'Three hunters in the pipes. They were never held, and they hunt the young. I was many things. I was never cruel. They are.', done: 'The pipes are safe for the young. We remember you.' },
    { id: 'pump', title: 'The Howling Pump', types: ['howler', 'spitter', 'spitter'], n: 3, pay: 300, boss: { name: 'The Howling Pump', hpMul: 1.8 }, brief: 'Something screams in Pump Two. It screams so loud the Mother turns in her sleep. Quiet it, before she wakes.', done: 'She sleeps easier. So do I. Hhhh.' }] }
};
Object.assign(Story, {
  contractDef() { const C = CONTRACTS[SJ.here()], c = Game.flags.contract; return C && c ? C.list.find(x => x.id === c.id) : null; },
  nextContract() {
    const C = CONTRACTS[SJ.here()]; if (!C) return null;
    const done = Game.flags.contracts_done || [];
    return C.list.find(x => !done.includes(x.id)) || null;
  },
  startContract() {
    const C = CONTRACTS[SJ.here()], k = this.nextContract(); if (!C || !k || Game.flags.contract) return;
    Game.flags.contract = { lvl: SJ.here(), id: k.id, got: 0, need: k.n, spawnT: 0 };
    SJ.board('contract', 'hunt', `${k.title}: ${k.brief} (0/${k.n})`);
    this.later(() => this.contractSpawn(true), 0.2);
    this.objective(`Contract: ${k.title}. ${k.n} targets somewhere in the district.`);
  },
  contractSpawn(first) {
    const c = Game.flags.contract, k = this.contractDef(); if (!c || !k || Game.state !== 'play' && !first) return;
    const left = c.need - c.got;
    const alive = Game.enemies.filter(e => !e.dead && e.contract === k.id).length;
    if (alive >= left) return;
    const bossUp = !!k.boss && !c.bossDown && !Game.enemies.some(e => !e.dead && e.contractBoss);
    const pool = bossUp ? k.types : (k.types.length > 1 ? k.types.slice(1) : k.types);
    const out = Game.ambush(left - alive, pool, { minR: 9, maxR: 22, silent: true, tag: k.tag });
    out.forEach((e, i) => {
      e.contract = k.id; e.state = 'idle'; e.hunt = 0;
      if (bossUp && i === 0) { e.name = k.boss.name; e.hp = e.maxHp = Math.round(e.maxHp * k.boss.hpMul); e.contractBoss = true; }
      else if (k.tag === 'tollman') e.name = 'Pump Tollman'; else if (k.tag === 'renegade') e.name = 'Freelance Crown';
    });
    if (first && out.length) this.later(() => Game.msg(`Your chip pings: ${out.length} contract target${out.length > 1 ? 's' : ''} marked in the district.`, 0xffb040), 1);
  },
  contractKill(e) {
    const c = Game.flags.contract, k = this.contractDef(); if (!c || !k || c.lvl !== SJ.here()) return;
    if (e.contract !== k.id) return;
    if (e.contractBoss) c.bossDown = true;
    c.got++;
    Game.msg(`Contract ${k.title}: ${Math.min(c.got, c.need)}/${c.need}`, 0xffb040);
    SJ.board('contract', 'hunt', `${k.title}: ${k.brief} (${c.got}/${c.need})`);
    if (c.got >= c.need) this.contractPaid();
  },
  contractPaid() {
    const C = CONTRACTS[SJ.here()], k = this.contractDef(); if (!C || !k) return;
    const f = Game.flags; f.contract = null; (f.contracts_done || (f.contracts_done = [])).push(k.id);
    SJ.board('contract', 'done');
    this.later(() => {
      SX.call({ name: C.name, voice: C.voice, emo: C.emo, lines: [k.done], onEnd: () => {
        SJ.pay(k.pay); if (k.items) for (const it in k.items) Game.giveItem(it, k.items[it]);
        this.rep(C.faction, 6); Game.gainXp(60 + (k.boss ? 80 : 0));
        if ((f.contracts_done || []).length === 9) Game.msg('Every Lantern contract in the city, closed. They chalk your name on the bar wall.', 0x60ff90);
      } });
    }, 1.2);
  },
  contractTick(dt) {
    const c = Game.flags.contract; if (!c) return;
    if (c.lvl !== SJ.here()) { Game.flags.contract = null; SJ.board('contract', 'done'); return; }
    c.spawnT = (c.spawnT || 0) - dt;
    if (c.spawnT <= 0) { c.spawnT = 12; this.contractSpawn(false); }
  }
});
for (const lvl in CONTRACTS) {
  const C = CONTRACTS[lvl], g = C.giver;
  SJ.extend(g, t => {
    t.nodes.job_offer = { text: () => { const k = Story.nextContract(); return k ? k.brief : 'Nothing right now.'; }, opts: [
      { t: 'Consider it done.', show: () => !!Story.nextContract(), go: null, act: () => Story.startContract() }, D.bye('Not yet.')] };
    t.nodes.job_busy = { text: () => { const k = Story.contractDef(), c = Game.flags.contract; return k ? `${k.title}. ${c.got} of ${c.need}. The rest are still out there.` : 'Nothing for now.'; }, opts: [D.bye()] };
    const ids = g === 'rook' ? ['again'] : g === 'wen' ? ['a'] : ['again'];
    SJ.inject(t, ids, [{ t: g === 'elder' ? 'Is there something the camp needs?' : 'Any Lantern work?', tag: 'Contract', show: () => SJ.here() === lvl && (!!Game.flags.contract || !!Story.nextContract()), go: () => Game.flags.contract ? 'job_busy' : 'job_offer' }]);
  });
}

// ===================================================================
// Pit Night (Market, Tally Sixx runs the book)
// ===================================================================
const PIT_ROUNDS = [
  { types: ['punk', 'punk', 'punk'], name: 'Pit Rat', hpMul: 0.8, pot: 80, call: 'Round one! Three pit rats and a courier with a hole in their head! Odds are... unflattering!' },
  { types: ['gunner', 'punk', 'skitter', 'punk'], name: 'Pit Crew', hpMul: 0.9, pot: 180, call: 'Round two! The crew wants a word! Somebody let a skitter in! Nobody let it out!' },
  { types: ['brute', 'punk', 'punk'], name: 'Pit Second', hpMul: 1, pot: 420, champ: { name: 'Big Mags, the Crown\'s Champion', hpMul: 1.5 }, call: 'Final round! Big Mags! Undefeated! Unwashed! Un-everything!' }
];
Object.assign(Story, {
  pitStart(round) {
    const f = Game.flags, R = PIT_ROUNDS[round]; if (!R) return;
    f.pit = { round, pot: (f.pit && f.pit.pot) || 0, melee: true, active: true };
    SJ.board('pit', 'fight', `Round ${round + 1} of 3. Pot so far: ${f.pit.pot} creds.`);
    SX.title('PIT NIGHT', `Round ${round + 1}`); SX.sting('danger');
    Game.msg('TALLY (megaphone): "' + R.call + '"', 0xc040ff);
    this.later(() => {
      const out = Game.ambush(R.types.length, R.types, { minR: 3.5, maxR: 8, visible: true, hpMul: R.hpMul, tag: 'pit', name: R.name });
      out.forEach((e, i) => { e.pit = true; e.friendly = false; if (e.alert) e.alert(); if (R.champ && i === 0) { e.name = R.champ.name; e.hp = e.maxHp = Math.round(e.maxHp * R.champ.hpMul); } });
      if (!out.length) { f.pit.active = false; Game.msg('The crowd boos. No room to fight here. Find some open ground and talk to Tally again.', 0xff8060); }
      Game.msg('The crowd closes in a ring. Phones up. Bets down.', 0xff4fb0);
    }, 1.2);
  },
  pitKill(e) {
    const f = Game.flags, pt = f.pit; if (!pt || !pt.active || !e.pit) return;
    const w = Weap.cur && Weap.cur(); if (!(w && WEAPONS[w.id] && WEAPONS[w.id].melee)) pt.melee = false;
    if (Game.enemies.some(o => o !== e && !o.dead && o.pit)) return;
    pt.active = false;
    const R = PIT_ROUNDS[pt.round]; let win = R.pot; if (pt.melee) { win = Math.round(win * 1.5); Game.msg('Fists and steel only! The crowd goes feral. Pot x1.5.', 0xff4fb0); }
    pt.pot += win; pt.round++;
    Audio2.play('quest'); SX.sting('reveal');
    if (pt.round >= PIT_ROUNDS.length) { this.later(() => this.pitEnd(true), 1.5); return; }
    SJ.board('pit', 'wait', `Round ${pt.round} won. Pot: ${pt.pot} creds. Talk to Tally: cash out, or go again.`);
    this.later(() => { const n = npcById('tally'); Dialog.speaker = n; Dialog.open(DIALOGS.pit(), n); }, 1.4);
  },
  pitEnd(champ) {
    const f = Game.flags, pt = f.pit; if (!pt) return;
    SJ.pay(pt.pot); f.pit = null; f.pit_nights = (f.pit_nights || 0) + 1;
    SJ.board('pit', 'done');
    if (champ) {
      Game.gainXp(150);
      if (!f.pit_champ) { f.pit_champ = true; this.rep('rotters', 10); this.later(() => SX.title('PIT CHAMPION', 'Glasswater knows your name'), 0.5); }
      else Game.msg('Champion again. The crowd chants your name. Tally takes his cut with a smile.', 0xff4fb0);
    }
  },
  pitTick() {
    const pt = Game.flags.pit; if (!pt || SJ.here() === 'market') return;
    Game.flags.pit = null; SJ.board('pit', 'done');
  }
});
DIALOGS.pit = () => ({ name: 'TALLY SIXX', voice: 'tally', start: () => { const pt = Game.flags.pit; return pt && pt.round >= PIT_ROUNDS.length ? 'champ' : 'mid'; }, nodes: {
  mid: { text: () => { const pt = Game.flags.pit || { pot: 0, round: 1 }; return `Look at you, still standing! The pot is ${pt.pot}. Walk now and it's yours. Go again and the next round pays ${PIT_ROUNDS[pt.round] ? PIT_ROUNDS[pt.round].pot : 0} on top. Lose, and the pot feeds the pit.`; }, opts: [
    { t: 'Let it ride.', go: null, act: () => Story.later(() => Story.pitStart(Game.flags.pit.round), 0.3) },
    { t: 'Cash out.', go: 'out', act: () => Story.pitEnd(false) }] },
  out: { text: 'Cashing out! Sensible. Boring, but sensible. Your creds, minus my cut, which I took before you asked.', opts: [D.bye()] },
  champ: { text: 'Champion! (He is on a crate, shouting.) Glasswater, I give you the courier! Odds next time will be insulting!', opts: [D.bye()] }
} });
SJ.extend('tally', t => {
  t.nodes.pit_offer = { text: () => Game.flags.pit_champ ? 'The champion returns! Forty to enter, same as the peasants. Three rounds. Cash out between rounds, or let it ride.' : 'Pit Night. Forty creds to enter. Three rounds, the pot grows, you can walk away between rounds. Win with fists or blades and the crowd pays extra.', opts: [
    { t: 'I\'m in.', cost: 40, go: 'pit_go', act: () => { Game.flags.pit = null; Story.later(() => Story.pitStart(0), 0.5); } }, D.bye('Not tonight.')] };
  t.nodes.pit_go = { text: 'Ladies, gentlemen, Bloomborn! Fresh meat! Somebody hold my noodles!', opts: [D.bye('...')] };
  SJ.inject(t, ['again'], [{ t: 'Any fights tonight?', tag: 'Pit Night', show: () => SJ.here() === 'market' && !Game.flags.pit, go: 'pit_offer' }]);
});

// ===================================================================
// Bones (dice): Old Wen in the Market, Sgt. Vance at the gate
// ===================================================================
const dieTxt = d => d.map(x => `[${x}]`).join(' ');
const bonesScore = d => { const s = d.slice().sort(); const trip = s[0] === s[2]; return { trip, sum: d[0] + d[1] + d[2], v: (trip ? 100 + s[0] : 0) + d[0] + d[1] + d[2] }; };
Object.assign(Story, {
  bonesRoll(host, stake, cheat) {
    const r = () => randi(1, 6), you = [r(), r(), r()], house = [r(), r(), r()];
    let caught = false;
    if (cheat) {
      const lo = you.indexOf(Math.min(...you)); you[lo] = Math.max(you[lo], r(), r());
      caught = Math.random() < (host === 'vance' ? 0.35 : 0.25);
    }
    const a = bonesScore(you), b = bonesScore(house);
    const res = caught ? 'caught' : a.v > b.v ? 'win' : a.v < b.v ? 'lose' : 'tie';
    const f = Game.flags;
    if (res === 'win') { SJ.pay(stake * (a.trip ? 3 : 2)); f.bones_won = (f.bones_won || 0) + 1; }
    if (res === 'tie') SJ.pay(stake);
    if (res === 'caught') (f.bones_banned || (f.bones_banned = {}))[host] = true;
    this._bones = { you, house, stake, res, trip: a.trip };
    return res;
  }
});
const bonesTree = (host, name, voice, L) => () => {
  const B = () => Story._bones || { you: [1, 1, 1], house: [1, 1, 1], stake: 0, trip: false };
  const roll = (stake, cheat) => ({ t: cheat ? `Roll for ${stake}, and palm a die.` : `Roll for ${stake}.`, cost: stake, check: cheat ? ['REF', 6] : null, tag: cheat ? 'Cheat' : null, go: () => Story._bones.res, act: () => Story.bonesRoll(host, stake, cheat) });
  const again = [roll(10), roll(50), roll(100), roll(50, true), D.bye('I\'m done.')];
  return { name, voice, start: () => (Game.flags.bones_banned || {})[host] ? 'banned' : 'a', nodes: {
    a: { text: L.a, opts: again },
    win: { text: () => `You ${dieTxt(B().you)}. House ${dieTxt(B().house)}. ${B().trip ? L.trip : L.win}`, opts: again },
    lose: { text: () => `You ${dieTxt(B().you)}. House ${dieTxt(B().house)}. ${L.lose}`, opts: again },
    tie: { text: () => `You ${dieTxt(B().you)}. House ${dieTxt(B().house)}. ${L.tie}`, opts: again },
    caught: { text: L.caught, opts: [D.bye('...')] },
    banned: { text: L.banned, opts: [D.bye()] }
  } };
};
DIALOGS.bones_wen = bonesTree('wen', 'OLD WEN // BONES', 'wen', {
  a: 'Bones, then. Three dice each, high total wins, any triple beats a total. Pays double, triples pay triple. The house is me, and the house has been doing this since before you had teeth.',
  win: 'Well. Take it, love. Don\'t get used to it.', trip: 'A triple! The whole bar heard that. (She pays up, smiling despite herself.)', lose: 'House wins. House usually wins. That\'s why it\'s a house.', tie: 'Dead even. Stake back. Again?',
  caught: '(She puts her hand flat over yours, and the die under it.) I taught half this Market that trick, love. No more bones for you.', banned: 'Not with those hands. Drink, talk, or go.' });
DIALOGS.bones_vance = bonesTree('vance', 'SGT. VANCE // BONES', 'vance', {
  a: 'Bones? On duty? ...Fine. Gate\'s quiet, knees hurt. Three dice, high total wins, triples beat everything. Don\'t tell my lieutenant.',
  win: 'Hrmph. The Ward pays its debts. Slowly. Here.', trip: 'Triple. Of course. Even the dice like you better than me.', lose: 'Ha! Ward wins. First time all week something went my way.', tie: 'Tie. Stake back. Again, before my shift ends.',
  caught: 'Palming dice in front of a cop. In front of a COP. Get away from my table, citizen.', banned: 'No. You know why. Move along.' });
SJ.extend('wen', t => SJ.inject(t, ['a'], [{ t: 'Roll bones with the house?', tag: 'Dice', go: null, act: () => Story.later(() => { const n = npcById('wen'); Dialog.speaker = n; Dialog.open(DIALOGS.bones_wen(), n); }, 0.05) }]));
SJ.extend('vance', t => SJ.inject(t, ['again', 'open'], [{ t: 'Roll you for it?', tag: 'Dice', show: () => !Game.flags.ward_hostile, go: null, act: () => Story.later(() => { const n = npcById('vance'); Dialog.speaker = n; Dialog.open(DIALOGS.bones_vance(), n); }, 0.05) }]));

// ===================================================================
// Lantern stashes: hidden supply tins with notes, three per district
// ===================================================================
const STASH_NOTES = {
  rustline: ['A chalk lantern on the lid, and a note: "Year 28. First safe house, above the dye works. Two beds, one rule: nobody turns alone. Lit by R."',
    'A child\'s handwriting: "IF YOU ARE SICK GO TO MAMA OKORO SHE DOES NOT CALL THE WARD. SHE MAKES A FACE BUT ITS OK."',
    'A list, crossed out and rewritten: "Filters. Stillies. Tins. Batteries for P. A new jacket for Lem, he will not ask." The last line is in Okoro\'s hand.'],
  market: ['A betting slip, Glasswater title fight. The favourite is circled and the circle is torn. On the back: "Saint lost everything. Watch him."',
    'Wen\'s cramped hand: "Radio rules. Curfew first. Names never. If the Ward is listening, play the slow song." Under that: "They are always listening."',
    'A bloodstained menu from Sun\'s stand, folded around a stim. "Everyone eats here. That\'s the peace. Keep it."'],
  drain: ['Scratched into the tin: "Held by Okoro, Year 20. Held by Sough, Year 3. Held by Hush, Year 29." A list of names, and who held them.',
    'A Lazarus pump schedule. Someone has written over Pump 3 in purple: "She is still in there."',
    'A note in a Bloomborn\'s looping letters: "Soft ones leave these for us now. Bandages, salt, a radio. We leave songs back. It is a good trade."'],
  tower: ['A Helix memo, coffee-ringed: "Re: courier wellness. Implant telemetry is a benefit, not surveillance. Smile at the cameras." Someone has drawn a lantern on it.',
    'Rook\'s handwriting, small: "Floor 40 stairwell has no camera. I checked every night for six years. Somebody might need it."',
    'A janitor\'s locker card. On the back: "We clean up after them. We remember everything they throw away."'],
  terrace: ['Gardener\'s notebook: "Roses want rain. Up here, rain is piped in. Down there it falls on people."',
    'A supper invitation, the guest list annotated in pencil: "Never been below. Never been below. Never been below. Born below, never says."',
    'Pressed between two leaves: a paper lantern, folded flat. Somebody up here keeps the faith.']
};
Object.assign(Story, {
  stashCount() { const s = Game.flags.stashes || {}; let n = 0; for (const k in s) n += s[k]; return n; },
  stashTotal() { let n = 0; for (const k in STASH_NOTES) n += STASH_NOTES[k].length; return n; },
  stashSpawn() {
    const id = SJ.here(), notes = STASH_NOTES[id]; if (!notes) return;
    const found = (Game.flags.stashes || {})[id] || 0, left = notes.length - found; if (left <= 0) return;
    const L = Game.level, p = Game.player, f = SJ.flowFrom(p.x, p.y), W = L.w, cands = [];
    for (let ty = 1; ty < L.h - 1; ty++) for (let tx = 1; tx < W - 1; tx++) {
      const d = f[ty * W + tx]; if (d < 12) continue;
      const t = L.T(tx, ty); if (t.solid || t.liquid || t.hurt || t.doorRef || t.exit) continue;
      let walls = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (L.T(tx + dx, ty + dy).solid) walls++;
      if (walls < 2) continue;   // tucked into corners and dead ends
      const x = tx + 0.5, y = ty + 0.5;
      if (Game.npcs.some(n => dist2(n.x, n.y, x, y) < 9) || Game.pickups.some(o => dist2(o.x, o.y, x, y) < 2)) continue;
      cands.push({ x, y, d });
    }
    const rnd = mulberry(strHash('stash|' + id + '|' + found));
    const out = [];
    for (let i = 0; i < left && cands.length; i++) {
      // spread them out: pick a random candidate far from the ones already picked
      let best = null, bs = -1;
      for (let k = 0; k < 40; k++) { const c = cands[Math.floor(rnd() * cands.length)]; const s = Math.min(999, ...out.map(o => dist2(o.x, o.y, c.x, c.y))) + c.d * 0.2; if (s > bs) { bs = s; best = c; } }
      if (!best) break; out.push(best);
      Game.spawnPickup(best.x, best.y, { item: 'lantern_stash' });
    }
    if (!Game.quests.stash && out.length) SJ.board('stash', 'look');
  },
  stashOpened() {
    const f = Game.flags, id = SJ.here(), notes = STASH_NOTES[id] || [];
    Game.takeItem('lantern_stash');
    const s = f.stashes || (f.stashes = {}); const i = s[id] || 0; s[id] = i + 1;
    const note = notes[i] || notes[notes.length - 1] || 'An empty tin with a lantern on the lid.';
    SJ.pay(randi(25, 60));
    const loot = pick([['medkit', 1], ['stim', 2], ['antitox', 1], ['battery', 1]]);
    if (ITEMS[loot[0]]) Game.giveItem(loot[0], loot[1]);
    this.later(() => Game.msg('LANTERN STASH: ' + note, 0xffb040), 0.3);
    Game.gainXp(20);
    const tot = this.stashCount(), all = this.stashTotal();
    this.later(() => Game.msg(`Lantern stashes found: ${tot} of ${all}.`, 0xffd040), 1);
    if (tot >= all) { SJ.board('stash', 'done'); this.rep('lantern', 15); Game.player.statPoints++; this.later(() => Game.msg('Every Lantern stash in the city. +1 stat point.', 0x60ff90), 1.6); }
  },
  stashHint() {
    let best = null, bd = 1e9; const p = Game.player;
    for (const o of Game.pickups) { if (!o.data || o.data.item !== 'lantern_stash') continue; const d = dist2(o.x, o.y, p.x, p.y); if (d < bd) { bd = d; best = o; } }
    if (!best) return null;
    const near = SJ.nearestNpcName(best.x, best.y);
    return `about ${Math.round(Math.sqrt(bd))} metres ${SJ.rel(best.x, best.y)}${near ? `, not far from ${near}` : ''}`;
  }
});
{
  const base = Story.onPickup;
  Story.onPickup = function (item) { base.call(this, item); if (item === 'lantern_stash') this.stashOpened(); };
}
SJ.extend('pixel', t => {
  t.nodes.bip_scan = { text: () => { const h = Story.stashHint(); return h ? `Bip, scan! (Bip spins and beeps.) He says there's a Lantern tin ${h}. He can smell the chalk. Don't ask me how.` : 'Bip, scan! (Bip spins, then droops.) Nothing. You found them all here. Bip is impressed and also sad.'; }, opts: [D.bye('Good drone.')] };
  SJ.inject(t, ['after'], [{ t: 'Can Bip sniff out Lantern stashes?', show: () => !!Game.flags.bip_returned, go: 'bip_scan' }]);
});
SJ.extend('wen', t => {
  t.nodes.stash_tip = { text: () => { const h = Story.stashHint(); return h ? `There's a Lantern tin ${h}. Bring back what you don't need, love.` : 'You\'ve found every tin in Glasswater. Keep your creds.'; }, opts: [D.bye()] };
  SJ.inject(t, ['a'], [{ t: 'Where\'s the nearest Lantern stash?', cost: 20, show: () => repAtLeast('lantern', 'trusted') || !!Game.flags.met_wen, go: 'stash_tip' }]);
});

// ===================================================================
// Night talks: optional conversations that deepen the cast
// ===================================================================
SJ.extend('rook', t => {
  t.nodes.talk1 = { enter: () => Story.flag('rook_talk1'), text: 'Sit, then. (He doesn\'t.) I wore a Helix collar for six years. Guarded a doctor. She made something terrible, then spent every night after trying to unmake it. I lit the first Lantern for her. Two beds above the dye works.', opts: [
    { t: 'Where is she now?', go: 'talk1b' }, D.bye('Thanks for telling me.')] };
  t.nodes.talk1b = { text: '(He looks at the door.) Somewhere the Ward doesn\'t go. You\'ll meet her, if you keep walking the road. She\'ll apologise a lot. Let her.', opts: [D.bye()] };
  t.nodes.talk2 = { enter: () => Story.flag('rook_talk2'), text: () => Game.flags.lem_held === 'stayed' ? 'You stayed with Lem. All night. I\'ve never done that. Not once. I pull people out of water. I don\'t sit with them after. ...Maybe I\'m afraid of what they\'ll say when they wake up.' : 'Lem turned alone. Don\'t carry it like a stone. I carry a few. They don\'t get lighter, you just get used to the stoop.', opts: [
    { t: 'What would they say, when they wake up?', show: () => Game.flags.lem_held === 'stayed', go: 'talk2b' }, D.bye()] };
  t.nodes.talk2b = { text: '(A long pause.) "Why did you." That\'s what they\'d say. And I wouldn\'t have an answer good enough. Go on. Market\'s waiting.', opts: [D.bye()] };
  SJ.inject(t, ['again'], [
    { t: 'Sit a while. Tell me about the Lantern.', tag: 'Talk', show: () => !Game.flags.rook_talk1, go: 'talk1' },
    { t: 'You look like you haven\'t slept.', tag: 'Talk', show: () => !!Game.flags.rook_talk1 && !Game.flags.rook_talk2 && !!Game.flags.lem_held, go: 'talk2' }]);
});
SJ.extend('okoro', t => {
  t.nodes.lullaby = { enter: () => Story.flag('okoro_lullaby'), text: 'The song? (She hums two bars without meaning to.) "Hush now, the rain is only rain." My mother sang it. I sang it to my girl. Now I sing it to anyone on my table who\'s scared. Which is everyone, child.', opts: [D.bye()] };
  t.nodes.clinic = { enter: () => Story.flag('okoro_clinic'), text: 'Thirty-one years ago I had a licence, a daughter and a waiting list. Then the Spill. The licence went first. Then the waiting list was the whole street. I stopped waiting for permission. The clinic is just a door that doesn\'t lock.', opts: [D.bye()] };
  t.nodes.juno_talk = { enter: () => Story.flag('okoro_juno_talk'), text: 'You found her, didn\'t you. I can see it on you. (She sets down the needle very carefully.) Don\'t tell me what she looks like now. Tell me if she\'s afraid. ...No. Don\'t. I\'ll ask her myself.', opts: [D.bye('...')] };
  SJ.inject(t, ['after'], [
    { t: 'That song you hum. What is it?', tag: 'Talk', show: () => !Game.flags.okoro_lullaby, go: 'lullaby' },
    { t: 'How did you start the clinic?', tag: 'Talk', show: () => !Game.flags.okoro_clinic, go: 'clinic' },
    { t: 'About Juno...', tag: 'Talk', show: () => Story.stage('juno') === 'known' && !Game.flags.okoro_juno_talk, go: 'juno_talk' }]);
});
SJ.extend('wen', t => {
  const S = [
    'Last call story? Fine. The Red Night, Year 12. The Ward burned a turning room on Sixth Street with the family still inside. A young sergeant refused the order. They took his badge and gave his commendation to the man who didn\'t refuse. You\'ve met that man. He eats beans.',
    'The first night the Lantern was lit, a man in a rain cape asked me for two beds and no questions. I gave him three beds and a lot of questions. He answered none. I\'ve trusted him ever since.',
    'Tally came to me at fourteen, selling secrets about my own customers. I poured him a drink and told him one secret was worth more kept than sold. He\'s kept exactly one, I think. It\'s mine.'
  ];
  t.nodes.story = { enter: () => { Game.flags.wen_story = (Game.flags.wen_story || 0) + 1; }, text: () => S[Math.max(0, Math.min(S.length, Game.flags.wen_story || 1) - 1)], opts: [D.bye()] };
  SJ.inject(t, ['a'], [{ t: 'Tell me a last call story.', tag: 'Talk', show: () => (Game.flags.wen_story || 0) < S.length, go: 'story' }]);
});
SJ.extend('tally', t => {
  t.nodes.unsold = { enter: () => Story.flag('tally_unsold_secret'), text: () => Game.flags.wen_story >= 3 ? 'Wen told you, didn\'t she. ...Fine. Yes. The one thing I never sold is where her radio is. Everyone asks. I name a price nobody can pay. Don\'t make it weird.' : 'Free questions get free answers, and free answers are worth what you paid. ...But. There is one thing I\'ve never sold. Never will. Ask Wen why. She tells it better, and she\'s cheaper.', opts: [D.bye()] };
  SJ.inject(t, ['again'], [{ t: 'Is there anything you\'d never sell?', tag: 'Talk', show: () => !Game.flags.tally_unsold_secret, go: 'unsold' }]);
});
SJ.extend('noodle', t => {
  t.nodes.peace = { enter: () => Story.flag('sun_peace'), text: 'Why does everyone eat free? Hah. Year 19 the Ward and the Lantern shot it out in front of my stand. Three days. On the fourth day they both came for noodles, because I was the only one still cooking. Nobody shoots the cook. That\'s the whole treaty.', opts: [D.bye()] };
  SJ.inject(t, ['a'], [{ t: 'How did your stand become neutral ground?', tag: 'Talk', show: () => !Game.flags.sun_peace, go: 'peace' }]);
});

// ===================================================================
// Chip check-ins from friends when you reach a new district
// ===================================================================
Object.assign(Story, {
  friendCalls(id) {
    const f = Game.flags;
    if (id === 'market' && !f.fcall_market && repTier('lantern') !== 'hunted') {
      f.fcall_market = true;
      this.later(() => SX.call({ name: 'ROOK', voice: 'rook', emo: 'neutral', lines: [f.meds_vance ? 'You\'re through. ...Wen keeps a light on at the Last Lantern. She\'ll pour for you. I asked her to.' : 'You\'re through. Wen keeps a light on at the Last Lantern. Tell her Rook sent you. She\'ll pretend she doesn\'t know me.'] }), 22);
    }
    if (id === 'drain' && !f.fcall_drain && f.meds_okoro) {
      f.fcall_drain = true;
      this.later(() => SX.call({ name: 'MAMA OKORO', voice: 'okoro', emo: 'worried', lines: ['Child? Rook says you went under. The water down there remembers everything. Keep your mask on and your hands clean.', 'And if you meet anyone afraid down there... you know what to do.'] }), 40);
    }
    if (id === 'tower' && !f.fcall_tower && f.bip_returned) {
      f.fcall_tower = true;
      this.later(() => SX.call({ name: 'PIXEL', voice: 'pixel', emo: 'cheerful', lines: ['Hi! It\'s Pixel! Bip found your chip frequency, don\'t be mad. Bip says you\'re in the tall building. Bip says be careful. Bip says...', 'Okay, I say. I say come back. *cough* That\'s all. Beep.'] }), 25);
    }
  }
});

// ===================================================================
// Hooks: ticks, level entry, kills, rumours, epilogue
// ===================================================================
{
  const baseTick = Story.tick;
  Story.tick = function (dt) { if (baseTick) baseTick.call(this, dt); this.runTick(dt); this.contractTick(dt); this.pitTick(); };
  const baseEnter = Story.onEnterExtra;
  Story.onEnterExtra = function (id) {
    if (baseEnter) baseEnter.call(this, id);
    const f = Game.flags;
    if (f.job && f.job.lvl !== id) f.job = null;
    if (f.contract && f.contract.lvl !== id) f.contract = null;
    f.pit = null;
    for (const q of ['run', 'contract', 'pit']) if (Game.quests[q] && !Game.quests[q].done) SJ.board(q, 'done');
    this.later(() => this.stashSpawn(), 0.1);
    this.friendCalls(id);
  };
  const baseKill = Story.onKillExtra;
  Story.onKillExtra = function (e) { if (baseKill) baseKill.call(this, e); this.contractKill(e); this.pitKill(e); };
}
{
  const base = storyRumors;
  storyRumors = function (district) {
    const out = base(district), f = Game.flags;
    if (f.pit_champ) out.push('Did you see the pit last night? Big Mags went down like a wet tent. The courier didn\'t even breathe hard.');
    if ((f.runsFast || 0) >= 3) out.push('That courier runs Sun\'s noodles so fast they arrive hotter than they left. Physics is crying.');
    if ((f.contracts_done || []).length >= 2) out.push('The Lantern\'s got a new pair of hands. Things that go bump stop bumping.');
    if (Story.stashCount() >= 4) out.push('Somebody\'s been opening the Lantern tins. Rook says it\'s fine. Rook never says it\'s fine.');
    if ((f.bones_won || 0) >= 3) out.push('Somebody took Old Wen at bones three times. THREE. She\'s furious and she\'s buying them drinks.');
    if (f.bones_banned && f.bones_banned.vance) out.push('Vance caught somebody palming dice at the gate. First crime he\'s reported in years.');
    return out;
  };
}
{
  const base = Story.epilogue;
  Story.epilogue = function () {
    const r = base.call(this), f = Game.flags, bits = [];
    if (f.pit_champ) bits.push('In Glasswater, they still tell the story of the night the courier beat Big Mags.');
    if ((f.runs || 0) >= 5) bits.push(`Sun keeps a stool at the stand for the fastest runner he ever had. ${f.runs} deliveries, and he remembers every one.`);
    if ((f.contracts_done || []).length >= 5) bits.push('The Lantern\'s contract board has your name chalked at the top. Nobody has rubbed it off.');
    if (Story.stashCount() >= 9) bits.push('The Lantern tins are full again. Someone keeps leaving notes in them, signed with a courier\'s number.');
    if (bits.length) {
      const at = Math.max(1, r.slides.length - 1);
      r.slides.splice(at, 0, { head: 'THE STREET', text: bits.join(' '), col: 0xffb040 });
      r.lines = r.slides.map(s => s.text);
    }
    return r;
  };
}
