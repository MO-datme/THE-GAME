// ===================================================================
// Audio: procedural SFX, grunt-voices, ambience and a retro sequencer
// Everything is synthesised with the Web Audio API: no sample files.
// ===================================================================
const Audio2 = {
  ctx: null, ready: false, vol: { master: 0.85, sfx: 0.9, music: 0.35, voice: 1.4 },
  listener: { x: 0, y: 0, a: 0 },
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch (e) { return; }
    const c = this.ctx;
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.knee.value = 12; this.comp.ratio.value = 4; this.comp.attack.value = 0.004; this.comp.release.value = 0.2;
    this.master = c.createGain(); this.master.gain.value = this.vol.master;
    this.comp.connect(this.master); this.master.connect(c.destination);
    this.sfxBus = c.createGain(); this.sfxBus.gain.value = this.vol.sfx; this.sfxBus.connect(this.comp);
    this.musicBus = c.createGain(); this.musicBus.gain.value = this.vol.music; this.musicBus.connect(this.comp);
    this.voiceBus = c.createGain(); this.voiceBus.gain.value = this.vol.voice; this.voiceBus.connect(this.comp);
    this.ambBus = c.createGain(); this.ambBus.gain.value = 0.7; this.ambBus.connect(this.comp);
    // shared reverb
    this.reverb = c.createConvolver(); this.reverb.buffer = this.impulse(2.6, 2.2);
    this.revSend = c.createGain(); this.revSend.gain.value = 0.9; this.revSend.connect(this.reverb); this.reverb.connect(this.comp);
    // noise buffers
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.brown = c.createBuffer(1, len, c.sampleRate);
    const b = this.brown.getChannelData(0); let last = 0; for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; b[i] = last * 3.5; }
    this.curves = {};
    this.ready = true;
    Music.init();
    if (Game.pendingMusic) { Music.play(Game.pendingMusic); }
    if (Game.level) Ambience.start(Game.level.def.ambience, Game.level.def.emitters || []);
  },
  setVolumes() { if (!this.ready) return; this.master.gain.value = this.vol.master; this.sfxBus.gain.value = this.vol.sfx; this.musicBus.gain.value = this.vol.music; this.voiceBus.gain.value = this.vol.voice; },
  impulse(sec, decay) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec), buf = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return buf;
  },
  curve(amt) {
    const k = Math.round(amt * 100);
    if (this.curves[k]) return this.curves[k];
    const n = 1024, cv = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; cv[i] = (1 + amt * 20) * x / (1 + amt * 20 * Math.abs(x)); }
    return this.curves[k] = cv;
  },
  // ---- spatial helper: returns a node to connect sources into ----
  spatial(pos, vol = 1, bus = null, rev = 0.15) {
    const c = this.ctx;
    const g = c.createGain();
    let gain = vol, pan = 0;
    if (pos) {
      const dx = pos.x - this.listener.x, dy = pos.y - this.listener.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      gain = vol / (1 + d * d * 0.035);
      const ang = Math.atan2(dy, dx) - this.listener.a;
      pan = clamp(Math.sin(ang), -1, 1) * Math.min(1, d / 2) * 0.85;
      rev += Math.min(0.5, d * 0.03);
    }
    g.gain.value = gain;
    let node = g;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    node.connect(bus || this.sfxBus);
    if (rev > 0) { const s = c.createGain(); s.gain.value = rev * gain; g.connect(s); s.connect(this.revSend); }
    return g;
  },
  env(param, t, a, peak, d, sus = 0, rel = 0.05) {
    param.cancelScheduledValues(t); param.setValueAtTime(0.0001, t);
    param.linearRampToValueAtTime(peak, t + a);
    param.exponentialRampToValueAtTime(Math.max(0.0001, sus || 0.0001), t + a + d);
    if (sus) param.exponentialRampToValueAtTime(0.0001, t + a + d + rel);
  },
  osc(type, f, t, dur, out, vol = 0.3, f2 = null, a = 0.002) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t + dur);
    this.env(g.gain, t, a, vol, dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
    return o;
  },
  noiseHit(t, dur, out, vol = 0.3, ftype = 'bandpass', f = 1000, f2 = null, q = 1, brown = false) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = brown ? this.brown : this.noise; s.playbackRate.value = 1;
    fl.type = ftype; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    this.env(g.gain, t, 0.002, vol, dur);
    s.connect(fl); fl.connect(g); g.connect(out);
    const off = Math.random() * 1.5;
    s.start(t, off); s.stop(t + dur + 0.05);
    return s;
  },
  // ---------------- sound effect recipes ----------------
  play(name, pos = null, vol = 1, pitch = 1) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime + 0.005;
    const out = this.spatial(pos, vol);
    const P = pitch * (0.96 + Math.random() * 0.08);
    const O = (ty, f, d, v, f2, a) => this.osc(ty, f * P, t, d, out, v, f2 ? f2 * P : null, a);
    const N = (d, v, ty, f, f2, q, br) => this.noiseHit(t, d, out, v, ty, f * P, f2 ? f2 * P : null, q, br);
    const dist = (amt) => { const ws = c.createWaveShaper(); ws.curve = this.curve(amt); ws.connect(out); return ws; };
    switch (name) {
      case 'pistol': N(0.14, 0.8, 'bandpass', 1800, 500, 0.8); O('sine', 160, 0.12, 0.7, 45); N(0.03, 0.4, 'highpass', 5000); break;
      case 'revolver': N(0.3, 1.0, 'lowpass', 3000, 300, 0.7); O('sine', 110, 0.25, 0.9, 30); N(0.05, 0.6, 'highpass', 4000); break;
      case 'smg': N(0.07, 0.6, 'bandpass', 2400, 900, 1); O('square', 130, 0.05, 0.25, 60); break;
      case 'shotgun': N(0.45, 1.0, 'lowpass', 2600, 200, 0.6); O('sine', 85, 0.3, 1.0, 28); N(0.08, 0.5, 'highpass', 3000); break;
      case 'autoshotgun': N(0.25, 0.9, 'lowpass', 3200, 300, 0.6); O('sine', 95, 0.2, 0.8, 30); break;
      case 'rail': { O('sine', 3200, 0.5, 0.35, 120); O('sawtooth', 1600, 0.35, 0.15, 60); N(0.6, 0.35, 'highpass', 6000, 1500, 0.5); O('sine', 60, 0.4, 0.8, 30); break; }
      case 'plasma': { O('square', 900, 0.16, 0.2, 250); O('sawtooth', 1400, 0.1, 0.12, 600); N(0.12, 0.2, 'bandpass', 3000, 800, 3); break; }
      case 'arc': { for (let i = 0; i < 4; i++) this.noiseHit(t + i * 0.025, 0.04, out, 0.35, 'bandpass', rand(1500, 5000), null, 6); O('sawtooth', 70, 0.12, 0.25, 50); break; }
      case 'launcher': O('sine', 220, 0.2, 0.8, 60); N(0.25, 0.5, 'lowpass', 1200, 200, 0.5); O('square', 400, 0.05, 0.15, 200); break;
      case 'bio': { N(0.3, 0.5, 'lowpass', 1500, 200, 4); for (let i = 0; i < 3; i++) this.osc('sine', rand(200, 500) * P, t + i * 0.05, 0.08, out, 0.25, 80); break; }
      case 'nail': O('square', 2200, 0.05, 0.2, 1200); N(0.05, 0.4, 'highpass', 3000); O('triangle', 4000, 0.12, 0.08, 3500); break;
      case 'swing': N(0.22, 0.5, 'bandpass', 400, 1800, 2); break;
      case 'swingHeavy': N(0.32, 0.6, 'bandpass', 250, 1100, 2); break;
      case 'meleeHit': O('sine', 140, 0.12, 0.9, 50); N(0.1, 0.6, 'lowpass', 900, 200, 1); break;
      case 'bladeHit': N(0.15, 0.6, 'bandpass', 3000, 1200, 2); O('sine', 120, 0.1, 0.5, 60); break;
      case 'zap': { O('sawtooth', 1200, 0.15, 0.2, 200); for (let i = 0; i < 3; i++) this.noiseHit(t + i * 0.03, 0.05, out, 0.3, 'bandpass', rand(2000, 6000), null, 8); break; }
      case 'explosion': { const ws = dist(0.6); this.noiseHit(t, 1.3, ws, 1.0, 'lowpass', 2500 * P, 80, 0.7, true); this.noiseHit(t, 0.4, out, 0.7, 'lowpass', 4000, 300, 0.5); this.osc('sine', 70 * P, t, 1.0, out, 1.0, 25); break; }
      case 'reload': { this.noiseHit(t, 0.03, out, 0.4, 'bandpass', 3000, null, 4); this.noiseHit(t + 0.18, 0.06, out, 0.35, 'bandpass', 1500, 900, 3); this.noiseHit(t + 0.36, 0.03, out, 0.5, 'bandpass', 3500, null, 5); break; }
      case 'empty': N(0.03, 0.4, 'bandpass', 2500, null, 6); break;
      case 'pickup': { [0, 4, 7, 12].forEach((s, i) => this.osc('square', 520 * Math.pow(2, s / 12), t + i * 0.045, 0.06, out, 0.12)); break; }
      case 'ammo': { this.osc('square', 660, t, 0.05, out, 0.12); this.osc('square', 880, t + 0.06, 0.06, out, 0.12); N(0.04, 0.3, 'bandpass', 2000, null, 3); break; }
      case 'health': { O('sine', 400, 0.3, 0.3, 900); O('triangle', 600, 0.3, 0.12, 1350); break; }
      case 'armor': { O('triangle', 300, 0.2, 0.3, 300); N(0.15, 0.35, 'bandpass', 2500, 4000, 4); break; }
      case 'creds': { O('square', 1760, 0.06, 0.1); this.osc('square', 2349 * P, t + 0.06, 0.12, out, 0.1); break; }
      case 'key': { [0, 7, 12, 19].forEach((s, i) => this.osc('triangle', 440 * Math.pow(2, s / 12), t + i * 0.07, 0.15, out, 0.2)); break; }
      case 'door': { const o = O('sawtooth', 55, 0.9, 0.18, 70, 0.1); N(0.9, 0.25, 'lowpass', 600, 300, 2); this.noiseHit(t + 0.85, 0.15, out, 0.5, 'lowpass', 400, 100, 1); break; }
      case 'locked': O('square', 110, 0.28, 0.2); this.osc('square', 92 * P, t + 0.15, 0.25, out, 0.2); break;
      case 'hurt': N(0.12, 0.5, 'lowpass', 700, 150, 1); break;
      case 'jump': N(0.09, 0.22, 'bandpass', 1400, 600, 1.2); O('sine', 140, 0.08, 0.12, 220); N(0.05, 0.1, 'highpass', 3500); break;
      case 'land': N(0.16, 0.45, 'lowpass', 900, 120, 0.8); O('sine', 90, 0.14, 0.5, 38); N(0.05, 0.18, 'bandpass', 2200, 800, 2); break;
      case 'step_concrete': N(0.06, 0.18, 'lowpass', 700, 200, 1); break;
      case 'step_metal': N(0.05, 0.18, 'bandpass', 2200, 1200, 4); O('triangle', 380, 0.06, 0.04); break;
      case 'step_water': N(0.15, 0.22, 'bandpass', 900, 400, 2); O('sine', 300, 0.06, 0.06, 600); break;
      case 'step_grass': N(0.07, 0.14, 'highpass', 1800, 800, 1); break;
      case 'wallHit': N(0.05, 0.3, 'bandpass', 2600, 1500, 3); break;
      case 'fleshHit': N(0.1, 0.4, 'lowpass', 1100, 250, 3); O('sine', 90, 0.08, 0.3, 50); break;
      case 'metalHit': O('square', 1800, 0.08, 0.12, 1500); N(0.06, 0.3, 'bandpass', 4000, null, 6); break;
      case 'spit': N(0.22, 0.4, 'lowpass', 1400, 300, 5); O('sine', 300, 0.15, 0.2, 120); break;
      case 'bolt': O('square', 700, 0.18, 0.15, 1400); O('sawtooth', 350, 0.18, 0.1, 700); break;
      case 'enemyShot': N(0.12, 0.6, 'bandpass', 1400, 500, 0.8); O('sine', 140, 0.1, 0.4, 50); break;
      case 'laser': O('sawtooth', 220, 0.6, 0.25, 210); O('square', 440, 0.6, 0.1, 445); N(0.6, 0.2, 'bandpass', 2000, null, 2); break;
      case 'splat': N(0.3, 0.5, 'lowpass', 900, 120, 3); break;
      case 'gib': N(0.4, 0.7, 'lowpass', 700, 80, 2); O('sine', 70, 0.3, 0.5, 30); break;
      case 'sizzle': N(0.3, 0.12, 'highpass', 5000, 3000, 1); break;
      case 'heart': O('sine', 60, 0.12, 0.6, 40); this.osc('sine', 55, t + 0.18, 0.12, out, 0.45, 38); break;
      case 'levelup': { [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => this.osc('square', 330 * Math.pow(2, s / 12), t + i * 0.07, 0.18, out, 0.12)); this.osc('triangle', 165, t, 0.9, out, 0.25); break; }
      case 'quest': { [0, 7, 12].forEach((s, i) => this.osc('triangle', 587 * Math.pow(2, s / 12), t + i * 0.1, 0.35, out, 0.2)); break; }
      case 'hack': { for (let i = 0; i < 8; i++) this.osc('square', rand(800, 2400), t + i * 0.05, 0.035, out, 0.08); break; }
      case 'ability': O('sawtooth', 200, 0.5, 0.3, 1200); N(0.5, 0.3, 'bandpass', 800, 4000, 2); break;
      case 'flash': N(0.5, 0.8, 'highpass', 2000, 6000, 0.5); O('sine', 4000, 0.6, 0.15, 3800); break;
      case 'stim': O('sine', 300, 0.6, 0.25, 1200); N(0.2, 0.2, 'highpass', 6000); break;
      case 'berserk': { const ws = dist(0.8); this.noiseHit(t, 0.5, ws, 0.5, 'lowpass', 600, 150, 2, true); O('sawtooth', 80, 0.5, 0.3, 50); break; }
      case 'spore': N(0.7, 0.5, 'lowpass', 600, 2000, 2); O('sine', 90, 0.6, 0.4, 160); break;
      case 'teleport': O('sine', 200, 0.8, 0.3, 2000); O('triangle', 100, 0.8, 0.2, 1000); break;
      case 'scream': { const ws = dist(0.9); this.osc('sawtooth', 900 * P, t, 0.8, ws, 0.25, 500); this.osc('sawtooth', 1210 * P, t, 0.8, ws, 0.18, 640); N(0.8, 0.3, 'bandpass', 2000, 1200, 2); break; }
      case 'charge': N(0.5, 0.5, 'lowpass', 300, 900, 2, true); O('sawtooth', 50, 0.5, 0.25, 90); break;
      case 'stomp': O('sine', 60, 0.3, 0.9, 30); N(0.25, 0.5, 'lowpass', 400, 80, 1, true); break;
      case 'hover': N(0.2, 0.05, 'bandpass', 600, null, 6); break;
      case 'rocket': N(0.6, 0.5, 'bandpass', 900, 300, 1); O('sawtooth', 120, 0.5, 0.15, 60); break;
      case 'spawn': N(0.5, 0.4, 'lowpass', 500, 1500, 4); O('sine', 150, 0.4, 0.3, 300); break;
      case 'drink': for (let i = 0; i < 3; i++) this.osc('sine', rand(400, 700), t + i * 0.09, 0.07, out, 0.2, 250); break;
      case 'buy': { O('square', 1320, 0.05, 0.1); this.osc('square', 1760 * P, t + 0.05, 0.05, out, 0.1); this.osc('square', 2640 * P, t + 0.1, 0.1, out, 0.1); break; }
      case 'tick': O('square', 1500, 0.02, 0.05); break;
      default: break;
    }
  },
  ui(kind) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime, out = this.sfxBus;
    if (kind === 'click') { this.osc('square', 1200, t, 0.03, out, 0.06); this.osc('square', 1800, t + 0.03, 0.03, out, 0.04); }
    else if (kind === 'move') this.osc('square', 900, t, 0.02, out, 0.04);
    else if (kind === 'open') { this.osc('triangle', 400, t, 0.12, out, 0.12, 900); }
    else if (kind === 'close') { this.osc('triangle', 900, t, 0.12, out, 0.12, 400); }
    else if (kind === 'error') { this.osc('square', 140, t, 0.18, out, 0.1); }
    else if (kind === 'type') { this.osc('square', 2200 + Math.random() * 300, t, 0.012, out, 0.025); }
  },

  // ---------------- grunt-voice synthesiser ----------------
  // Each utterance is ONE continuous voice: a glottal source (detuned saws / pulse, vibrato, breath)
  // through three gliding formant filters. Every letter becomes a syllable target the formants and
  // pitch glide to (sequential grunt-speech), with per-character timbre: human, robot, mutant, whisper, giant.
  VOWELS: { a: [800, 1200, 2600], e: [480, 1900, 2600], i: [300, 2300, 3000], o: [500, 880, 2500], u: [340, 760, 2400], y: [380, 2000, 2550], r: [450, 1300, 1700], m: [300, 1000, 2500] },
  vk(lc, seed) { let v = 'aeiouy'.includes(lc) ? lc : 'aeiou'[strHash(lc + seed) % 5]; if ('mnbw'.includes(lc)) v = 'm'; if ('rl'.includes(lc)) v = 'r'; return v; },
  utter(sylls, prof, out, t0) {
    const c = this.ctx, kind = prof.kind || 'human';
    const fs = prof.formant || 1, vol = (prof.vol || 0.5) * 1.15;
    const end = sylls.length ? sylls[sylls.length - 1].t + sylls[sylls.length - 1].dur + 0.08 : t0 + 0.1;
    const base = prof.base || 140;
    // ---- source ----
    const src = c.createGain(); src.gain.value = kind === 'whisper' ? 0.12 : 1;
    const o1 = c.createOscillator(); o1.type = kind === 'robot' ? 'square' : (prof.wave || 'sawtooth');
    const o2 = c.createOscillator(); o2.type = kind === 'robot' ? 'square' : 'sawtooth'; o2.detune.value = prof.detune ?? (kind === 'giant' ? 18 : 6);
    const g2 = c.createGain(); g2.gain.value = kind === 'robot' ? 0.2 : 0.45;
    o1.connect(src); o2.connect(g2); g2.connect(src);
    const oscs = [o1, o2];
    o1.frequency.setValueAtTime(base, t0); o2.frequency.setValueAtTime(base, t0);
    let sub = null;
    if (kind === 'mutant' || kind === 'giant') { sub = c.createOscillator(); sub.type = 'square'; const sg = c.createGain(); sg.gain.value = kind === 'giant' ? 0.6 : 0.4; sub.connect(sg); sg.connect(src); sub.frequency.setValueAtTime(base / 2, t0); oscs.push(sub); }
    // vibrato / growl tremolo
    const lfo = c.createOscillator(); lfo.frequency.value = prof.vibRate || (kind === 'mutant' ? 23 : 5.2);
    const lg = c.createGain(); lg.gain.value = base * (prof.vib ?? (kind === 'mutant' ? 0.05 : 0.014));
    lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency); oscs.push(lfo);
    // breath noise
    const breath = prof.breath ?? (kind === 'whisper' ? 1 : 0.12);
    if (breath > 0) { const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1600; nf.Q.value = 0.6; const ng = c.createGain(); ng.gain.value = breath * 0.5; n.connect(nf); nf.connect(ng); ng.connect(src); oscs.push(n); }
    let chain = src;
    if (prof.gruff) { const ws = c.createWaveShaper(); ws.curve = this.curve(prof.gruff); chain.connect(ws); chain = ws; }
    // ---- formants ----
    const mix = c.createGain();
    const F = [0, 1, 2].map(i => { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = [5, 8, 10][i]; f.frequency.setValueAtTime([700, 1200, 2600][i] * fs, t0); const g = c.createGain(); g.gain.value = [1, 0.7, 0.35][i] * (kind === 'whisper' ? 1.6 : 1); chain.connect(f); f.connect(g); g.connect(mix); return f; });
    const body = c.createBiquadFilter(); body.type = 'lowpass'; body.frequency.value = 900 * fs; const bg = c.createGain(); bg.gain.value = 0.12; chain.connect(body); body.connect(bg); bg.connect(mix);
    let post = mix;
    if (kind === 'robot') { // ring modulation + resonant comb-ish highpass gives a vocoder bite
      const rm = c.createGain(); rm.gain.value = 0; const car = c.createOscillator(); car.type = 'square'; car.frequency.value = prof.ring || 70; const cg = c.createGain(); cg.gain.value = 1; car.connect(cg); cg.connect(rm.gain); post.connect(rm); post = rm; oscs.push(car);
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 220; post.connect(hp); post = hp;
    }
    const env = c.createGain(); env.gain.setValueAtTime(0.0001, t0); post.connect(env); env.connect(out);
    // ---- syllable automation ----
    for (const sy of sylls) {
      const [f1, f2, f3] = this.VOWELS[sy.v];
      const k = 0.012;
      F[0].frequency.setTargetAtTime(f1 * fs, sy.t, k); F[1].frequency.setTargetAtTime(f2 * fs, sy.t, k); F[2].frequency.setTargetAtTime(f3 * fs, sy.t, k);
      const f0 = sy.f0;
      o1.frequency.setTargetAtTime(f0, sy.t, 0.018); o2.frequency.setTargetAtTime(f0, sy.t, 0.018);
      if (sub) sub.frequency.setTargetAtTime(f0 / 2, sy.t, 0.02);
      o1.frequency.setTargetAtTime(f0 * (prof.droop || 0.94), sy.t + sy.dur * 0.45, sy.dur * 0.4);
      o2.frequency.setTargetAtTime(f0 * (prof.droop || 0.94), sy.t + sy.dur * 0.45, sy.dur * 0.4);
      env.gain.setTargetAtTime(vol * sy.amp, sy.t, 0.008);
      env.gain.setTargetAtTime(vol * sy.amp * 0.7, sy.t + sy.dur * 0.35, 0.03);
      env.gain.setTargetAtTime(sy.join ? vol * 0.25 : 0.0001, sy.t + sy.dur * 0.72, sy.dur * 0.12);
      if (sy.cons) { const hiss = 'szfhx'.includes(sy.cons); this.noiseHit(sy.t, hiss ? 0.05 : 0.016, out, (hiss ? 0.16 : 0.28) * vol, hiss ? 'highpass' : 'bandpass', hiss ? 4200 : 2200 * fs, null, hiss ? 0.7 : 2); }
    }
    env.gain.setTargetAtTime(0.0001, end - 0.05, 0.02);
    for (const o of oscs) { o.start(t0); o.stop(end + 0.1); }
    return end;
  },
  // speak text with a voice profile; returns seconds
  speak(text, prof, pos = null) {
    if (!this.ready) return 0;
    this.stopVoice();
    const c = this.ctx;
    const out = c.createGain(); out.gain.value = 1;
    const sp = this.spatial(pos, 1, this.voiceBus, prof.rev ?? 0.12);
    out.connect(sp);
    this.voiceOut = out;
    const t0 = c.currentTime + 0.03;
    let t = t0;
    const step = 1 / (prof.speed || 16);
    const s = String(text).slice(0, 240);
    const sylls = [];
    let wordStart = true, n = 0, sentence = 0;
    const L = s.length;
    for (let i = 0; i < L; i++) {
      const ch = s[i];
      if (/[a-z0-9]/i.test(ch)) {
        n++;
        if (n % (prof.skip || 2) === 0 && !wordStart) { t += step; continue; }
        const lc = ch.toLowerCase();
        const semis = ((strHash(lc + 'p' + prof.seed) % (prof.range || 7)) - (prof.range || 7) / 2);
        // intonation: declination across the sentence, lift on capitals, rise for questions, fall at the end
        const prog = i / L;
        let pm = Math.pow(2, semis / 12) * (1.06 - 0.12 * (sentence / Math.max(1, s.length))) * (1 + Math.sin(i * 0.7) * 0.025);
        const tail = s.slice(i).search(/[.!?]/);
        if (tail >= 0 && tail < 5) { const q = s[i + tail] === '?'; pm *= q ? 1 + (5 - tail) * 0.05 : 1 - (5 - tail) * 0.025; }
        if (/[A-Z]/.test(ch)) pm *= 1.07;
        const excl = s.slice(i).search(/[.!?]/), loud = excl >= 0 && s[i + excl] === '!' ? 1.15 : 1;
        const dur = (prof.syl || 0.075) * (wordStart ? 1.3 : 1);
        sylls.push({ t, dur, v: this.vk(lc, prof.seed), f0: (prof.base || 140) * pm, amp: loud * (wordStart ? 1 : 0.85), join: !wordStart && prof.kind !== 'robot', cons: ('sztfhckxqpj'.includes(lc) ? lc : null) });
        wordStart = false; sentence = i; t += step;
      } else if (ch === ' ') { t += step * 0.9; wordStart = true; if (sylls.length) sylls[sylls.length - 1].join = false; }
      else if ('.!?'.includes(ch)) { t += step * 4; wordStart = true; if (sylls.length) sylls[sylls.length - 1].join = false; }
      else if (',;:'.includes(ch)) { t += step * 2.5; wordStart = true; if (sylls.length) sylls[sylls.length - 1].join = false; }
      else t += step * 0.5;
    }
    if (!sylls.length) return 0;
    const end = this.utter(sylls, prof, out, t0);
    // duck the music under dialogue
    if (this.musicBus) { const g = this.musicBus.gain; g.cancelScheduledValues(c.currentTime); g.setTargetAtTime(this.vol.music * 0.45, c.currentTime, 0.08); g.setTargetAtTime(this.vol.music, end + 0.3, 0.4); }
    return end - c.currentTime;
  },
  stopVoice() { if (this.voiceOut) { try { this.voiceOut.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02); setTimeout(((o) => () => o.disconnect())(this.voiceOut), 300); } catch (e) { } this.voiceOut = null; } },
  // creature grunts: sequential syllable bursts through the same voice engine
  grunt(prof, kind, pos) {
    if (!this.ready) return;
    const c = this.ctx;
    const out = this.spatial(pos, (prof.gvol || 1) * 1.2, this.voiceBus, 0.2);
    const t0 = c.currentTime + 0.01; let t = t0;
    const seq = { alert: ['h', 'a', 'r', 'g'], pain: ['a', 'k'], death: ['u', 'r', 'a', 'o', 'g', 'h'], idle: ['m', 'u', 'r'], attack: ['h', 'a', 'h'], taunt: ['g', 'r', 'a', 'h', 'a'] }[kind] || ['a'];
    const durM = { alert: 1.6, pain: 1.2, death: 2.4, idle: 1.8, attack: 1.0, taunt: 1.5 }[kind] || 1;
    const pitchSeq = { alert: [1, 1.15, 1.25, 1.1], pain: [1.5, 1.3], death: [1.2, 1.1, 0.95, 0.8, 0.65, 0.5], idle: [0.9, 0.85, 0.8], attack: [1.1, 1.25, 1], taunt: [1, 1.2, 0.9, 1.3, 1.1] }[kind] || [1];
    const step = (prof.syl || 0.09) * durM;
    const sylls = seq.map((ch, i) => { const sy = { t, dur: step, v: this.vk(ch, prof.seed), f0: (prof.base || 120) * pitchSeq[i % pitchSeq.length] * (0.94 + Math.random() * 0.12), amp: kind === 'pain' || kind === 'death' ? 1.15 : 1, join: i < seq.length - 1, cons: 'hkg'.includes(ch) ? 'h' : null }; t += step * 0.85; return sy; });
    this.utter(sylls, Object.assign({ kind: 'mutant' }, prof), out, t0);
  }
};

