const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 900, height: 700 } });
  await p.goto('file:///home/user/the-game/dist/index.html'); await new Promise(r => setTimeout(r, 4000));
  const url = await p.evaluate(() => {
    const keys = ['gunner', 'stalker'], c = document.createElement('canvas'); c.width = 6 * 130; c.height = keys.length * 2 * 140; const g = c.getContext('2d');
    g.fillStyle = '#334'; g.fillRect(0, 0, c.width, c.height);
    keys.forEach((k, r) => { const T = ENEMY_TYPES[k], o = T ? Sprites.get(k, T.spr, T.w, T.h) : Sprites.get(k, NPC_DEFS[k.slice(4)].spr, 0.6, 0.82);
      o.view(0).forEach((t, f) => g.drawImage(t.image, f * 130, r * 280, 120, 120 * t.image.height / t.image.width > 135 ? 135 : 120 * t.image.height / t.image.width));
      [0, 1, 2, 3, 4].forEach(v => { const t = o.view(v)[0]; g.drawImage(t.image, v * 130, r * 280 + 140, 120, Math.min(135, 120 * t.image.height / t.image.width)); }); });
    return c.toDataURL();
  });
  require('fs').writeFileSync('/tmp/frames.png', Buffer.from(url.split(',')[1], 'base64')); await b.close();
})();
