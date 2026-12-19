// NPC mumble-speak test: tags, profiles, planner rules, in-game dialogue, and an
// offline render of sample lines (written to /tmp/voice_demo/*.wav to listen to).
// Run: node tools/build.js && NODE_PATH=$(npm root -g) node tools/test_voice.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = process.env.VOICE_OUT || '/tmp/voice_demo';
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
  await page.waitForTimeout(2500);
  let fails = 0; const check = (name, ok, info = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info ? ': ' + info : '')); if (!ok) fails++; };

  // 1. every line has an emotion from its speaker's list
  const tags = await page.evaluate(() => {
    Game.startNew({ name: 'ASH', bg: 'medic', stats: { STR: 7, REF: 7, TEC: 7, VIT: 7, NRV: 7 }, diff: 0 });
    const bad = []; let n = 0;
    const walk = (tree) => { for (const id in tree.nodes) { n++; const node = tree.nodes[id]; const tag = Voice.parseTag(node.emo || Voice.tagFor(tree.key, id)); const v = tag.voice || tree.voice; const P = VOICE_PROFILES[v];
      if (!tag.emo) bad.push(tree.key + '.' + id + ' untagged'); else if (!P) bad.push(tree.key + '.' + id + ' no profile ' + v); else if (!P.emotions.includes(tag.emo)) bad.push(tree.key + '.' + id + ' ' + tag.emo + ' not in ' + v); } };
    for (const k in DIALOGS) walk(DIALOGS[k]());
    for (const k in TERMINALS) walk(TERMINALS[k]());
    for (const k in LINE_EMOTIONS) for (const id in LINE_EMOTIONS[k]) if (id !== '_' && !Voice.parseTag(LINE_EMOTIONS[k][id]).emo) bad.push(k + '.' + id + ' bad tag syntax');
    return { n, bad };
  });
  check('every line tagged with an allowed emotion', !tags.bad.length, tags.n + ' lines' + (tags.bad.length ? ' ' + JSON.stringify(tags.bad.slice(0, 10)) : ''));

  // 2. profiles: schema ranges, 3-5 emotions, uniqueness between named NPCs
  const prof = await page.evaluate(() => {
    const bad = [], same = [];
    const ids = Object.keys(VOICE_PROFILES);
    for (const id of ids) { const P = VOICE_PROFILES[id];
      for (const f of ['style', 'base_pitch', 'wobble', 'speed', 'syllable_length', 'size', 'breathiness', 'roughness', 'melody', 'habit', 'emotions', 'seed']) if (P[f] === undefined) bad.push(id + ' missing ' + f);
      if (!VOICE_HABITS[P.habit]) bad.push(id + ' habit ' + P.habit);
      if (P.emotions.length < 3 || P.emotions.length > 5) bad.push(id + ' has ' + P.emotions.length + ' emotions');
      for (const e of P.emotions) if (!VOICE_EMOTIONS[e]) bad.push(id + ' unknown emotion ' + e);
      if (P.style === 'banjo' && !(P.sylls && P.sylls.length >= 5)) bad.push(id + ' banjo needs 5+ sylls');
      if (!VOICES[id] || VOICES[id].npc_id !== id) bad.push(id + ' not compiled'); }
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const a = VOICE_PROFILES[ids[i]], b = VOICE_PROFILES[ids[j]];
      const ok = Math.abs(a.base_pitch - b.base_pitch) >= 3 || Math.abs(a.speed - b.speed) / Math.max(a.speed, b.speed) >= 0.15 || Math.abs(a.size - b.size) >= 0.1 || a.habit !== b.habit;
      if (!ok) same.push(ids[i] + '~' + ids[j]); }
    return { bad, same, n: ids.length };
  });
  check('profiles complete and in range', !prof.bad.length, prof.n + ' profiles ' + JSON.stringify(prof.bad));
  check('every pair of voices differs clearly on pitch, speed, size or habit', !prof.same.length, JSON.stringify(prof.same));

  // 3. planner rules
  const rules = await page.evaluate(() => {
    const r = {};
    const last = p => p.sylls[p.sylls.length - 1];
    const a = Voice.plan('Fresh buns! Well... yesterday\'s buns. Still good!', 'okoro', 'warm'), b = Voice.plan('Fresh buns! Well... yesterday\'s buns. Still good!', 'okoro', 'warm');
    r.deterministic = JSON.stringify(a.sylls) === JSON.stringify(b.sylls);
    r.npcDiffer = JSON.stringify(Voice.plan('Hello there friend.', 'okoro', 'warm').sylls.map(s => s.f0)) !== JSON.stringify(Voice.plan('Hello there friend.', 'okoro', 'sad').sylls.map(s => s.f0));
    r.qRises = last(Voice.plan('Are you coming with me?', 'pixel', 'cheerful')).glide > 1.1;
    r.qFlat = last(Voice.plan('Are you coming with me?', 'kade', 'cold')).glide < 1.1;
    r.stopFalls = last(Voice.plan('The depot is east.', 'citizen1', 'neutral')).glide < 1;
    const tr = Voice.plan('I just... wanted to sleep...', 'citizen1', 'neutral'); r.trail = last(tr).glide <= 0.8;
    const sh = Voice.plan('You did WHAT?!', 'citizen1', 'neutral'); r.shock = last(sh).glide >= 1.25;
    const capsWord = Voice.plan('it is so LOUD in here', 'citizen1', 'neutral'); r.capsLouder = Math.max(...capsWord.sylls.map(s => s.amp)) > 1.2;
    r.parensSilent = Voice.plan('(He looks at the door, not at you.)', 'rook', 'neutral').sylls.length === 0;
    const mixed = Voice.plan('(He sighs.) Fine.', 'rook', 'neutral'); r.parensSkipped = mixed.sylls.length >= 1 && mixed.sylls.length <= 3;
    const bj = Voice.plan('Hhhh. Yes. The lost ones still remember a little. I will hum to them.', 'hush', 'gentle');
    r.banjoNoRepeat = bj.sylls.every((s, i) => i === 0 || !(s.v === bj.sylls[i - 1].v && s.cons === bj.sylls[i - 1].cons && Math.abs(s.f0 - bj.sylls[i - 1].f0) < 1));
    const ln = 'Easy, easy. Rook fished you out of the canal three nights ago. You don\'t remember me, do you?';
    const p = Voice.plan(ln, 'okoro', 'warm');
    r.charT = p.charT.length === ln.length && p.charT.every((t, i) => i === 0 || t >= p.charT[i - 1]) && p.charT[ln.length - 1] <= p.dur + 0.01;
    r.sig = Voice.plan('Hah! Fine.', 'okoro', 'amused', { sig: true }).sylls.length > Voice.plan('Hah! Fine.', 'okoro', 'amused').sylls.length;
    r.endingLonger = (() => { const q = Voice.plan('Bring it back to the clinic.', 'okoro', 'warm'); const L = last(q); const mid = q.sylls[Math.floor(q.sylls.length / 2)]; return L.dur > mid.dur; })();
    const long = Voice.plan('One two three four. '.repeat(30), 'citizen1', 'neutral'); r.capped = long.sylls[long.sylls.length - 1].t < long.dur * 0.8;
    return r;
  });
  for (const k in rules) check('plan: ' + k, rules[k]);

  // 4. in game: open a dialogue, the typewriter follows the voice
  const ig = await page.evaluate(async () => {
    Input.requestLock = () => {}; Game.noLockHint = true; Audio2.unlock();
    const n = Game.npcs.find(n => n.npc === 'okoro'); Dialog.speaker = n; Dialog.open(DIALOGS.okoro(), n);
    const r = { node: Dialog.nodeId, emo: Dialog.emo, plan: !!Dialog.plan, ready: Audio2.ready };
    const frames = k => new Promise(res => { let i = 0; const f = () => (++i >= k ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    await frames(20); r.early = Dialog.shown; await frames(60); r.later = Dialog.shown; r.len = Dialog.text.length;
    Dialog.close(); return r;
  });
  check('dialogue uses tagged emotion and synced typewriter', ig.emo === 'warm' && ig.plan && ig.later > ig.early && ig.early < ig.len, JSON.stringify(ig));

  // 5. offline render of sample lines (also proves the engine makes sound)
  const samples = [
    ['okoro', 'warm', 'Easy, easy. You don\'t remember me, do you?', false],
    ['okoro', 'stern', 'You sold my patients to the Ward. Get out of my clinic.', false],
    ['pixel', 'excited', 'Hey! Hey you with the gun! Have you seen Bip?', false],
    ['vance', 'bored', 'You again. Gate\'s still closed. My knees are still bad.', true],
    ['hush', 'scared', 'Hhh... soft one, are you... like them?', true],
    ['grinder', 'proud', 'Grinder\'s Arms. If it shoots, cuts, burns or bangs, I got it.', true],
    ['saint', 'gleeful', 'A rematch? HA! In the pit? You know what, champ. Yes!', false],
    ['kade', 'smug', 'Courier 114, home at last. Let\'s skip the drama.', false],
    ['mother', 'overwhelming', 'HHHHHHMMMMMMM... mmmm...', true],
    ['terminal', 'alert', 'OVERRIDE ACCEPTED. GATE 7 CYCLING.', false]
  ];
  fs.mkdirSync(OUT, { recursive: true });
  const rendered = await page.evaluate(async (samples) => {
    const sr = 22050, live = Audio2.ctx, out = [];
    for (const [id, emo, text, sig] of samples) {
      const plan = Voice.plan(text, id, emo, { sig });
      const len = Math.ceil((plan.dur + 0.6) * sr);
      const oc = new OfflineAudioContext(1, len, sr);
      Audio2.ctx = oc;
      try { Audio2.utter(plan.sylls.map(s => Object.assign({}, s, { t: s.t + 0.05 })), Object.assign({}, VOICES[id], plan.prof), oc.destination, 0.05); } finally { Audio2.ctx = live; }
      const buf = await oc.startRendering(); const d = buf.getChannelData(0);
      let peak = 0, rms = 0; for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; rms += v * v; } rms = Math.sqrt(rms / d.length);
      const g = peak > 0 ? 0.8 / peak : 1;
      out.push({ id, emo, text, peak, rms, pcm: Array.from(d, v => Math.round(Math.max(-1, Math.min(1, v * g)) * 32767)) });
    }
    return out;
  }, samples);
  const wav = (pcm, sr = 22050) => { const b = Buffer.alloc(44 + pcm.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + pcm.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(pcm.length * 2, 40); pcm.forEach((v, i) => b.writeInt16LE(v, 44 + i * 2)); return b; };
  const all = [];
  rendered.forEach((r, i) => { fs.writeFileSync(path.join(OUT, `${String(i + 1).padStart(2, '0')}_${r.id}_${r.emo}.wav`), wav(r.pcm)); for (const v of r.pcm) all.push(v); for (let k = 0; k < 11025; k++) all.push(0); });
  fs.writeFileSync(path.join(OUT, 'all_voices.wav'), wav(all));
  check('offline render is audible for every sample', rendered.every(r => r.rms > 0.002), rendered.map(r => r.id + ':' + r.rms.toFixed(3)).join(' '));
  check('no page errors', !errs.length, errs.join(' | '));
  console.log(fails ? fails + ' FAILED' : 'ALL PASS', '-> samples in', OUT);
  await browser.close();
  process.exit(fails ? 1 : 0);
})();
