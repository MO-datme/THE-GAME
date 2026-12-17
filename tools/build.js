const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const src = path.join(root, 'src');
const files = fs.readdirSync(src).filter(f => f.endsWith('.js')).sort();
const game = files.map(f => `// ---- ${f} ----\n` + fs.readFileSync(path.join(src, f), 'utf8')).join('\n');
let three = fs.readFileSync(path.join(root, 'three.min.js'), 'utf8'); three = 'void 0,' + three.slice(three.indexOf('\n') + 1);
// Embedded Kenney CC0 samples (assets/sfx/<name>__<n>.ogg, made by tools/sfx_pack.js) -> SFX_DATA = { name: [b64, ...] }
const sfxDir = path.join(root, 'assets', 'sfx'), sfx = {};
let sfxBytes = 0, sfxCount = 0;
if (fs.existsSync(sfxDir)) for (const f of fs.readdirSync(sfxDir).sort()) {
  const m = /^(.+)__(\d+)\.(ogg|webm|mp3)$/.exec(f); if (!m) continue;
  const b = fs.readFileSync(path.join(sfxDir, f)).toString('base64');
  (sfx[m[1]] = sfx[m[1]] || [])[+m[2]] = b; sfxBytes += b.length; sfxCount++;
}
for (const k in sfx) sfx[k] = sfx[k].filter(Boolean);
const sfxJs = 'const SFX_DATA = ' + JSON.stringify(sfx) + ';';
let html = fs.readFileSync(path.join(src, 'template.html'), 'utf8');
if (html.includes('/*SFX*/')) html = html.replace('/*SFX*/', () => sfxJs);
else html = html.replace('/*GAME*/', () => sfxJs + '\n/*GAME*/');
html = html.replace('/*THREE*/', () => three).replace('/*GAME*/', () => game);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'index.html'), html);
console.log('built', (html.length / 1024).toFixed(0) + ' KB', `(sfx: ${sfxCount} samples, ${(sfxBytes / 1024).toFixed(0)} KB b64)`, files.join(', '));