// ===================================================================
// Ambience: per-district beds and positional emitters
// ===================================================================
const Ambience = {
  nodes: [], timers: [], emitters: [], kind: null,
  stop() {
    for (const n of this.nodes) { try { n.stop ? n.stop() : n.disconnect(); } catch (e) { } }
    this.nodes = []; this.timers.forEach(clearInterval); this.timers = [];
    for (const e of this.emitters) { try { e.src.stop(); } catch (er) { } }
    this.emitters = [];
  },
  loopNoise(type, f, q, vol, brown = false, lfo = 0) {
    const A = Audio2, c = A.ctx;
    const s = c.createBufferSource(); s.buffer = brown ? A.brown : A.noise; s.loop = true;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = c.createGain(); g.gain.value = vol;
    s.connect(fl); fl.connect(g); g.connect(A.ambBus); s.start();
    if (lfo) { const o = c.createOscillator(); o.frequency.value = lfo; const og = c.createGain(); og.gain.value = vol * 0.5; o.connect(og); og.connect(g.gain); o.start(); this.nodes.push(o); }
    this.nodes.push(s);
    return g;
  },
  drone(f, type, vol, lp = 400) {
    const A = Audio2, c = A.ctx;
    const o = c.createOscillator(); o.type = type; o.frequency.value = f;
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp;
    const g = c.createGain(); g.gain.value = vol;
    o.connect(fl); fl.connect(g); g.connect(A.ambBus); o.start();
    this.nodes.push(o);
  },
  every(ms, fn) { this.timers.push(setInterval(() => { if (Game.state === 'play' || Game.state === 'dialogue') fn(); }, ms)); },
  start(kind, emitters = []) {
    if (!Audio2.ready) return;
    this.stop(); this.kind = kind;
    const A = Audio2, c = A.ctx;
    const L = () => A.listener;
    const near = (r) => ({ x: L().x + rand(-r, r), y: L().y + rand(-r, r) });
    if (kind === 'rain') {
      this.loopNoise('bandpass', 1400, 0.4, 0.16);
      this.loopNoise('highpass', 6000, 0.3, 0.05);
      this.loopNoise('lowpass', 180, 0.7, 0.35, true, 0.07);
      this.every(260, () => { if (chance(0.6)) A.play('tick', near(6), 0.2, rand(0.5, 1.4)); });
      this.every(9000, () => { if (chance(0.5)) Ambience.siren(); });
      this.every(14000, () => { if (chance(0.4)) Ambience.thunder(); });
    } else if (kind === 'market') {
      this.loopNoise('bandpass', 1400, 0.4, 0.06);
      this.loopNoise('lowpass', 220, 0.7, 0.3, true);
      this.drone(60, 'sawtooth', 0.012, 300);
      this.every(1700, () => { if (chance(0.7)) { const p = pick(VOICES_CROWD); A.speak(pick(CROWD_LINES), Object.assign({}, p, { vol: 0.11 }), near(9)); A.voiceOut = null; } });
      this.every(8000, () => { if (chance(0.5)) Ambience.siren(); });
    } else if (kind === 'sewer') {
      this.loopNoise('bandpass', 380, 0.8, 0.25, false, 0.11);
      this.loopNoise('lowpass', 90, 0.8, 0.4, true);
      this.drone(41, 'sine', 0.08);
      this.every(420, () => { if (chance(0.5)) { const p = near(8); const t = c.currentTime; const o = A.spatial(p, 0.5, A.ambBus, 0.8); A.osc('sine', rand(1100, 2600), t, 0.07, o, 0.3, rand(600, 1000)); } });
      this.every(6000, () => { if (chance(0.5)) A.grunt(ENEMY_TYPES.shambler.voice, 'idle', near(14)); });
    } else if (kind === 'tower') {
      this.loopNoise('lowpass', 320, 0.6, 0.22, true);
      this.drone(55, 'sine', 0.07); this.drone(110.5, 'triangle', 0.015, 600);
      this.every(1300, () => { if (chance(0.4)) { const t = c.currentTime; const o = A.spatial(near(7), 0.3, A.ambBus, 0.3); A.osc('square', pick([880, 1320, 1760, 990]), t, 0.06, o, 0.08); } });
      this.every(5000, () => { if (chance(0.3)) A.play('hover', near(6), 0.5); });
    } else if (kind === 'title') {
      this.loopNoise('bandpass', 1400, 0.4, 0.06);
      this.loopNoise('lowpass', 180, 0.7, 0.2, true);
    }
    // positional emitters (neon buzz, sludge bubbling, machinery)
    for (const e of emitters) {
      const s = c.createBufferSource(); const g = c.createGain(); g.gain.value = 0; const fl = c.createBiquadFilter();
      if (e.type === 'buzz') { s.buffer = A.noise; s.loop = true; fl.type = 'bandpass'; fl.frequency.value = 120; fl.Q.value = 18; const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 60; const og = c.createGain(); og.gain.value = 0.05; o.connect(og); og.connect(g); o.start(); this.nodes.push(o); }
      else if (e.type === 'bubble') { s.buffer = A.brown; s.loop = true; fl.type = 'bandpass'; fl.frequency.value = 500; fl.Q.value = 3; }
      else if (e.type === 'machine') { s.buffer = A.brown; s.loop = true; fl.type = 'lowpass'; fl.frequency.value = 260; fl.Q.value = 4; }
      else if (e.type === 'fire') { s.buffer = A.noise; s.loop = true; fl.type = 'lowpass'; fl.frequency.value = 900; fl.Q.value = 0.5; }
      s.connect(fl); fl.connect(g); g.connect(A.ambBus); s.start();
      this.emitters.push({ x: e.x, y: e.y, vol: e.vol || 0.4, g, src: s });
    }
  },
  update() {
    if (!Audio2.ready) return;
    const L = Audio2.listener;
    for (const e of this.emitters) {
      const d = dist2(e.x, e.y, L.x, L.y);
      e.g.gain.setTargetAtTime(e.vol / (1 + d * d * 0.12), Audio2.ctx.currentTime, 0.1);
    }
  },
  siren() {
    const A = Audio2, c = A.ctx, t = c.currentTime;
    const out = A.spatial({ x: A.listener.x + rand(-30, 30), y: A.listener.y + rand(-30, 30) }, 0.35, A.ambBus, 0.6);
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(650, t);
    for (let i = 0; i < 6; i++) { o.frequency.linearRampToValueAtTime(900, t + i * 0.6 + 0.3); o.frequency.linearRampToValueAtTime(650, t + i * 0.6 + 0.6); }
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 1); g.gain.linearRampToValueAtTime(0, t + 3.6);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 3.7);
  },
  thunder() {
    const A = Audio2, t = A.ctx.currentTime + rand(0, 1);
    A.noiseHit(t, 3, A.ambBus, 0.5, 'lowpass', 400, 60, 0.6, true);
    Game.flashSky = 1;
  }
};

