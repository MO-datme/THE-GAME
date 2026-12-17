// Headless music check: plays every song (explore + combat intensity, intro and full sections) in real time,
// measures peak/RMS on the music path and on the master output with AnalyserNodes, and fails on errors,
// silence, or clipping (peak >= 1). Usage: node tools/test_music.js [secondsPerPhase]
const puppeteer = require('/tmp/npm3/node_modules/puppeteer-core');
const path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SEC = +process.argv[2] || 3;
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  const logs = [];
  page.on('console', m => { if (m.type() === 'error') logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
  await sleep(2000);
  const r = await page.evaluate(async (SEC) => {
    const out = [], A = Audio2;
    A.unlock(); Ambience.stop && Ambience.stop();
    await new Promise(r => setTimeout(r, 300));
    const c = A.ctx;
    const mk = node => { const an = c.createAnalyser(); an.fftSize = 2048; node.connect(an); return an; };
    const anM = mk(A.musicBus), anO = mk(A.master);
    const buf = new Float32Array(2048);
    const measure = async (ms) => {
      let pk = 0, pkO = 0, ss = 0, n = 0; const t0 = performance.now();
      while (performance.now() - t0 < ms) {
        anM.getFloatTimeDomainData(buf); for (let i = 0; i < buf.length; i++) { const v = Math.abs(buf[i]); if (v > pk) pk = v; ss += buf[i] * buf[i]; } n += buf.length;
        anO.getFloatTimeDomainData(buf); for (let i = 0; i < buf.length; i++) { const v = Math.abs(buf[i]); if (v > pkO) pkO = v; }
        await new Promise(r => setTimeout(r, 40));
      }
      return { pk, pkO, rms: Math.sqrt(ss / Math.max(1, n)) };
    };
    // time spent in the scheduler (JS-side CPU)
    const origSched = Music.sched.bind(Music); let schedMs = 0, schedN = 0;
    Music.sched = (s, t) => { const a = performance.now(); origSched(s, t); schedMs += performance.now() - a; schedN++; };
    out.push('ctx ' + c.state + ' sr ' + c.sampleRate);
    for (const s of Object.keys(SONGS)) {
      Music.name = null; Music.setIntensity(0); Music.intensity = 0; Music.play(s);
      const S = SONGS[s], N = S.steps || 16;
      const a = await measure(SEC * 1000); // intro / explore
      // jump to the first full 'B' block, explore intensity
      const bi = (S.form || 'B').indexOf('B'); Music.step = Math.max(0, bi) * (S.block || 4) * N; Music.bar = Math.floor(Music.step / N);
      const b = await measure(SEC * 1000);
      Music.setIntensity(1); // combat
      const d = await measure(SEC * 1000);
      Music.setIntensity(0); Music.intensity = 0;
      const f = x => x.toFixed(3);
      out.push(`${s.padEnd(9)} intro pk ${f(a.pk)} rms ${f(a.rms)} | full pk ${f(b.pk)} rms ${f(b.rms)} | combat pk ${f(d.pk)} rms ${f(d.rms)} | master pk ${f(Math.max(a.pkO, b.pkO, d.pkO))}`);
      if (Math.max(a.rms, b.rms, d.rms) < 0.005) out.push('SILENT ' + s);
      if (Math.max(a.pkO, b.pkO, d.pkO) >= 1) out.push('CLIP ' + s);
    }
    Music.play('no_such_song'); out.push('unknown id ignored: still ' + Music.name);
    out.push('sched avg ' + (schedMs / schedN).toFixed(3) + ' ms/step over ' + schedN + ' steps');
    // voice ducking still works
    A.duck(0.3, 0.5); await new Promise(r => setTimeout(r, 400)); out.push('ducked music gain ' + A.musicBus.gain.value.toFixed(3) + ' (vol ' + A.vol.music + ')');
    out.push('lastError ' + window.lastError);
    return out;
  }, SEC);
  const lastErr = await page.evaluate(() => window.lastError);
  console.log(r.join('\n')); if (logs.length) console.log(logs.slice(0, 20).join('\n'));
  await browser.close();
  const bad = lastErr || logs.length || r.some(l => /^(SILENT|CLIP)/.test(l));
  console.log(bad ? 'MUSIC TEST FAILED' : 'MUSIC TEST OK'); process.exit(bad ? 1 : 0);
})();
