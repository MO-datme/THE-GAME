const puppeteer = require('/tmp/npm3/node_modules/puppeteer-core');
require('fs').mkdirSync('/tmp/shots/vm', { recursive: true }); require('./testlib').watchdog(400);
const path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  const logs = [];
  page.on('console', m => { if (!m.text().includes('GPU stall')) logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
  await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
  await sleep(3000);
  const ev = async (code) => { try { return await page.evaluate(code); } catch (e) { return 'EVAL ERR: ' + e.message; } };
  await ev(`Input.requestLock=()=>{}; Game.noLockHint=true;`);
  await ev(`Game.startNew({name:'T6',bg:'fighter',stats:{STR:6,REF:6,TEC:6,VIT:6,NRV:6},diff:1}); Game.setState('play');`);
  await sleep(1200);
  await ev(`(() => { const p=Game.player; p.x=8.5;p.y=14.5;p.a=0;p.pitch=0; p.hp=99999; for (const k in p.ammo) p.ammo[k]=999; for (const id of Object.keys(WEAPONS)) if(!p.weapons.find(w=>w.id===id)) Game.giveWeapon(id,1); })()`);
  const only = process.argv[2] ? process.argv[2].split(',') : Object.keys(await ev(`WEAPONS`));
  for (const id of only) {
    await ev(`(() => { const p=Game.player; Weap.reload=0; Weap.select(p.weapons.findIndex(w=>w.id==='${id}')); Weap.swap=0; Weap.cd=0; })()`);
    await sleep(500);
    await page.screenshot({ path: `/tmp/shots/vm/${id}_0idle.png` });
    await ev(`(() => { Weap.cd=0; Weap.fire(Weap.cur()); })()`);
    await sleep(60);
    await page.screenshot({ path: `/tmp/shots/vm/${id}_1fire.png` });
    await sleep(500);
    const melee = await ev(`!!WEAPONS['${id}'].melee`);
    if (!melee) {
      await ev(`(() => { const w=Weap.cur(); w.mag=0; Weap.startReload(w); })()`);
      const rt = await ev(`Weap.reloadT`);
      await sleep(rt * 1000 * 0.3); await page.screenshot({ path: `/tmp/shots/vm/${id}_2rel.png` });
      await sleep(rt * 1000 * 0.3); await page.screenshot({ path: `/tmp/shots/vm/${id}_3rel.png` });
      await sleep(rt * 1000 * 0.5);
    } else {
      await ev(`(() => { Weap.cd=0; Weap.fire(Weap.cur()); })()`); await sleep(110);
      await page.screenshot({ path: `/tmp/shots/vm/${id}_2swing.png` });
    }
  }
  console.log(logs.slice(0, 20).join('\n'));
  console.log('lastError:', await ev(`String(Game.lastError && (Game.lastError.stack||Game.lastError))`));
  await browser.close();
})();
