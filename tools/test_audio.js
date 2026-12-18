// Headless audio smoke test: decodes the embedded Kenney samples and fires every mapped sound,
// UI sound, lullaby, sting, comm bed, ambience and song. Fails (exit 1) on errors or decode failures.
const puppeteer = require(require('fs').existsSync('/tmp/npm3/node_modules/puppeteer-core') ? '/tmp/npm3/node_modules/puppeteer-core' : 'puppeteer-core');
const path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  const logs = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
  await sleep(2500);
  const r = await page.evaluate(async () => {
    const out = [], A = Audio2;
    A.unlock();
    for (let i = 0; i < 60 && !A.samplesReady; i++) await new Promise(r => setTimeout(r, 100));
    out.push('ctx ' + (A.ctx && A.ctx.state) + ' samplesReady=' + !!A.samplesReady + ' stats=' + JSON.stringify(A.sampleStats));
    const groups = Object.keys(SFX_DATA), missingGroups = groups.filter(g => !A.hasSample(g));
    if (missingGroups.length) out.push('UNDECODED groups: ' + missingGroups.join(','));
    // every layer must reference an embedded group
    for (const [n, L] of Object.entries(A.LAYERS)) for (const [g] of L.s) if (!SFX_DATA[g]) out.push('LAYER ' + n + ' -> missing group ' + g);
    const names = [...new Set([...Object.keys(A.LAYERS), 'pistol','revolver','smg','shotgun','autoshotgun','rail','plasma','arc','launcher','bio','nail','swing','swingHeavy','meleeHit','bladeHit','zap','explosion','reload','empty','pickup','ammo','health','armor','creds','key','door','locked','hurt','step_concrete','step_metal','step_water','step_grass','wallHit','fleshHit','metalHit','spit','bolt','enemyShot','laser','splat','gib','sizzle','heart','levelup','quest','hack','ability','flash','stim','berserk','spore','teleport','scream','charge','stomp','hover','rocket','spawn','drink','buy','tick','footstep','land','jump','slide','dash','hitmarker','killconfirm','headshot','shell','terminal','coins','ui_hover','ui_select','ui_back','glass','metal','flesh'])];
    let played = 0;
    for (const n of names) { try { A.lastT = {}; A.play(n, { x: 3, y: 4 }, 1); A.play(n); played++; await new Promise(r => setTimeout(r, 8)); } catch (e) { out.push('SFX ' + n + ' ' + e.message); } }
    for (const s of ['concrete', 'metal', 'water', 'grass', 'bogus', undefined]) { A.lastT = {}; A.play('footstep', null, 0.6, { surface: s }); A.footstep(s); }
    // unknown names / bad args must be silent no-ops
    A.play('no_such_sound'); A.play(undefined); A.play(42, null, NaN, -1); A.play('ui_nope'); A.ui('nope');
    for (const k of ['click', 'move', 'open', 'close', 'error', 'type', 'select', 'back', 'hover', 'toggle', 'page', 'confirm', 'scroll']) A.ui(k);
    // rooms, staged reloads for every weapon, district one-shots and the live mix
    for (const k of [...Object.keys(A.ROOMS), 'bogus']) { try { A.setRoom(k); } catch (e) { out.push('AMB room ' + k + ' ' + e.message); } }
    for (const id of Object.keys(WEAPONS)) { try { A.reload(WEAPONS[id], 0.4, null); } catch (e) { out.push('SFX reload ' + id + ' ' + e.message); } }
    for (const n of Object.keys(A.LAYERS).filter(n => n.startsWith('rl_') || n === 'swap')) { if (!A.synth(n, A.sfxBus)) out.push('SFX no recipe ' + n); }
    for (const f of ['drip', 'rattle', 'farShots', 'train', 'pa', 'ding', 'clubBleed', 'clank', 'rats', 'gush', 'hiss', 'lift', 'chimes', 'gust', 'mix', 'enemySteps']) { try { f === 'drip' ? Ambience.drip({ x: 1, y: 1 }) : Ambience[f](); } catch (e) { out.push('AMB ' + f + ' ' + e.message); } }
    A.lowAmmoTick('pistol'); A.play('pistol'); A.play('enemyShot', { x: 5, y: 5 });
    const lul = A.lullaby(); out.push('lullaby ' + lul.toFixed(2) + 's');
    if (!(lul > 6 && lul < 11)) out.push('LULLABY length out of range');
    for (const k of ['reveal', 'quest', 'danger', 'shard', 'call', 'multikill', 'bogus']) A.sting(k);
    A.comm(true); A.comm(true); await new Promise(r => setTimeout(r, 400)); A.comm(false); A.comm(false);
    for (const a of ['rain', 'market', 'sewer', 'tower', 'terrace', 'title', 'bogus']) { try { Ambience.start(a, [{ type: 'buzz', x: 1, y: 1 }, { type: 'machine', x: 1, y: 2 }, { type: 'terminal', x: 2, y: 1 }, { type: 'field', x: 3, y: 1 }, { type: 'fountain', x: 2, y: 2 }, { type: 'weird', x: 0, y: 0 }]); Ambience.update(); Ambience.flyby(); Ambience.chirp(); } catch (e) { out.push('AMB ' + a + ' ' + e.message); } }
    for (const s of [...Object.keys(SONGS), 'no_such_song']) { try { Music.name = null; Music.play(s); if (Music.song) for (let i = 0; i < 48; i++) Music.sched(i, A.ctx.currentTime + i * 0.05); } catch (e) { out.push('SONG ' + s + ' ' + e.message); } }
    Music.name = null; Music.play('terrace'); out.push('terrace playing=' + (Music.name === 'terrace'));
    Music.setIntensity(0); Music.setIntensity(1); out.push('fill queued=' + Music.fill);
    for (let i = 0; i < 40; i++) Music.sched(i, A.ctx.currentTime + i * 0.02);
    out.push('played ' + played + ' names, active sample voices ' + A.activeSmp);
    out.push('lastError ' + window.lastError);
    return out;
  });
  await sleep(2500);
  const lastErr = await page.evaluate(() => window.lastError);
  console.log(r.join('\n')); if (logs.length) console.log(logs.slice(0, 20).join('\n'));
  await browser.close();
  const bad = lastErr || logs.some(l => l.includes('PAGEERROR')) || r.some(l => /^(SFX|AMB|SONG|LAYER|UNDECODED|LULLABY)/.test(l)) || !/samplesReady=true/.test(r[0]) || !/"failed":0/.test(r[0]);
  console.log(bad ? 'AUDIO TEST FAILED' : 'AUDIO TEST OK'); process.exit(bad ? 1 : 0);
})();
