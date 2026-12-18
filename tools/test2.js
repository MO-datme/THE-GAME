const puppeteer = require('/tmp/npm3/node_modules/puppeteer-core');
require('fs').mkdirSync('/tmp/shots/vm', { recursive: true }); require('./testlib').watchdog(400);
const path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  const logs = [];
  page.on('console', m => { if (!m.text().includes('GPU stall')) logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
  await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
  await sleep(3500);
  const ev = async (code) => { try { return await page.evaluate(code); } catch (e) { return 'EVAL ERR: ' + e.message; } };
  await ev(`Input.requestLock=()=>{}; Game.noLockHint=true; Audio2.unlock();`);
  // full new-game via UI keys
  await ev(`UIS.draw; Game.startNew({name:'T2',bg:'fighter',stats:{STR:6,REF:4,TEC:3,VIT:6,NRV:6},diff:1}); Game.setState('play');`);
  await sleep(1500);
  // combat: spawn shambler in front, shoot with shotgun
  console.log('combat', await ev(`(() => { const p=Game.player; p.x=8.5;p.y=14.5;p.a=0;p.pitch=0; const e=Game.spawnEnemy('shambler', 11.5, 14.5); e.alert(); Weap.select(p.weapons.findIndex(w=>w.id==='shotgun')); Weap.swap=0; Weap.cd=0; const hp0=e.hp; Weap.fire(Weap.cur()); return [hp0, e.hp, e.dead, Game.player.weapons.map(w=>w.id+':'+w.mag).join(',')]; })()`));
  await sleep(1500);
  console.log('after enemy approach', await ev(`[Game.player.hp, Game.enemies.filter(e=>!e.dead).map(e=>e.type+':'+e.state+':'+e.x.toFixed(1)).join(' ')]`));
  // melee
  console.log('melee', await ev(`(() => { const p=Game.player; const e=Game.spawnEnemy('punk', p.x+1, p.y); Weap.select(p.weapons.findIndex(w=>w.id==='pipe')); Weap.swap=0;Weap.cd=0; Weap.fire(Weap.cur()); return new Promise(r=>setTimeout(()=>r([e.hp,e.maxHp]),400)); })()`));
  // grenade launcher + plasma + arc + rail
  for (const w of ['launcher', 'plasma', 'arc', 'rail', 'bio', 'nail', 'revolver', 'smg', 'katana', 'baton', 'autoshotgun']) {
    console.log(w, await ev(`(() => { const p=Game.player; p.stats.TEC=7; p.stats.REF=7; p.stats.STR=7; Game.giveWeapon('${w}',1); const i=p.weapons.length-1; Weap.select(i); Weap.swap=0; Weap.cd=0; Weap.reload=0; for(const k in p.ammo) p.ammo[k]=200; p.weapons[i].mag=WEAPONS['${w}'].mag||0; const e=Game.spawnEnemy('brute', p.x+Math.cos(p.a)*3, p.y+Math.sin(p.a)*3); e.state='idle'; e.speed=0; const h=e.hp; Weap.fire(p.weapons[i]); return new Promise(r=>setTimeout(()=>{ const out=[h, Math.round(e.hp), Game.projs.length]; e.hp=0; e.dead=true; e.destroy(); r(out); }, 1200)); })()`));
  }
  // abilities
  for (const ab of ['flashbang', 'stim', 'overload', 'berserk', 'spore']) console.log('ability', ab, await ev(`(() => { const p=Game.player; p.ability='${ab}'; p.abilityCd=0; Game.useAbility(); return p.abilityCd.toFixed(1); })()`));
  // dialogue choices: okoro
  console.log('dlg', await ev(`(() => { const n=Game.npcs.find(n=>n.npc==='okoro'); Dialog.open(DIALOGS.okoro(), n); Dialog.choose(Dialog.options()[2]); Dialog.choose(Dialog.options()[0]); return [Dialog.nodeId, JSON.stringify(Game.quests)]; })()`));
  console.log('dlg2', await ev(`(() => { Dialog.close(); Game.giveItem('crate_meds'); const n=Game.npcs.find(n=>n.npc==='vance'); Dialog.open(DIALOGS.vance(), n); Dialog.choose(Dialog.options()[0]); const o=Dialog.options(); return [Dialog.nodeId, o.map(x=>x.t).join(' | ')]; })()`));
  console.log('vance fight', await ev(`(() => { const o=Dialog.options(); Dialog.choose(o.find(x=>x.t.startsWith('Open the gate or'))); Dialog.choose(Dialog.options()[0]); return [Game.state, Game.enemies.filter(e=>e.npcKill==='vance').length, Game.flags.ward_hostile]; })()`));
  console.log('kill vance', await ev(`(() => { const v=Game.enemies.find(e=>e.npcKill==='vance'); v.damage(9999,'phys','player'); return [Game.flags.gate_open, Game.level.doors.filter(d=>d.lock).map(d=>d.lock).join(',')]; })()`));
  // shop
  console.log('shop', await ev(`(() => { Game.loadLevel('market'); Game.setState('play'); Game.player.creds=5000; Shop.open('guns'); Shop.buy(SHOPS.guns.stock[1]); Shop.buy(SHOPS.guns.stock[10]); Shop.open('armor'); Shop.buy(SHOPS.armor.stock[4]); const s=Shop.sellList(); Shop.sell(s[0]); return [Game.player.creds, Game.player.weapons.length, Game.player.armorOwned.join(',')]; })()`));
  await sleep(600);
  await page.screenshot({ path: '/tmp/shots/20_shop.png' });
  console.log('saint', await ev(`(() => { Game.setState('play'); const n=Game.npcs.find(n=>n.npc==='saint'); Dialog.open(DIALOGS.saint(), n); return Dialog.options().map(o=>o.t).join(' | '); })()`));
  console.log('saint fight', await ev(`(() => { Dialog.choose(Dialog.options().find(o=>o.t.startsWith('I\\'ll take'))); Dialog.choose(Dialog.options()[0]); const s=Game.enemies.find(e=>e.npcKill==='saint'); s.damage(99999,'phys','player'); return [Game.pickups.filter(p=>p.data.item).map(p=>p.data.item).join(','), Game.flags.saint_dead]; })()`));
  // drain: mother
  console.log('drain', await ev(`(() => { Game.loadLevel('drain'); Game.setState('play'); const m=Game.enemies.find(e=>e.type==='mother'); const p=Game.player; p.x=m.x-3; p.y=m.y; Game.giveItem('song'); Dialog.open(DIALOGS.mother(), m); Dialog.choose(Dialog.options()[0]); Dialog.choose(Dialog.options()[0]); Dialog.choose(Dialog.options()[0]); Dialog.close(); return [Game.flags.mother_calm, Game.hasItem('sample'), Game.flags.mutated, Game.player.ability, Game.level.doors.filter(d=>d.lock).length]; })()`));
  await sleep(1200);
  await page.screenshot({ path: '/tmp/shots/21_mother.png' });
  console.log('wake boss test', await ev(`(() => { Game.flags.mother_calm=false; const m=Game.enemies.find(e=>e.type==='mother'); m.friendly=false; Game.wakeBoss(); return m.state; })()`));
  await sleep(2500);
  await page.screenshot({ path: '/tmp/shots/22_motherfight.png' });
  // tower: kade
  console.log('tower', await ev(`(() => { Game.loadLevel('tower'); Game.setState('play'); const k=Game.npcs.find(n=>n.npc==='kade'); const p=Game.player; p.x=k.x; p.y=k.y+3; p.a=-Math.PI/2; Dialog.open(DIALOGS.kade(), k); Dialog.choose(Dialog.options().find(o=>o.t==='No deal.')); Dialog.choose(Dialog.options()[0]); return [Game.state, Game.enemies.filter(e=>e.type==='warden').length]; })()`));
  await sleep(3000);
  await page.screenshot({ path: '/tmp/shots/23_warden.png' });
  console.log('warden kill', await ev(`(() => { const w=Game.enemies.find(e=>e.type==='warden'); w.damage(99999,'phys','player'); const t=Game.props.find(p=>p.data.id==='core'); Story.terminal('core'); return [Game.flags.kade_dead, Dialog.options().map(o=>o.t).join(' | ')]; })()`));
  console.log('ending', await ev(`(() => { Dialog.choose(Dialog.options()[0]); return [Game.state, Game.endingKind]; })()`));
  await sleep(4000);
  await page.screenshot({ path: '/tmp/shots/24_ending.png' });
  console.log(logs.slice(0, 40).join('\n'));
  console.log('lastError:', await ev(`String(Game.lastError && (Game.lastError.stack||Game.lastError))`));
  await browser.close();
})();
