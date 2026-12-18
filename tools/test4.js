const puppeteer = require('/tmp/npm3/node_modules/puppeteer-core');
require('fs').mkdirSync('/tmp/shots/vm', { recursive: true }); require('./testlib').watchdog(400);
const path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  const logs = [];
  page.on('console', m => { if (!m.text().includes('GPU stall')) logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
  await sleep(3000);
  const r = await page.evaluate(async () => {
    const out = [];
    Audio2.unlock(); await new Promise(r => setTimeout(r, 300));
    out.push('ctx ' + (Audio2.ctx && Audio2.ctx.state));
    const names = ['pistol','revolver','smg','shotgun','autoshotgun','rail','plasma','arc','launcher','bio','nail','swing','swingHeavy','meleeHit','bladeHit','zap','explosion','reload','empty','pickup','ammo','health','armor','creds','key','door','locked','hurt','step_concrete','step_metal','step_water','wallHit','fleshHit','metalHit','spit','bolt','enemyShot','laser','splat','gib','sizzle','heart','levelup','quest','hack','ability','flash','stim','berserk','spore','teleport','scream','charge','stomp','hover','rocket','spawn','drink','buy','tick'];
    for (const n of names) { try { Audio2.play(n, { x: 3, y: 4 }); } catch (e) { out.push('SFX ' + n + ' ' + e.message); } }
    for (const k of ['click','move','open','close','error','type']) Audio2.ui(k);
    for (const v in VOICES) { try { Audio2.speak('Hello there, how are you doing today?', VOICES[v]); } catch (e) { out.push('VOICE ' + v + ' ' + e.message); } }
    for (const t in ENEMY_TYPES) for (const k of ['alert','pain','death','idle','attack','taunt']) { try { Audio2.grunt(ENEMY_TYPES[t].voice, k, { x: 1, y: 1 }); } catch (e) { out.push('GRUNT ' + t + e.message); } }
    for (const a of ['rain','market','sewer','tower','title']) { try { Ambience.start(a, [{ type: 'buzz', x: 1, y: 1 }, { type: 'bubble', x: 2, y: 2 }, { type: 'machine', x: 1, y: 2 }]); Ambience.update(); Ambience.siren(); Ambience.thunder(); } catch (e) { out.push('AMB ' + a + ' ' + e.message); } }
    for (const s in SONGS) { try { Music.name = null; Music.play(s); for (let i = 0; i < 40; i++) Music.sched(i, Audio2.ctx.currentTime + i * 0.05); } catch (e) { out.push('SONG ' + s + ' ' + e.message); } }
    return out;
  });
  await sleep(2000);
  console.log(r.join('\n')); console.log(logs.slice(0, 20).join('\n'));
  await browser.close();
})();