// ===================================================================
// Music: lookahead step sequencer, retro 2000s synth / breakbeat tracks
// ===================================================================
const NOTE = m => 440 * Math.pow(2, (m - 69) / 12);
const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], phryg: [0, 1, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11], harm: [0, 2, 3, 5, 7, 8, 11] };
const SONGS = {
  title: {
    bpm: 124, root: 57, scale: 'minor', prog: [0, 5, 2, 6, 0, 5, 3, 4], swing: 0.06,
    kick: 'x...x...x..x.x..', snare: '....x.......x..x', hat: '..x...x...x...xx', ohat: '......x.......x.', clap: '............x...',
    bass: [0, null, 0, 7, null, 0, 12, null, 0, null, 0, 7, 10, null, 7, 5], bassOct: -2, acid: 1,
    arp: [0, 2, 4, 7, 4, 2, 0, 4], arpRate: 2, pad: true,
    lead: [[4, null, 2, null, 0, null, null, null, 2, 4, 5, 4, 2, null, 0, null], [7, null, 5, 4, 2, null, 4, null, 5, null, 4, null, 2, null, null, null]], leadBars: [2, 3, 6, 7], leadOct: 1,
    layers: [1, 1, 1]
  },
  rustline: {
    bpm: 92, root: 50, scale: 'dorian', prog: [0, 5, 3, 4], swing: 0.12,
    kick: 'x......x..x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '..............x.', clap: '',
    bass: [0, null, null, 0, null, null, 7, null, 0, null, null, 3, null, 5, null, null], bassOct: -2, acid: 0.3,
    arp: [0, 4, 7, 9], arpRate: 1, pad: true,
    lead: [[7, null, null, 5, null, 4, null, null, 2, null, null, null, null, null, null, null], [4, null, 5, null, 7, null, null, 9, 7, null, null, null, null, null, null, null]], leadBars: [1, 3], leadOct: 1
  },
  market: {
    bpm: 128, root: 52, scale: 'minor', prog: [0, 5, 6, 4], swing: 0,
    kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', ohat: '..x...x...x...x.', clap: '....x.......x...',
    bass: [0, 0, 12, 0, 0, 12, 0, 12, 0, 0, 12, 0, 0, 12, 7, 12], bassOct: -2, acid: 0.6,
    arp: [0, 4, 7, 11, 7, 4], arpRate: 2, pad: true,
    lead: [[0, null, 2, 4, null, 4, 5, 4, 2, null, 0, null, 2, null, null, null], [4, 5, 7, null, 7, null, 5, 4, 5, null, 4, 2, 0, null, null, null]], leadBars: [0, 1, 2, 3], leadOct: 1
  },
  drain: {
    bpm: 82, root: 49, scale: 'phryg', prog: [0, 1, 0, 6], swing: 0.05,
    kick: 'x.........x.....', snare: '........x.......', hat: '....x.......x..x', ohat: '', clap: '',
    bass: [0, null, null, null, null, null, 1, null, 0, null, null, null, null, null, null, null], bassOct: -2, acid: 0.15,
    arp: [0, 1, 7, 3], arpRate: 1, pad: true, metal: '..x.....x..x....',
    lead: [[0, null, null, null, 1, null, null, null, 0, null, null, null, null, null, null, null]], leadBars: [3], leadOct: 1
  },
  tower: {
    bpm: 136, root: 53, scale: 'harm', prog: [0, 5, 6, 4], swing: 0,
    kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', ohat: '..x...x...x...x.', clap: '....x.......x..x',
    bass: [0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 3, 15, 5, 17], bassOct: -2, acid: 0.9,
    arp: [0, 2, 4, 6, 4, 2], arpRate: 4, pad: true,
    lead: [[0, null, null, 4, null, null, 6, null, 7, null, 6, null, 4, null, 2, null], [7, null, null, 9, null, null, 11, null, 12, null, null, null, 11, 9, 7, null]], leadBars: [0, 1, 2, 3], leadOct: 1
  },
  boss: {
    bpm: 150, root: 50, scale: 'harm', prog: [0, 5, 6, 4], swing: 0,
    kick: 'x..xx..xx..xx.x.', snare: '....x.......x.xx', hat: 'x.xxx.xxx.xxx.xx', ohat: '', clap: '....x.......x...',
    bass: [0, 0, 12, 0, 1, 0, 12, 0, 0, 0, 12, 0, 6, 0, 7, 0], bassOct: -2, acid: 1,
    arp: [0, 4, 7, 12, 7, 4], arpRate: 4, pad: true,
    lead: [[7, 6, 7, null, 4, null, 0, null, 7, 6, 7, null, 9, null, 7, null], [11, null, 9, null, 7, null, 6, null, 4, null, 6, null, 7, null, null, null]], leadBars: [0, 1, 2, 3], leadOct: 1
  },
  ending: {
    bpm: 78, root: 48, scale: 'major', prog: [0, 5, 3, 4], swing: 0.08,
    kick: 'x.......x.......', snare: '', hat: '..x...x...x...x.', ohat: '', clap: '',
    bass: [0, null, null, null, null, null, null, null, 4, null, null, null, null, null, null, null], bassOct: -2, acid: 0,
    arp: [0, 2, 4, 7, 9, 7, 4, 2], arpRate: 2, pad: true,
    lead: [[4, null, null, null, 2, null, null, null, 0, null, null, null, null, null, null, null], [5, null, null, 4, null, null, 2, null, 4, null, null, null, null, null, null, null]], leadBars: [1, 3], leadOct: 1
  }
};
const Music = {
  song: null, step: 0, nextT: 0, timer: null, intensity: 0, targetIntensity: 0, layerG: [], bar: 0,
  init() {
    const A = Audio2, c = A.ctx;
    this.out = c.createGain(); this.out.gain.value = 0.8; this.out.connect(A.musicBus);
    this.delay = c.createDelay(1.5); this.fb = c.createGain(); this.fb.gain.value = 0.38;
    this.dl = c.createBiquadFilter(); this.dl.type = 'lowpass'; this.dl.frequency.value = 2400;
    this.delay.connect(this.dl); this.dl.connect(this.fb); this.fb.connect(this.delay); this.dl.connect(this.out);
    this.delIn = c.createGain(); this.delIn.gain.value = 0.35; this.delIn.connect(this.delay);
    this.rev = c.createGain(); this.rev.gain.value = 0.35; this.rev.connect(A.revSend);
    for (let i = 0; i < 3; i++) { const g = c.createGain(); g.gain.value = i === 0 ? 1 : 0; g.connect(this.out); g.connect(this.rev); this.layerG.push(g); }
    this.timer = setInterval(() => this.tick(), 25);
  },
  play(name) {
    if (!Audio2.ready) { Game.pendingMusic = name; return; }
    if (this.name === name) return;
    this.name = name; this.song = SONGS[name]; this.step = 0; this.bar = 0;
    this.nextT = Audio2.ctx.currentTime + 0.1;
    this.delay.delayTime.value = 60 / this.song.bpm * 0.75;
    const t = Audio2.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t); this.out.gain.setValueAtTime(0.0001, t); this.out.gain.linearRampToValueAtTime(0.8, t + 1.5);
    if (this.song.layers) this.targetIntensity = 1;
  },
  stop() { this.song = null; this.name = null; },
  setIntensity(x) { this.targetIntensity = clamp(x, 0, 1); },
  tick() {
    if (!this.song || !Audio2.ready) return;
    const c = Audio2.ctx;
    // layer gains follow intensity
    this.intensity += (this.targetIntensity - this.intensity) * 0.03;
    const I = this.song.layers ? 1 : this.intensity;
    this.layerG[1].gain.setTargetAtTime(0.35 + 0.65 * clamp(I * 2, 0, 1), c.currentTime, 0.3);
    this.layerG[2].gain.setTargetAtTime(clamp(I * 1.6 - 0.4, 0, 1), c.currentTime, 0.3);
    if (this.nextT < c.currentTime - 0.3) this.nextT = c.currentTime + 0.05;
    while (this.nextT < c.currentTime + 0.12) {
      this.sched(this.step, this.nextT);
      const sd = 60 / this.song.bpm / 4;
      const sw = (this.step % 2 === 0 ? 1 + this.song.swing : 1 - this.song.swing);
      this.nextT += sd * sw;
      this.step++;
      if (this.step % 16 === 0) this.bar++;
    }
  },
  chordRoot(bar) { const S = this.song; const deg = S.prog[bar % S.prog.length]; return deg; },
  degToMidi(deg, octave = 0) {
    const S = this.song, sc = SCALES[S.scale];
    const o = Math.floor(deg / 7), d = ((deg % 7) + 7) % 7;
    return S.root + sc[d] + 12 * (o + octave);
  },
  sched(step, t) {
    const S = this.song, s = step % 16, bar = Math.floor(step / 16);
    const L0 = this.layerG[0], L1 = this.layerG[1], L2 = this.layerG[2];
    const at = (p, i) => p && p[i % p.length] === 'x';
    const sd = 60 / S.bpm / 4;
    const cr = this.chordRoot(bar);
    if (at(S.kick, s)) this.kick(t, L0);
    if (at(S.snare, s)) this.snare(t, L2);
    if (at(S.clap, s)) this.clap(t, L1);
    if (at(S.hat, s)) this.hat(t, false, s % 4 === 2 ? L0 : L1);
    if (at(S.ohat, s)) this.hat(t, true, L2);
    if (S.metal && at(S.metal, s)) this.metal(t, L0);
    const b = S.bass[s];
    if (b !== null && b !== undefined) {
      const m = this.degToMidi(cr, S.bassOct + 1) + b - 12;
      this.bass(t, NOTE(m), sd * 1.6, S.acid, L1);
    }
    // pad on bar start
    if (S.pad && s === 0) {
      const ns = [0, 2, 4].map(d => NOTE(this.degToMidi(cr + d, 0)));
      this.pad(t, ns, sd * 16, L0);
    }
    // arp
    if (S.arp && s % (4 / S.arpRate) === 0) {
      const ai = Math.floor(s / (4 / S.arpRate)) + bar * 4;
      const deg = cr + S.arp[ai % S.arp.length];
      this.pluck(t, NOTE(this.degToMidi(deg, 1)), L1);
    }
    // lead
    if (S.lead && S.leadBars.includes(bar % (S.prog.length > 4 ? 8 : 4))) {
      const mel = S.lead[(bar >> 1) % S.lead.length];
      const n = mel[s];
      if (n !== null && n !== undefined) {
        let len = 1; while (s + len < 16 && (mel[s + len] === null || mel[s + len] === undefined) && len < 4) len++;
        this.lead(t, NOTE(this.degToMidi(n, S.leadOct)), sd * len * 0.95, L2);
      }
    }
  },
  kick(t, out) { const A = Audio2, c = A.ctx; const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.38); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4); A.noiseHit(t, 0.012, out, 0.25, 'highpass', 3000); },
  snare(t, out) { const A = Audio2; A.noiseHit(t, 0.17, out, 0.42, 'highpass', 1200, null, 0.5); A.osc('triangle', 190, t, 0.08, out, 0.35, 150); },
  clap(t, out) { const A = Audio2; for (let i = 0; i < 3; i++) A.noiseHit(t + i * 0.011, 0.03 + (i === 2 ? 0.12 : 0), out, 0.3, 'bandpass', 1300, null, 1.4); },
  hat(t, open, out) { Audio2.noiseHit(t, open ? 0.2 : 0.035, out, open ? 0.13 : 0.15, 'highpass', 7500, null, 0.5); },
  metal(t, out) { const A = Audio2; A.osc('square', 523, t, 0.25, out, 0.04, 515); A.osc('square', 739, t, 0.25, out, 0.03, 730); A.noiseHit(t, 0.08, out, 0.12, 'bandpass', 3500, null, 8); },
  bass(t, f, dur, acid, out) {
    const A = Audio2, c = A.ctx;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = f / 2;
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 2 + acid * 10;
    fl.frequency.setValueAtTime(180, t); fl.frequency.linearRampToValueAtTime(400 + acid * 1800 * (0.6 + Math.random() * 0.6), t + 0.02); fl.frequency.exponentialRampToValueAtTime(160, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.32, t + 0.008); g.gain.setValueAtTime(0.28, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    const g2 = c.createGain(); g2.gain.value = 0.5;
    o.connect(fl); o2.connect(g2); g2.connect(fl); fl.connect(g); g.connect(out);
    o.start(t); o2.start(t); o.stop(t + dur + 0.02); o2.stop(t + dur + 0.02);
  },
  pad(t, freqs, dur, out) {
    const A = Audio2, c = A.ctx;
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(500, t); fl.frequency.linearRampToValueAtTime(1300, t + dur * 0.5); fl.frequency.linearRampToValueAtTime(600, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06, t + 0.6); g.gain.setValueAtTime(0.06, t + dur - 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6);
    fl.connect(g); g.connect(out);
    for (const f of freqs) for (const det of [-9, 9]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(fl); o.start(t); o.stop(t + dur + 0.7); }
  },
  pluck(t, f, out) {
    const A = Audio2, c = A.ctx;
    const o = c.createOscillator(); o.type = 'square'; o.frequency.value = f;
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(3200, t); fl.frequency.exponentialRampToValueAtTime(400, t + 0.15);
    const g = c.createGain(); g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.2);
    o.connect(fl); fl.connect(g); g.connect(out); g.connect(this.delIn);
    o.start(t); o.stop(t + 0.22);
  },
  lead(t, f, dur, out) {
    const A = Audio2, c = A.ctx;
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 2600; fl.Q.value = 2;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.075, t + 0.02); g.gain.setValueAtTime(0.06, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.08);
    const vib = c.createOscillator(); vib.frequency.value = 5.5; const vg = c.createGain(); vg.gain.value = f * 0.008; vib.connect(vg);
    for (const det of [-12, 0, 12]) { const o = c.createOscillator(); o.type = det === 0 ? 'square' : 'sawtooth'; o.frequency.value = f; o.detune.value = det; vg.connect(o.frequency); o.connect(fl); o.start(t); o.stop(t + dur + 0.1); }
    vib.start(t); vib.stop(t + dur + 0.1);
    fl.connect(g); g.connect(out); g.connect(this.delIn);
  }
};
