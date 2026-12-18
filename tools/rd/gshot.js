const { chromium } = require('playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file:///home/user/the-game/dist/index.html'); await sleep(4000);
  const ev = c => p.evaluate(c).catch(e => 'ERR ' + e.message);
  await ev(`Input.requestLock=()=>{}; Game.noLockHint=true;`);
  await ev(`Game.startNew({name:'VEX',bg:'cop',stats:{STR:6,REF:6,TEC:6,VIT:6,NRV:6},diff:1});`); await sleep(1000);
  await ev(`Game.setState('play')`); await sleep(500);
  await ev(`Overlay.cineQ.length=0; if (Overlay.cine) Overlay._finish(); Overlay.card=null; Overlay.cardQ.length=0; Comms.clear(); FX.desat=0; if (Story.q) Story.q.length=0; HUDFX.wipeT=1;`); await sleep(500);
  for (const [w, mode] of (process.argv[2] || 'pistol:idle,pistol:fire,shotgun:idle,plasma:fire,katana:idle,pistol:3d').split(',').map(s => s.split(':'))) {
    console.log(w, mode, await ev(`(() => { const p = Game.player; if (!p.weapons.find(x => x.id === '${w}')) Game.giveWeapon ? Game.giveWeapon('${w}', 1) : p.weapons.push({ id: '${w}', q: 1, mag: 99 });
      const i = p.weapons.findIndex(x => x.id === '${w}'); p.cur = i; p.wi = i; Weap.swap = 0; Game.settings.gunArt = ${mode !== '3d'}; return JSON.stringify([Weap.cur() && Weap.cur().id, VM.g2d ? 'g2d' : 'no2d']); })()`));
    await sleep(700);
    if (mode === 'fire') { await ev(`Weap.flash = 0.6; Weap.recoil = 0.6`); await sleep(16); }
    await p.screenshot({ path: `/tmp/g_${w}_${mode}.png` });
  }
  console.log('errs', errs.slice(0, 5)); await b.close();
})();
