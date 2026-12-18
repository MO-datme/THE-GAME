const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/shots'; require('fs').mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const logs = []; p.on('console', m => { if (m.type() === 'error') logs.push(m.text()); }); p.on('pageerror', e => logs.push('PAGEERROR ' + e.message));
  await p.goto('file:///home/user/the-game/dist/index.html' + (process.env.Q || '')); await sleep(4000);
  const ev = c => p.evaluate(c).catch(e => 'ERR ' + e.message);
  await ev(`Input.requestLock=()=>{}; Game.noLockHint=true;`);
  console.log('art', await ev(`Object.keys(Art.img).length + ' ready ' + Object.values(Art.img).filter(i=>i.complete&&i.naturalWidth).length`));
  await ev(`UIS.create={step:1,name:'VEX',bg:0,stats:{STR:3,REF:3,TEC:3,VIT:3,NRV:3},pts:6,diff:1}; Game.setState('create');`);
  await sleep(800); await p.screenshot({ path: OUT + '/01_create.png' });
  await ev(`Game.startNew({name:'VEX',bg:'fighter',stats:{STR:6,REF:4,TEC:3,VIT:6,NRV:6},diff:1});`); await sleep(1000);
  await ev(`Game.setState('play'); `); await sleep(500);
  await ev(`Overlay.cineQ.length=0; if (Overlay.cine) Overlay._finish(); Overlay.card=null; Overlay.cardQ.length=0; Comms.clear(); FX.desat=0; if (typeof Story!=='undefined' && Story.q) Story.q.length=0; HUDFX.wipeT=1;`); await sleep(800);
  // line up characters in front of the player
  const r = await ev(`(() => { const pl = Game.player, a = pl.yaw !== undefined ? pl.yaw : 0; 
    const ids = ${JSON.stringify((process.argv[3] || 'okoro,rook,vance,hush,pixel').split(','))};
    for (const e of Game.enemies) e.remove = true;
    const fx = -Math.sin(R.camera.rotation.y), fy = -Math.cos(R.camera.rotation.y), rx = Math.cos(R.camera.rotation.y), ry = -Math.sin(R.camera.rotation.y);
    const out = [];
    ids.forEach((id, i) => { const k = (i - (ids.length - 1) / 2) * 0.8, x = pl.x + fx * ${+process.env.D || 2.6} + rx * k, y = pl.y + fy * ${+process.env.D || 2.6} + ry * k;
      try { if (ENEMY_TYPES[id]) { const e = Game.spawnEnemy(id, x, y, { friendly: true }); e.faceA = Math.atan2(pl.y - y, pl.x - x) + ${process.env.TURN ? 'i * 0.8' : '0'}; out.push(id); }
            else { const n = spawnNpc(id, x, y); out.push(id + ':' + !!n); } } catch (e) { out.push(id + ' ERR ' + e.message); } });
    return out.join(' '); })()`);
  console.log('spawn', r);
  await sleep(1500); await p.screenshot({ path: OUT + '/02_lineup.png' });
  await ev(`for (const e of Game.enemies) { e.hp = 0; e.die && e.die(); }`); await sleep(1200); await p.screenshot({ path: OUT + '/03_dead.png' });
  console.log('talk', await ev(`(() => { const n = Game.npcs.find(n => n.npc === '${process.argv[4] || 'okoro'}'); if (!n) return 'no npc'; const D = DIALOGS[n.npc] || DIALOGS[n.D.dialog]; Dialog.speaker = n; Dialog.open(D(), n); return 'ok'; })()`));
  await sleep(2500); await p.screenshot({ path: OUT + '/04_dialog.png' });
  console.log(logs.slice(0, 10).join('\n'));
  await b.close();
})();
