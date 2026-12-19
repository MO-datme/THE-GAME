// Shared helpers for the headless puppeteer tests in tools/test*.js.
// - loads dist/index.html from this repo (relative to tools/)
// - writes screenshots to a per-test /tmp/wt-tests-<name> dir (created on demand)
// - caps every CDP call (protocolTimeout) and the whole run (watchdog) so a test never hangs
// Override the puppeteer / chrome locations with PUPPETEER_CORE and CHROME_BIN.
const path = require('path'), fs = require('fs');
const puppeteer = require(process.env.PUPPETEER_CORE || '/tmp/npm3/node_modules/puppeteer-core');

const DIST = path.join(__dirname, '..', 'dist', 'index.html');
const URL = 'file://' + DIST;
const sleep = ms => new Promise(r => setTimeout(r, ms));

function outDir(name) {
  const d = '/tmp/wt-tests-' + name;
  fs.mkdirSync(d, { recursive: true });
  return d;
}

let _browser = null;
// Kill the run after `secs` seconds of wall time, whatever it is doing.
function watchdog(secs) {
  const t = setTimeout(async () => {
    console.log(`TIMEOUT: test exceeded ${secs}s, aborting`);
    try { if (_browser) await Promise.race([_browser.close(), sleep(3000)]); } catch (e) { }
    process.exit(2);
  }, secs * 1000);
  t.unref();
  return t;
}

async function launch(opts = {}) {
  const args = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required', ...(opts.args || [])];
  _browser = await puppeteer.launch({
    executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome', headless: 'new', args,
    protocolTimeout: (opts.protocolTimeout || 90) * 1000,
  });
  return _browser;
}

// page.evaluate wrapper that returns 'EVAL ERR: ...' instead of throwing
const evaluator = page => async code => { try { return await page.evaluate(code); } catch (e) { return 'EVAL ERR: ' + e.message.split('\n')[0]; } };

// Swiftshader renders a 1280x720 frame in ~180ms, so frame-driven logic crawls at ~5 fps.
// fastMode() skips the WebGL pass (UI canvas and game logic still run every frame, ~60 fps) and
// optionally pins the per-frame dt (default 0.05 s, the same capped dt the slow renderer produced,
// so `n frames` keeps meaning the same game time). Call it after every page.goto().
// Use shooter() to take screenshots: it turns rendering back on for a few frames first.
async function fastMode(page, opts = {}) {
  const dt = opts.dt === undefined ? 0.05 : opts.dt;
  await page.evaluate(`(() => {
    if (window.__fast) return; window.__fast = true; window.__renderOn = 0;
    const render = R.render;
    R.render = function () { if (window.__renderOn > 0) { window.__renderOn--; return render.apply(this, arguments); } };
    const frame = Game.frame;
    Game.frame = function (rdt) { return frame.call(this, window.__fixedDt || rdt); };
    window.__fixedDt = ${dt || 0};
  })()`);
}
// shooter(page, dir)(name): render a couple of real frames, then screenshot to dir/name.png
const shooter = (page, dir, pre) => async name => {
  if (pre) await page.evaluate(pre).catch(() => { });
  await page.evaluate(`new Promise(r => { if (!window.__fast) return setTimeout(r, 300); window.__renderOn = 3; const t0 = performance.now(); const id = setInterval(() => { if (window.__renderOn <= 0 || performance.now() - t0 > 4000) { clearInterval(id); r(); } }, 10); })`).catch(() => { });
  return page.screenshot({ path: path.join(dir, name + '.png') });
};

module.exports = { puppeteer, DIST, URL, sleep, outDir, watchdog, launch, evaluator, fastMode, shooter };
