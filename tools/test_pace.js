// Pace / combat-feel test (w2). Usage: node tools/test_pace.js [path/to/index.html]
const puppeteer = require('/tmp/npm3/node_modules/puppeteer-core');
const path = require('path'), fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SHOTS = '/tmp/shots_w2'; fs.mkdirSync(SHOTS, { recursive: true });
(async () => {
  const file = process.argv[2] || path.join(__dirname, '..', 'dist', 'index.html');
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  const logs = [];
  page.on('console', m => { if (!m.text().includes('GPU stall')) logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await page.goto('file://' + path.resolve(file));
  await sleep(3500);
  const ev = async (code) => { try { return await page.evaluate(code); } catch (e) { return 'EVAL ERR: ' + e.message; } };
  const shot = n => page.screenshot({ path: `${SHOTS}/${n}.png` });
  await ev(`Input.requestLock=()=>{}; Game.noLockHint=true; Audio2.unlock();
    window.__ev = {}; for (const k of ['jump','land','slide','dash','headshot','multikill','kill','hit','ambush','allyDown']) Bus.on(k, (...a) => { (__ev[k] = __ev[k] || []).push(a.map(x => typeof x === 'object' ? (x && x.type) : x)); });
    Game.startNew({name:'PACE',bg:'cop',stats:{STR:5,REF:5,TEC:4,VIT:6,NRV:5},diff:1}); Game.setState('play'); Game.flags.no_ambush = true; Game.ambushZones = []; Game.giveWeapon('shotgun');`);
  const gwait = async (secs) => ev(`new Promise(r=>{ const t0=Game.t; const id=setInterval(()=>{ if(Game.t-t0>=${secs}){clearInterval(id); r();} },15); })`);
  const rwait = async (secs) => ev(`new Promise(r=>{ let a=0, last=performance.now(); const id=setInterval(()=>{ const n=performance.now(); a+=Math.min(0.05,(n-last)/1000); last=n; if(a>=${secs}){clearInterval(id); r();} },15); })`);
  await sleep(800);
  // recorder in game time
  await ev(`window.__rec = { t:0, max:0, dist:0, t90:null, on:false }; Bus.on('update', dt => { const r=__rec; if(!r.on) return; const p=Game.player; r.t+=dt; const s=Math.hypot(p.vx,p.vy); r.max=Math.max(r.max,s); r.dist+=s*dt; if(r.t90===null && r.target && s>=r.target*0.9) r.t90=r.t; });`);
  const runFor = async (keys, secs, setup = '') => {
    await ev(`(() => { Game.enemies.forEach(e=>{ if(!e.dead) e.state='idle'; e.speed=0; }); const p=Game.player; p.x=3.5; p.y=14.5; p.a=0; p.vx=p.vy=0; p.pitch=0; p.slideT=0; p.dashT=0; p.dashCd=0; p.slideCd=0; Object.assign(__rec,{t:0,max:0,dist:0,t90:null,on:true,target:${'(P.speed()*' + (keys.includes('ShiftLeft') ? '(typeof PACE!=="undefined"?PACE.sprintMul:1.45)' : '1') + ')'}}); for (const k of ${JSON.stringify(keys)}) Input.keys[k]=true; ${setup} })()`);
    await ev(`new Promise(r => { const t0=__rec.t; const id=setInterval(()=>{ if(__rec.t-t0>=${secs}) { clearInterval(id); r(); } }, 20); })`);
    const out = await ev(`(() => { __rec.on=false; for (const k in Input.keys) Input.keys[k]=false; return { maxSpeed:+__rec.max.toFixed(2), avgSpeed:+(__rec.dist/__rec.t).toFixed(2), t90:__rec.t90===null?null:+__rec.t90.toFixed(2), gameT:+__rec.t.toFixed(2) }; })()`);
    return out;
  };
  const hasPace = await ev(`typeof PACE !== 'undefined'`);
  console.log('fps', await ev(`new Promise(r=>{ let n=0; const t0=performance.now(); const f=()=>{ n++; if(performance.now()-t0<1000) requestAnimationFrame(f); else r(n); }; requestAnimationFrame(f); })`));
  console.log('build has PACE:', hasPace, ' P.speed()=', await ev(`P.speed().toFixed(2)`));
  console.log('run   ', JSON.stringify(await runFor(['KeyW'], 1.2)));
  console.log('sprint', JSON.stringify(await runFor(['KeyW', 'ShiftLeft'], 1.2)));
  if (hasPace) {
    // slide: sprint, then C
    await ev(`(() => { const p=Game.player; p.x=3.5; p.y=14.5; p.a=0; Input.keys.KeyW=true; Input.keys.ShiftLeft=true; })()`);
    await ev(`new Promise(r=>{ const t0=Game.stats.time; const id=setInterval(()=>{ if(Game.stats.time-t0>0.6){clearInterval(id); r();} },20); })`);
    await ev(`Object.assign(__rec,{t:0,max:0,dist:0,t90:null,on:true,target:0}); Input.pressed.KeyC=true; Input.keys.KeyC=true;`);
    await sleep(120); await shot('01_slide');
    await ev(`new Promise(r=>{ const id=setInterval(()=>{ if(__rec.t>0.6){clearInterval(id); r();} },20); })`);
    console.log('slide ', JSON.stringify(await ev(`(() => { __rec.on=false; for (const k in Input.keys) Input.keys[k]=false; return { peak:+__rec.max.toFixed(2), dist06:+__rec.dist.toFixed(2), events:(__ev.slide||[]).length, charOpen: Game.state }; })()`)));
    // dash
    await ev(`(() => { const p=Game.player; p.x=3.5; p.y=14.5; p.a=0; p.vx=p.vy=0; p.dashCd=0; Object.assign(__rec,{t:0,max:0,dist:0,t90:null,on:true,target:0}); Input.pressed.KeyF=true; })()`);
    await sleep(60); await shot('02_dash');
    await ev(`new Promise(r=>{ const id=setInterval(()=>{ if(__rec.t>0.4){clearInterval(id); r();} },20); })`);
    console.log('dash  ', JSON.stringify(await ev(`(() => { __rec.on=false; return { peak:+__rec.max.toFixed(2), dist04:+__rec.dist.toFixed(2), events:(__ev.dash||[]).length, fovKick:+(Game.fovKick||0).toFixed(2) }; })()`)));
    // double-tap shift dash
    await ev(`(() => { const p=Game.player; p.dashCd=0; p.shiftTapT=Game.t-0.1; Input.pressed.ShiftLeft=true; })()`); await sleep(100);
    console.log('dash (double-tap shift) events', await ev(`(__ev.dash||[]).length`));
    // jump / land
    await ev(`Input.pressed.Space=true;`); await gwait(1.0);
    console.log('jump/land events', await ev(`JSON.stringify({ jump:(__ev.jump||[]).length, land:(__ev.land||[]).map(a=>+a[0].toFixed(1)) })`));
    // C while standing still -> character sheet
    await ev(`(() => { const p=Game.player; p.vx=p.vy=0; Input.pressed.KeyC=true; })()`); await sleep(150);
    console.log('C when still ->', await ev(`Game.state`)); await ev(`Game.setState('play')`);
  }
  // scripted fight: hitstop, headshot, hit markers, gibs
  console.log('fight', await ev(`(async () => {
    const p=Game.player; p.x=8.5; p.y=14.5; p.a=0; p.pitch=0; p.vx=p.vy=0;
    const e=Game.spawnEnemy('punk', 12.5, 14.5); e.alert(); e.cd=5;
    let maxHs=0; const hsT = setInterval(()=>{ maxHs=Math.max(maxHs, FX.hitstop||0); }, 5);
    Weap.select(p.weapons.findIndex(w=>WEAPONS[w.id].cat==='pistol')); Weap.swap=0;
    // aim at the head
    const head = e.z + e.h*0.9, eye = p.z+0.6; p.pitch = Math.atan2(head-eye, 4);
    const hp0=e.hp; let shots=0;
    while(!e.dead && shots<12) { Weap.cd=0; Weap.reload=0; Weap.cur().mag=12; Weap.fire(Weap.cur()); shots++; await new Promise(r=>setTimeout(r,90)); }
    clearInterval(hsT);
    return JSON.stringify({ hp0, dead:e.dead, shots, maxHitstop:+maxHs.toFixed(3), hitMarker:Game.hitMarker, headshots:(__ev.headshot||[]).length, gameTimeScaleWorks: typeof FX.hitstop });
  })()`));
  await shot('03_fight');
  // knockback + stagger on a shotgun blast
  console.log('knockback', await ev(`(async () => { const p=Game.player; p.pitch=-0.05; const e=Game.spawnEnemy('brute', p.x+2.2, p.y); e.alert(); e.cd=9; const x0=e.x; Weap.select(p.weapons.findIndex(w=>w.id==='shotgun')); Weap.swap=0; Weap.cd=0; Weap.cur().mag=6; Weap.fire(Weap.cur()); await new Promise(r=>setTimeout(r,450)); return JSON.stringify({ hp:e.hp+'/'+e.maxHp, pushed:+(e.x-x0).toFixed(2), state:e.state, dead:e.dead, gibbed: e.dead && e.mesh && e.mesh.scale.y<0.9 }); })()`));
  // multikill
  console.log('multikill', await ev(`(() => { const p=Game.player; const es=[0,1,2].map(i=>Game.spawnEnemy('shambler', p.x+2+i*0.7, p.y+1.5)); for (const e of es) e.damage(9999,'phys','player'); return JSON.stringify({ multikill:(__ev.multikill||[]).map(a=>a[0]), chain:Game.chain, streak:Game.streak }); })()`));
  // ally skirmish
  await ev(`(() => { for (const e of Game.enemies) if(!e.dead){ e.hp=0; e.dead=true; e.destroy(); } const p=Game.player; p.x=8.5; p.y=14.5; p.a=0; p.pitch=0;
    window.__al = [Game.spawnEnemy('trooper', 9.5, 13.8, {ally:true, name:'Lantern Rae'}), Game.spawnEnemy('punk', 9.5, 15.2, {ally:true, name:'Lantern Ivo'})];
    window.__foes = [Game.spawnEnemy('punk', 17.5, 14.5), Game.spawnEnemy('punk', 18.5, 13.5), Game.spawnEnemy('shambler', 18.5, 15.5)];
    for (const f of __foes) f.alert(); window.__php = p.hp; p.hp = 9999; })()`);
  console.log('friendly fire', await ev(`(() => { const a=__al[0]; const h=a.hp; const d=a.damage(50,'phys','player'); const p=Game.player; const savedA=p.a; p.a=Math.atan2(a.y-p.y,a.x-p.x); p.pitch=0; Weap.hitscan({x:p.x,y:p.y,z:p.z+0.6}, p.a, 0, 40, 'phys', 0, false, false); p.a=savedA; return JSON.stringify({ dmgReturned:d, hpBefore:h, hpAfter:a.hp, hostile:a.hostile }); })()`));
  await sleep(2500); await shot('04_allies');
  await ev(`new Promise(r=>{ const t0=Game.stats.time; const id=setInterval(()=>{ if(Game.stats.time-t0>14 || __foes.every(f=>f.dead)){clearInterval(id); r();} },50); })`);
  console.log('skirmish', await ev(`JSON.stringify({ foesDead: __foes.filter(f=>f.dead).length, foesHp: __foes.map(f=>f.hp), allies: __al.map(a=>a.name+':'+a.hp+'/'+a.maxHp+(a.dead?' DEAD':'')), playerHpLost: 9999-Game.player.hp, targetsOfFoes: __foes.map(f=>f.tgt===Game.player?'player':f.tgt?f.tgt.name:'-') })`));
  await shot('05_skirmish');
  await ev(`Game.player.hp = P.maxHp()`);
  // ambush
  console.log('ambush', await ev(`(() => { const p=Game.player; const out=Game.ambush(3, ['punk','shambler']); return JSON.stringify({ n:out.length, visible: out.filter(e=>Game.level.los(p.x,p.y,p.z+0.6,e.x,e.y,e.z+0.5)).length, dists: out.map(e=>+Math.hypot(e.x-p.x,e.y-p.y).toFixed(1)), states: out.map(e=>e.state) }); })()`));
  await sleep(2500); await shot('06_ambush');
  // Overlay blocking hook
  console.log('overlay', await ev(`(async () => { window.Overlay = { blocking:true, u:0, d:0, update(){this.u++}, draw(){this.d++} }; const t0=Game.stats.time; await new Promise(r=>setTimeout(r,500)); const frozen = Game.stats.time===t0; Overlay.blocking=false; await new Promise(r=>setTimeout(r,300)); const res = JSON.stringify({ frozenWhileBlocking:frozen, resumed: Game.stats.time>t0, updates:Overlay.u, draws:Overlay.d }); delete window.Overlay; return res; })()`));
  // doors open faster
  console.log('door', await ev(`(async () => { const d=Game.level.doors.find(d=>!d.lock); if(!d) return 'none'; d.target=0; d.open=0; Game.openDoor(d); const t0=Game.stats.time; await new Promise(r=>{ const id=setInterval(()=>{ if(d.open>=1||Game.stats.time-t0>3){clearInterval(id); r();} },10); }); return 'open in '+(Game.stats.time-t0).toFixed(2)+'s game time'; })()`));
  // death -> quick restart
  await ev(`Game.hurtPlayer(99999,'phys',null)`);
  const st0 = await ev(`Game.state`); await rwait(2.0); await sleep(300);
  console.log('death restart', st0, '->', await ev(`JSON.stringify({ state:Game.state, hp:Math.round(Game.player.hp), dead:Game.player.dead })`));
  console.log(logs.slice(0, 20).join('\n'));
  console.log('lastError:', await ev(`String(window.lastError || (Game.lastError && (Game.lastError.stack||Game.lastError)))`));
  await browser.close();
})();
