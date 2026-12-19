// Side activities test: courier runs, Lantern contracts, Pit Night, bones, Lantern stashes,
// night talks, friend calls, rumours and the epilogue slide.
// Run: node tools/build.js && NODE_PATH=$(npm root -g) node tools/test_sidejobs.js
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
  await page.waitForTimeout(2500);
  let fails = 0; const check = (name, ok, info = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info ? ': ' + info : '')); if (!ok) fails++; };
  const ev = async (code) => { try { return await page.evaluate(code); } catch (e) { return 'EVAL ERR: ' + e.message; } };
  await ev(`Input.requestLock=()=>{}; Game.noLockHint=true; Audio2.unlock();
    window.frames = (n) => new Promise(r => { let k = 0; const f = () => { if (++k >= n) r(Game.state); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
    window.closeAll = () => { let n = 0; while ((Game.state === 'dialogue' || Dialog.cur) && n++ < 50) Dialog.close(); if (Game.state !== 'play') Game.setState('play'); if (typeof Comms !== 'undefined') { const all = [Comms.cur].concat(Comms.queue).filter(Boolean); Comms.cur = null; Comms.queue.length = 0; Comms.active = false; all.forEach(c => c.onEnd && c.onEnd()); } let k = 0; while (typeof Overlay !== 'undefined' && Overlay.cine && k++ < 20) Overlay._finish(); };
    window.flush = async () => { for (let i = 0; i < 60 && Story.q.length; i++) { closeAll(); const it = Story.q.shift(); try { it.fn(); } catch (e) { console.error(e); } } closeAll(); };
    window.newGame = () => { Game.startNew({ name: 'ASH', bg: 'fighter', stats: { STR: 7, REF: 7, TEC: 7, VIT: 7, NRV: 7 }, diff: 0 }); Game.setState('play'); };
    window.go = async (id) => { closeAll(); Game.loadLevel(id); Game.setState('play'); await frames(5); await flush(); };
    window.talk = (id) => { closeAll(); const n = Game.npcs.find(n => n.npc === id); if (!n) return 'NO NPC ' + id; Dialog.speaker = n; Dialog.open(DIALOGS[id](), n); return Dialog.nodeId; };
    window.opt = (sub) => { const o = Dialog.options().find(o => o.t.includes(sub)); if (!o) return 'NO OPT ' + sub + ' in [' + Dialog.options().map(o => o.t).join(' | ') + ']'; Dialog.choose(o); return Dialog.cur ? Dialog.nodeId : 'closed'; };
    window.runQ = () => { while (Story.q.length) { const it = Story.q.shift(); try { it.fn(); } catch (e) { console.error(e); } } };
    window.killAll = (pred) => { for (const e of Game.enemies.slice()) if (!e.dead && pred(e)) e.damage(99999, 'phys', 'player'); };
  `);
  await ev(`newGame()`); await page.waitForTimeout(300); await ev(`flush()`);
  // every node of every tree evaluates
  const walk = await ev(`(() => { const bad = []; let n = 0; for (const k of ['noodle','wen','pharmacist','okoro','rook','vance','pixel','tally','elder','pit','bones_wen','bones_vance','grinder','patch','saint','preacher','citizenA','resident1','resident2','resident3','aubade','lem2','beggar']) { if (!DIALOGS[k]) { bad.push('missing ' + k); continue; } const t = DIALOGS[k](); for (const id in t.nodes) { n++; try { const x = t.nodes[id]; const s = typeof x.text === 'function' ? x.text() : x.text; if (!s) bad.push(k + '.' + id + ' empty'); (x.opts || []).forEach(o => o.show && o.show()); } catch (e) { bad.push(k + '.' + id + ' ' + e.message); } } } return { n, bad }; })()`);
  check('all side dialogue nodes evaluate', walk.bad && !walk.bad.length, walk.n + ' nodes ' + JSON.stringify(walk.bad));

  // ---- courier run (Rustline, Sun) ----
  const run = await ev(`(async () => { const r = {}; Game.flags.met_okoro = true; r.offer = [talk('noodle'), opt('Need a runner'), opt('Give me the run')].join(' > ');
    const j = Game.flags.job; r.job = j && { to: j.to, limit: j.limit }; closeAll(); const c0 = Game.player.creds;
    r.start = talk(j.to); closeAll(); await flush(); r.paid = Game.player.creds - c0; r.cleared = !Game.flags.job; r.runs = Game.flags.runs; return r; })()`);
  check('courier run starts with a timer', run.job && run.job.limit > 5, JSON.stringify(run));
  check('recipient opens on the delivery line and pays', run.start === 'deliv' && run.paid > 0 && run.cleared && run.runs === 1, JSON.stringify(run));
  const late = await ev(`(async () => { talk('noodle'); opt('Need a runner'); opt('Give me the run'); closeAll(); const j = Game.flags.job; Story.runTick(j.limit + 1); const r = { late: j.late }; const c0 = Game.player.creds; talk(j.to); r.text = Dialog.fullText; closeAll(); await flush(); r.paid = Game.player.creds - c0; return r; })()`);
  check('late delivery still pays, no tip', late.late && late.paid > 0, JSON.stringify(late));

  // ---- contract (Rustline, Rook) ----
  const con = await ev(`(async () => { const r = {}; Game.flags.met_rook = true; r.d = [talk('rook'), opt('Any Lantern work'), opt('Consider it done')].join(' > '); closeAll(); await flush();
    const c = Game.flags.contract; r.need = c && c.need; r.marked = Game.enemies.filter(e => !e.dead && e.contract).length; const c0 = Game.player.creds;
    killAll(e => e.contract); await flush(); r.got = c ? c.got : -1; r.done = (Game.flags.contracts_done || []).slice(); r.paid = Game.player.creds - c0; return r; })()`);
  check('contract spawns its marked targets', con.need > 0 && con.marked > 0, JSON.stringify(con));
  check('contract completes and pays over the chip', con.done && con.done.includes('canal') && con.paid > 0, JSON.stringify(con));
  const respawn = await ev(`(async () => { talk('rook'); opt('Any Lantern work'); opt('Consider it done'); closeAll(); await flush(); const before = Game.enemies.filter(e => !e.dead && e.contract).length; for (const e of Game.enemies.filter(e => e.contract)) { e.destroy(); e.dead = true; } Game.enemies = Game.enemies.filter(e => !e.dead); Story.contractTick(20); return { before, after: Game.enemies.filter(e => !e.dead && e.contract).length }; })()`);
  check('lost contract targets get re-spawned', respawn.before > 0 && respawn.after > 0, JSON.stringify(respawn));

  // ---- night talks ----
  const talks = await ev(`[talk('rook'), opt('Sit a while'), opt('Where is she'), (closeAll(), Game.flags.meds_okoro = true, talk('okoro')), opt('That song'), (closeAll(), talk('noodle')), opt('neutral ground')].join(' > ')`);
  check('night talks with Rook, Okoro and Sun', !/NO /.test(talks), talks);

  // ---- bones with Vance ----
  const bones = await ev(`(async () => { Game.addCreds(1000); Game.flags.met_vance = true; const r = [talk('vance'), opt('Roll you for it')]; runQ(); r.push(Dialog.cur && Dialog.cur.name); r.push(opt('Roll for 10.')); r.push(Dialog.text.slice(0, 40)); closeAll(); return r; })()`);
  check('bones with Vance plays a round', /BONES/.test(bones[2] || '') && /win|lose|tie/.test(bones[3]), JSON.stringify(bones));

  // ---- stashes ----
  const st = await ev(`(async () => { const n0 = Game.pickups.filter(p => p.data.item === 'lantern_stash').length; Game.flags.bip_returned = true; const hint = [talk('pixel'), opt('Bip sniff'), Dialog.fullText]; closeAll();
    const p = Game.pickups.find(p => p.data.item === 'lantern_stash'); const c0 = Game.player.creds; if (p) { Game.collect(p.data); p.destroy(); Game.pickups = Game.pickups.filter(o => o !== p); } await flush();
    return { n0, hint: hint[2], found: (Game.flags.stashes || {}).rustline, paid: Game.player.creds - c0, quest: Game.quests.stash && Game.quests.stash.stage, inv: Game.hasItem('lantern_stash') }; })()`);
  check('three stashes hidden in Rustline', st.n0 === 3, JSON.stringify(st));
  check('Bip points at a stash', /metres/.test(st.hint || ''), st.hint);
  check('opening a stash pays and counts', st.found === 1 && st.paid > 0 && !st.inv, JSON.stringify(st));

  // ---- Market: pit night, bones with Wen, contract giver ----
  await ev(`go('market')`);
  const pit = await ev(`(async () => { const r = {}; Game.addCreds(500); Game.flags.met_tally = true; r.d = [talk('tally'), opt('Any fights'), opt('I\\'m in')].join(' > '); closeAll(); await flush();
    r.r1 = Game.enemies.filter(e => !e.dead && e.pit).length; killAll(e => e.pit); await flush(); r.pit = Game.flags.pit && { round: Game.flags.pit.round, pot: Game.flags.pit.pot };
    // the between-rounds dialog was opened by flush; reopen to choose
    Dialog.open(DIALOGS.pit(), Game.npcs.find(n => n.npc === 'tally')); r.mid = Dialog.nodeId; opt('Let it ride'); closeAll(); await flush(); r.r2 = Game.enemies.filter(e => !e.dead && e.pit).length;
    killAll(e => e.pit); await flush(); Dialog.open(DIALOGS.pit(), null); opt('Let it ride'); closeAll(); await flush(); r.r3 = Game.enemies.filter(e => !e.dead && e.pit).length; r.champName = (Game.enemies.find(e => !e.dead && e.pit && /Mags/.test(e.name)) || {}).name;
    const c0 = Game.player.creds; killAll(e => e.pit); await flush(); r.won = Game.player.creds - c0; r.champ = Game.flags.pit_champ; return r; })()`);
  check('pit round one spawns fighters', pit.r1 >= 2, JSON.stringify(pit));
  check('pot carries between rounds', pit.pit && pit.pit.round === 1 && pit.pit.pot > 0 && pit.mid === 'mid', JSON.stringify(pit));
  check('final round has Big Mags and pays the champion', pit.r2 >= 2 && pit.r3 >= 2 && !!pit.champName && pit.won > 0 && pit.champ, JSON.stringify(pit));
  const wen = await ev(`(async () => { Game.flags.met_wen = true; const r = [talk('wen'), opt('Roll bones')]; runQ(); r.push(Dialog.cur && Dialog.cur.name); closeAll(); r.push(talk('wen'), opt('last call story'), Dialog.text.slice(0, 30)); closeAll(); r.push(talk('wen'), opt('Any Lantern work')); closeAll(); r.push(talk('wen'), opt('Need a runner')); closeAll(); return r; })()`);
  check('Wen offers bones, stories, contracts and runs', /BONES/.test(wen[2] || '') && !wen.some(x => /^NO /.test(String(x))), JSON.stringify(wen));
  const rum = await ev(`JSON.stringify(storyRumors('market').filter(s => /pit|Mags|noodles so fast|Lantern tins|new pair/.test(s)))`);
  check('street rumours react to side activities', /Mags/.test(rum), rum);

  // ---- Drain: elder contract and Okoro's call ----
  await ev(`go('drain')`);
  const dr = await ev(`(async () => { Game.flags.met_elder = true; const r = [talk('elder'), opt('something the camp needs')]; closeAll(); return r.concat([Story.stashSpawn && Game.pickups.filter(p => p.data.item === 'lantern_stash').length]); })()`);
  check('Elder offers camp work, drain stashes spawn', !dr.some(x => /^NO /.test(String(x))) && dr[2] === 3, JSON.stringify(dr));

  // ---- epilogue ----
  const ep = await ev(`(() => { Game.flags.runs = 6; Game.endingKind = 'cure'; const r = Story.epilogue(); const s = r.slides.find(s => s.head === 'THE STREET'); return s ? s.text : null; })()`);
  check('epilogue has THE STREET slide', /Mags|Sun/.test(ep || ''), ep);
  check('no page errors', !errs.length, JSON.stringify(errs.slice(0, 6)));
  await browser.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
