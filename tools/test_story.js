// Story test (w1): every dialog/terminal node, flashbacks, quests, and all five endings.
const { launch, URL, sleep, outDir, watchdog, fastMode, shooter } = require('./testlib');
const OUT = outDir('story');
watchdog(300);
(async () => {
  const browser = await launch();
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  const logs = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await page.goto(URL);
  await sleep(3000); await fastMode(page);
  const ev = async (code) => { try { return await page.evaluate(code); } catch (e) { return 'EVAL ERR: ' + e.message; } };
  const shot = shooter(page, OUT);
  await ev(`Input.requestLock=()=>{}; Game.noLockHint=true; Audio2.unlock();
    // skip cinematics (as Escape would) and fast-forward chip calls (as Tab would), running their onEnd hooks
    window.skipScenes = () => { for (let n = 0; n < 50 && (Overlay.cine || Comms.cur || Comms.queue.length); n++) { if (Overlay.cine) { Overlay._finish(); continue; } const c = Comms.cur || Comms.queue.shift(); Comms.cur = c; Comms._end(); } Overlay.card = null; Overlay.cardQ.length = 0; };
    // what is on screen: a dialog tree name, or CINE:<title> for an Overlay cinematic
    window.scene = () => Dialog.cur ? Dialog.cur.name : Overlay.cine ? 'CINE:' + Overlay.cine.title : null;
    window.closeAll = () => { let n = 0; skipScenes(); while ((Game.state === 'dialogue' || Dialog.cur) && n++ < 50) { Dialog.close(); skipScenes(); } if (Game.state !== 'play' && Game.state !== 'ending') Game.setState('play'); };
    window.newGame = (bg) => { Game.startNew({ name: 'ASH', bg, stats: { STR: 7, REF: 7, TEC: 7, VIT: 7, NRV: 7 }, diff: 0 }); Game.setState('play'); };
    window.go = (id) => { closeAll(); Game.loadLevel(id); Game.setState('play'); };
    window.talk = (id) => { closeAll(); const n = Game.npcs.find(n => n.npc === id); if (!n) return 'NO NPC ' + id; Dialog.speaker = n; Dialog.open((DIALOGS[id] || DIALOGS[n.D.dialog])(), n); return Dialog.nodeId + ': ' + Dialog.fullText.slice(0, 70); };
    window.pickOpt = (sub) => { const o = Dialog.options().find(o => o.t.includes(sub)); if (!o) return 'NO OPT ' + sub + ' in [' + Dialog.options().map(o => o.t).join(' | ') + ']'; Dialog.choose(o); return (Dialog.nodeId || '-') + ': ' + (Dialog.cur ? Dialog.fullText.slice(0, 90) : '(closed)'); };
    window.frames = (n) => new Promise(r => { let k = 0; const f = () => { if (++k >= n) r(Game.state); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
    window.drain = async () => { for (let i = 0; i < 40; i++) { skipScenes(); if (Story.q.length === 0 && Game.state === 'play' && !Overlay.blocking) break; if (Game.state === 'dialogue') closeAll(); await frames(3); } return Game.state; };
    // walk every node of every dialog factory and terminal (text + options must evaluate)
    window.walkAll = () => { const bad = []; let count = 0;
      const walk = (name, tree) => { for (const id in tree.nodes) { try { Dialog.cur = tree; Dialog.node = tree.nodes[id]; const n = tree.nodes[id]; const t = typeof n.text === 'function' ? n.text() : n.text; if (typeof t !== 'string' || !t.length) bad.push(name + '.' + id + ' empty'); Dialog.options().forEach(o => { if (typeof o.t !== 'string') bad.push(name + '.' + id + ' opt'); }); count++; } catch (e) { bad.push(name + '.' + id + ': ' + e.message); } } Dialog.cur = null; Dialog.node = null; };
      for (const k in DIALOGS) { try { walk(k, DIALOGS[k]()); } catch (e) { bad.push(k + ' factory: ' + e.message); } }
      for (const k in TERMINALS) { try { walk('T.' + k, TERMINALS[k]()); } catch (e) { bad.push('T.' + k + ': ' + e.message); } }
      return count + ' nodes; bad=' + JSON.stringify(bad); };
  `);
  // ---------- ACT 1 ----------
  await ev(`newGame('medic')`); await sleep(600);
  console.log('prologue', await ev(`(async () => { await frames(30); return [Game.state, scene(), FX.desat]; })()`));
  await shot('01_shard1');
  console.log('walkAll', await ev(`walkAll()`));
  await ev(`closeAll()`); await ev(`drain()`);
  console.log('okoro', await ev(`[talk('okoro'), pickOpt('"ASH."'), pickOpt('What do you need'), pickOpt('get your crate')].join(' || ')`));
  console.log('crate', await ev(`(async () => { closeAll(); Game.giveItem('crate_meds'); Story.onPickup('crate_meds'); await frames(200); const r = [talk('okoro'), pickOpt('Hand over'), pickOpt('Why does that matter')]; closeAll(); await frames(120); return r.concat([JSON.stringify(Game.rep), Story.stage('lem'), Game.flags.kcall_offer]).join(' || '); })()`));
  console.log('pixel', await ev(`[talk('pixel'), pickOpt('keep an eye'), (closeAll(), Game.giveItem('bip'), talk('pixel')), pickOpt('Give Bip'), pickOpt('Very weird'), (closeAll(), talk('pixel')), pickOpt('That\\'s not rain dust')].join(' || ')`));
  console.log('vigil', await ev(`(async () => { const r = [talk('beggar'), pickOpt('Let me look at you')]; closeAll(); await frames(60); const v = Game.flags.vigil; const s1 = [v && v.dur, Game.enemies.filter(e => e.name === 'Shambler at the Shutters').length]; v.t = v.dur - 0.05; await frames(10); await drain(); return r.concat([JSON.stringify(s1), Game.flags.lem_held, !!Game.npcs.find(n => n.npc === 'lem2'), Story.stage('lem')]).join(' || '); })()`));
  await shot('02_vigil_after');
  console.log('cabinet', await ev(`(closeAll(), Story.terminal('okoro_cabinet'), [Dialog.fullText.slice(0, 60), pickOpt('case book')]).join(' || ')`));
  console.log('okoro after', await ev(`[talk('okoro'), pickOpt('girl in the photo'), (closeAll(), talk('okoro')), pickOpt('Pixel')].join(' || ')`));
  console.log('fenn rust', await ev(`(async () => { closeAll(); Game.flags.fenn_near = true; Game.player.x = 22.5; Game.player.y = 13.5; await frames(10); const r = [scene(), pickOpt('No.'), pickOpt('Fight your way')]; await frames(5); return r.concat([Game.enemies.filter(e => e.fennSquad).length, Story.stage('fenn')]).join(' || '); })()`));
  console.log('vance', await ev(`[talk('vance'), pickOpt('Market'), pickOpt('creds instead')].join(' || ') + ' | method=' + Game.flags.wall_method`));
  console.log('rumors', await ev(`JSON.stringify(storyRumors('rustline').slice(0, 5))`));
  // left-Lem path in a fresh game
  console.log('lem left', await ev(`(async () => { newGame('runner'); await frames(20); closeAll(); Game.flags.act_prologue = true; Story.q.length = 0; Game.flags.meds_vance = true; Story.startLem('self'); const r = [talk('beggar'), pickOpt('stay till morning')]; closeAll(); Game.player.x = 30.5; Game.player.y = 14.5; await frames(400); return r.concat([Game.flags.lem_held, Game.enemies.filter(e => e.isLemShambler).length]).join(' || '); })()`));
  console.log('runner chip', await ev(`(async () => { closeAll(); Story.q.length = 0; Story.kadeCall('threat'); skipScenes(); for (let i = 0; i < 120 && !Dialog.cur; i++) await frames(2); const r = [scene(), pickOpt('Trace it')]; closeAll(); return r.concat([Game.flags.kade_traced]).join(' || '); })()`));
  // ---------- ACT 2 ----------
  await ev(`go('market')`); await sleep(400); await ev(`drain()`);
  await shot('03_market');
  console.log('tally', await ev(`(async () => { const r = [talk('tally'), pickOpt('How do I get in'), pickOpt('Where do I find')]; closeAll(); await frames(30); closeAll(); Story.terminal('tally_term'); r.push(Dialog.fullText.slice(0, 40)); r.push(pickOpt('Plug your skull')); await frames(30); r.push(scene()); closeAll(); await drain(); r.push(Game.flags.rook_truth_source, Game.flags.shard5_seen); r.push(talk('tally'), pickOpt('Who did you sell'), pickOpt('Unsell it. (300')); return r.join(' || '); })()`));
  console.log('lumen', await ev(`[talk('preacher'), pickOpt('What do you want'), pickOpt('Give me the vial'), (closeAll(), Story.terminal('freight'), pickOpt('swap the vial')), Game.flags.communion, Game.hasItem('evergreen')].join(' || ')`));
  await ev(`Game.addCreds(3000)`);
  console.log('saint', await ev(`[talk('saint'), pickOpt('Name your price'), pickOpt('Pay.'), pickOpt('Lift the Ledger'), Game.hasItem('ledger'), Story.stage('ledger')].join(' || ')`));
  console.log('wen', await ev(`[talk('wen'), pickOpt('Thanks'), pickOpt('About this Ledger'), Game.flags.patron_heard].join(' || ')`));
  console.log('fenn market', await ev(`(async () => { closeAll(); Game.flags.tracker_dead = false; Game.player.x = 19.5; Game.player.y = 3.5; await frames(10); const r = [scene(), Dialog.fullText.slice(0, 60), pickOpt('Wen, get down'), pickOpt('Fight.')]; return r.join(' || '); })()`));
  console.log('grinder', await ev(`(Game.rep.bloom = 30, [talk('grinder'), pickOpt('back shelf'), pickOpt('take it')].join(' || '))`));
  // ---------- ACT 3 ----------
  await ev(`go('drain')`); await sleep(400);
  console.log('drain enter', await ev(`(async () => { await frames(20); return [Story.q.length, Game.flags.act3].join(' '); })()`));
  console.log('marrow', await ev(`(async () => { closeAll(); Story.q.length = 0; Game.flags.tally_unsold = false; const m = Game.npcs.find(n => n.npc === 'marrow'); Game.player.x = m.x; Game.player.y = m.y + 3; const r = [talk('marrow'), pickOpt('You drugged me'), pickOpt('Play the note'), pickOpt('Explain the key'), pickOpt('another way'), pickOpt('Give me what I need'), pickOpt('ll be back')]; await frames(40); r.push('cine=' + (scene())); closeAll(); await frames(60); r.push(Game.enemies.filter(e => e.isFenn || e.raider).length, Story.stage('fenn')); return r.join(' || '); })()`));
  await shot('04_raid');
  console.log('fenn down', await ev(`(async () => { const f = Game.enemies.find(e => e.isFenn); f.damage(f.hp - 5, 'phys', 'player'); await frames(10); const r = [scene(), pickOpt('Same chip'), pickOpt('Walk away')]; closeAll(); for (const e of Game.enemies) if (e.raider) e.damage(9999, 'phys', 'player'); await frames(10); return r.concat([Game.flags.fenn_state, Game.flags.card_helix, Game.flags.marrow_dead, Game.flags.raid && Game.flags.raid.done]).join(' || '); })()`));
  console.log('roster', await ev(`(closeAll(), Story.terminal('marrow_term'), [pickOpt('Next entry'), pickOpt('Data Spike'), pickOpt('Lazarus roster'), Game.flags.juno_known].join(' || '))`));
  console.log('radio', await ev(`(closeAll(), Story.terminal('lantern_radio'), [pickOpt('Tell Okoro about Juno'), !!Game.npcs.find(n => n.npc === 'okoro2')].join(' || '))`));
  console.log('elder/hush/lem2', await ev(`[talk('elder'), pickOpt('Who were you'), pickOpt('Who is she'), talk('hush2'), Game.flags.lem_held === 'stayed' ? talk('lem2') : 'lem2 absent, Lem turned alone: ' + !Game.npcs.some(n => n.npc === 'lem2')].join(' || ')`));
  console.log('hush companion', await ev(`(async () => { closeAll(); Game.flags.hush_saved = true; const r = [talk('hush2'), pickOpt('Walk with me')]; closeAll(); const p = Game.player; const h = Game.npcs.find(n => n.npc === 'hush2'); for (let i = 0; i < 20; i++) { p.x += 0.15; await frames(2); } r.push(Game.flags.hush_companion, h && dist2(h.x, h.y, p.x, p.y).toFixed(2)); return r.join(' || '); })()`));
  console.log('burning', await ev(`(async () => { closeAll(); const w = Game.rep.ward; Game.rep.ward = -80; const n0 = Game.enemies.length; Story.burning(); await frames(10); closeAll(); const r = [Game.flags.drain_burned, Game.enemies.length - n0]; Game.rep.ward = w; return r.join(' || '); })()`));
  console.log('okoro sings', await ev(`(async () => { closeAll(); await drain(); closeAll(); const r = [talk('okoro2'), pickOpt('Sing to her'), pickOpt('Go with her')]; for (let i = 0; i < 100 && !Dialog.cur; i++) await frames(3); r.push(Dialog.cur && Dialog.nodeId, pickOpt('...'), pickOpt('Wait. Let them'), pickOpt('Take the tissue'), pickOpt('Refuse')); closeAll(); return r.concat([Game.flags.okoro_met_juno, Game.flags.mother_calm, Game.hasItem('sample'), Story.stage('juno')]).join(' || '); })()`));
  await shot('05_mother');
  // ---------- ACT 4 ----------
  await ev(`(Game.rep.lantern = 70, Game.rep.bloom = 60, Game.rep.rotters = 55, Game.rep.ward = 20, Game.flags.lem_held = 'stayed')`);
  await ev(`go('tower')`); await sleep(300);
  console.log('lobby', await ev(`(async () => { await drain(); await frames(120); await drain(); return [JSON.stringify(Game.flags.stand_squads), Game.enemies.filter(e => e.ally).map(e => e.name).join(','), Game.flags.kcall_bargain].join(' || '); })()`));
  await shot('06_lobby');
  console.log('rook2', await ev(`[talk('rook2'), pickOpt('Why'), pickOpt('I forgive you'), pickOpt('Sit with me'), pickOpt('shoulder'), Game.flags.rook_state, Game.flags.rook_tender].join(' || ')`));
  console.log('terminals', await ev(`['kade_desk','lab_term','fenn_locker','lobby_screen'].map(t => (closeAll(), Story.terminal(t), Dialog.fullText.slice(0, 40))).join(' || ')`));
  await ev(`go('terrace')`); await sleep(300);
  console.log('terrace', await ev(`(async () => { await frames(20); const c = scene(); closeAll(); await drain(); return [c, talk('aubade'), pickOpt('Downstairs'), pickOpt('Helix'), pickOpt('Something else'), pickOpt('Ledger'), Game.flags.ledger_use, talk('gardener'), talk('pharmacist'), talk('resident1')].join(' || '); })()`));
  await shot('07_terrace');
  await ev(`go('tower')`); await sleep(300);
  console.log('kade', await ev(`(async () => { await drain(); const r = [talk('kade'), Dialog.options().map(o => o.t.slice(0, 25)).join('/'), pickOpt('No deal.'), pickOpt('Fight.')]; const w = Game.enemies.find(e => e.type === 'warden'); r.push(w && w.name + ' ' + w.maxHp); w.damage(99999, 'phys', 'player'); await frames(30); r.push('shard6=' + (scene())); closeAll(); await drain(); closeAll(); Story.terminal('core'); r.push(Dialog.options().map(o => o.t.slice(0, 22)).join('/')); return r.join(' || '); })()`));
  console.log('walkAll2', await ev(`walkAll()`));
  // ---------- all five endings ----------
  for (const [k, setup] of [
    ['cure', `Game.flags.marrow_dead = false; Game.giveItem('sample')`],
    ['purge', `Game.flags.vance_dead = true; Game.flags.hush_saved = true`],
    ['bloom', `Game.flags.communion = 'helped'; Game.player.mutated = true`],
    ['sell', `Game.flags.ledger_use = 'aubade'`],
    ['nosignal', `Game.flags.rook_state = 'killed'; Game.player.mutated = false; Game.flags.mutated = false`]]) {
    const r = await ev(`(() => { closeAll(); ${setup}; Story.ending('${k}'); const e = Story.epilogue(); return JSON.stringify({ title: e.title, kind: e.kind, n: e.slides.length, lines: e.lines.length, slides: e.slides.map(s => s.head + ': ' + s.text) }, null, 1); })()`);
    console.log('ENDING', k, r);
  }
  await sleep(1500);
  await shot('08_ending');
  // core flow: no-signal through the console
  console.log('core nosignal', await ev(`(() => { Game.setState('play'); Game.flags.kade_dead = true; Story.terminal('core'); pickOpt('Pull the Data Spike'); pickOpt('Pull it'); return [Game.state, Game.endingKind]; })()`));
  console.log(logs.slice(0, 30).join('\n'));
  console.log('lastError:', await ev(`String((Game.lastError && (Game.lastError.stack || Game.lastError)) || window.lastError)`));
  await browser.close();
})();
