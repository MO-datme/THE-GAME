// HD overlay screenshots (w8): title, creation, combat HUD with target ID, dialogue portrait, comms,
// cinematic, character/factions, shop, epilogue at 1280x720 and 1920x1080. Usage: node tools/test_hd.js [WxH]
const puppeteer = require('/tmp/npm3/node_modules/puppeteer-core');
const path = require('path'), fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = '/tmp/shots_w8';
fs.mkdirSync(OUT, { recursive: true });
const sizes = (process.argv[2] ? [process.argv[2]] : ['1280x720', '1920x1080']).map(s => s.split('x').map(Number));
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  for (const [VW, VH] of sizes) {
    const tag = VW + 'x' + VH;
    const page = await browser.newPage();
    await page.setViewport({ width: VW, height: VH });
    const logs = [];
    page.on('console', m => { if (m.type() === 'error') logs.push(m.text()); });
    page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
    await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
    await sleep(3000);
    const ev = async (code) => { try { return await page.evaluate(code); } catch (e) { return 'EVAL ERR: ' + e.message; } };
    const shot = async n => { await ev(`HUDFX.wipeT=1`); await sleep(400); await page.screenshot({ path: `${OUT}/${tag}_${n}.png` }); };
    await ev(`Input.requestLock=()=>{}; Game.noLockHint=true; Audio2.unlock();`);
    await sleep(800); await shot('01_title');
    await ev(`UIS.create={step:1,name:'VEX',bg:1,stats:{STR:3,REF:3,TEC:3,VIT:3,NRV:3},pts:6,diff:1}; Game.setState('create');`);
    await sleep(500); await shot('02_create');
    await ev(`Game.startNew({name:'VEX',bg:'fighter',stats:{STR:6,REF:4,TEC:3,VIT:6,NRV:6},diff:1}); Game.setState('play');`);
    await sleep(1500);
    await ev(`Overlay.cineQ.length=0; if (Overlay.cine) Overlay._finish(); Overlay.card=null; Overlay.cardQ.length=0; Comms.clear(); FX.desat=0; if (Story.q) Story.q.length=0; Game.msgs.length=0;`);
    // combat scene: hostiles, an ally, NPCs, crosshair on the brute
    console.log(tag, 'scene', await ev(`(() => { const p=Game.player; p.x=8.5; p.y=14.5; p.a=0; p.pitch=0; p.hp=P.maxHp(); Game.god=true;
      const mk=(t,x,y,o)=>{ const e=Game.spawnEnemy(t,x,y,o||{}); e.speed=0; e.cd=999; e.faceA=Math.PI; return e; };
      const b=mk('brute',12.6,14.5); b.alert(); b.hp=b.maxHp*0.62;
      const pk=mk('punk',14.5,12.9); pk.alert();
      const sh=mk('shambler',18,16.2); sh.state='idle';
      const dr=mk('drone',13.5,16.0); dr.alert();
      const al=mk('punk',11,12.6,{ally:true,name:'Lantern Runner',spr:LANTERN_SPR,sprKey:'lantern_runner'});
      const far=mk('gunner',24,14.8); far.alert();
      const behind=mk('punk',4,14.5); behind.alert();
      const n=spawnNpc('rook', 10.6, 16.3); const n2=spawnNpc('citizenA', 16, 12.8);
      Game.hurtPlayer=()=>{};
      return Game.enemies.length + ' enemies, ' + Game.npcs.length + ' npcs'; })()`));
    await sleep(900); await shot('03_combat_targetid');
    await ev(`Bus.emit('hit', Game.enemies[0], 30, true);`); await sleep(60); await shot('03b_hitmarker');
    // HUD juice: kill feed, multikill, level-up, damage direction
    await ev(`(() => { const p=Game.player; Bus.emit('kill', Game.enemies[1]); Bus.emit('kill', Game.enemies[2]); p.hurtT2=1; p.hurtFrom=p.a+Math.PI*0.6; HUDFX.hurtT=0; HUDFX.hurtAmt=0.6; Game.gainXp(200); })()`);
    await sleep(500); await shot('03c_juice_levelup');
    // crowd: many civilians + hostiles in view -> labels must stay capped and readable
    await ev(`(() => { for (let i=0;i<10;i++) spawnNpc(i%2?'citizenA':'citizenB', 13+i*0.7, 13.2+(i%3)*0.9); for (let i=0;i<6;i++){ const e=Game.spawnEnemy('punk', 16+i, 13.5+(i%2)*1.6, {}); e.speed=0; e.cd=999; e.alert(); } Game.player.hurtT2=0; })()`);
    await sleep(900); await shot('03d_crowd');
    // pause / settings / controls (HUD must be hidden)
    await ev(`Game.setState('pause')`); await sleep(400); await shot('03e_pause');
    await ev(`UIS.settingsFrom='pause'; Game.setState('settings')`); await sleep(400); await shot('03f_settings');
    await ev(`Game.setState('controls')`); await sleep(400); await shot('03g_controls');
    await ev(`Game.setState('play')`);
    // pointer lock: a click in play must land on the WebGL canvas (the HD layer is pointer-events:none) and request lock
    await ev(`window._lk=0; Input.requestLock=()=>{ window._lk++; }; Input.locked=false;`);
    await page.mouse.click(VW / 2, VH / 2); await sleep(120);
    console.log(tag, 'click target', await ev(`document.elementFromPoint(${VW / 2}, ${VH / 2}).id`), 'lock requests', await ev(`window._lk`), '(expect c, >=1)');
    await ev(`Input.requestLock=()=>{}`);
    // dialogue with portrait
    await ev(`(() => { const n=Game.npcs.find(n=>n.npc==='okoro'); Dialog.open(DIALOGS.okoro(), n); Dialog.t=99; })()`);
    await sleep(700); await shot('04_dialogue');
    await ev(`Dialog.close(); Game.setState('play')`);
    // comms
    await ev(`Comms.call({ name:'Director Kade', voice:'kade', portrait:'kade', lines:['Courier. You missed your check-in. Three days of silence is a long time on my quarterly.', 'Bring it home and we forget the canal.'] });`);
    await sleep(500); await shot('05a_comms_ring');
    await sleep(2400); await shot('05b_comms_kade');
    await ev(`Comms.clear(); Comms.call({ name:'Rook', voice:'rook', portrait:'rook', lines:['Ignore him. Get to the gate. Wen says the Ward is moving tonight.'] }); Comms.update(0.016); Comms._line(Comms.cur); Comms.cur.typed=40;`);
    await sleep(500); await shot('05c_comms_rook');
    await ev(`Comms.clear()`);
    // cinematic + act card
    await ev(`Overlay.cinematic(['Cold water. A lantern swinging over the canal.', 'Someone on the bridge says your name like an apology.'], { title:'SHARD 1 // The Canal', desat:true });`);
    await sleep(500); await ev(`Overlay.cine.typed=999; Overlay.cine.t=3`); await sleep(300); await shot('06_cinematic');
    await ev(`Overlay._finish(); FX.desat=0; Overlay.title('ACT II', 'The Neon Market: everything is for sale');`); await sleep(300); await ev(`Overlay.card.t=1.6`); await sleep(300); await shot('07_act_title');
    await ev(`Overlay.card=null`);
    // character / factions / journal / inventory
    await ev(`Game.rep = { lantern: 64, ward: -35, bloom: 18, rotters: -80 }; Game.setState('character'); UIS.charTab=0;`); await sleep(400); await shot('08_character');
    await ev(`UIS.charTab=1`); await sleep(300); await shot('09_factions');
    await ev(`Game.setState('inventory')`); await sleep(300); await shot('10_inventory');
    await ev(`Game.setState('journal')`); await sleep(300); await shot('10b_journal');
    await ev(`Game.setState('map')`); await sleep(300); await shot('10c_map');
    await ev(`Game.setState('play'); Game.setState('intro_card'); Game.cardT=0.6;`); await sleep(500); await shot('10d_intro_card');
    // mouse hit-test: hover the pause menu's 2nd item at its drawn position and confirm selection moves there
    await ev(`Game.setState('pause'); UIS.menuSel=0;`); await sleep(200);
    const hit = await ev(`(() => { const w=36, x=Math.floor((R.ucols-w)/2), y=Math.floor(R.urows/2)-9; return [ (x+5)*HD.cw, (y+2+0.5)*HD.ch ]; })()`);
    await page.mouse.move(hit[0], hit[1]); await sleep(250);
    console.log(tag, 'mouse hover -> menuSel', await ev(`UIS.menuSel`), '(expect 1)');
    await ev(`Game.setState('play')`);
    await ev(`Game.setState('play'); Game.player.creds=900; Shop.open('guns')`); await sleep(400); await shot('11_shop');
    await ev(`Game.setState('play'); Game.setState('dead'); Game.deadT=3;`); await sleep(800); await shot('12_dead');
    await ev(`(() => { Story.epilogue = () => ({ title:'THE LONG DAWN', kind:'cure', slides:[ {head:"Okoro's Clinic", text:'The queue at the clinic door stretches around the block. Mama Okoro calls every one of them her children, and means it.'} ], lines:['x'] }); UIS._end=null; UIS.endT=0; Game.endingKind='cure'; Game.setState('ending'); })()`);
    await sleep(500); await ev(`UIS._end.pt=1.4; UIS.endT=3`); await sleep(400); await shot('13_end_title');
    await ev(`UIS._end.phase='slides'; UIS._end.typed=999; UIS._end.pt=1; UIS.endT=20`); await sleep(400); await shot('14_end_slide');
    console.log(tag, 'errors:', logs.slice(0, 10).join(' | ') || 'none', 'lastError:', await ev(`String(Game.lastError && (Game.lastError.stack||Game.lastError))`), await ev(`String(window.lastError)`));
    await page.close();
  }
  await browser.close();
})();
