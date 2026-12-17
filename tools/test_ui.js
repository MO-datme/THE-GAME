// UI test for w6: title, creation, comms, overlays, HUD juice, factions, journal, settings, shop, epilogue.
const puppeteer = require('/tmp/npm3/node_modules/puppeteer-core');
const path = require('path'), fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = '/tmp/shots_w6';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  const logs = [];
  page.on('console', m => { if (!m.text().includes('GPU stall')) logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
  await sleep(3000);
  const ev = async (code) => { try { return await page.evaluate(code); } catch (e) { return 'EVAL ERR: ' + e.message; } };
  const shot = async n => { await page.evaluate(`HUDFX.wipeT=1`); await sleep(350); return page.screenshot({ path: `${OUT}/${n}.png` }); };
  const key = async k => { await page.keyboard.press(k); await sleep(80); };
  await ev(`Input.requestLock=()=>{}; Game.noLockHint=true; Audio2.unlock();`);
  // stub (test only): mocks for w1/w2 APIs absent in this copy, and gameplay pause while Overlay.blocking
  await ev(`(() => {
    if (typeof FACTIONS === 'undefined') window.FACTIONS = { lantern:{name:'The Lantern',col:0xffb040,short:'LANTERN'}, ward:{name:'The Ward',col:0xffd040,short:'WARD'}, bloom:{name:'The Bloomborn',col:0xa8ff3c,short:'BLOOMBORN'}, rotters:{name:'The Rotters',col:0xff4fb0,short:'ROTTERS'} };
    if (typeof REP_TIERS === 'undefined') window.REP_TIERS = [{id:'hunted',name:'Hunted',min:-100},{id:'wary',name:'Wary',min:-50},{id:'neutral',name:'Neutral',min:-10},{id:'trusted',name:'Trusted',min:11},{id:'sworn',name:'Sworn',min:51}];
    if (typeof repTier === 'undefined') window.repTier = f => { const v=(Game.rep&&Game.rep[f])||0; let t=REP_TIERS[0]; for (const x of REP_TIERS) if (v>=x.min) t=x; return t.id; };
    if (typeof repPriceMul === 'undefined') window.repPriceMul = f => ({hunted:Infinity,wary:1.25,neutral:1,trusted:0.85,sworn:0.75})[repTier(f)];
    for (let i=1;i<=6;i++) if (!ITEMS['shard'+i]) ITEMS['shard'+i] = { name:'Memory Shard '+i+': '+['The Canal','The Office','The Lab','The Gate','The Bridge','The Log'][i-1], type:'key', desc:'A splinter of your route log. Cold water, a swinging lantern.' };
    const up = Game.update.bind(Game); Game.update = dt => { if (Overlay.blocking) return; const tab = Comms.active && Input.pressed.Tab; if (tab) delete Input.pressed.Tab; up(dt); if (tab) Input.pressed.Tab = true; };
  })()`);
  await sleep(1500);
  await shot('01_title');
  console.log('fps probe', await ev(`new Promise(r=>{const f0=UIS.frameNo,t0=performance.now();setTimeout(()=>r([(UIS.frameNo-f0)/((performance.now()-t0)/1000)]),1000)})`));
  // character creation
  await ev(`UIS.create={step:1,name:'VEX',bg:1,stats:{STR:3,REF:3,TEC:3,VIT:3,NRV:3},pts:6,diff:1}; Game.setState('create');`);
  await sleep(700); await shot('02_create');
  await ev(`UIS.create.step=2;`); await sleep(400); await shot('02b_create_stats');
  // into the game
  await ev(`Game.startNew({name:'VEX',bg:'fighter',stats:{STR:6,REF:4,TEC:3,VIT:6,NRV:6},diff:1});`);
  await sleep(900); await shot('03_card');
  await ev(`Game.setState('play')`); await sleep(1200);
  // clear whatever the story queued at game start (prologue flashback, title card, calls) so the test drives its own
  await ev(`Overlay.cineQ.length=0; if (Overlay.cine) Overlay._finish(); Overlay.card=null; Overlay.cardQ.length=0; Comms.clear(); FX.desat=0; if (typeof Story!=='undefined' && Story.q) Story.q.length=0;`); await sleep(300);
  // Comms: 3-line Kade call + a queued Rook call
  console.log('comms', await ev(`(() => { window._commsEnd=0; Comms.call({ name:'Director Kade', voice:'kade', portrait:'kade', lines:['Courier. You missed your check-in. Three days of silence is a long time on my quarterly.', 'Let me be clear: the thing in your head is company property. Bring it home and we forget the canal.', 'Or keep running. The Ward is very good at finding lost laptops.'], onEnd:()=>window._commsEnd++ }); Comms.call({ name:'Rook', voice:'rook', portrait:'rook', lines:['Ignore him. Get to the gate.'], onEnd:()=>window._commsEnd++ }); return [Comms.active, Comms.queue.length]; })()`));
  await sleep(500); await shot('04_comms_ring');
  await sleep(2200); await shot('05_comms_talk');
  await key('Tab'); await sleep(300);
  console.log('after tab', await ev(`[Comms.cur && Comms.cur.i, Game.state]`));
  await key('Tab'); await key('Tab'); await key('Tab'); await key('Tab'); await sleep(1600); await shot('05b_comms_rook');
  for (let i = 0; i < 6; i++) await key('Tab');
  await sleep(800);
  console.log('comms done', await ev(`[window._commsEnd, Comms.active, !!Comms.cur, Game.state]`));
  // HUD juice
  await ev(`(() => { const p=Game.player; p.hp=P.maxHp()*0.2; const e={name:'Shambler',type:'shambler',xp:25,x:p.x+1.5,y:p.y,z:0,h:1.2,r:0.4,T:{}}; Bus.emit('hit', e, 30, true); Bus.emit('kill', e); Bus.emit('kill', {name:'Rotter Punk',xp:40,x:p.x+2,y:p.y+0.5,z:0,h:1.2,r:0.4,T:{}}); Bus.emit('headshot', e); Bus.emit('multikill', 3); p.hurtFrom=p.a+1.2; p.hurtT2=1; Game.gainXp(30); const w=Weap.cur(); if (w && !WEAPONS[w.id].melee) w.mag=1; Story.quest && Object.keys(QUESTS)[0] && Story.quest(Object.keys(QUESTS)[0], Object.keys(QUESTS[Object.keys(QUESTS)[0]].stages)[0]); })()`);
  await sleep(120); await shot('06_hud_juice');
  await ev(`Game.gainXp(5000)`); await sleep(700); await shot('06b_levelup');
  await ev(`Game.player.hp=P.maxHp();`);
  await sleep(2500);
  // Overlay.title
  await ev(`Overlay.title('ACT II', 'The Neon Market: everything is for sale')`);
  await sleep(300); await ev(`Overlay.card.t=1.6; HUDFX.lvlT=9; HUDFX.banner=null`); await sleep(400); await shot('07_act_title');
  await sleep(3000);
  // Overlay.cinematic
  console.log('cine', await ev(`(() => { window._cineEnd=0; Overlay.cinematic(['Cold water. A lantern swinging over the canal.', 'Someone on the bridge says your name like an apology.', 'Then the flash, and the water closes over you.'], { title:'The Canal', desat:true, onEnd:()=>window._cineEnd++ }); return [Overlay.blocking, FX.desat]; })()`));
  await sleep(500); await ev(`Overlay.cine.typed=999; Overlay.cine.t=3`); await sleep(400); await shot('08_cinematic');
  const px0 = await ev(`Game.player.x`);
  await key('Space'); await key('Space'); await sleep(1500); await shot('08b_cinematic_2');
  console.log('cine blocking during', await ev(`[Overlay.blocking, Game.player.x === ${px0}]`));
  await key('Escape'); await sleep(200);
  console.log('cine after esc', await ev(`[window._cineEnd, Overlay.blocking, FX.desat, Game.state]`));
  // character + factions
  await ev(`Game.rep = { lantern: 64, ward: -35, bloom: 18, rotters: -80 }; Game.setState('character'); UIS.charTab=0;`);
  await sleep(500); await shot('09_character');
  await ev(`UIS.charTab=1`); await sleep(300); await shot('10_factions');
  // journal
  await ev(`(() => { const ids=Object.keys(QUESTS); ids.slice(0,4).forEach((id,i)=>{ const st=Object.keys(QUESTS[id].stages); Game.quests[id]={stage: i<2? st[st.length-1] : st[0], done: i<2, order:i}; }); Game.player.items.shard1=1; Game.player.items.shard2=1; Game.player.items.shard5=1; Game.setState('journal'); })()`);
  await sleep(500); await shot('11_journal');
  // settings + controls + pause
  await ev(`UIS.settingsFrom='pause'; Game.setState('settings')`); await sleep(500); await shot('12_settings');
  await ev(`Game.setState('controls')`); await sleep(500); await shot('13_controls');
  // shop
  await ev(`Game.setState('play'); Game.player.creds=900; Shop.open('guns')`); await sleep(500); await shot('14_shop_hunted');
  await ev(`Shop.open('bar')`); await sleep(500); await shot('14b_shop_bar');
  // dead
  await ev(`Game.setState('play'); Game.setState('dead'); Game.deadT=3;`); await sleep(1200); await shot('15_dead');
  // epilogue slideshow with mocked slides
  await ev(`(() => { Story.epilogue = () => ({ title:'THE LONG DAWN', kind:'cure', slides:[ {head:"Okoro's Clinic", text:'The queue at the clinic door stretches around the block. Mama Okoro calls every one of them her children, and means it.'}, {head:'Rook', text:'Rook runs the cure towers from a chair he never sits in. Some nights he still keeps a lantern lit at the hatch.', col:0xffc070}, {head:'Director Kade', text:'Evergreen stops working the same week the Bloom stops spreading. Kade ages a decade in a month.'} ], lines:['legacy'] }); UIS._end=null; UIS.endT=0; Game.endingKind='cure'; Game.setState('ending'); })()`);
  await sleep(600); await ev(`UIS._end.pt=1.4; UIS.endT=3`); await sleep(500); await shot('16_end_title');
  await key('Enter'); await sleep(400); await ev(`UIS._end.typed=999`); await sleep(400); await shot('17_end_slide1');
  await key('Enter'); await sleep(400); await ev(`UIS._end.typed=999`); await sleep(400); await shot('17b_end_slide2');
  await key('Enter'); await key('Enter'); await key('Enter'); await key('Enter'); await sleep(400); await ev(`UIS._end.phase='credits'; UIS._end.pt=3.2`); await sleep(600); await shot('18_end_credits');
  console.log('ending phase', await ev(`UIS._end && UIS._end.phase`));
  for (const k of ['sell', 'bloom', 'nosignal', 'purge']) {
    await ev(`(() => { Story.epilogue = () => ({ title: {sell:'COMPANY MAN',bloom:'THE CITY SINGS',nosignal:'NO SIGNAL',purge:'CLEAN STREETS'}['${k}'], kind:'${k}', lines:['The rain keeps falling on Kessler Sprawl, and the blinds stay shut.'] }); UIS._end=null; UIS.endT=0; Game.setState('play'); Game.setState('ending'); })()`);
    await sleep(300); await ev(`UIS._end.phase='slides'; UIS._end.typed=999; UIS.endT=3`); await sleep(500); await shot('19_end_' + k);
  }
  
  // back to title through the credits
  for (let i = 0; i < 6; i++) await key('Enter');
  await sleep(4500); await key('Enter'); await sleep(200); await key('Enter'); await sleep(1500);
  console.log('final state', await ev(`Game.state`));
  await shot('20_back_title');
  console.log(logs.filter(l => !l.includes('THREE')).slice(0, 30).join('\n'));
  console.log('lastError:', await ev(`String(Game.lastError && (Game.lastError.stack||Game.lastError))`), await ev(`String(window.lastError)`));
  await browser.close();
})();
