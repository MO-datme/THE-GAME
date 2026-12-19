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
  page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
  await sleep(3500);
  const ev = async (code) => { try { return await page.evaluate(code); } catch (e) { return 'EVAL ERR: ' + e.message; } };
  await ev(`Input.requestLock=()=>{}; Game.noLockHint=true;`);
  const key = async (k, n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press(k); await sleep(250); } };
  await key('Enter'); // new game
  await sleep(400);
  await key('Backspace', 6); await page.keyboard.type('NOVA', { delay: 80 }); await key('Enter');
  await sleep(300); await page.screenshot({ path: '/tmp/shots/30_bg.png' });
  await key('ArrowDown', 2); await key('Enter');
  await sleep(300);
  // allocate: click + buttons via state
  await ev(`(() => { const c=UIS.create; c.stats.TEC+=3; c.stats.REF+=3; c.pts=0; })()`);
  await sleep(300); await page.screenshot({ path: '/tmp/shots/31_stats.png' });
  await key('Enter'); await sleep(300); await key('Enter');
  await sleep(1500); await page.screenshot({ path: '/tmp/shots/32_intro.png' });
  await key('Space'); await sleep(300); await key('Enter');
  await sleep(1500); await page.screenshot({ path: '/tmp/shots/33_card.png' });
  await sleep(2500);
  console.log('state', await ev(`[Game.state, Game.player.name, Game.player.bg, JSON.stringify(Game.player.stats)]`));
  // enemy lineup
  await ev(`(() => { const p=Game.player; p.x=20.5; p.y=14.5; p.a=0; p.pitch=0; const t=['shambler','punk','spitter','brute','drone','skitter','howler','gunner','trooper','stalker','turret']; t.forEach((k,i)=>{ const e=Game.spawnEnemy(k, 23+ (i%4)*1.3, 13+Math.floor(i/4)*1.2); e.state='idle'; e.friendly=true; }); Game.player.hp=9999; })()`);
  await sleep(1200); await page.screenshot({ path: '/tmp/shots/34_lineup.png' });
  // NPC look
  await ev(`(() => { const p=Game.player; const n=Game.npcs.find(n=>n.npc==='okoro'); p.x=n.x+1.2; p.y=n.y; p.a=Math.PI; })()`);
  await sleep(1200); await page.screenshot({ path: '/tmp/shots/35_npc.png' });
  // walk with keys a bit
  await ev(`Game.player.x=8.5;Game.player.y=14.5;Game.player.a=0;Game.enemies.forEach(e=>{e.friendly=false;});`);
  await page.keyboard.down('KeyW'); await sleep(1500); await page.keyboard.up('KeyW');
  console.log('moved to', await ev(`[Game.player.x.toFixed(2), Game.player.y.toFixed(2)]`));
  await page.mouse.click(640, 360); await sleep(500);
  await page.screenshot({ path: '/tmp/shots/36_fight.png' });
  await key('Escape'); await sleep(400); await page.screenshot({ path: '/tmp/shots/37_pause.png' });
  console.log(logs.slice(0, 30).join('\n'));
  console.log('lastError:', await ev(`String(Game.lastError && (Game.lastError.stack||Game.lastError))`));
  await browser.close();
})();
