// ===================================================================
// Audio: procedural SFX, grunt-voices, ambience and a retro sequencer
// Procedural Web Audio synthesis layered with embedded Kenney CC0 samples (SFX_DATA, see tools/sfx_pack.js).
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
    this.trackNodes(c);
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.knee.value = 12; this.comp.ratio.value = 4; this.comp.attack.value = 0.004; this.comp.release.value = 0.2;
    this.master = c.createGain(); this.master.gain.value = this.vol.master;
    this.comp.connect(this.master); this.master.connect(c.destination);
    // world chain: sfx + ambience (not music, not voices) pass a shared low-pass used for the low-health,
    // menu and dialogue muffle (see Mix below)
    this.world = c.createBiquadFilter(); this.world.type = 'lowpass'; this.world.frequency.value = 20000; this.world.Q.value = 0.5; this.world.connect(this.comp);
    this.sfxBus = c.createGain(); this.sfxBus.gain.value = this.vol.sfx; this.sfxBus.connect(this.world);
    this.musicBus = c.createGain(); this.musicBus.gain.value = this.vol.music; this.musicBus.connect(this.comp);
    this.voiceBus = c.createGain(); this.voiceBus.gain.value = this.vol.voice; this.voiceBus.connect(this.comp);
    this.ambBus = c.createGain(); this.ambBus.gain.value = 0.5; this.ambBus.connect(this.world);
    // shared reverb
    this.reverb = c.createConvolver(); this.reverb.buffer = this.impulse(2.6, 2.2);
    this.revSend = c.createGain(); this.revSend.gain.value = 0.9; this.revSend.connect(this.reverb); this.reverb.connect(this.comp);
    // the room: a second reverb for the world only (music keeps its own), re-shaped per district by setRoom()
    this.wReverb = c.createConvolver(); this.wReverb.buffer = this.impulse(2.2, 2.6);
    this.wRevSend = c.createGain(); this.wRevSend.gain.value = 0.8; this.wRevSend.connect(this.wReverb); this.wReverb.connect(this.world);
    // gun tail: a filtered slapback/echo that every player shot and explosion feeds (the street answering back)
    this.slapIn = c.createGain(); this.slapDly = c.createDelay(1.5); this.slapLp = c.createBiquadFilter(); this.slapLp.type = 'lowpass'; this.slapLp.frequency.value = 1800;
    this.slapHp = c.createBiquadFilter(); this.slapHp.type = 'highpass'; this.slapHp.frequency.value = 160;
    this.slapFb = c.createGain(); this.slapFb.gain.value = 0.25; this.slapOut = c.createGain(); this.slapOut.gain.value = 1;
    this.slapIn.connect(this.slapDly); this.slapDly.connect(this.slapLp); this.slapLp.connect(this.slapHp); this.slapHp.connect(this.slapOut); this.slapHp.connect(this.slapFb); this.slapFb.connect(this.slapDly);
    this.slapOut.connect(this.world); const sr = c.createGain(); sr.gain.value = 0.35; this.slapOut.connect(sr); sr.connect(this.wRevSend);
    // noise buffers
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.brown = c.createBuffer(1, len, c.sampleRate);
    const b = this.brown.getChannelData(0); let last = 0; for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; b[i] = last * 3.5; }
    this.curves = {};
    this.ready = true;
    this.loadSamples();
    Music.init();
    if (Game.pendingMusic) { Music.play(Game.pendingMusic); }
    if (Game.level) Ambience.start(Game.level.def.ambience, Game.level.def.emitters || []);
  },
  // ---- one-shot node groups ----
  // Chrome never lets a node with two or more inputs (an envelope gain fed by two oscillators, a voice's formant mix,
  // a sound's spatial gain fed by several sample layers) go silent once its sources have finished: it keeps rendering
  // it, and everything after it, until the garbage collector happens to free the JS objects (10-20 s later). Every
  // note, shot and syllable left a dead chain running, a fight's music alone stacked hundreds of them, the audio thread
  // overran and the whole mix crackled and cut out. group(fn) collects every node fn creates and disconnects them once
  // all the sources it started have ended. Persistent nodes are never made inside a group (or use outside()).
  scope: null,
  trackNodes(c) {
    // mark started sources (buffer sources have their own start(), so patch each prototype that defines one)
    for (const C of ['AudioScheduledSourceNode', 'AudioBufferSourceNode', 'OscillatorNode', 'ConstantSourceNode']) {
      const SP = window[C] && window[C].prototype;
      if (!SP || !Object.prototype.hasOwnProperty.call(SP, 'start') || SP.__nrStart) continue;
      const st = SP.start; SP.start = function () { this.__started = true; return st.apply(this, arguments); }; SP.__nrStart = true;
    }
    for (const k of ['createGain', 'createBiquadFilter', 'createWaveShaper', 'createStereoPanner', 'createOscillator', 'createBufferSource', 'createDelay', 'createConvolver', 'createConstantSource', 'createPanner', 'createDynamicsCompressor']) {
      const f = c[k]; if (typeof f !== 'function') continue;
      c[k] = function () { const n = f.apply(c, arguments); if (Audio2.scope) Audio2.scope.push(n); return n; };
    }
  },
  group(fn, self) {
    if (this.scope || !this.ctx) return fn.call(self);   // nested: the outer group owns the nodes
    const nodes = this.scope = [];
    try { return fn.call(self); } finally { this.scope = null; this.seal(nodes); }
  },
  outside(fn, self) { const sc = this.scope; this.scope = null; try { return fn.call(self); } finally { this.scope = sc; } },
  seal(nodes) {
    if (!nodes.length) return;
    const srcs = nodes.filter(n => n.__started);
    if (!srcs.length) return;   // nothing started (or only loops someone else stops): leave it to the GC as before
    let left = srcs.length;
    const done = () => { if (--left === 0) setTimeout(() => { for (const n of nodes) { try { n.disconnect(); } catch (e) { } } }, 250); };
    for (const s of srcs) s.addEventListener('ended', done, { once: true });
  },
  setVolumes() { if (!this.ready) return; this.master.gain.value = this.vol.master; this.sfxBus.gain.value = this.vol.sfx; this.musicBus.gain.value = this.vol.music; this.voiceBus.gain.value = this.vol.voice; },
  impulse(sec, decay) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec), buf = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return buf;
  },
  // WaveShaper curve of f over -1..1 with n + 1 points, so the middle point sits exactly on x = 0 and f(0) = 0 maps
  // silence to silence. The old even-length curves (x = i * 2 / n - 1) put input 0 between two points, so every shaper
  // turned silence into a small DC offset, and Chrome never lets such a shaper (or anything after it) go silent.
  shapeCurve(n, f) {
    const cv = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) cv[i] = f(i * 2 / n - 1);
    cv[n >> 1] = 0;
    return cv;
  },
  curve(amt) {
    const k = Math.round(amt * 100);
    if (this.curves[k]) return this.curves[k];
    return this.curves[k] = this.shapeCurve(1024, x => (1 + amt * 20) * x / (1 + amt * 20 * Math.abs(x)));
  },
  // ---- spatial helper: returns a node to connect sources into ----
  spatial(pos, vol = 1, bus = null, rev = 0.15) {
    const c = this.ctx;
    const g = c.createGain();
    let gain = vol, pan = 0, cut = 0;
    if (pos) {
      const dx = pos.x - this.listener.x, dy = pos.y - this.listener.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      gain = vol / (1 + d * d * 0.035);
      const ang = Math.atan2(dy, dx) - this.listener.a;
      pan = clamp(Math.sin(ang), -1, 1) * Math.min(1, d / 2) * 0.85;
      rev += Math.min(0.5, d * 0.03);
      // air absorbs the top end with distance; a wall in between muffles hard and pushes it into the room
      if (d > 3) cut = 16000 / (1 + (d - 3) * 0.22);
      if (d > 1.5 && d < 40 && this.occluded(pos)) { cut = Math.min(cut || 20000, 750 + 2400 / (1 + d * 0.3)); gain *= 0.62; rev += 0.25; }
    }
    g.gain.value = gain;
    let node = g;
    if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(300, cut); f.Q.value = 0.5; g.connect(f); node = f; }
    if (c.createStereoPanner && pan) { const p = c.createStereoPanner(); p.pan.value = pan; node.connect(p); node = p; }
    node.connect(bus || this.sfxBus);
    if (rev > 0) { const s = c.createGain(); s.gain.value = rev * gain * (this.room ? this.room.wet : 1); node.connect(s); s.connect(this.wRevSend); }
    return g;
  },
  occluded(pos) {
    const L = typeof Game !== 'undefined' && Game.level; if (!L || !L.los || !(pos.x >= 0)) return false;
    const pz = (Game.player && Game.player.z || 0) + 0.6;
    try { return !L.los(this.listener.x, this.listener.y, pz, pos.x, pos.y, (pos.z || 0) + 0.6); } catch (e) { return false; }
  },
  // ---- rooms: each district has its own reverb size, wetness and gun echo ----
  //   ir: [seconds, decay]  wet: reverb send scale  slap: echo level  dly: echo seconds  fb: echo feedback  lp: echo tone
  ROOMS: {
    rain: { ir: [2.4, 2.4], wet: 0.9, slap: 0.34, dly: 0.21, fb: 0.24, lp: 1700 },     // tall slum blocks: long street slap
    market: { ir: [1.7, 2.8], wet: 0.8, slap: 0.28, dly: 0.13, fb: 0.3, lp: 2300 },    // awnings and stalls: shorter, busier
    sewer: { ir: [3.8, 1.7], wet: 1.5, slap: 0.32, dly: 0.08, fb: 0.5, lp: 1250 },     // concrete pipe: long, dark, ringing
    tower: { ir: [1.2, 3.4], wet: 0.85, slap: 0.2, dly: 0.045, fb: 0.32, lp: 3400 },   // corporate interior: tight and bright
    terrace: { ir: [0.9, 3.6], wet: 0.45, slap: 0.4, dly: 0.36, fb: 0.16, lp: 1400 },  // open sky: dry, one far echo off the Wall
    title: { ir: [2.4, 2.4], wet: 0.9, slap: 0.3, dly: 0.21, fb: 0.24, lp: 1700 }
  },
  setRoom(kind) {
    if (!this.ready) return;
    const R = this.ROOMS[kind] || this.ROOMS.rain, c = this.ctx, t = c.currentTime;
    if (this.room !== R) { this.wReverb.buffer = this.impulse(R.ir[0], R.ir[1]); this.room = R; }
    this.slapDly.delayTime.setTargetAtTime(R.dly, t, 0.05); this.slapFb.gain.setTargetAtTime(R.fb, t, 0.05); this.slapLp.frequency.setTargetAtTime(R.lp, t, 0.05);
  },
  // send `node` into the gun echo at `amt` (scaled by the room)
  tail(node, amt) { if (!this.slapIn || !amt) return; const s = this.ctx.createGain(); s.gain.value = amt * (this.room ? this.room.slap : 0.3); node.connect(s); s.connect(this.slapIn); },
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
  // procedural recipe for `name` into an existing spatial node; returns false when there is no recipe
  synth(name, out, pitch = 1, delay = 0) {
    const c = this.ctx, t = c.currentTime + 0.005 + delay;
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
      // ---- reload stages (layered with samples in LAYERS) ----
      case 'rl_start': N(0.12, 0.12, 'bandpass', 900, 2200, 1.2); break;                                       // hand on the gun: cloth
      case 'rl_magout': N(0.04, 0.35, 'bandpass', 2400, null, 5); N(0.12, 0.2, 'lowpass', 1200, 300, 1); O('triangle', 520, 0.05, 0.06, 380); break;
      case 'rl_magin': N(0.03, 0.5, 'bandpass', 3200, null, 6); O('sine', 180, 0.06, 0.35, 90); this.noiseHit(t + 0.05, 0.03, out, 0.3, 'bandpass', 4200, null, 7); break;
      case 'rl_slide': N(0.05, 0.3, 'bandpass', 1800, 3000, 3); this.noiseHit(t + 0.07, 0.035, out, 0.55, 'bandpass', 3600, null, 6); O('sine', 220, 0.05, 0.25, 120); break;
      case 'rl_bolt': N(0.06, 0.35, 'bandpass', 1500, 2600, 3); this.noiseHit(t + 0.09, 0.04, out, 0.5, 'bandpass', 3000, null, 6); this.osc('triangle', 820 * P, t + 0.09, 0.05, out, 0.05, 700); break;
      case 'rl_pump': N(0.08, 0.45, 'bandpass', 1100, 1900, 2); this.noiseHit(t + 0.13, 0.05, out, 0.6, 'bandpass', 2400, null, 4); this.osc('sine', 150 * P, t + 0.13, 0.08, out, 0.35, 80); break;
      case 'rl_shellin': N(0.03, 0.3, 'bandpass', 2000, null, 4); O('triangle', 1250, 0.04, 0.05, 1000); this.noiseHit(t + 0.035, 0.025, out, 0.22, 'bandpass', 3800, null, 6); break;
      case 'rl_cylopen': N(0.04, 0.4, 'bandpass', 3000, null, 6); O('triangle', 1600, 0.12, 0.05, 1500); break;
      case 'rl_cylclose': N(0.03, 0.55, 'bandpass', 2600, null, 5); O('sine', 200, 0.05, 0.3, 120); O('triangle', 1900, 0.2, 0.04, 1850); break;
      case 'rl_eject': for (let i = 0; i < 6; i++) this.osc('triangle', rand(3400, 4600) * P, t + 0.03 + i * rand(0.018, 0.035), 0.05, out, 0.035, 3300); break;
      case 'rl_cellout': N(0.35, 0.3, 'highpass', 5000, 1500, 0.7); O('sine', 900, 0.3, 0.06, 300); this.noiseHit(t + 0.02, 0.04, out, 0.35, 'bandpass', 1800, null, 4); break;
      case 'rl_cellin': N(0.04, 0.5, 'bandpass', 1400, null, 3); O('sine', 160, 0.08, 0.4, 70); this.osc('square', 1760 * P, t + 0.08, 0.04, out, 0.04); break;
      case 'rl_charge': O('sawtooth', 180, 0.45, 0.07, 1400, 0.05); O('sine', 360, 0.45, 0.08, 2800, 0.05); this.osc('sine', 2800 * P, t + 0.46, 0.08, out, 0.06); break;
      case 'rl_break': N(0.05, 0.5, 'bandpass', 1300, null, 3); O('sine', 130, 0.1, 0.4, 70); N(0.25, 0.08, 'highpass', 3500, 6000, 0.7); break;
      case 'rl_close': N(0.04, 0.7, 'bandpass', 1100, null, 3); O('sine', 110, 0.1, 0.55, 55); break;
      case 'swap': N(0.12, 0.18, 'bandpass', 800, 2200, 1.2); this.noiseHit(t + 0.1, 0.03, out, 0.3, 'bandpass', 2800, null, 5); break;
      // ---- v3 names (also the fallbacks when samples are missing) ----
      case 'step_dirt': case 'step_wood': N(0.07, 0.16, 'lowpass', 1200, 300, 1); break;
      case 'slide': N(0.45, 0.35, 'bandpass', 700, 260, 1.2); N(0.35, 0.12, 'highpass', 4000, 2000, 0.7); break;
      case 'dash': N(0.25, 0.45, 'bandpass', 500, 3200, 1.5); O('sine', 180, 0.2, 0.3, 520); break;
      case 'hitmarker': O('square', 2100, 0.025, 0.07); this.osc('triangle', 3300 * P, t + 0.012, 0.03, out, 0.05); break;
      case 'killconfirm': O('triangle', 880, 0.09, 0.12); this.osc('triangle', 1320 * P, t + 0.06, 0.16, out, 0.12); O('sine', 70, 0.18, 0.5, 35); break;
      case 'headshot': O('square', 2600, 0.06, 0.1, 1800); N(0.12, 0.45, 'bandpass', 1500, 400, 2); O('sine', 110, 0.12, 0.5, 40); break;
      case 'shell': O('triangle', 3900, 0.05, 0.05, 3700); this.osc('triangle', 4300 * P, t + 0.07, 0.04, out, 0.035, 4200); break;
      case 'terminal': { for (let i = 0; i < 5; i++) this.osc('square', pick([1200, 1500, 1800, 2400]) * P, t + i * 0.045, 0.03, out, 0.05); break; }
      case 'glass': N(0.35, 0.5, 'highpass', 4000, 2500, 0.7); for (let i = 0; i < 4; i++) this.osc('sine', rand(3000, 6000), t + i * 0.03, 0.12, out, 0.06); break;
      case 'metal': O('square', 900, 0.15, 0.12, 760); O('triangle', 1430, 0.25, 0.08); N(0.08, 0.3, 'bandpass', 3000, null, 5); break;
      case 'flesh': N(0.14, 0.5, 'lowpass', 900, 180, 3); O('sine', 80, 0.1, 0.35, 45); break;
      case 'coins': { for (let i = 0; i < 4; i++) this.osc('triangle', rand(2800, 4200), t + i * 0.04, 0.05, out, 0.06); break; }
      default: return false;
    }
    return true;
  },
  // ---------------- sample engine (Kenney CC0 packs, embedded as SFX_DATA by tools/build.js) ----------------
  samples: {}, sampleStats: { total: 0, decoded: 0, failed: 0 }, lastIdx: {}, lastT: {}, activeSmp: 0,
  loadSamples() {
    if (this._loading || typeof SFX_DATA === 'undefined' || !SFX_DATA) return;
    this._loading = true;
    const c = this.ctx;
    for (const name in SFX_DATA) {
      const list = SFX_DATA[name]; if (!Array.isArray(list)) continue;
      list.forEach((b64, i) => {
        this.sampleStats.total++;
        let ab;
        try { const bin = atob(b64), u = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k); ab = u.buffer; }
        catch (e) { this.sampleStats.failed++; return; }
        const done = () => { const S = this.sampleStats; if (S.decoded + S.failed >= S.total && !this.samplesReady) { this.samplesReady = true; Ambience.samplesArrived(); } };
        const ok = buf => { if (name.startsWith('amb_')) buf = this.makeLoop(buf); (this.samples[name] = this.samples[name] || [])[i] = buf; this.sampleStats.decoded++; done(); };
        const bad = () => { this.sampleStats.failed++; done(); };
        try { const pr = c.decodeAudioData(ab, ok, bad); if (pr && pr.catch) pr.catch(() => { }); } catch (e) { bad(); }
      });
    }
  },
  // crossfade a buffer's tail into its head so it loops without a click
  makeLoop(buf) {
    const n = buf.length, xf = Math.min(Math.floor(n * 0.25), Math.floor(buf.sampleRate * 0.35));
    if (xf < 64) return buf;
    const out = this.ctx.createBuffer(1, n - xf, buf.sampleRate), d = out.getChannelData(0), s = buf.getChannelData(0);
    for (let i = 0; i < n - xf; i++) d[i] = s[i];
    for (let i = 0; i < xf; i++) { const k = i / xf; d[i] = s[i] * Math.sin(k * Math.PI / 2) + s[n - xf + i] * Math.cos(k * Math.PI / 2); }
    return out;
  },
  hasSample(name) { const l = this.samples[name]; return !!(l && l.some(Boolean)); },
  // play one random variant of a sample group into `out`; returns the source or null
  smp(name, out, vol = 1, rate = 1, delay = 0) {
    const l = this.samples[name]; if (!l || !this.ctx || this.activeSmp > 56) return null;
    let i = Math.floor(Math.random() * l.length);
    if (l.length > 1 && i === this.lastIdx[name]) i = (i + 1) % l.length;
    const buf = l[i] || l.find(Boolean); if (!buf) return null;
    this.lastIdx[name] = i;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain();
    s.buffer = buf; s.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
    g.gain.value = vol * (0.85 + Math.random() * 0.2);
    s.connect(g); g.connect(out);
    this.activeSmp++; s.onended = () => { this.activeSmp--; try { g.disconnect(); } catch (e) { } };
    s.start(c.currentTime + 0.004 + delay);
    return s;
  },
  // name -> sample layers [group, vol, rate, delay] and how much of the procedural recipe to mix on top
  // (mix 0 = procedural only as a fallback when no sample played)
  LAYERS: {
    pistol: { s: [['crack', 0.85], ['thump', 0.3, 1.3], ['shell', 0.12, 1, 0.22]], mix: 0.65 },
    revolver: { s: [['blast', 0.9, 1.15], ['crack', 0.55, 0.85], ['thump', 0.6]], mix: 0.7 },
    smg: { s: [['crack', 0.6, 1.1]], mix: 0.55 },
    shotgun: { s: [['blast', 1], ['thump', 0.8], ['mech', 0.35, 0.9, 0.38], ['shell', 0.12, 0.8, 0.55]], mix: 0.55 },
    autoshotgun: { s: [['blast', 0.85, 1.1], ['thump', 0.5, 1.1]], mix: 0.55 },
    rail: { s: [['laserbig', 0.8, 0.9], ['thump', 0.55]], mix: 0.6 },
    plasma: { s: [['laserret', 0.6]], mix: 0.5 },
    arc: { s: [['glitch', 0.45, 1.2]], mix: 0.8 },
    launcher: { s: [['launch', 0.8], ['thump', 0.4, 1.4]], mix: 0.6 },
    bio: { s: [['slime', 0.65, 1.2]], mix: 0.6 },
    // bio-mutant weapons (tools/bio_sfx.py, original)
    bio_spit: { s: [['bio_spit', 0.9]], mix: 0 }, bio_glob: { s: [['bio_glob', 1]], mix: 0 }, bio_pod: { s: [['bio_pod', 1]], mix: 0 },
    bio_squirt: { s: [['bio_squirt', 0.6]], mix: 0 }, bio_claw: { s: [['bio_claw', 0.85]], mix: 0 }, bio_reload: { s: [['bio_reload', 0.8]], mix: 0 },
    bio_sizzle: { s: [['bio_sizzle', 0.55]], mix: 0 }, bio_splat: { s: [['bio_splat', 0.8]], mix: 0 },
    nail: { s: [['crack', 0.35, 1.5], ['metal', 0.25, 1.6]], mix: 0.7 },
    swing: { s: [['whoosh', 0.8, 1.1]], mix: 0.35 },
    swingHeavy: { s: [['whoosh', 0.9, 0.8]], mix: 0.4 },
    meleeHit: { s: [['punch', 0.9]], mix: 0.6 },
    bladeHit: { s: [['slice', 0.8], ['softm', 0.5]], mix: 0.4 },
    zap: { s: [['glitch', 0.55]], mix: 0.7 },
    explosion: { s: [['boom', 1], ['thump', 1, 0.8]], mix: 0.7 },
    reload: { s: [['mech', 0.55], ['beltgrab', 0.4, 1, 0.18], ['latch', 0.5, 1.1, 0.36]], mix: 0.25 },
    rl_start: { s: [['cloth', 0.35, 1.2]], mix: 0.5 },
    rl_magout: { s: [['latch', 0.45, 1.1], ['plate', 0.12, 1.6, 0.05]], mix: 0.6 },
    rl_magin: { s: [['mech', 0.5, 1.15]], mix: 0.6 },
    rl_slide: { s: [['mech', 0.6, 0.95]], mix: 0.5 },
    rl_bolt: { s: [['mech', 0.55, 0.85], ['latch', 0.3, 0.9, 0.08]], mix: 0.5 },
    rl_pump: { s: [['mech', 0.7, 0.75], ['latch', 0.4, 0.7, 0.12]], mix: 0.55 },
    rl_shellin: { s: [['shell', 0.35, 0.7]], mix: 0.6 },
    rl_cylopen: { s: [['latch', 0.45, 1.3]], mix: 0.6 },
    rl_cylclose: { s: [['latch', 0.55, 1.05], ['mech', 0.25, 1.4]], mix: 0.6 },
    rl_eject: { s: [['shell', 0.3, 1.1], ['shell', 0.25, 1.25, 0.06]], mix: 0.6 },
    rl_cellout: { s: [['latch', 0.4, 0.9]], mix: 0.75 },
    rl_cellin: { s: [['mech', 0.45, 1.1]], mix: 0.7 },
    rl_charge: { s: [['field', 0.15, 1.6]], mix: 0.85 },
    rl_break: { s: [['mech', 0.55, 0.7]], mix: 0.6 },
    rl_close: { s: [['latch', 0.6, 0.75], ['metal', 0.2, 0.7]], mix: 0.6 },
    swap: { s: [['cloth', 0.4, 1.15], ['latch', 0.25, 1.3, 0.1]], mix: 0.5 },
    empty: { s: [['latch', 0.5, 1.4]], mix: 0 },
    pickup: { s: [['pluck', 0.5], ['drop', 0.35]], mix: 0.45 },
    ammo: { s: [['beltgrab', 0.6], ['shell', 0.25, 1.2, 0.05]], mix: 0.45 },
    health: { s: [['confirm', 0.45]], mix: 0.6 },
    armor: { s: [['cloth', 0.7], ['metal', 0.3, 0.8]], mix: 0.45 },
    creds: { s: [['coins', 0.6]], mix: 0.3 },
    coins: { s: [['coins', 0.85]], mix: 0 },
    buy: { s: [['coinbag', 0.75]], mix: 0.45 },
    key: { s: [['chime', 0.6], ['latch', 0.3, 1.2]], mix: 0.5 },
    door: { s: [['door', 0.85]], mix: 0.25 },
    locked: { s: [['latch', 0.55], ['ui_error', 0.35]], mix: 0.4 },
    hurt: { s: [['punchm', 0.6, 0.9]], mix: 0.55 },
    jump: { s: [['whoosh', 0.35, 1.25], ['cloth', 0.25, 1.2]], mix: 0.45 },
    land: { s: [['step_concrete', 0.8, 0.8], ['soft', 0.45, 0.9]], mix: 0.7 },
    step_concrete: { s: [['step_concrete', 0.22]], mix: 0 },
    step_metal: { s: [['step_metal', 0.2]], mix: 0.35 },
    step_grass: { s: [['step_grass', 0.22]], mix: 0 },
    step_dirt: { s: [['step_dirt', 0.2]], mix: 0 },
    step_wood: { s: [['step_wood', 0.2]], mix: 0 },
    step_water: { s: [['step_water', 0.18]], mix: 0.85 },
    wallHit: { s: [['wall', 0.32]], mix: 0.35 },
    fleshHit: { s: [['softm', 0.7]], mix: 0.55 },
    metalHit: { s: [['metal', 0.65]], mix: 0.45 },
    spit: { s: [['slime', 0.55, 1.3]], mix: 0.6 },
    bolt: { s: [['lasersml', 0.55]], mix: 0.5 },
    enemyShot: { s: [['crack', 0.75, 0.9]], mix: 0.6 },
    laser: { s: [['laserbig', 0.65, 1.1]], mix: 0.6 },
    splat: { s: [['slime', 0.65], ['soft', 0.4]], mix: 0.55 },
    gib: { s: [['soft', 0.9], ['slime', 0.55, 0.8], ['crunch', 0.45]], mix: 0.7 },
    levelup: { s: [['confirmbig', 0.55]], mix: 0.8 },
    quest: { s: [['confirm', 0.55]], mix: 0.8 },
    hack: { s: [['computer', 0.3], ['glitch', 0.25, 1.3]], mix: 0.6 },
    ability: { s: [['field', 0.65]], mix: 0.6 },
    flash: { s: [['field', 0.45, 1.5]], mix: 0.8 },
    stim: { s: [['field', 0.35, 1.3]], mix: 0.8 },
    berserk: { s: [['punch', 0.6, 0.7]], mix: 0.8 },
    spore: { s: [['slime', 0.55, 0.8]], mix: 0.8 },
    teleport: { s: [['field', 0.85, 0.9]], mix: 0.6 },
    charge: { s: [['thump', 0.4, 1.2]], mix: 1 },
    stomp: { s: [['thump', 0.9, 0.9], ['punch', 0.55, 0.6]], mix: 0.8 },
    rocket: { s: [['launch', 0.7]], mix: 0.6 },
    spawn: { s: [['field', 0.4, 0.7], ['slime', 0.4, 0.7]], mix: 0.8 },
    slide: { s: [['whoosh', 0.6, 0.7], ['cloth', 0.45, 0.8]], mix: 0.6 },
    dash: { s: [['field', 0.4, 1.7], ['whoosh', 0.6, 1.2]], mix: 0.6 },
    hitmarker: { s: [['ui_type', 0.3, 1.25]], mix: 0.8 },
    killconfirm: { s: [['punchm', 0.45, 0.8], ['chime', 0.3, 1.2]], mix: 0.7 },
    headshot: { s: [['crunch', 0.8], ['ping', 0.45, 1.3]], mix: 0.6 },
    shell: { s: [['shell', 0.3]], mix: 0 },
    terminal: { s: [['computer', 0.25], ['ui_switch', 0.4]], mix: 0.5 },
    glass: { s: [['glass', 0.9]], mix: 0.2 },
    metal: { s: [['metalbig', 0.75], ['pot', 0.3]], mix: 0.3 },
    flesh: { s: [['softm', 0.8], ['punchm', 0.35, 0.8]], mix: 0.4 },
    ui_hover: { s: [['ui_hover', 0.35]], mix: 0 }, ui_select: { s: [['ui_select', 0.5]], mix: 0 }, ui_back: { s: [['ui_back', 0.5]], mix: 0 },
    page: { s: [['book', 0.55]], mix: 0 }
  },
  DEDUPE: { bio_sizzle: 0.08, bio_splat: 0.05, hitmarker: 0.07, killconfirm: 0.1, headshot: 0.1, slide: 0.2, dash: 0.15, jump: 0.08, land: 0.08, coins: 0.06, shell: 0.03 },
  // Audio2.play(name, pos?, vol?, pitch? | { pitch, surface })  -- unknown names are silent no-ops
  play(name, pos = null, vol = 1, pitch = 1) {
    if (!this.ready || typeof name !== 'string') return;
    try {
      let opts = null;
      if (pitch && typeof pitch === 'object') { opts = pitch; pitch = opts.pitch || 1; }
      if (!(pitch > 0)) pitch = 1;
      if (name === 'footstep') name = 'step_' + this.surf(opts && opts.surface);
      const c = this.ctx, now = c.currentTime;
      const win = this.DEDUPE[name] || 0.022;
      if (this.lastT[name] !== undefined && now - this.lastT[name] < win) return;
      this.lastT[name] = now;
      const L = this.LAYERS[name];
      if (!L && name.startsWith('ui_')) return this.ui(name.slice(3));
      let step = name.startsWith('step_') && !pos;
      if (step) { this.stepN = (this.stepN || 0) + 1; pitch *= this.stepN % 2 ? 0.97 : 1.03; }   // left foot / right foot
      const out = this.spatial(pos, vol * (0.92 + Math.random() * 0.12));
      let played = 0;
      if (L) for (const [g, v, r, d] of L.s) if (this.smp(g, out, v, (r || 1) * pitch, d || 0)) played++;
      if (!played) this.synth(name, out, pitch);
      else if (L.mix > 0) { const m = this.ctx.createGain(); m.gain.value = L.mix; m.connect(out); this.synth(name, m, pitch); }
      // ---- the mix around the sound ----
      const tl = this.TAILS[name];
      if (tl) {
        this.tail(out, pos ? tl * 0.5 : tl);
        if (!pos) {
          this.duckAmt = Math.max(this.duckAmt || 0, Math.min(0.6, tl * 0.45));     // the world dips a touch under your own shots
          this.lowAmmoTick(name);
        }
      }
      if (step) {
        // kit rattle on some steps, and a wet slap on rain-soaked streets
        if (this.stepN % 3 === 0) this.smp('cloth', out, 0.06, rand(1.2, 1.5));
        const def = typeof Game !== 'undefined' && Game.level && Game.level.def;
        if (def && def.rain > 0.3 && name !== 'step_water' && name !== 'step_grass') { this.smp('step_water', out, 0.06 * def.rain, 1.25); this.noiseHit(this.ctx.currentTime + 0.01, 0.06, out, 0.05, 'bandpass', 2800, 1600, 1.5); }
      }
    } catch (e) { /* never let a sound break the game */ }
  },
  // how much of each sound feeds the room's gun echo (player shots full, enemy shots half)
  TAILS: { pistol: 0.7, revolver: 1.1, smg: 0.45, nail: 0.35, shotgun: 1.1, autoshotgun: 0.8, rail: 0.95, plasma: 0.35, arc: 0.25, launcher: 0.8, bio: 0.25,
    bio_spit: 0.25, bio_glob: 0.4, bio_pod: 0.5, bio_squirt: 0.15, enemyShot: 0.7, explosion: 1.3, rocket: 0.6, laser: 0.4, stomp: 0.35 },
  // last quarter of the magazine: a thin rising tick on every shot so you hear the reload coming
  lowAmmoTick(name) {
    try {
      if (typeof Weap === 'undefined' || !Weap.cur) return; const w = Weap.cur(); if (!w) return; const W = WEAPONS[w.id];
      if (!W || W.melee || !W.mag || W.snd !== name || w.mag > Math.max(1, Math.floor(W.mag * 0.25))) return;
      const k = 1 - w.mag / Math.max(1, W.mag * 0.25), t = this.ctx.currentTime + 0.06;
      this.osc('triangle', 2600 + k * 900, t, 0.035, this.sfxBus, 0.035 + k * 0.03);
      if (w.mag === 0) this.osc('square', 1900, t + 0.05, 0.03, this.sfxBus, 0.04, 1500);
    } catch (e) { }
  },
  // ---- reloads: staged, timed to the reload length, cancelled if you swap away ----
  RELOADS: {
    pistol: [[0.1, 'rl_magout'], [0.55, 'rl_magin'], [0.86, 'rl_slide']],
    revolver: [[0.06, 'rl_cylopen'], [0.2, 'rl_eject'], [0.42, 'rl_shellin'], [0.52, 'rl_shellin'], [0.62, 'rl_shellin'], [0.86, 'rl_cylclose']],
    auto: [[0.08, 'rl_magout'], [0.5, 'rl_magin'], [0.82, 'rl_bolt']],
    shotgun: 'shells',
    cells: [[0.06, 'rl_cellout'], [0.48, 'rl_cellin'], [0.7, 'rl_charge']],
    heavy: [[0.08, 'rl_break'], [0.45, 'rl_shellin'], [0.82, 'rl_close']]
  },
  reload(W, dur, w) {
    if (!this.ready) return;
    if (W.rsnd) return this.play(W.rsnd);
    let plan = W.rplan ? this.RELOADS[W.rplan] : W.ammo === 'cells' ? this.RELOADS.cells : W.art === 'revolver' ? this.RELOADS.revolver : W.cat === 'shotgun' ? 'shells' : W.cat === 'heavy' ? this.RELOADS.heavy : W.cat === 'pistol' ? this.RELOADS.pistol : this.RELOADS.auto;
    if (plan === 'shells') {   // one shell in per round missing (up to 6), then rack it
      const n = clamp(W.mag - ((w && w.mag) || 0), 1, 6); plan = [[0.05, 'rl_bolt']];
      for (let i = 0; i < n; i++) plan.push([0.18 + 0.6 * i / n, 'rl_shellin']);
      plan.push([0.86, 'rl_pump']);
    }
    const id = w, sid = (this.rlSeq = (this.rlSeq || 0) + 1);
    this.play('rl_start', null, 0.5);
    for (const [u, n] of plan) setTimeout(() => {
      if (sid !== this.rlSeq || typeof Weap === 'undefined' || !(Weap.reload > 0) || (id && Weap.cur() !== id)) return;
      this.play(n, null, 0.75);
    }, u * dur * 1000);
  },
  surf(s) { return ({ concrete: 'concrete', metal: 'metal', water: 'water', grass: 'grass', dirt: 'dirt', wood: 'wood', garden: 'grass', tile: 'concrete' })[s] || 'concrete'; },
  footstep(surface, vol = 0.6, pos = null) { this.play('step_' + this.surf(surface), pos, vol); },
  ui(kind) {
    if (!this.ready) return;
    try {
      const c = this.ctx, now = c.currentTime, out = this.sfxBus;
      if (kind === 'type') { if (now - (this._typeT || 0) < 0.035) return; this._typeT = now; }
      const map = { click: ['ui_select', 0.4], select: ['ui_select', 0.45], move: ['ui_hover', 0.3], hover: ['ui_hover', 0.3], open: ['ui_open', 0.45], close: ['ui_close', 0.45], back: ['ui_back', 0.45], error: ['ui_error', 0.45], type: ['ui_type', 0.18], toggle: ['ui_toggle', 0.4], confirm: ['confirm', 0.45], page: ['book', 0.45], scroll: ['ui_scroll', 0.3] }[kind];
      if (map && this.smp(map[0], out, map[1])) return;
      const t = now;
      if (kind === 'click' || kind === 'select' || kind === 'confirm') { this.osc('square', 1200, t, 0.03, out, 0.06); this.osc('square', 1800, t + 0.03, 0.03, out, 0.04); }
      else if (kind === 'move' || kind === 'hover' || kind === 'scroll') this.osc('square', 900, t, 0.02, out, 0.04);
      else if (kind === 'open') { this.osc('triangle', 400, t, 0.12, out, 0.12, 900); }
      else if (kind === 'close' || kind === 'back') { this.osc('triangle', 900, t, 0.12, out, 0.12, 400); }
      else if (kind === 'error') { this.osc('square', 140, t, 0.18, out, 0.1); }
      else if (kind === 'type') { this.osc('square', 2200 + Math.random() * 300, t, 0.012, out, 0.025); }
      else if (kind === 'toggle' || kind === 'page') { this.osc('triangle', 700, t, 0.05, out, 0.08); }
    } catch (e) { }
  },
  // duck music to `lvl` (fraction of music volume) for `sec` seconds
  duck(lvl, sec) {
    if (!this.musicBus) return;
    const c = this.ctx, g = this.musicBus.gain; g.cancelScheduledValues(c.currentTime);
    g.setTargetAtTime(this.vol.music * lvl, c.currentTime, 0.15); g.setTargetAtTime(this.vol.music, c.currentTime + sec, 0.6);
  },
  // music-box partial stack: fundamental + octave + inharmonic tine, fast decay
  mbox(f, t, out, vol = 0.2, dur = 1.6) {
    this.osc('sine', f, t, dur, out, vol);
    this.osc('sine', f * 2, t, dur * 0.5, out, vol * 0.35);
    this.osc('sine', f * 5.4, t, 0.18, out, vol * 0.12);
    this.osc('triangle', f * 3, t, 0.3, out, vol * 0.1);
  },
  // ---------------- the courier's lullaby: an original 18-beat melody in F major, ~8 s ----------------
  // music box carries melody + broken-chord accompaniment, a soft hummed formant voice doubles it an octave down.
  LULLABY: {
    beat: 0.45,
    mel: [[69, 1], [72, 0.5], [70, 0.5], [69, 1], [67, 1.5], [69, 0.5], [65, 1], [62, 1], [65, 1], [64, 1], [60, 2], [null, 1], [65, 1], [69, 0.5], [67, 0.5], [64, 1], [65, 3]],
    chords: [[53, 60, 57], [48, 55, 52], [50, 57, 53], [53, 60, 57], [48, 55, 52], [53, 60, 57]] // per 3-beat bar: F C Dm F C F
  },
  lullaby() {
    if (!this.ready) return 0;
    try {
      const c = this.ctx, Lb = this.LULLABY, B = Lb.beat, t0 = c.currentTime + 0.15;
      const box = this.spatial(null, 0.9, this.sfxBus, 0.6);
      const vout = this.spatial(null, 1, this.voiceBus, 0.45);
      Lb.chords.forEach((ch, bar) => ch.forEach((m, k) => this.mbox(NOTE(m), t0 + (bar * 3 + k) * B, box, 0.09, 1.4)));
      let t = t0; const sylls = [];
      Lb.mel.forEach(([m, d], i) => {
        if (m !== null) {
          this.mbox(NOTE(m + 12), t, box, 0.16, Math.max(1, d * B * 2));
          sylls.push({ t, dur: d * B * 0.98, v: i % 4 === 3 ? 'u' : 'm', f0: NOTE(m - 12), amp: 0.9, join: i < Lb.mel.length - 1 && Lb.mel[i + 1][0] !== null, cons: null });
        }
        t += d * B;
      });
      this.utter(sylls, { kind: 'human', base: NOTE(57), wave: 'triangle', formant: 1.08, breath: 0.25, vol: 0.32, vib: 0.01, vibRate: 4.6, droop: 0.998, detune: 4 }, vout, t0);
      const len = t - t0 + 1.2;
      this.duck(0.12, len);
      return len;
    } catch (e) { return 0; }
  },
  // ---------------- short musical stingers ----------------
  sting(kind) {
    if (!this.ready) return;
    try {
      const c = this.ctx, t = c.currentTime + 0.02, out = this.spatial(null, 0.9, this.sfxBus, 0.5);
      const chord = (ms, at, dur, vol, type = 'sawtooth', lp = 1800) => {
        const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(lp * 0.4, at); fl.frequency.linearRampToValueAtTime(lp, at + dur * 0.4); fl.connect(out);
        for (const m of ms) for (const det of [-7, 7]) { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = NOTE(m); o.detune.value = det; g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); o.connect(g); g.connect(fl); o.start(at); o.stop(at + dur + 0.05); }
      };
      if (kind === 'reveal') { // low hit, dissonant swell resolving to a cold minor chord
        this.smp('thump', out, 0.9, 0.7); this.osc('sine', 55, t, 1.6, out, 0.6, 30);
        this.noiseHit(t, 1.2, out, 0.18, 'bandpass', 300, 5000, 1.5);
        chord([45, 52, 53, 60], t, 1.4, 0.05, 'sawtooth', 1400); chord([45, 52, 57, 60, 64], t + 1.1, 2.2, 0.045, 'sawtooth', 2200);
        this.mbox(NOTE(76), t + 1.1, out, 0.12, 2); this.duck(0.3, 3);
      } else if (kind === 'quest') { // bright rising arpeggio + confirmation chime
        this.smp('confirmbig', out, 0.45);
        [0, 4, 7, 12, 16].forEach((s, i) => this.osc('triangle', NOTE(72 + s), t + i * 0.06, 0.4, out, 0.13));
        chord([60, 64, 67, 72], t + 0.3, 1.0, 0.035, 'square', 2600);
      } else if (kind === 'danger') { // brassy semitone stab, metal hit, low thump
        this.smp('metalbig', out, 0.6, 0.7); this.smp('thump', out, 0.8);
        chord([38, 39, 45, 50], t, 0.9, 0.07, 'sawtooth', 2400); chord([38, 39, 45, 50], t + 0.32, 0.9, 0.07, 'sawtooth', 2400);
        this.osc('sine', 49, t, 0.9, out, 0.7, 34);
      } else if (kind === 'shard') { // glassy memory shimmer
        this.smp('glitch', out, 0.3, 0.8); this.smp('chime', out, 0.4, 0.8, 0.12); this.smp('chime', out, 0.3, 1.2, 0.3);
        [83, 79, 76, 74, 71, 67].forEach((m, i) => this.mbox(NOTE(m), t + i * 0.09, out, 0.08, 1.6));
        chord([55, 62, 66, 71], t, 2.4, 0.03, 'triangle', 3000); this.duck(0.4, 2.5);
      } else if (kind === 'call') { // incoming chip call: two-tone chirps through static
        this.smp('static', out, 0.35); this.smp('glitch', out, 0.25, 1.4, 0.1);
        for (let i = 0; i < 2; i++) { this.osc('square', 1760, t + i * 0.22, 0.07, out, 0.07); this.osc('square', 2350, t + i * 0.22 + 0.08, 0.08, out, 0.07); }
      } else if (kind === 'multikill') {
        [0, 7, 12].forEach((s, i) => this.osc('square', NOTE(76 + s), t + i * 0.05, 0.12, out, 0.07));
      }
    } catch (e) { }
  },
  // radio-static bed under chip calls (on=true/false); safe to call repeatedly
  comm(on) {
    if (!this.ready) return;
    try {
      const c = this.ctx, t = c.currentTime;
      if (on) {
        if (this._comm) return;
        const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
        const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.9;
        const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.035, t + 0.25);
        const lfo = c.createOscillator(); lfo.frequency.value = 7.3; const lg = c.createGain(); lg.gain.value = 0.012; lfo.connect(lg); lg.connect(g.gain);
        s.connect(bp); bp.connect(g); g.connect(this.sfxBus); s.start(); lfo.start();
        const iv = setInterval(() => { if (Math.random() < 0.35) this.smp('static', this.sfxBus, 0.12, rand(0.8, 1.3)); }, 900);
        this._comm = { s, lfo, g, iv };
        this.smp('static', this.sfxBus, 0.3);
      } else if (this._comm) {
        const k = this._comm; this._comm = null; clearInterval(k.iv);
        k.g.gain.cancelScheduledValues(t); k.g.gain.setTargetAtTime(0.0001, t, 0.08);
        try { k.s.stop(t + 0.5); k.lfo.stop(t + 0.5); } catch (e) { }
        this.smp('static', this.sfxBus, 0.2, 1.2);
      }
    } catch (e) { }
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
    // mouth-open filter: profiled voices are muffled slightly between words
    let mouth = null;
    if (prof.npc_id) { mouth = c.createBiquadFilter(); mouth.type = 'lowpass'; mouth.Q.value = 0.7; mouth.frequency.setValueAtTime(1100 * fs, t0); post.connect(mouth); post = mouth; }
    const env = c.createGain(); env.gain.setValueAtTime(0.0001, t0); post.connect(env); env.connect(out);
    // ---- syllable automation ----
    for (const sy of sylls) {
      const [f1, f2, f3] = this.VOWELS[sy.v] || this.VOWELS.a;
      const k = 0.012, fj = fs * (sy.fj || 1);   // sy.fj: per-syllable formant jitter, a different "take" each time
      F[0].frequency.setTargetAtTime(f1 * fj, sy.t, k); F[1].frequency.setTargetAtTime(f2 * fj, sy.t, k); F[2].frequency.setTargetAtTime(f3 * fj, sy.t, k);
      const f0 = sy.f0, gl = prof.npc_id ? 0.035 : 0.018;   // profiled voices glide into each word's pitch (~0.1 s)
      o1.frequency.setTargetAtTime(f0, sy.t, gl); o2.frequency.setTargetAtTime(f0, sy.t, gl);
      if (mouth) { mouth.frequency.setTargetAtTime(5200 * fs, sy.t, 0.01); if (!sy.join) mouth.frequency.setTargetAtTime(1100 * fs, sy.t + sy.dur * 0.75, 0.03); }
      if (sub) sub.frequency.setTargetAtTime(f0 / 2, sy.t, 0.02);
      const dr = sy.glide || prof.droop || 0.94;   // sy.glide: sentence-ending syllable's pitch move
      o1.frequency.setTargetAtTime(f0 * dr, sy.t + sy.dur * 0.45, sy.dur * 0.4);
      o2.frequency.setTargetAtTime(f0 * dr, sy.t + sy.dur * 0.45, sy.dur * 0.4);
      env.gain.setTargetAtTime(vol * sy.amp, sy.t, 0.008);
      env.gain.setTargetAtTime(vol * sy.amp * 0.7, sy.t + sy.dur * 0.35, 0.03);
      env.gain.setTargetAtTime(sy.join ? vol * 0.25 : 0.0001, sy.t + sy.dur * 0.72, sy.dur * 0.12);
      if (sy.cons) { const hiss = 'szfhx'.includes(sy.cons); this.noiseHit(sy.t, hiss ? 0.05 : 0.016, out, (hiss ? 0.16 : 0.28) * vol, hiss ? 'highpass' : 'bandpass', hiss ? 4200 : 2200 * fs, null, hiss ? 0.7 : 2); }
    }
    env.gain.setTargetAtTime(0.0001, end - 0.05, 0.02);
    for (const o of oscs) { o.start(t0); o.stop(end + 0.1); }
    return end;
  },
  // speak text with a voice profile; returns seconds. Profiled NPC voices (31_voices.js)
  // go through Voice.plan(): emotion, punctuation, habits, sentence endings, seeded.
  speak(text, prof, pos = null, emo = null, plan = null) {
    if (!this.ready) return 0;
    this.stopVoice();
    const c = this.ctx;
    const out = c.createGain(); out.gain.value = 1;
    const sp = this.spatial(pos, 1, this.voiceBus, prof.rev ?? 0.12);
    out.connect(sp);
    this.voiceOut = out;
    const t0 = c.currentTime + 0.03;
    if (prof.npc_id && typeof Voice !== 'undefined') {
      if (!plan) plan = Voice.plan(text, prof.npc_id, emo);
      if (!plan.sylls.length) return 0;
      const end = this.utter(plan.sylls.map(sy => Object.assign({}, sy, { t: t0 + sy.t })), Object.assign({}, prof, plan.prof), out, t0);
      this.duckMusic(end);
      return end - c.currentTime;
    }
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
    this.duckMusic(end);
    return end - c.currentTime;
  },
  // duck the music under dialogue. Background speech (Ambience.murmur: crowd chatter every ~2 s in the market, tannoy
  // announcements) sets noDuck: it used to duck too, so the music in busy districts dipped to 45% every couple of seconds.
  duckMusic(end) {
    if (!this.musicBus || this.noDuck) return;
    const g = this.musicBus.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now);
    g.setTargetAtTime(this.vol.music * 0.45, now, 0.08); g.setTargetAtTime(this.vol.music, Math.max(now + 0.1, end + 0.3), 0.4);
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
  // looped embedded sample (amb_*) into the ambience bus; returns the gain node or null
  loopSample(name, vol, rate = 1, lp = 0, out = null) {
    const A = Audio2, c = A.ctx, l = A.samples[name]; if (!l || !l[0]) { this.missing = true; return null; }
    const s = c.createBufferSource(); s.buffer = l[0]; s.loop = true; s.playbackRate.value = rate;
    const g = c.createGain(); g.gain.value = vol; let n = s;
    if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; s.connect(f); n = f; }
    n.connect(g); g.connect(out || A.ambBus); s.start(c.currentTime, Math.random() * l[0].duration);
    this.nodes.push(s); return g;
  },
  // samples decode asynchronously after unlock: rebuild the current bed once they land
  samplesArrived() { if (this.missing && this.kind && Audio2.ready) this.start(this.kind, this.lastEmitters || []); },
  // a flying car / drone passing overhead: engine loop panned across the stereo field with a doppler droop
  flyby() {
    const A = Audio2, c = A.ctx, l = A.samples.amb_engine || A.samples.amb_circ; if (!l || !l[0]) return;
    const t = c.currentTime, dur = rand(3, 5.5), dir = chance(0.5) ? 1 : -1;
    const s = c.createBufferSource(); s.buffer = l[0]; s.loop = true;
    const r0 = rand(0.9, 1.3); s.playbackRate.setValueAtTime(r0 * 1.08, t); s.playbackRate.linearRampToValueAtTime(r0 * 0.88, t + dur);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(2400, t + dur * 0.5); f.frequency.linearRampToValueAtTime(600, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(rand(0.08, 0.16), t + dur * 0.5); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); let n = g;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.setValueAtTime(-0.9 * dir, t); p.pan.linearRampToValueAtTime(0.9 * dir, t + dur); g.connect(p); n = p; }
    n.connect(A.ambBus); const rs = c.createGain(); rs.gain.value = 0.25; g.connect(rs); rs.connect(A.revSend);
    s.start(t, Math.random() * l[0].duration); s.stop(t + dur + 0.1);
  },
  chirp() { // small bird: 2-4 quick sine sweeps somewhere in the garden
    const A = Audio2, c = A.ctx, L = A.listener, t = c.currentTime;
    const out = A.spatial({ x: L.x + rand(-12, 12), y: L.y + rand(-12, 12) }, 0.5, A.ambBus, 0.4);
    const n = randi(2, 4), f = rand(2600, 3800);
    for (let i = 0; i < n; i++) A.osc('sine', f * rand(0.92, 1.1), t + i * rand(0.07, 0.11), 0.06, out, 0.05, f * rand(1.2, 1.5), 0.006);
  },
  every(ms, fn) { this.timers.push(setInterval(() => { if (Game.state === 'play' || Game.state === 'dialogue') Audio2.group(fn); }, ms)); },
  start(kind, emitters = []) {
    if (!Audio2.ready) return;
    this.stop(); this.kind = kind; this.lastEmitters = emitters; this.missing = false;
    const A = Audio2, c = A.ctx;
    A.setRoom(kind);
    const L = () => A.listener;
    const near = (r) => ({ x: L().x + rand(-r, r), y: L().y + rand(-r, r) });
    const st = () => typeof Game !== 'undefined' && Game.state;
    if (kind === 'rain') {
      this.loopNoise('bandpass', 1400, 0.4, 0.16);
      this.loopNoise('highpass', 6000, 0.3, 0.05);
      this.loopNoise('lowpass', 180, 0.7, 0.35, true, 0.07);
      this.every(260, () => { if (chance(0.6)) A.play('tick', near(6), 0.2, rand(0.5, 1.4)); });
      this.every(9000, () => { if (chance(0.5)) Ambience.siren(); });
      this.every(14000, () => { if (chance(0.4)) Ambience.thunder(); });
      this.every(7000, () => { if (chance(0.45)) Ambience.flyby(); });
      this.loopSample('amb_hum', 0.05, 0.6, 400); // the Wall's distant pump hum
      this.loopSample('amb_rain', 0.32); this.loopSample('amb_city', 0.2, 1, 1200);   // synthesised beds (tools/amb_synth.py)
    } else if (kind === 'market') {
      this.loopNoise('bandpass', 1400, 0.4, 0.06);
      this.loopNoise('lowpass', 220, 0.7, 0.3, true);
      this.drone(60, 'sawtooth', 0.012, 300);
      this.every(1700, () => { if (chance(0.7)) { const p = pick(VOICES_CROWD); Ambience.murmur(pick(CROWD_LINES), Object.assign({}, p, { vol: st() === 'dialogue' ? 0.05 : 0.11 }), near(9)); } });
      this.every(8000, () => { if (chance(0.5)) Ambience.siren(); });
      this.every(5500, () => { if (chance(0.55)) Ambience.flyby(); });
      this.loopSample('amb_city', 0.24, 1, 1600); this.loopSample('amb_rain', 0.1, 1, 3000); this.loopSample('amb_vent', 0.06, 1.1, 900);
    } else if (kind === 'sewer') {
      this.loopNoise('bandpass', 380, 0.8, 0.25, false, 0.11);
      this.loopNoise('lowpass', 90, 0.8, 0.4, true);
      this.drone(41, 'sine', 0.08);
      this.every(420, () => { if (chance(0.5)) { const p = near(8); const t = c.currentTime; const o = A.spatial(p, 0.5, A.ambBus, 0.8); A.osc('sine', rand(1100, 2600), t, 0.07, o, 0.3, rand(600, 1000)); } });
      this.every(6000, () => { if (chance(0.5)) A.grunt(ENEMY_TYPES.shambler.voice, 'idle', near(14)); });
      this.loopSample('amb_drip', 0.38); this.loopSample('amb_vent', 0.07, 0.6, 400);
    } else if (kind === 'tower') {
      this.loopNoise('lowpass', 320, 0.6, 0.22, true);
      this.drone(55, 'sine', 0.07); this.drone(110.5, 'triangle', 0.015, 600);
      this.every(1300, () => { if (chance(0.4)) { const t = c.currentTime; const o = A.spatial(near(7), 0.3, A.ambBus, 0.3); A.osc('square', pick([880, 1320, 1760, 990]), t, 0.06, o, 0.08); } });
      this.every(5000, () => { if (chance(0.3)) A.play('hover', near(6), 0.5); });
      // Helix Tower: building-wide engine hum, server-room chatter and a faint forcefield shimmer
      this.loopSample('amb_hum', 0.22, 1, 900); this.loopSample('amb_computer', 0.05, 1, 5000); this.loopSample('amb_field', 0.025, 0.7, 2500); this.loopSample('amb_vent', 0.16, 1, 2200);
      this.every(9000, () => { if (chance(0.35)) Ambience.flyby(); });
    } else if (kind === 'terrace') {
      // above the Wall: fountains, faint birds, dry air, the city a muffled rumble far below
      this.loopNoise('bandpass', 2600, 0.5, 0.045, false, 0.9);
      this.loopNoise('highpass', 6500, 0.4, 0.012, false, 1.7);
      this.loopNoise('lowpass', 140, 0.7, 0.12, true, 0.05);
      this.loopSample('amb_hum', 0.035, 0.5, 300);
      this.every(1700, () => { if (chance(0.45)) Ambience.chirp(); });
      this.loopSample('amb_wind', 0.2, 1, 3500);
      this.every(12000, () => { if (chance(0.35)) Ambience.flyby(); });
    } else if (kind === 'title') {
      this.loopNoise('bandpass', 1400, 0.4, 0.06);
      this.loopNoise('lowpass', 180, 0.7, 0.2, true);
      this.every(8000, () => { if (chance(0.5)) Ambience.flyby(); });
      this.loopSample('amb_rain', 0.22); this.loopSample('amb_city', 0.12, 1, 1000);
    }
    // ---- district detail: one-shots that place you somewhere (all original, procedural or from the embedded packs) ----
    const D = Ambience;
    if (kind === 'rain') {
      this.every(3100, () => { if (chance(0.5)) D.drip(near(4), 0.5); });            // runoff off the awnings
      this.every(11000, () => { if (chance(0.4)) D.rattle(); });                     // a loose roof sheet in the wind
      this.every(16000, () => { if (chance(0.45)) D.farShots(); });                  // somebody's having a worse night
      this.every(26000, () => { if (chance(0.5)) D.train(); });                      // the overhead line, rattling the blocks
      this.every(21000, () => { if (chance(0.4)) D.pa(); });
    } else if (kind === 'market') {
      this.every(2300, () => { if (chance(0.35)) D.ding(); });                       // stall bells, coins, till chimes
      this.every(12000, () => { if (chance(0.55)) D.clubBleed(); });                 // a back-room club through the wall
      this.every(18000, () => { if (chance(0.5)) D.pa(); });
      this.every(20000, () => { if (chance(0.3)) D.farShots(); });
      this.loopNoise('highpass', 4200, 0.6, 0.012, false, 0.3);                       // fryers and steam carts
    } else if (kind === 'sewer') {
      this.every(7000, () => { if (chance(0.5)) D.clank(); });                       // pipe knocks far down the tunnel
      this.every(5200, () => { if (chance(0.4)) D.rats(); });
      this.every(19000, () => { if (chance(0.5)) D.gush(); });                       // a surge from the outflow
    } else if (kind === 'tower') {
      this.every(17000, () => { if (chance(0.55)) D.pa(true); });                    // corporate chime + announcement
      this.every(6500, () => { if (chance(0.4)) D.hiss(); });                        // pneumatic doors somewhere on the floor
      this.every(14000, () => { if (chance(0.35)) D.lift(); });
      this.every(9000, () => { if (chance(0.3)) D.clank(0.5); });
    } else if (kind === 'terrace') {
      this.every(2600, () => { if (chance(0.4)) D.chimes(); });                      // wind chimes on the balconies
      this.every(15000, () => { if (chance(0.4)) D.gust(); });
    } else if (kind === 'title') {
      this.every(13000, () => { if (chance(0.5)) D.train(); });
    }
    // positional emitters (neon buzz, sludge bubbling, machinery)
    for (const e of emitters) {
      const s = c.createBufferSource(); const g = c.createGain(); g.gain.value = 0; const fl = c.createBiquadFilter();
      if (e.type === 'buzz') { s.buffer = A.noise; s.loop = true; fl.type = 'bandpass'; fl.frequency.value = 120; fl.Q.value = 18; const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 60; const og = c.createGain(); og.gain.value = 0.05; o.connect(og); og.connect(g); o.start(); this.nodes.push(o); }
      else if (e.type === 'bubble') { s.buffer = A.brown; s.loop = true; fl.type = 'bandpass'; fl.frequency.value = 500; fl.Q.value = 3; }
      else if (e.type === 'machine') { const l = A.samples.amb_circ; s.buffer = l && l[0] ? l[0] : A.brown; s.loop = true; fl.type = 'lowpass'; fl.frequency.value = l && l[0] ? 1200 : 260; fl.Q.value = l && l[0] ? 0.7 : 4; if (!(l && l[0])) this.missing = true; }
      else if (e.type === 'terminal' || e.type === 'computer') { const l = A.samples.amb_computer; s.buffer = l && l[0] ? l[0] : A.noise; s.loop = true; fl.type = l && l[0] ? 'highpass' : 'bandpass'; fl.frequency.value = l && l[0] ? 300 : 3000; fl.Q.value = l && l[0] ? 0.7 : 6; if (!(l && l[0])) this.missing = true; }
      else if (e.type === 'field' || e.type === 'hum') { const l = A.samples[e.type === 'field' ? 'amb_field' : 'amb_hum']; s.buffer = l && l[0] ? l[0] : A.brown; s.loop = true; fl.type = 'lowpass'; fl.frequency.value = 2000; if (!(l && l[0])) this.missing = true; }
      else if (e.type === 'fountain') { s.buffer = A.noise; s.loop = true; fl.type = 'bandpass'; fl.frequency.value = 2200; fl.Q.value = 0.6; }
      else if (e.type === 'fire') { s.buffer = A.noise; s.loop = true; fl.type = 'lowpass'; fl.frequency.value = 900; fl.Q.value = 0.5; }
      else { s.buffer = A.brown; s.loop = true; fl.type = 'lowpass'; fl.frequency.value = 300; }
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
    this.mix(); this.enemySteps();
  },
  // ---- the live mix: muffle on low health / menus / dialogue, the bed pulls back in a fight and under your shots ----
  mix() {
    const A = Audio2, c = A.ctx, now = c.currentTime, dt = Math.min(0.1, now - (this.mixT || now)); this.mixT = now;
    if (!(dt > 0)) return;
    A.duckAmt = (A.duckAmt || 0) * Math.exp(-dt * 5);
    const G = typeof Game !== 'undefined' ? Game : null, p = G && G.player, st = G && G.state;
    let cut = 20000;
    if (p && st === 'play' && typeof P !== 'undefined') { const k = p.hp / Math.max(1, P.maxHp()); if (k < 0.3) cut = 700 + 5000 * Math.max(0, k / 0.3); if (p.hp <= 0) cut = 500; }
    if (st === 'pause' || st === 'inventory' || st === 'map' || st === 'journal' || st === 'character') cut = 900;
    else if (st === 'dialogue') cut = 5000;
    if (cut !== this.cut) { A.world.frequency.setTargetAtTime(cut, now, cut < (this.cut || 20000) ? 0.06 : 0.25); this.cut = cut; }
    const fight = typeof Music !== 'undefined' ? Music.intensity || 0 : 0;
    const amb = 0.5 * (1 - 0.3 * fight) * (1 - A.duckAmt) * (st === 'dialogue' ? 0.75 : 1);
    if (Math.abs(amb - (this.ambG || 0)) > 0.01) { A.ambBus.gain.setTargetAtTime(amb, now, 0.08); this.ambG = amb; }
  },
  // nearby walkers make footsteps you can hear through walls (heavier ones thud); fliers and the dead don't
  enemySteps() {
    const G = typeof Game !== 'undefined' ? Game : null; if (!G || G.state !== 'play' || !G.level || !G.enemies) return;
    const L = Audio2.listener; let n = 0;
    for (const e of G.enemies) {
      if (e.dead || !e.T || e.T.fly || e.T.still || e.dormant) { e._sx = undefined; continue; }
      const d = dist2(e.x, e.y, L.x, L.y); if (d > 16) { e._sx = undefined; continue; }
      if (e._sx === undefined) { e._sx = e.x; e._sy = e.y; e._sd = 0; continue; }
      e._sd += Math.hypot(e.x - e._sx, e.y - e._sy); e._sx = e.x; e._sy = e.y;
      const stride = 0.55 + (e.r || 0.3) * 1.6;
      if (e._sd < stride) continue; e._sd = 0;
      if (++n > 4) continue;
      const heavy = (e.r || 0) >= 0.4 || e.boss, t = G.level.T(e.x, e.y), surf = 'step_' + Audio2.surf(t && t.step);
      const pos = { x: e.x, y: e.y, z: e.z || 0 };
      Audio2.play(surf, pos, heavy ? 0.9 : 0.55, { pitch: heavy ? 0.7 : e.T.robot ? 1.15 : 1 });
      if (heavy) Audio2.play('stomp', pos, 0.18);
      else if (e.T.robot) Audio2.play('step_metal', pos, 0.25);
    }
  },
  // background speech that never cuts off the voice you're actually talking to (speak() stops the current voice)
  murmur(text, prof, pos) { const A = Audio2, keep = A.voiceOut; A.voiceOut = null; A.noDuck = true; try { A.speak(text, prof, pos); } catch (e) { } A.noDuck = false; A.voiceOut = keep; },
  // ---- one-shot detail ----
  out(pos, vol, rev = 0.5) { return Audio2.spatial(pos, vol, Audio2.ambBus, rev); },
  around(r0, r1) { const L = Audio2.listener, a = rand(0, Math.PI * 2), r = rand(r0, r1); return { x: L.x + Math.cos(a) * r, y: L.y + Math.sin(a) * r }; },
  drip(pos, vol = 0.5) { const A = Audio2, t = A.ctx.currentTime, o = this.out(pos, vol, 0.7); const f = rand(900, 2200); A.osc('sine', f, t, 0.05, o, 0.22, f * 0.55, 0.001); A.noiseHit(t + 0.02, 0.04, o, 0.06, 'bandpass', 3500, null, 3); },
  rattle() {
    const A = Audio2, t0 = A.ctx.currentTime, o = this.out(this.around(6, 14), 0.4, 0.4), n = randi(4, 9);
    for (let i = 0; i < n; i++) { const t = t0 + i * rand(0.05, 0.13); A.noiseHit(t, 0.06, o, 0.18 * (1 - i / n * 0.5), 'bandpass', rand(700, 1300), null, 5); A.osc('triangle', rand(180, 260), t, 0.08, o, 0.03); }
  },
  farShots() {
    const A = Audio2, pos = this.around(30, 45), n = randi(1, 4), o = this.out(pos, 2.4, 0.9); A.tail(o, 0.6);
    for (let i = 0; i < n; i++) if (!A.smp('crack', o, 0.7, rand(0.75, 0.95), i * rand(0.12, 0.3))) A.noiseHit(A.ctx.currentTime + i * 0.2, 0.12, o, 0.5, 'lowpass', 900, 200, 0.7);
  },
  train() {   // ~8 s: rumble swells in, the bogies clack over the joints, and fades off
    const A = Audio2, c = A.ctx, t = c.currentTime, dur = 8, dir = chance(0.5) ? 1 : -1;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.32, t + dur * 0.45); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    let n = g; if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.setValueAtTime(-0.7 * dir, t); p.pan.linearRampToValueAtTime(0.7 * dir, t + dur); g.connect(p); n = p; }
    n.connect(A.ambBus); const rs = c.createGain(); rs.gain.value = 0.4; g.connect(rs); rs.connect(A.wRevSend);
    A.noiseHit(t, dur, g, 0.9, 'lowpass', 160, 90, 1, true);
    A.noiseHit(t, dur, g, 0.18, 'bandpass', 1200, 700, 0.8);
    for (let k = 0.8; k < dur - 0.6; k += 0.62) { A.noiseHit(t + k, 0.05, g, 0.35, 'bandpass', 600, null, 2); A.noiseHit(t + k + 0.14, 0.05, g, 0.3, 'bandpass', 560, null, 2); }
    A.osc('sawtooth', 52, t, dur, g, 0.05, 46, 2);
  },
  // a tannoy: two-tone chime, then a garbled announcement bounced off the buildings
  PA_LINES: ['Curfew begins at the third bell. Report unlicensed bio-mods to your block warden.', 'Helix BioDyne thanks you for your continued compliance.',
    'Water ration tokens are valid until midnight. Do not drink from the runoff.', 'Attention. Ward patrols are active in this sector. Keep your papers ready.',
    'Shift change in five minutes. Badge in at the gate. Unbadged workers will be docked.'],
  pa(corp = false) {
    const A = Audio2, t = A.ctx.currentTime, pos = corp ? this.around(6, 10) : this.around(18, 26), o = this.out(pos, corp ? 0.5 : 0.9, 0.9);
    const lo = corp ? 659 : 523, hi = corp ? 988 : 659;
    A.osc('sine', hi, t, 0.7, o, 0.16); A.osc('sine', hi * 2, t, 0.3, o, 0.03); A.osc('sine', lo, t + 0.45, 1.1, o, 0.16); A.osc('sine', lo * 2, t + 0.45, 0.4, o, 0.03);
    if (A.speak && typeof VOICES_CROWD !== 'undefined') setTimeout(() => {
      if (Game.state !== 'dialogue') this.murmur(pick(this.PA_LINES), Object.assign({}, VOICES_CROWD[0], { vol: corp ? 0.07 : 0.06, rev: 0.7, speed: 13 }), pos);
    }, 1500);
  },
  ding() {
    const A = Audio2, t = A.ctx.currentTime, o = this.out(this.around(4, 12), 0.35, 0.3), r = Math.random();
    if (r < 0.4) { if (!A.smp('bell', o, 0.25, rand(0.9, 1.3))) A.mbox(rand(1400, 2000), t, o, 0.05, 0.6); }
    else if (r < 0.75) A.smp('coins', o, 0.3, rand(0.9, 1.1));
    else { A.osc('square', 1318, t, 0.06, o, 0.03); A.osc('square', 1760, t + 0.08, 0.1, o, 0.03); }   // till beep
  },
  clubBleed() {   // a four-on-the-floor through concrete: only the kick and a smear of bass survive the wall
    const A = Audio2, c = A.ctx, t0 = c.currentTime, pos = this.around(10, 16), o = this.out(pos, 0.7, 0.3);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220; f.connect(o);
    const beat = 60 / 124, bars = randi(4, 8);
    for (let i = 0; i < bars * 4; i++) { const t = t0 + i * beat, k = Math.min(1, i / 4, (bars * 4 - i) / 4); A.osc('sine', 110, t, 0.18, f, 0.5 * k, 42); if (i % 2) A.osc('sawtooth', i % 8 < 4 ? 55 : 49, t + beat * 0.5, beat * 0.45, f, 0.1 * k); }
  },
  clank(vol = 1) { const A = Audio2, o = this.out(this.around(14, 28), 1.1 * vol, 1); if (!A.smp('metalbig', o, 0.6, rand(0.55, 0.8))) A.synth('metal', o, 0.6); },
  rats() { const A = Audio2, t0 = A.ctx.currentTime, o = this.out(this.around(3, 8), 0.3, 0.3), n = randi(2, 5); for (let i = 0; i < n; i++) { const t = t0 + i * rand(0.08, 0.2), f = rand(3200, 4800); A.osc('sine', f, t, 0.05, o, 0.05, f * rand(1.05, 1.25), 0.004); } A.noiseHit(t0, 0.25, o, 0.04, 'highpass', 4000, null, 0.7); },
  gush() { const A = Audio2, c = A.ctx, t = c.currentTime, o = this.out(this.around(10, 18), 0.9, 0.8), g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + 1.2); g.gain.linearRampToValueAtTime(0.0001, t + 5); g.connect(o); A.noiseHit(t, 5, g, 0.35, 'bandpass', 600, 380, 0.8); A.noiseHit(t, 5, g, 0.4, 'lowpass', 200, 120, 1, true); },
  hiss() { const A = Audio2, t = A.ctx.currentTime, o = this.out(this.around(5, 12), 0.45, 0.3); A.noiseHit(t, 0.5, o, 0.18, 'highpass', 3000, 6000, 0.6); A.noiseHit(t + 0.45, 0.06, o, 0.25, 'lowpass', 500, 120, 1); },
  lift() { const A = Audio2, t = A.ctx.currentTime, o = this.out(this.around(6, 12), 0.5, 0.4); A.osc('sine', 1568, t, 0.5, o, 0.08); A.noiseHit(t + 0.6, 2.2, o, 0.2, 'lowpass', 300, 150, 2, true); A.osc('sine', 1175, t + 2.8, 0.6, o, 0.07); },
  chimes() { const A = Audio2, t0 = A.ctx.currentTime, o = this.out(this.around(5, 10), 0.35, 0.6), sc = [0, 2, 4, 7, 9, 12, 14], n = randi(2, 5); for (let i = 0; i < n; i++) A.mbox(880 * Math.pow(2, pick(sc) / 12), t0 + i * rand(0.12, 0.4), o, 0.035, 2.2); },
  gust() { const A = Audio2, c = A.ctx, t = c.currentTime, g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 1.5); g.gain.linearRampToValueAtTime(0.0001, t + 4); g.connect(A.ambBus); A.noiseHit(t, 4, g, 0.2, 'bandpass', 500, 1400, 1.5); A.noiseHit(t, 4, g, 0.04, 'bandpass', 2400, 1700, 9); },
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
// Music: lookahead step sequencer. Original darksynth / outrun / French-electro soundtrack
// (style notes in MUSIC_NOTES.md): pumping sidechain-style pads and bass, saturated drums, gated
// snares, detuned portamento leads, brass stabs, and long filter builds arranged in sections.
// ===================================================================
const NOTE = m => 440 * Math.pow(2, (m - 69) / 12);
const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], phryg: [0, 1, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11], harm: [0, 2, 3, 5, 7, 8, 11], phrygd: [0, 1, 4, 5, 7, 8, 10] };
// step-string parser: "4 - - 3 . 7#" -> number = note (scale degree for leads, semitones for bass),
// '-' = hold the previous note, '.' = rest, a trailing '#'/'b' adds/subtracts a semitone (leads only)
const MP = str => str.trim().split(/\s+/).map(tk => tk === '-' ? '-' : tk === '.' ? null : { n: parseInt(tk, 10), a: tk.endsWith('#') ? 1 : tk.endsWith('b') && tk !== 'b' ? -1 : 0 });
const MPL = arr => arr.map(b => b ? MP(b) : null);
// riff parser: 'm0 o3 .' -> palm-muted / open power chord on a semitone offset, '.' = rest
const MR = str => str.trim().split(/\s+/).map(tk => tk === '.' ? null : { n: parseInt(tk.slice(1), 10), o: tk[0] === 'o' });
// Song fields: bpm, root (midi), scale, prog (chord degree per bar), steps (default 16), swing,
// form (one letter per `block` bars: I intro / A groove / B full / D breakdown; loops back to `loop`),
// drums: kick snare clap hat (closed) ohat metal (+ kickHot/snareHot/hatHot used when combat is hot),
// bass (+bassHot) semitone steps over the chord root, bassType pulse|acid|reese|sub|pluck,
// pad: saw|choir|false, padExt (chord degrees), arp (chord-relative degrees) arpRate (notes/beat) arpInst square|glass|saw,
// bells (+bellRate), stab ('x' steps, brass chord), lead (per-bar step strings, scale degrees), leadOct, glide,
// pump (sidechain depth 0..1), layers (always-full intensity), strings/leadInst (terrace).
const SONGS = {
  // the hook: a filtered intro that opens into a 100 BPM pumping F-minor groove, portamento lead over octave pulse bass
  title: {
    bpm: 100, root: 53, scale: 'harm', prog: [0, 0, 5, 5, 3, 3, 4, 4], swing: 0, block: 4, form: 'IAABBDBB', loop: 1,
    kick: 'x...x...x...x...', snare: '....x.......x...', clap: '............x...', hat: 'x.xxx.xxx.xxx.xx', ohat: '..x...x...x...x.',
    bass: MP('0 0 12 0 0 0 12 0 0 0 12 0 0 12 0 12'), bassType: 'pulse', bassOct: -2, pump: 0.72,
    pad: 'saw', arp: [0, 2, 4, 7, 4, 2], arpRate: 4, arpInst: 'square', stab: 'x.....x.....x...',
    lead: MPL(['4 - - 3 4 - 7 - 6 - 4 - 3 - 2 -', '4 - - - - - . . 2 3 4 - 2 - 0 -', '5 - - 4 5 - 9 - 7 - 5 - 4 - 2 -', '4 - - - - - . . 7 - 6 - 5 - 4 -',
      '3 - - 2 3 - 5 - 7 - 5 - 3 - 2 -', '3 - - - - - . . 0 2 3 - 5 - 6 -', '7 - - - 6 - - - 4 - - - 6 - - -', '6 - - - - - - - 6 7 6 4 6 - - -']), leadOct: 1, glide: 0.07,
    layers: [1, 1, 1]
  },
  // Rustline: 96 BPM half-time noir in D minor, rain-soaked pumping pads, slow reese bass, glassy drips.
  // Combat flips it to four-on-the-floor with an 8th pulse bass.
  rustline: {
    bpm: 96, root: 50, scale: 'minor', prog: [0, 3, 5, 4], swing: 0.04, block: 4, form: 'IAABAD', loop: 1,
    kick: 'x.........x.....', snare: '........x.......', hat: '..x...x...x...x.', ohat: '..............x.', clap: '',
    kickHot: 'x...x...x...x.x.', snareHot: '....x.......x...', hatHot: 'xxx.xxx.xxx.xxxx',
    bass: MP('0 - - - - - - - 0 - - 7 - - 5 -'), bassType: 'reese', bassHot: MP('0 . 0 . 0 . 12 . 0 . 0 . 7 . 10 .'), bassOct: -2, pump: 0.5,
    pad: 'saw', arp: [0, 4, 2, 7], arpRate: 1, arpInst: 'glass',
    lead: MPL(['4 - - - - - 3 - 2 - - - - - . .', '0 - - - - - - - . . . . -1 - 0 -', '2 - - - 4 - - - 5 - 4 - 2 - - -', '1 - - - - - - - . . . . . . . .']), leadOct: 1, glide: 0.12
  },
  // Neon Market: 108 BPM French-electro groove in E dorian, hypnotic 16th arp against an 8-step cycle, crystal bells, claps
  market: {
    bpm: 108, root: 52, scale: 'dorian', prog: [0, 0, 6, 6, 5, 5, 3, 4], swing: 0.03, block: 4, form: 'IAABBDAB', loop: 1,
    kick: 'x...x...x...x...', clap: '....x.......x...', snare: '', hat: 'xxxxxxxxxxxxxxxx', ohat: '..x...x...x...x.',
    bass: MP('0 . 0 12 . 0 . 12 0 . 0 12 . 3 . 5'), bassType: 'pulse', bassOct: -2, pump: 0.6,
    pad: 'saw', arp: [0, 4, 2, 7, 4, 9, 2, 4], arpRate: 4, arpInst: 'square', bells: [7, 4, 9, 4, 11, 9], bellRate: 2,
    lead: MPL(['7 - 6 - 4 - - - 2 - 4 - . . . .', '7 - 9 - 7 - 6 - 4 - - - . . . .', '6 - 4 - 3 - - - 4 - 6 - 7 - - -', '4 - - - - - - - . . . . . . . .']), leadOct: 1, glide: 0.05
  },
  // The Drain: 84 BPM half-time C# phrygian, sub pulses with a b2 rub, choir pad, metal clanks, slowly breathing filter
  drain: {
    bpm: 84, root: 49, scale: 'phryg', vol: 1.5, prog: [0, 0, 1, 0], swing: 0.05, block: 4, form: 'IADA', loop: 1, breath: 1,
    kick: 'x.........x.....', snare: '........x.......', hat: '....x.......x..x', ohat: '', clap: '', metal: '..x.....x..x....',
    kickHot: 'x...x.....x.x...', hatHot: 'x.x.x.x.x.x.x.xx',
    bass: MP('0 - - - - - 1 - 0 - - - - - - -'), bassType: 'sub', bassHot: MP('0 0 . 0 1 . 0 . 0 0 . 0 12 . 1 .'), bassOct: -2, pump: 0.45,
    pad: 'choir', arp: [0, 1, 4, 1], arpRate: 1, arpInst: 'glass',
    lead: MPL([null, '7 - - - - - - - 8 - - - - - - -', null, '6 - - - - - - - 5 - - - - - - -']), leadOct: 1, glide: 0.25, leadInD: true
  },
  // Helix Tower: 126 BPM cold drive in Eb harmonic minor, 16th octave bass under a huge pump, brass stabs, screaming lead
  tower: {
    bpm: 126, root: 51, scale: 'harm', prog: [0, 0, 5, 4], swing: 0, block: 4, form: 'IABBDB', loop: 1,
    kick: 'x...x...x...x..x', snare: '....x.......x...', clap: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', ohat: '..x...x...x...x.',
    bass: MP('0 12 0 12 0 12 0 12 0 12 0 12 3 15 5 17'), bassType: 'pulse', bassOct: -2, pump: 0.8,
    pad: 'saw', arp: [0, 2, 4, 7], arpRate: 4, arpInst: 'saw', stab: 'x..x..x.....x...',
    lead: MPL(['0 - - 4 - - 6 - 7 - 6 - 4 - 2 -', '4 - - - - - - - 2 - 3 - 4 - - -', '7 - - 9 - - 11 - 12 - - - 11 9 7 -', '6 - - - - - - - 4 - - - 6 - - -']), leadOct: 1, glide: 0.05
  },
  // dnb: "Fight" (environment / radio track, was a combat draft) - original dark drum & bass / neurofunk at 174 BPM in E minor (Em / Em / Am / Bm, all minor, the
  // b2 C over Bm for menace). A fast two-step break (kick on 1 and the "and" of 3, snare on 2 and 4, ghost snares,
  // rolling 16th hats and shakers, chopped amen-style fills built from synthesised hits), a tight growling neuro
  // mid-bass (high-passed, its formant filter moving differently on every note) with a short separate sub, a low dark
  // pad and a high fast crystal pluck hook in a driving 3-3-3-3-2-2 rhythm. One 60 s (44-bar) arc (`fightDnb`, one
  // letter per bar, see Music.schedDnb).
  dnb: {
    bpm: 174, root: 40, scale: 'minor', vol: 0.95, prog: [0], swing: 0, block: 4, form: 'B', loop: 0,
    // G groove / U swell / F drop / D dip / X drum breakdown / V bigger build / H final drop / S settle back into G
    fightDnb: 'GGGGUUUUFFFFFFFFDDDDXXXXVVVVHHHHHHHHHHHHSSSS',
    kick: ['x.........x.....', 'x.........x.....', 'x.........x.....', 'x.x.......x.....'],
    kickH: ['x.........x.....', 'x.........x..x..', 'x.........x.....', 'x.x.......x...x.'],
    ghost: ['.......x.x......', '.......x......x.', '.......x.x....x.', '.......x.x......'],
    // fills over the last 4 steps (k kick, s snare, g ghost) and the 8-step section-end fills
    fills: ['s.gs', 'sgss', 's.ks', 'ssgs'], fills8: ['k.s.gsss', 'kss.gsks', 'k.sgs.ss'],
    // the lone break in the breakdown (amen-style chops)
    brk: ['k.k.s..g.gk..s.g', 'k.k.s..g.gk.gs..', 'k.k.s..g.gkk.s.g', 'k...s.kg.gk.ssss'],
    hatGain: 2.2, hatLen: 0.02, ohatLen: 0.08, pump: 0.3, kickVol: 0.45, roomAmt: 0.4,
    roots: [0, 0, 5, 7], chords: [[52, 55, 59], [52, 55, 59], [52, 57, 60], [54, 59, 62]], padGain: 1.2, padSub: 0,
    // neuro bass: semitones over the bar root (E2 / A2 / B2), '-' holds, '.' rests
    bass: MPL(['0 - - . . . 0 - . . 0 - . 0 12 .', '0 - - . . . 0 - . . 0 - - . 3 2', '0 - - . . . 0 - . . 0 - . 0 12 .', '0 - - . . . 0 - . . 0 - - . 1 -']),
    bassH: MPL(['0 - - . . 0 0 - . . 0 - . 0 12 0', '0 - - . . 0 0 - . . 0 - 0 . 3 2', '0 - - . . 0 0 - . . 0 - . 0 12 0', '0 - - . . 0 0 - . . 0 - 1 . 1 -']),
    bassRoot: 40, bassVol: 1, subVol: 0.8,
    // crystal hook: semitones over E5, '.' lets the pluck ring
    hook: MPL(['12 . . 10 . . 7 . . 3 . . 5 . 7 .', '12 . . 10 . . 7 . . 15 . . 14 . 10 .', '12 . . 8 . . 5 . . 0 . . 3 . 5 .', '14 . . 10 . . 7 . . 5 . . 7 . 8 10']),
    hookH: MPL(['19 . . 17 . . 15 . . 12 . . 14 . 15 .', '19 . . 17 . . 15 . . 12 . . 15 . 17 .', '17 . . 15 . . 12 . . 8 . . 12 . 13 .', '19 . . 14 . . 10 . . 7 . . 10 . 12 14']),
    hookRoot: 76, hookGain: 4, leadDel: 0.3, revAmt: 0.2, revHP: 350, delFb: 0.3,
    layers: [1, 1, 1]
  },
  // combat ("Rotblade Run"): plays whenever a fight breaks out outside a boss arena. A steadier, faster cut of Rotblade:
  // 215 BPM, no intro, dip, breakdown or settle - it alternates the drop (F) and the final-drop groove (H) the whole way
  // so the drive never lets up (impact + crash at each section change, tom fills every 4 bars). Original aggressive cyber-metal /
  // industrial hybrid at 200 BPM in E minor (grim: Em / Em / Cm / Bm under the riff, a phrygian F in the stabs, no
  // major chords). Relentless double-kick 16ths in the drops, a snare backbeat on 2 and 4 almost everywhere, a
  // double-tracked palm-muted synth guitar chugging 16ths with open power-chord stabs, a short punchy bass on the 8ths,
  // a low dark pad and a high, fast crystal pluck hook (E5-B6). One 48-bar (57.6 s) arc (`fightMetal`, one letter per
  // bar, see Music.schedFight): A intro groove / U swell / F drop / D dip / X drum breakdown / V bigger build /
  // H final drop / S settle back into A.
  combat: {
    bpm: 215, root: 40, scale: 'minor', vol: 0.55, prog: [0], swing: 0, block: 4, form: 'B', loop: 0,
    // I = one-bar lead-in (played once when a fight starts, not looped); O = one-bar lead-out (played when the fight
    // ends, then the area music returns). The loop is the bars between them.
    // 96 looped bars (~1:47): F drop / H final-drop groove / G sweep section (E - F - D - B, a galloping riff and
    // arpeggio sweeps on the shred guitar), all at full drive
    fightMetal: 'IFFFFFFFFHHHHHHHHHHHHFFFFFFFFGGGGGGGGHHHHHHHHHHHHGGGGGGGGFFFFHHHHHHHHHHHHGGGGGGGGHHHHHHHHHHHHHHHHO', leadIn: 1, leadOut: 1,
    rootsG: [0, 1, -2, -5], chordsG: [[52, 55, 59], [53, 56, 60], [50, 53, 57], [47, 50, 54]],   // G: Em Fm Dm Bm
    riffG: [MR('m0 . m0 m0 m0 . m0 m0 o0 . m0 m0 m0 . o3 .'), MR('m0 . m0 m0 m0 . m0 m0 o0 . m0 m0 o-1 . o2 .'),
      MR('m0 . m0 m0 m0 . m0 m0 o0 . m0 m0 m0 . o3 .'), MR('m0 . m0 m0 m0 . m0 m0 o0 . o1 . o3 . o5 .')],
    shredG: MPL(['12 15 19 15 12 15 19 15 24 19 15 19 24 19 15 12', '13 16 20 16 13 16 20 16 25 20 16 20 25 20 16 13',
      '10 13 17 13 10 13 17 13 22 17 13 17 22 17 13 10', '7 10 14 10 7 10 14 10 19 14 10 14 19 22 - -']),
    // second bass: a punchy picked bass (hard attack, fast filter snap, click) on the 8ths, galloping in H and G
    punch: 'x.x.x.x.x.x.x.x.', punchH: 'x.xxx.xxx.xxx.xx', punchVol: 1.5,
    // shredding lead guitar through the whole track: 16th lines over the chords (semitones over E4), F = pedal-tone
    // tremolo arpeggios, H = scalar runs climbing to the top of the phrase; '-' holds (with vibrato)
    shredF: MPL(['12 7 3 7 12 7 3 7 15 12 7 12 15 12 7 12', '12 11 12 15 12 11 12 17 15 14 15 19 17 15 14 12',
      '8 3 -4 3 8 3 -4 3 11 8 3 8 11 8 3 8', '7 2 -2 2 7 2 -2 2 10 7 2 7 14 10 7 14']),
    shredH: MPL(['0 2 3 5 7 8 7 5 3 5 7 8 10 12 10 8', '12 10 8 7 8 10 12 15 14 12 10 12 15 17 19 17',
      '8 7 8 11 8 7 8 11 15 11 8 11 15 20 15 11', '7 6 7 10 7 6 7 10 14 10 7 10 14 19 - -']),
    // second versions, used on every other 4-bar phrase: held notes and bends, higher climbs, descending sweeps
    shredF2: MPL(['7 8 7 5 7 8 10 8 7 5 3 5 7 - - -', '12 - 10 12 15 - 14 12 10 12 14 15 17 15 14 12',
      '8 11 15 11 8 11 15 20 - - 15 11 8 7 8 11', '7 10 14 10 6 10 14 18 19 - - - 14 - - -']),
    shredH2: MPL(['19 17 15 17 19 20 19 17 15 14 12 14 15 17 19 -', '24 - 22 20 19 - 17 15 14 12 14 15 17 19 20 22',
      '20 19 20 23 20 19 20 23 27 - 23 20 15 - 20 -', '19 18 19 22 19 18 19 22 26 - - - 22 19 18 -']),
    shredG2: MPL(['24 19 15 12 15 19 24 27 24 19 15 12 7 - 12 -', '25 20 16 13 16 20 25 28 25 20 16 13 8 - 13 -',
      '22 17 13 10 13 17 22 25 22 17 13 10 5 - 10 -', '19 14 10 7 10 14 19 22 26 - - - 19 - - -']),
    // the bass and rhythm guitar run 16ths with the lead: the punch bass doubles the lead line folded into C2-B2
    riff16: 1, bassLock: 1,
    shredIn: MP('-12 -10 -9 -7 -5 -4 -2 0 2 3 5 7 8 10 11 12'), shredOut: MP('19 17 15 14 12 10 8 7 5 3 2 0 - - - -'),
    shredRoot: 64, shredVol: 1.8, ghost: '.......x..x....x',
    roots: [0, 0, -4, -5],                                                      // riff / bass root per bar: E E C B
    chords: [[52, 55, 59], [52, 55, 59], [48, 51, 55], [47, 50, 54]],           // low pad: Em Em Cm Bm
    kickA: 'x.x...x.x.x...x.', kickD: 'x.x.x.x.x.x.x.x.', kickF: 'xxxxxxxxxxxxxxxx',
    brkKick: ['x.xx..x...xx..x.', 'x..x..x.x.x..xx.', 'x.xx..x...xx..x.', 'x..x.xx.x.xxxxxx'],
    brkSnare: ['....x.......x...', '....x..x....x...', '....x.......x..x', '....x.......x...'],
    // riff: one bar per chord, semitones over the bar root (E2 / C2 / B1); m = palm-muted 16th, o = open power chord
    riff: [MR('m0 m0 m0 m0 o0 . m0 m0 m0 m0 o3 . m0 m0 o1 .'), MR('m0 m0 m0 m0 o0 . m0 m0 m0 m0 o5 . o3 . o1 .'),
      MR('m0 m0 m0 m0 o0 . m0 m0 m0 m0 o3 . m0 m0 o2 .'), MR('m0 m0 m0 m0 o0 . m0 m0 m0 m0 o1 . o3 . o5 .')],
    riffRoot: 40, bassRoot: 40, riffVol: 2, bassVol: 0.85, bassSub: 0.7, padGain: 0.9, padSub: 0, pump: 0.25, kickVol: 0.3, hatGain: 2.6, hatLen: 0.03, ohatLen: 0.12,
    // the crystal hook: semitones over E5, '.' = rest (the pluck rings into it)
    hook: MPL(['7 . 7 8 7 . 3 . 7 . 10 . 8 . 7 .', '3 . 3 5 3 . 2 . 0 . 2 . 3 . -2 .', '8 . 8 11 8 . 3 . 8 . 11 . 15 . 11 .', '7 . 7 10 7 . 2 . 6 . 7 . 10 . 14 .']),
    hookH: MPL(['7 . 7 8 7 3 7 . 10 8 7 . 12 . 10 8', '7 . 3 5 3 2 0 . 2 3 5 . 3 . 2 -2', '8 . 8 11 8 3 8 . 11 15 20 . 15 . 11 8', '7 . 7 10 7 2 7 . 10 14 19 . 14 . 10 6']),
    hookA: MPL(['7 . 7 8 7 . . . . . . . . . . .', '. . . . . . . . 0 . 2 . 3 . -2 .', '8 . 8 11 8 . . . . . . . . . . .', '. . . . . . . . 6 . 7 . 10 . 14 .']),
    hookX: MPL(['7 . . . . . . . . . . . 3 . . .', '. . . . . . . . 0 . . . -2 . . .', '8 . . . . . . . . . . . 3 . . .', '. . . . . . . . 6 . . . 7 . . .']),
    leadRoot: 76, leadGain: 5, leadDel: 0.35, revAmt: 0.18, revHP: 350, delFb: 0.25, roomAmt: 0.45,
    layers: [1, 1, 1]
  },
  // rotblade: boss-fight music (was the combat track). Original aggressive cyber-metal /
  // industrial hybrid at 200 BPM in E minor (grim: Em / Em / Cm / Bm under the riff, a phrygian F in the stabs, no
  // major chords). Relentless double-kick 16ths in the drops, a snare backbeat on 2 and 4 almost everywhere, a
  // double-tracked palm-muted synth guitar chugging 16ths with open power-chord stabs, a short punchy bass on the 8ths,
  // a low dark pad and a high, fast crystal pluck hook (E5-B6). One 48-bar (57.6 s) arc (`fightMetal`, one letter per
  // bar, see Music.schedFight): A intro groove / U swell / F drop / D dip / X drum breakdown / V bigger build /
  // H final drop / S settle back into A.
  rotblade: {
    bpm: 200, root: 40, scale: 'minor', vol: 0.62, prog: [0], swing: 0, block: 4, form: 'B', loop: 0,
    fightMetal: 'AAAAUUUUFFFFFFFFDDDDXXXXVVVVHHHHHHHHHHHHHHHHSSSS',
    roots: [0, 0, -4, -5],                                                      // riff / bass root per bar: E E C B
    chords: [[52, 55, 59], [52, 55, 59], [48, 51, 55], [47, 50, 54]],           // low pad: Em Em Cm Bm
    kickA: 'x.x...x.x.x...x.', kickD: 'x.x.x.x.x.x.x.x.', kickF: 'xxxxxxxxxxxxxxxx',
    brkKick: ['x.xx..x...xx..x.', 'x..x..x.x.x..xx.', 'x.xx..x...xx..x.', 'x..x.xx.x.xxxxxx'],
    brkSnare: ['....x.......x...', '....x..x....x...', '....x.......x..x', '....x.......x...'],
    // riff: one bar per chord, semitones over the bar root (E2 / C2 / B1); m = palm-muted 16th, o = open power chord
    riff: [MR('m0 m0 m0 m0 o0 . m0 m0 m0 m0 o3 . m0 m0 o1 .'), MR('m0 m0 m0 m0 o0 . m0 m0 m0 m0 o5 . o3 . o1 .'),
      MR('m0 m0 m0 m0 o0 . m0 m0 m0 m0 o3 . m0 m0 o2 .'), MR('m0 m0 m0 m0 o0 . m0 m0 m0 m0 o1 . o3 . o5 .')],
    riffRoot: 40, bassRoot: 40, riffVol: 2, bassVol: 0.85, bassSub: 0.7, padGain: 0.9, padSub: 0, pump: 0.25, kickVol: 0.3, hatGain: 2.6, hatLen: 0.03, ohatLen: 0.12,
    // the crystal hook: semitones over E5, '.' = rest (the pluck rings into it)
    hook: MPL(['7 . 7 8 7 . 3 . 7 . 10 . 8 . 7 .', '3 . 3 5 3 . 2 . 0 . 2 . 3 . -2 .', '8 . 8 11 8 . 3 . 8 . 11 . 15 . 11 .', '7 . 7 10 7 . 2 . 6 . 7 . 10 . 14 .']),
    hookH: MPL(['7 . 7 8 7 3 7 . 10 8 7 . 12 . 10 8', '7 . 3 5 3 2 0 . 2 3 5 . 3 . 2 -2', '8 . 8 11 8 3 8 . 11 15 20 . 15 . 11 8', '7 . 7 10 7 2 7 . 10 14 19 . 14 . 10 6']),
    hookA: MPL(['7 . 7 8 7 . . . . . . . . . . .', '. . . . . . . . 0 . 2 . 3 . -2 .', '8 . 8 11 8 . . . . . . . . . . .', '. . . . . . . . 6 . 7 . 10 . 14 .']),
    hookX: MPL(['7 . . . . . . . . . . . 3 . . .', '. . . . . . . . 0 . . . -2 . . .', '8 . . . . . . . . . . . 3 . . .', '. . . . . . . . 6 . . . 7 . . .']),
    leadRoot: 76, leadGain: 5, leadDel: 0.35, revAmt: 0.18, revHP: 350, delFb: 0.25, roomAmt: 0.45,
    layers: [1, 1, 1]
  },
  // rave: environment / radio track (was a combat draft). Original hard dark rave at 168 BPM in
  // E minor, built for adrenaline rather than hypnosis: a short distorted kick on every beat, a full snare + clap
  // backbeat on 2 and 4 with ghost notes, galloping 16th hats and rim clicks, a tight off-beat stabbing bass (8th
  // off-beat, doubled to a "da-dum" gallop in the drops), a low dark pad on i - i - iv - v (Em Em Am Bm, the 8th bar
  // of a drop falls to a grim F5 power chord, phrygian bII, no major chords) and an urgent crystal-pluck hook up
  // high: a pedal-point figure that hammers the root between climbing top notes. One 60 s (42-bar) loop
  // (`fightRave`, one letter per bar, see Music.schedFight): A intro groove / U build / F drop / D dip / X drum
  // breakdown / V bigger build / H final drop / S settle back into A.
  rave: {
    bpm: 168, root: 40, scale: 'minor', vol: 0.95, prog: [0], swing: 0, block: 4, form: 'B', loop: 0,
    fightRave: 'AAAAUUUUFFFFFFFFDDDDXXXXVVVVVVHHHHHHHHSSSS',
    // chord per bar of the 8-bar cycle: bass root (semitones over E2) and pad voicing (midi, E3 register)
    roots: [0, 0, 5, 7, 0, 0, 5, 1],
    chords: [[52, 55, 59], [52, 55, 59], [52, 57, 60], [54, 59, 62], [52, 55, 59], [52, 55, 59], [52, 57, 60], [53, 60, 65]],
    // off-beat bass (semitones over the bar root): lite = 8th off-beats, drive = the galloping pair after each kick
    bassLite: MP('. . 0 . . . 0 . . . 0 . . . 0 .'), bassDrive: MP('. . 0 0 . . 0 0 . . 0 12 . . 0 0'), bassPeak: MP('. . 0 0 . . 0 12 . . 0 0 . . 12 0'),
    brkKick: ['x.....x...x.....', 'x..x......x..x..', 'x.....x...x...x.', 'x..x..x...x..x..'],
    brkSnare: ['....x.......x..x', '....x..x....x...', '....x.......x.x.', '....x.......xxxx'],
    rim: '...x..x....x..x.', rimH: '...x..x..x.x..xx', ghost: '.......x......x.',
    hatGain: 3.6, hatLen: 0.024, ohatLen: 0.09, pump: 0.35, kickVol: 0.88, bassVol: 0.8, padGain: 0.95, padSub: 0,
    // the hook: semitones over E5 (leadRoot), 16ths, '.' = rest; one line per bar of the 8-bar chord cycle
    hook: MPL(['12 . 0 12 . 0 11 . 0 . 7 . 8 . 7 .', '12 . 0 12 . 0 15 . 0 . 14 . 12 . 10 .', '12 . 5 12 . 5 10 . 5 . 8 . 7 . 8 .', '14 . 7 14 . 7 15 . 7 . 14 . 10 . 7 .',
      '12 . 0 12 . 0 11 . 0 . 7 . 8 . 7 .', '12 . 0 12 . 0 15 . 0 . 17 . 15 . 14 .', '12 . 5 12 . 5 15 . 5 . 17 . 15 . 12 .', '13 . 1 13 . 1 12 . 1 . 8 . 7 . 3 .']),
    // final-drop variation: the same figure, gaps filled with a running 16th answer
    hookH: MPL(['12 . 0 12 . 0 11 0 12 . 15 . 14 12 11 12', '12 . 0 12 . 0 15 0 14 . 17 . 15 14 12 10', '12 . 5 12 . 5 15 5 17 . 15 . 12 10 8 7', '14 . 7 14 . 7 15 7 17 . 15 . 14 10 7 10',
      '12 . 0 12 . 0 11 0 12 . 15 . 14 12 11 12', '12 . 0 12 . 0 15 0 17 . 19 . 17 15 14 12', '12 . 5 12 . 5 15 5 17 . 20 . 19 17 15 12', '13 . 1 13 . 1 12 1 13 . 12 . 8 7 3 1']),
    // intro / breakdown teasers: just the pedal stabs
    hookA: MPL(['12 . 0 12 . 0 11 . . . . . . . . .', '12 . 0 12 . 0 15 . . . . . . . . .', '12 . 5 12 . 5 10 . . . . . . . . .', '14 . 7 14 . 7 15 . . . . . 10 . 7 .']),
    leadRoot: 76, leadGain: 4.2, leadDel: 0.32, revAmt: 0.2, delFb: 0.3, roomAmt: 0.4,
    layers: [1, 1, 1]
  },
  // ---- area tracks (former combat drafts, now level music) ----
  // grind: area music for the Neon Market. Original grim industrial techno at 192 BPM
  // (tempo set by the user), C phrygian with a flat fifth: the pitch set is C Db Eb F Gb G Ab Bb (no major third, no
  // bright major chords). A techno kick on every beat, a distorted 16th rolling reese grinding in the low mids between
  // the kicks, a half-time snare in a big dark room, industrial metal clangs, a low dark pad cycling Cm / Cm / Db / Cdim,
  // a syncopated low riff on C - Db - G - Gb and a fast, cold detuned-square top line built from minor-second trills and
  // tritone leaps. One 60 s (48-bar) arc (`arc`, one letter per bar, see Music.schedArc):
  // A groove / U swell / F drop / D dip / X drum breakdown / V big swell / H final drop / S settle back into A.
  grind: {
    bpm: 192, root: 48, scale: 'phryg', vol: 0.95, prog: [0], swing: 0, block: 4, form: 'B', loop: 0,
    arc: 'AAAAAAAAUUUUFFFFFFFFDDDDXXXXVVVVHHHHHHHHHHHHSSSS',
    kick: 'x...x...x...x...', kickH: 'x...x...x...x.xx',
    brkKick: ['x.........x.....', 'x.....x...x.....', 'x.........x..x..', 'x.....x...x...x.'],
    brkSnare: ['........x.......', '........x.....x.', '........x.......', '........x..x.xxx'],
    brkHat: 'x.xxx.xxx.xxx.xx', brkMetal: ['......x.......x.', '...x..........x.', '......x.......x.', '...x...x........'],
    metal: '..............x.', metalH: '......x.......x.',
    hatGain: 3, hatLen: 0.026, ohatLen: 0.1, pump: 0.3, kickVol: 0.27, kickDecay: 0.17,
    // bar roots (semitones over C), one per bar of the 4-bar cycle: calm parts sit on C with a b2 rub, the drops walk
    // C - Db - G - Gb (the tritone bar is the last of each cycle)
    roots: [0, 0, 1, 0], rootsHot: [0, 1, 7, 6],
    chords: [[48, 51, 55], [48, 51, 55], [49, 53, 56], [48, 51, 54]], padGain: 1.35, padSub: 0,
    bass: MP('. 0 0 0 . 0 0 0 . 0 0 0 . 0 0 0'), bassRoot: 36, bassVol: 1,
    riff: MP('0 . . 0 . . 1 . . 0 . . 7 . 6 .'), riffRoot: 48, riffVol: 1,
    // top line: semitones over C5 (leadRoot), '.' = hold (legato), so the line is a fast but bound, sinister crawl
    lead: MPL(['0 1 0 1 0 . 6 . 7 . 6 . 3 . 1 .', '0 1 0 1 0 . 6 . 7 . 8 . 7 . 6 .', '1 3 1 3 1 . 7 . 8 . 7 . 6 . 3 .', '1 . 0 . -2 . 0 . -5 . -6 . -5 . . .',
      '0 1 0 1 0 . 6 . 7 . 6 . 3 . 1 .', '0 1 0 1 0 . 6 . 7 . 8 . 10 . 8 .', '8 10 8 10 8 . 7 . 6 . 3 . 1 . 3 .', '1 . 0 . 1 . -5 . -6 . . . -5 . . .']),
    leadH: MPL(['7 8 7 8 7 . 1 . 0 . 1 . 6 . 7 .', '8 7 8 7 6 . 0 . -6 . 0 . 1 . 3 .', '1 3 1 3 1 . 7 . 8 . 10 . 8 . 7 .', '6 7 6 7 6 . 0 . 1 . 0 . -5 . -6 .',
      '7 8 7 8 12 . 6 . 7 . 8 . 7 . 6 .', '7 6 7 6 3 . 1 . 0 . 1 . 3 . 6 .', '7 8 10 8 7 . 6 . 1 . 0 . 1 . 0 .', '0 . -2 . -5 . -6 . -5 . . . . . . .']),
    leadG: MPL(['0 1 0 1 0 . . . . . . . . . . .', '. . . . . . . . 7 . 6 . 1 . . .', '1 3 1 3 1 . . . . . . . . . . .', '. . . . . . . . -5 . -6 . . . . .']),
    leadX: MPL(['0 . . . . . . . 6 . . . . . . .', '. . . . . . . . 1 . 0 . . . . .', '1 . . . . . . . 7 . . . . . . .', '. . . . . . . . -6 . . . -5 . . .']),
    leadRoot: 72, leadGain: 3.2, leadDel: 0.3, revAmt: 0.15, delFb: 0.2, roomAmt: 0.55,
    layers: [1, 1, 1]
  },
  // industrial: area music for the Tower (was a combat draft). Original dark industrial techno, 160 BPM in C
  // phrygian with a tritone: a distorted four-on-the-floor kick with a short tail, a rolling off-beat distorted rumble
  // bass, noise hats, metallic FM clanks, a low dark pad droning Cm5 / Cm5 / Db5 / Cdim (no uplifting progression) and
  // a cold detuned-square + FM motif on top that grinds on minor seconds and tritones (C4-C5, stabs up to F#5).
  // One 40-bar (60 s) arc (`ind` field, Music.schedInd): grind / build / peak / drum breakdown / bigger peak / taper /
  // settle that hands straight back to the grind.
  industrial: {
    bpm: 160, root: 48, scale: 'phryg', vol: 0.95, prog: [0, 1, 0, 0], swing: 0, block: 4, form: 'B', loop: 0,
    // one letter per bar (see schedInd): A grind / U build / F peak / X drum breakdown / H second peak / T taper / S settle
    ind: 'AAAAAAAAUUUUFFFFFFFFXXXXHHHHHHHHTTTTSSSS',
    roots: [0, 0, 1, 0],                                    // bass root per bar (semitones over C): C C Db C
    chords: [[48, 55, 60], [48, 55, 60], [49, 56, 61], [48, 54, 63]],   // pad voicings: C5 C5 Db5 Cdim (midi)
    kick: 'x...x...x...x...', kickH: 'x...x...x...x.x.',
    brkKick: ['x.....x...x.....', 'x..x......x..x..', 'x.....x...x...x.', 'x..x..x...x.....'],
    brkSnare: ['....x.......x...', '....x.....x.x...', '....x.......x..x', '....x...........'],
    brkHat: 'x.xxx.xxx.xxx.xx', clap: '....x.......x...',
    clankA: '......x.......x.', clank: '..x...x..x....x.', clankX: '..x.x..x..x.x..x', clankF: [720, 1130, 860, 1340, 640, 980],
    hatGain: 1.6, hatLen: 0.022, ohatLen: 0.07, pump: 0.4, kickVol: 0.21, kickDecay: 0.18,
    bassRoot: 36, rumble: MP('. 0 0 0 . 0 0 0 . 0 0 0 . 0 0 0'), rumbleLite: MP('. . 0 . . . 0 . . . 0 . . . 0 .'),
    rumbleH: MP('. 0 0 0 . 0 0 0 . 0 0 0 . 0 6 0'), bassVol: 1,
    padGain: 1.8, padSub: 0,
    // the motif: semitones over C4, one line per bar following the chords; '.' extends the previous note
    motif: MPL(['7 8 7 . 6 7 . 3 . . 1 . 0 . . .', '7 8 7 . 6 7 . 10 . . 8 . 7 . 6 .', '8 10 8 . 7 8 . 3 . . 1 . 1 . . .', '6 7 6 . 3 6 . 12 . . 13 . 12 . 6 .']),
    motifH: MPL(['12 . 13 12 . 7 8 7 12 . 13 12 . 15 13 12', '12 . 13 12 . 7 8 7 6 . 7 . 3 . 1 .', '13 . 15 13 . 8 10 8 13 . 15 13 . 18 . 13', '12 . 13 12 . 6 7 6 . . 3 . 1 . 0 .']),
    motifX: MPL([null, null, '7 . . . . . . . 8 . . . . . . .', '6 . . . . . . . 1 . . . . . . .']),
    leadRoot: 60, leadGain: 2, leadDel: 0.3, revAmt: 0.22, delFb: 0.28,
    layers: [1, 1, 1]
  },
  // void: area music for the Drain (was a combat draft). "Void": original dark peak-time rave techno, written
  // to the brief "grim dark and heavy with some techno inspiration" (160 BPM, one 60 s / 40-bar loop). No chord changes:
  // everything pedals on F, and the grimness comes from the F phrygian/locrian pitch set (b2 Gb, b5 B, b6 Db against the
  // root, no major third). A short punchy kick on every beat, a rolling detuned-saw bass on the off-16ths that mutates
  // through filter sweeps (b2 and b5 passing notes), a low ominous drone whose top voice creeps C-Db-C-B, a dark choir,
  // and a fast cold FM-bell sequence (F4-F5) as the top line. Sections swell and dip (see schedVoid).
  void: {
    bpm: 160, root: 41, scale: 'phryg', vol: 0.95, prog: [0], swing: 0, block: 8, form: 'B', loop: 0,
    // one letter per bar (see schedVoid): G groove / U build / F drop / X drum breakdown / V long build / H final drop / S settle
    voidArc: 'GGGGGGGGUUFFFFFFFFXXXXVVVVHHHHHHHHHHSSSS',
    brkKick: ['x.....x...x.....', '..x...x...x...x.', 'x.....x...x.....', 'x.x...x.......x.'], brkSnare: ['....x.......x...', '....x.......x..x', '....x.......x...', '....x..x....x.x.'],
    brkHat: '..x...x...x...x.',
    hatGain: 3.2, hatLen: 0.022, ohatLen: 0.1, pump: 0.5, kickVol: 0.16, kickDecay: 0.2, kickTune: [210, 58, 43.65, 0.045], clapVol: 1.7,
    // rolling bass, semitones over F2 on the three off-16ths of each beat: pedal with b2 (1) and b5 (6) passing notes
    vbass: MPL(['. 0 0 0 . 0 0 1 . 0 0 0 . 0 1 0', '. 0 0 0 . 0 0 1 . 0 0 0 . 6 0 1', '. 0 0 0 . 0 0 1 . 0 0 0 . 0 1 0', '. 0 0 0 . 0 1 0 . 0 0 0 . 6 1 0']),
    bassVol: 0.7, bassQ: 7, bassHP: 80,
    // drone top voice per 4-bar block (semitones over F3): C, Db, C, B; choir chords per block (semitones over F3)
    drone: [7, 8, 7, 6], choir: [[3, 7, 12], [5, 8, 13], [3, 7, 12], [3, 6, 12]], droneGain: 1.4, choirGain: 2.2,
    // the cold FM-bell top line, 16ths, semitones over F4: phrygian minor-second rolls and the B-F tritone
    seq: MPL(['7 8 7 3 7 8 7 3 7 8 10 8 7 6 3 1', '3 1 0 1 3 1 0 . 3 6 7 6 3 1 0 .', '7 8 7 3 7 8 7 3 12 10 8 10 8 7 6 7', '3 1 0 1 3 6 3 1 0 . 1 . 0 . . .']),
    seqGain: 3.6, seqDel: 0.35, revAmt: 0.3, revHP: 300, delFb: 0.3,
    layers: [1, 1, 1]
  },
  // boss: 150 BPM frantic D phrygian-dominant, double kicks, acid bass, gated snare rolls, stabs on every bar
  boss: {
    bpm: 150, root: 50, scale: 'phrygd', vol: 0.85, prog: [0, 0, 1, 0, 0, 0, 6, 1], swing: 0, block: 4, form: 'ABBB', loop: 0,
    kick: 'x..xx..xx..xx.x.', snare: '....x.......x.xx', hat: 'x.xxx.xxx.xxx.xx', ohat: '..x.......x.....', clap: '....x.......x...',
    bass: MP('0 0 12 0 1 0 12 0 0 0 12 0 6 0 7 0'), bassType: 'acid', bassOct: -2, pump: 0.6,
    pad: 'saw', arp: [0, 2, 4, 7, 4, 2], arpRate: 4, arpInst: 'square', stab: 'x.x...x...x.x...',
    lead: MPL(['7 6 7 - 4 - 0 - 7 6 7 - 8 - 7 -', '9 - 8 - 7 - 6 - 4 - 6 - 7 - - -', '7 6 7 - 4 - 1 - 7 6 7 - 10 - 9 -', '8 - 7 - 8 - 9 - 7 - - - - - - -']), leadOct: 1, glide: 0.03,
    layers: [1, 1, 1]
  },
  // the Terrace above the Wall: a genteel 3/4 waltz (12 sixteenths per bar), harpsichord plucks and bowed strings
  // over i-iv-VI-V in G harmonic minor -- polite on the surface, wrong underneath: a pumping sub drone with a tritone
  // undertow and a slightly detuned music box.
  terrace: {
    bpm: 84, steps: 12, root: 55, scale: 'harm', prog: [0, 3, 5, 4, 0, 3, 1, 4], swing: 0.04, vol: 0.75, block: 8, form: 'AB', loop: 0,
    kick: 'x...........', snare: '', hat: '....x...x...', ohat: '', clap: '',
    bass: MP('0 . . . 7 . . . 7 . . .'), bassOct: -2, bassType: 'pluck', drone: true, pump: 0.3,
    arp: [0, 2, 4], arpRate: 1, arpInst: 'harp', pad: false, strings: true, bells: [4, 2, 7, 6], bellRate: 1, bellInst: 'mbox',
    lead: MPL([null, '4 - - - 3 - 2 - 4 - - -', '7 - - - 6 - - - 4 - 2 -', '5 - - - 4 - 3 - 1 - - -', null, '2 - - - - - 1 - 2 - - -', '4 - - - 3 - 2 - 1 - - -', '0 - - - - - - - . . . .']),
    leadOct: 1, leadInst: 'string'
  },
  // ending: 78 BPM bittersweet vi-IV-I-V in Eb, wide 7th pads, half-time gated snare, a slow gliding lead
  ending: {
    bpm: 78, root: 51, scale: 'major', vol: 1.2, prog: [5, 3, 0, 4], swing: 0.06, block: 4, form: 'IABBDB', loop: 1,
    kick: 'x.........x.....', snare: '........x.......', hat: '..x...x...x...x.', ohat: '', clap: '',
    bass: MP('0 - - - - - - - 0 - - - 7 - - -'), bassType: 'reese', bassOct: -2, pump: 0.35,
    pad: 'saw', padExt: [0, 2, 4, 6], arp: [0, 2, 4, 7, 9, 7, 4, 2], arpRate: 2, arpInst: 'square',
    lead: MPL(['4 - - - 2 - - - 0 - - - - - . .', '5 - - 4 - - 2 - 4 - - - - - - -', '7 - - - 6 - 4 - 6 - - - - - . .', '4 - - - 5 - 4 - 2 - - - 1 - - -']), leadOct: 1, glide: 0.15
  }
};
const Music = {
  song: null, step: 0, nextT: 0, timer: null, intensity: 0, targetIntensity: 0, layerG: [], P: [], D: [], bar: 0, cut: 1, lastLeadF: 0, panFlip: 1,
  init() {
    const A = Audio2, c = A.ctx;
    // out -> tape-style saturation (soft tanh) -> trim -> music bus
    this.out = c.createGain(); this.out.gain.value = 0.6;
    this.sat = c.createWaveShaper();
    // the curve covers inputs of -2..2 (a 0.5 pre-gain feeds it), so hot peaks saturate softly instead of hitting the
    // shaper's hard edge at +-1 (that edge was clipping the bass in loud drops)
    this.sat.curve = A.shapeCurve(2048, u => Math.tanh(1.8 * u * 2) / Math.tanh(1.8)); this.satIn = c.createGain(); this.satIn.gain.value = 0.5; this.satIn.connect(this.sat);
    this.warm = c.createBiquadFilter(); this.warm.type = 'lowpass'; this.warm.frequency.value = 9000; this.warm.Q.value = 0.5; // tape top-end roll-off
    this.trim = c.createGain(); this.trim.gain.value = 0.6;
    this.out.connect(this.satIn); this.sat.connect(this.warm); this.warm.connect(this.trim); this.trim.connect(A.musicBus);
    this.delay = c.createDelay(1.5); this.fb = c.createGain(); this.fb.gain.value = 0.38;
    this.dl = c.createBiquadFilter(); this.dl.type = 'lowpass'; this.dl.frequency.value = 2400;
    this.delay.connect(this.dl); this.dl.connect(this.fb); this.fb.connect(this.delay);
    this.delIn = c.createGain(); this.delIn.gain.value = 0.35; this.delIn.connect(this.delay);
    this.rev = c.createGain(); this.rev.gain.value = 0.35;
    // void songs swap the full-range reverb send for a high-passed one (keeps the kick and bass lows out of the reverb)
    this.revFull = c.createGain(); this.revFull.gain.value = 1; this.rev.connect(this.revFull); this.revFull.connect(A.revSend);
    this.revHi = c.createGain(); this.revHi.gain.value = 0; this.revHP = c.createBiquadFilter(); this.revHP.type = 'highpass'; this.revHP.frequency.value = 300;
    this.rev.connect(this.revHP); this.revHP.connect(this.revHi); this.revHi.connect(A.revSend);
    this.snRev = c.createGain(); this.snRev.gain.value = 0.5; this.snRev.connect(A.revSend);
    // drum crush: a hard clipper feeding each layer (drums bypass the pump)
    const dc = A.shapeCurve(1024, x => Math.max(-0.8, Math.min(0.8, x * 1.7)) / 0.8 * 0.85);
    for (let i = 0; i < 3; i++) {
      const g = c.createGain(); g.gain.value = i === 0 ? 1 : 0; g.connect(this.out); g.connect(this.rev); this.layerG.push(g);
      const p = c.createGain(); p.gain.value = 1; p.connect(g); this.P.push(p); // sidechain-style pump for synths
      const d = c.createWaveShaper(); d.curve = dc; d.connect(g); this.D.push(d);
    }
    this.dl.connect(this.P[0]); // delay returns pump with the pads
    this.timer = setInterval(() => this.tick(), 25);
  },
  // fights switch to the combat track and back: in fast, out only after `calm` seconds without a fight
  combat(on, dt) {
    if (!SONGS.combat || !this.name || ['boss', 'rotblade', 'ending', 'title'].includes(this.name)) { this.calmT = 0; return; }
    if (on) { this.calmT = 0; if (this.name !== 'combat') { this.home = this.name; this.outReq = false; this.outB = 0; this.play('combat', 0.35); } else if (!this.outB) this.outReq = false; }
    else if (this.name === 'combat' && (this.calmT = (this.calmT || 0) + dt) > 6) {
      const home = this.home || (Game.level && Game.level.def.music) || 'rustline';
      // songs with a lead-out bar finish on it (the sequencer switches back after it); others crossfade straight away
      if (this.song.leadOut) { if (!this.outReq) { this.outReq = true; this.outHome = home; } } else this.play(home, 2.5);
    }
  },
  play(name, fade = 1.5) {
    if (!Audio2.ready) { Game.pendingMusic = name; return; }
    if (this.name === name) return;
    if (name !== 'combat') this.home = null;
    if (!SONGS[name]) return; // unknown ids are ignored (keep whatever is playing)
    this.name = name; this.song = SONGS[name]; this.step = 0; this.outReq = false; this.outB = 0; this.bar = 0; this.fill = 0; this.lastLeadF = 0;
    this.nextT = Audio2.ctx.currentTime + 0.1;
    this.delay.delayTime.value = 60 / this.song.bpm * 0.75;
    const t = Audio2.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t); this.out.gain.setValueAtTime(0.0001, t); this.out.gain.linearRampToValueAtTime(0.6 * (this.song.vol || 1), t + fade);
    if (this.song.layers) this.targetIntensity = 1;
  },
  stop() { this.song = null; this.name = null; },
  setIntensity(x) {
    x = clamp(+x || 0, 0, 1);
    // a sharp rise (combat starts / escalates) queues a drum fill + riser into the next bar
    if (x - this.targetIntensity > 0.3 && this.song && Audio2.ready && Audio2.ctx.currentTime - (this.fillT || 0) > 4) { this.fill = 1; this.fillT = Audio2.ctx.currentTime; this.riser(); }
    this.targetIntensity = x;
  },
  tick() {
    if (!this.song || !Audio2.ready) return;
    const c = Audio2.ctx;
    // layer gains follow intensity: rise fast (~0.3s) into combat, fall slowly (~2s) back to exploring
    this.intensity += (this.targetIntensity - this.intensity) * (this.targetIntensity > this.intensity ? 0.09 : 0.012);
    const I = this.song.layers ? 1 : this.intensity;
    this.layerG[1].gain.setTargetAtTime(0.5 + 0.5 * clamp(I * 2.2, 0, 1), c.currentTime, 0.15);
    this.layerG[2].gain.setTargetAtTime(clamp(0.3 + I * 1.4, 0.3, 1), c.currentTime, 0.15);
    // The scheduler runs on the main thread, which stalls on heavy frames, GC and slow machines (a fixed 0.12 s lookahead
    // ran dry whenever a tick came late, so steps landed in the past or the song paused and resumed: audible cut-outs).
    // Keep at least ~1.5x the worst recent tick gap queued (decays over a few seconds), between 0.15 and 0.8 s.
    const now = c.currentTime, wall = performance.now(), gap = this.tickW ? (wall - this.tickW) / 1000 : 0.025; this.tickW = wall;
    this.gapMax = Math.max(Math.min(gap, 1), (this.gapMax || 0) * 0.993);
    const ahead = clamp(this.gapMax * 1.5 + 0.05, 0.15, 0.8);
    if (this.nextT < now - 1.5) this.nextT = now + 0.05;   // a long hang (tab hidden, level load): restart on the next step
    while (this.nextT < now + ahead) {
      // a step more than 50 ms overdue is dropped rather than played late (stacking late notes onto one instant smears
      // the groove); the step counter still moves so the song stays on its grid
      if (this.nextT >= now - 0.05) { const st = this.step, at = Math.max(this.nextT, now + 0.003); Audio2.group(() => this.sched(st, at)); }
      const sd = 60 / this.song.bpm / 4;
      const sw = (this.step % 2 === 0 ? 1 + this.song.swing : 1 - this.song.swing);
      this.nextT += sd * sw;
      this.step++;
      if (this.step % (this.song.steps || 16) === 0) this.bar++;
      if (!this.song) break;
    }
  },
  chordRoot(bar) { const S = this.song; return S.prog[bar % S.prog.length]; },
  degToMidi(deg, octave = 0) {
    const S = this.song, sc = SCALES[S.scale];
    const o = Math.floor(deg / 7), d = ((deg % 7) + 7) % 7;
    return S.root + sc[d] + 12 * (o + octave);
  },
  // section for a bar: { k: 'I'|'A'|'B'|'D', pos: 0..1 through the block, last: last bar of the block }
  section(bar) {
    const S = this.song, F = S.form || 'B', bl = S.block || 4, lp = Math.min(S.loop || 0, F.length - 1);
    if (bar < 0) return { k: F[0], pos: 0, last: false, i: 0 };
    let bi = Math.floor(bar / bl); if (bi >= F.length) bi = lp + (bi - lp) % (F.length - lp);
    const inb = bar % bl; return { k: F[bi], pos: inb / bl, last: inb === bl - 1, i: bi };
  },
  // filter cutoff scaled by the current section's "openness" (long builds)
  cf(f) { return Math.max(140, f * (0.07 + 0.93 * Math.pow(this.cut, 1.5))); },
  pumpAt(t, depth, beat) {
    const rel = t + Math.min(beat * 0.8, 0.55);
    for (const p of this.P) {
      const g = p.gain;
      if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t); else { g.cancelScheduledValues(t); g.setValueAtTime(1, t); }
      g.linearRampToValueAtTime(1 - depth, t + 0.008); g.linearRampToValueAtTime(1 - depth * 0.85, t + 0.06); g.linearRampToValueAtTime(1, rel);
    }
  },
  sched(step, t) {
    const S = this.song, N = S.steps || 16, s = step % N, bar = Math.floor(step / N);
    if (S.fightDnb) return this.schedDnb(step, t);
    if (S.fightMetal) return this.schedFight(step, t);
    if (S.fightRave) return this.schedRave(step, t);
    if (S.ind) return this.schedInd(step, t);
    if (S.voidArc) return this.schedVoid(step, t);
    if (S.arc) return this.schedArc(step, t);
    if (this.arcFx) { this.arcFx = false; this.rev.gain.setTargetAtTime(0.35, t, 0.05); this.fb.gain.setTargetAtTime(0.38, t, 0.05); this.revHi.gain.setValueAtTime(0, t); this.revFull.gain.setValueAtTime(1, t); } // undo an arc song's drier mix
    const L0 = this.layerG[0], L1 = this.layerG[1], L2 = this.layerG[2], P = this.P, D = this.D;
    const hot = S.layers || this.intensity > 0.55;
    const sec = this.section(bar); let k = sec.k;
    if (hot && (k === 'I' || k === 'D')) k = 'B';
    if (hot && k === 'A' && this.intensity > 0.8) k = 'B';
    // filter openness for this step
    const pos = sec.pos + s / N / (S.block || 4);
    let cut = k === 'I' ? 0.14 + 0.62 * pos : k === 'D' ? 0.3 + 0.55 * pos : k === 'A' ? 0.72 : 1;
    if (S.breath) cut *= 0.72 + 0.28 * Math.sin((bar * N + s) / N * Math.PI / 4);
    this.cut = Math.max(cut, this.intensity > 0.3 ? 0.55 + 0.45 * this.intensity : 0);
    const sd = 60 / S.bpm / 4, beat = sd * 4;
    // drum fills: queued by setIntensity() (second half of the bar becomes a snare/tom roll, then a crash),
    // plus a short turnaround fill every 8 bars while the fight is hot, and a snare build at the end of breakdowns
    const turn = this.intensity > 0.6 && !S.layers && bar % 8 === 7 && s >= N - 4;
    const build = sec.k === 'D' && sec.last && !hot && s >= N / 2;
    if ((this.fill === 1 && s >= N / 2) || turn || build) {
      this.fill = this.fill === 1 ? 2 : this.fill;
      const kk = Math.max(0, (s - N / 2) / (N / 2));
      this.snare(t, D[2], 0.35 + 0.5 * kk, false);
      if (s % 2 === 0 && !build) this.tom(t, 200 - 80 * kk, D[1]);
    }
    if (build && s === N / 2) this.riser(t, sd * N / 2);
    if (this.fill === 2 && s === 0) { this.fill = 0; this.crash(t, L2); this.kick(t, D[0]); }
    // crash + drop when a breakdown/intro hands over to the groove
    if (s === 0 && sec.pos === 0 && bar > 0) { const pk = this.section(bar - 1).k; if ((pk === 'D' || pk === 'I' || pk === 'X' || k === 'X') && k !== pk) this.crash(t, L2); }
    const at = (p, i) => p && p[i % p.length] === 'x';
    const cr = this.chordRoot(bar);
    const drums = k !== 'D' && !(k === 'I' && sec.pos < 0.5);
    // 'X' = drum breakdown: a broken beat (brkKick / brkSnare / brkHat, one pattern per bar), the band drops out and
    // the bass creeps back for the second half; the last bar rolls the snare up with toms and a riser into the drop
    const brk = k === 'X', bri = bar % ((S.brkKick && S.brkKick.length) || 1);
    const kickP = brk && S.brkKick ? S.brkKick[bri] : hot && S.kickHot ? S.kickHot : S.kick;
    if (brk && sec.last) {
      if (s === 0) this.riser(t, sd * N);
      if (s >= N / 2) { const kk = (s - N / 2) / (N / 2); this.snare(t, D[2], 0.4 + 0.6 * kk, false); if (s % 2 === 1) this.tom(t, 220 - 110 * kk, D[1]); }
    }
    if (drums && k !== 'I') {
      if (at(kickP, s)) { if (S.kickType === 'hard') this.hardKick(t, D[0]); else this.kick(t, D[0]); if (S.pump) this.pumpAt(t, S.pump, beat); }
      if (!(brk && sec.last && s >= N / 2) && at(brk && S.brkSnare ? S.brkSnare[bri % S.brkSnare.length] : hot && S.snareHot ? S.snareHot : S.snare, s)) this.snare(t, D[2], S.snareDry ? 1 : 0.8, !S.snareDry);
      if (S.crashEvery && s === 0 && bar % S.crashEvery === 0) this.crash(t, L2);
      if (!brk && at(S.clap, s)) this.clap(t, D[1]);
      if (at(brk ? S.brkOhat : S.ohat, s)) this.hat(t, true, L2);
      if (S.metal && at(S.metal, s)) this.metal(t, L0);
    } else if (S.pump && s % (N === 12 ? 12 : 4) === 0) this.pumpAt(t, S.pump * 0.6, beat); // ghost pump keeps breathing without a kick
    if (drums && at(brk && S.brkHat ? S.brkHat : hot && S.hatHot ? S.hatHot : S.hat, s)) this.hat(t, false, s % 4 === 2 ? L0 : L1, s % 4 === 0 ? 1 : 0.65);
    if (S.drone && s === 0) this.bass(t, NOTE(this.degToMidi(cr, -2)), sd * N * 0.95, 'sub', P[0], 0.5);
    if (S.drone && bar % 4 === 3 && s === N / 2) this.bass(t, NOTE(this.degToMidi(0, -2) + 6), sd * N / 2, 'sub', P[0], 0.5);
    // bass
    if (S.bass && k !== 'I' && !(brk && sec.pos < 0.5) && (k !== 'D' || S.bassType === 'sub')) {
      const bp = hot && S.bassHot ? S.bassHot : S.bass, b = bp[s % bp.length];
      if (b && b !== '-') {
        let len = 1; while (len < 8 && bp[(s + len) % bp.length] === '-' && s + len < N) len++;
        const m = this.degToMidi(cr, S.bassOct + 1) + b.n - 12;
        const type = hot && S.bassHot ? 'pulse' : S.bassType;
        if (type === 'pluck') this.harp(t, NOTE(m + 12), P[1], 0.09);
        else this.bass(t, NOTE(m), sd * len * (type === 'pulse' || type === 'acid' ? 0.85 : 0.98), type, P[1], S.bassVol || 1);
      }
    }
    // distorted guitar riff: a single step = palm-muted chug, a held note = open power chord; the kick doubles it
    if (S.gtr && !brk) {
      const mel = S.gtr[bar % S.gtr.length], n = mel && mel[s];
      if (n && n !== '-') {
        let len = 1; while (s + len < N && mel[s + len] === '-') len++;
        this.chug(t, NOTE((S.gtrChord ? this.degToMidi(cr, -1) : S.root) + n.n), sd * len * (len > 1 ? 0.98 : 0.8), P[1], len === 1, S.gtrVol || 1);
        if (S.kickGtr && !at(kickP, s)) this.hardKick(t, D[0], 0.8);
      }
    }
    // bowed string section: one sustained chord per bar
    if (S.strings && s === 0) this.strings(t, [0, 2, 4].map(d => NOTE(this.degToMidi(cr + d, 0))), sd * N, P[0]);
    // pad on bar start
    if (S.pad && s === 0) this.pad(t, (S.padExt || [0, 2, 4]).map(d => NOTE(this.degToMidi(cr + d, S.padOct || 0))), sd * N, P[0], S.pad);
    // brass stabs in the full sections
    if (S.stab && k === 'B' && at(S.stab, s)) this.stab(t, [0, 2, 4].map(d => NOTE(this.degToMidi(cr + d, 0))), sd * 2.2, P[2]);
    // arp
    if (S.arp && s % (4 / S.arpRate) === 0) {
      const ai = Math.floor(s / (4 / S.arpRate)) + bar * N / (4 / S.arpRate);
      const f = NOTE(this.degToMidi(cr + S.arp[ai % S.arp.length], 1));
      if (S.arpInst === 'harp') this.harp(t, f, P[1], 0.05);
      else this.arpNote(t, f, sd * (4 / S.arpRate), P[k === 'I' ? 0 : 1], S.arpInst);
    }
    // bells (crystal counter-line / music box), only once the groove is in
    if (S.bells && k !== 'I' && s % (4 / (S.bellRate || 2)) === 0) {
      const bi = Math.floor(s / (4 / (S.bellRate || 2))) + bar * 8;
      const f = NOTE(this.degToMidi(S.bells[bi % S.bells.length], 2));
      if (S.bellInst === 'mbox') { if (bi % 3 !== 2) Audio2.mbox(f * 1.004, t, P[2], 0.05, 1.2); }
      else this.arpNote(t, f, sd * 2, P[2], 'glass');
    }
    // lead (with portamento from the previous note)
    const leadOn = S.lead && (k === 'B' || (k === 'A' && hot) || (k === 'D' && (S.leadInD || S.leadInst === 'string')) || (S.leadInst === 'string'));
    if (leadOn && S.leadRate) {   // melody on its own slower clock (leadRate x the sequencer's step speed)
      const G = bar * N + s, r = S.leadRate, sdl = sd / r;
      for (let m = Math.ceil(G * r); m < (G + 1) * r; m++) {
        const ms = m % N, mel = S.lead[Math.floor(m / N) % S.lead.length], n = mel && mel[ms];
        if (!n || n === '-') continue;
        let len = 1; while (ms + len < N && mel[ms + len] === '-' && len < 12) len++;
        const tt = t + (m / r - G) * sd, f = NOTE(this.degToMidi(n.n, S.leadOct) + n.a);
        if (S.leadInst === 'crystal') this.crystal(tt, f, sdl * len, L2, S.leadGain || 1); else this.lead(tt, f, sdl * len * 0.95, L2, S.glide || 0);
      }
    } else if (leadOn) {
      const mel = S.lead[bar % S.lead.length], n = mel && mel[s];
      if (n && n !== '-') {
        let len = 1; while (s + len < N && mel[s + len] === '-' && len < 12) len++;
        const f = NOTE(this.degToMidi(n.n, S.leadOct) + n.a);
        if (S.leadInst === 'string') this.violin(t, f, sd * len * 0.98, L2);
        else if (S.leadInst === 'crystal') this.crystal(t, f, sd * len, L2, S.leadGain || 1);
        else this.lead(t, f, sd * len * 0.95, L2, S.glide || 0);
      }
    }
  },
  // 'void' songs (combat, `voidArc`: one letter per bar, 16 steps): dark hypnotic rave techno on one pedal root.
  // G groove (kick, rolling bass under a closed filter, drone, off-beat hats, the sequence filtered) / U build (snare
  // roll + noise riser, filters open, half-bar gap) / F drop (16th hats, claps, choir, open bass and sequence) / X drum
  // breakdown (broken kick/snare/toms over drone + choir, bass back halfway, sequence echoes) / V long build (4-bar
  // roll from quarters to 32nds, riser, bass filter sweeping up) / H final drop (more resonance, an octave-down bell
  // double) / S settle (filters close, thins back to the groove). The bass mutates through filter sweeps, not chords.
  schedVoid(step, t) {
    const S = this.song, N = 16, s = step % N, bar = Math.floor(step / N), A = S.voidArc, AL = A.length;
    const bi = ((bar % AL) + AL) % AL, k = A[bi];
    let r0 = bi; while (r0 > 0 && A[r0 - 1] === k) r0--;
    let r1 = bi; while (r1 < AL - 1 && A[r1 + 1] === k) r1++;
    const r = bi - r0, n = r1 - r0 + 1, p = (r + s / N) / n;
    const L1 = this.layerG[1], L2 = this.layerG[2], P = this.P, D = this.D, sd = 60 / S.bpm / 4, beat = sd * 4;
    const at = (pt, i) => pt && pt[i % pt.length] === 'x';
    const build = k === 'U' || k === 'V', drop = k === 'F' || k === 'H', brk = k === 'X';
    const gap = build && r === n - 1 && s >= N / 2;   // the half-bar before a drop: roll and riser only
    if (s === 0) { this.arcFx = true; this.rev.gain.setTargetAtTime(S.revAmt, t, 0.05); this.fb.gain.setTargetAtTime(S.delFb, t, 0.05); this.revHP.frequency.setValueAtTime(S.revHP || 300, t); this.revHi.gain.setValueAtTime(1, t); this.revFull.gain.setValueAtTime(0, t); }
    // filter openness of bass and sequence, plus a slow 4-bar sweep so the pedal keeps mutating
    const open = k === 'G' ? 0.3 + 0.1 * p : k === 'U' ? 0.4 + 0.5 * p : brk ? 0.2 + 0.3 * p : k === 'V' ? 0.25 + 0.7 * p : k === 'F' ? 0.75 : k === 'H' ? 0.92 : 0.9 - 0.6 * p;
    const sweep = 0.5 - 0.5 * Math.cos(2 * Math.PI * ((bi * N + s) / (N * 4)));
    const lvl = k === 'G' ? 0.65 : k === 'U' ? 0.65 + 0.35 * p : brk ? 0.9 : k === 'V' ? 0.75 + 0.25 * p : k === 'H' ? 1.1 : k === 'S' ? 1 - 0.35 * p : 1;
    // game-triggered fill (setIntensity): roll out the rest of the bar, crash on the next downbeat
    if (this.fill === 1 && s >= N / 2) { this.fill = 2; for (let i = s; i < N; i++) this.snare(t + (i - s) * sd, D[2], 0.3 + 0.5 * (i - N / 2) / (N / 2), false); }
    if (this.fill === 2 && s === 0) { this.fill = 0; this.crash(t, L2); }
    if (s === 0 && ((drop && r % 8 === 0) || (k === 'H' && r === 4) || (brk && r === 0))) this.crash(t, L2);
    // kick on every beat (broken in the breakdown), each one pumps the synths
    const kickOn = brk ? at(S.brkKick[r % S.brkKick.length], s) : !gap && s % 4 === 0;
    if (kickOn) { this.kick(t, D[0], k === 'G' ? 0.8 : brk ? 0.8 : k === 'S' ? 1 - 0.2 * p : 1); if (S.pump) this.pumpAt(t, S.pump * (brk ? 0.6 : 1), beat); }
    // snare / clap: backbeat claps, the broken beat with toms, or the build roll
    if (k === 'U' || k === 'V') {
      const rb = n, rr = r;   // the roll runs across the whole build: quarters -> 8ths -> 16ths -> 32nds
      const div = k === 'U' ? (rr === 0 ? 2 : 1) : rr === 0 ? 4 : rr === 1 ? 2 : 1;
      const v = 0.25 + 0.7 * (rr + s / N) / rb;
      if (s % div === 0) this.snare(t, D[2], v, false);
      if (rr === rb - 1 && s >= N / 2) { this.snare(t + sd / 2, D[2], v * 0.8, false); if (s % 2 === 1) this.tom(t, 180 - 90 * (s - N / 2) / (N / 2), D[1]); }
      if (r === 0 && s === 0) this.voidRiser(t, sd * N * n, L2);
    } else if (brk) {
      if (at(S.brkSnare[r % S.brkSnare.length], s)) this.snare(t, D[2], 0.9, false);
      if (r % 2 === 1 && s >= 12 && s % 2 === 0) this.tom(t, s === 12 ? 150 : 110, D[1]);
    } else if (s === 4 || s === 12) this.clap(t, D[1], (S.clapVol || 1) * (k === 'G' ? 0.55 : k === 'S' ? 1 - 0.4 * p : 1));
    // hats: off-beat open hats everywhere but the breakdown, 16th closed hats in the drops
    if (brk) { if (at(S.brkHat, s)) this.hat(t, true, L2, 0.6); if (s % 2 === 1 && r >= 2) this.hat(t, false, L1, 0.35); }
    else if (!gap) {
      if (s % 4 === 2) this.hat(t, true, L2, k === 'G' ? 0.65 : 0.85);
      const full = drop || (k === 'U' && r === 1) || (k === 'V' && r >= 2) || (k === 'S' && r < 2);
      if (full) this.hat(t, false, L1, s % 4 === 2 ? 0 : s % 2 === 1 ? 0.75 : 0.45);
      else if (s % 4 === 3 || s % 4 === 1) this.hat(t, false, L1, 0.4);
    }
    // rolling bass on the off-16ths (out for the gap and the first half of the breakdown)
    if (!gap && !(brk && r < 2)) {
      const bp = S.vbass[bi % S.vbass.length], b = bp[s];
      if (b && b !== '-') {
        const acc = s % 4 === 3 ? 1 : s % 4 === 1 ? 0.55 : 0.75, q = S.bassQ * (k === 'H' ? 1.5 : brk ? 0.7 : 1);
        this.voidBass(t, NOTE(S.root + b.n), sd * 0.92, Math.min(1, open * (0.75 + 0.35 * sweep)), q, acc, P[1], (S.bassVol || 1) * Math.min(1, lvl));
      }
    }
    // drone (every bar, cross-faded) and choir (from the first build on)
    const blk = Math.floor(bi / 4) % 4;
    if (s === 0) {
      const ph = (bi % 8) / 8;
      this.voidDrone(t, [S.root + 12, S.root + 12 + S.drone[blk], S.root + 24], sd * N, P[0], lvl * (S.droneGain || 1), 0.55 + 0.45 * Math.sin(Math.PI * ph) * (brk ? 1.3 : 1));
      if (k !== 'G') this.voidChoir(t, S.choir[blk].map(x => S.root + 12 + x), sd * N, P[0], (S.choirGain || 1) * (k === 'U' ? 0.4 + 0.4 * p : k === 'V' ? 0.5 + 0.5 * p : k === 'S' ? 0.8 - 0.6 * p : brk ? 1.1 : 1));
    }
    // the cold bell top line
    const mel = S.seq[bi % S.seq.length], nt = mel && mel[s];
    if (nt && nt !== '-' && !gap && !(brk && s % 4 !== 0)) {
      const br = k === 'G' ? 0.25 : k === 'U' ? 0.3 + 0.5 * p : brk ? 0.45 : k === 'V' ? 0.3 + 0.65 * p : k === 'F' ? 0.75 : k === 'H' ? 1 : 0.85 - 0.55 * p;
      const vg = (S.seqGain || 1) * (k === 'G' ? 0.7 : brk ? 0.9 : 1) * (s % 4 === 0 ? 1 : 0.8);
      const f = NOTE(S.root + 24 + nt.n);
      this.voidBell(t, f, L2, vg, br, brk ? 0.5 : 0.2);
      if (k === 'H') this.voidBell(t, f / 2, L2, vg * 0.45, 0.6, 0.18);
    }
  },
  // `fightMetal` songs (combat "Rotblade", one letter per bar, 16 steps). A intro groove (d-beat kick, snare on 2 and
  // 4, 16th hats, palm-muted riff half open, bass, pad, hook fragments) / U swell (riff and hook open, kick goes 8ths
  // then 16ths, snare roll + riser, never a gap) / F drop (double-kick 16ths, ride 8ths, crash every 4 bars, full riff
  // and hook) / D dip (8th kick, all palm-muted, darker hook) / X drum breakdown (broken tom-heavy beat, ringing
  // power-chord stabs, pad up, hook echoes) / V bigger build (roll from quarters to 16ths over 4 bars, toms, riser) /
  // H final drop (busier hook doubled an octave down, crash + impact every 2 bars, china off-beats, claps) /
  // S settle (double kick out, filters close, runs back into A)
  schedFight(step, t) {
    const S = this.song, N = 16, s = step % N, A = S.fightMetal, AL = A.length, LI = S.leadIn || 0, LO = S.leadOut || 0;
    // lead-out: once requested (fight over), the next bar plays the O bar, then the area music comes back
    if (this.outB === 2) return;   // lead-out finished: silence until the area music takes over
    if (s === 0 && this.outReq && LO && !this.outB) { this.outB = 1; this.outBar = Math.floor(step / N); }
    const bar = Math.floor(step / N), BL = AL - LI - LO;
    const bi = this.outB === 1 ? AL - 1 : bar < LI ? bar : LI + (((bar - LI) % BL) + BL) % BL, k = A[bi];
    if (this.outB === 1 && s === N - 1) { const home = this.outHome, dl = Math.max(0, (t + 60 / S.bpm / 4 - Audio2.ctx.currentTime) * 1000); this.outReq = false; this.outB = 2; setTimeout(() => { this.outB = 0; if (this.name === 'combat') this.play(home, 1.2); }, dl); }
    let r0 = bi; while (r0 > 0 && A[r0 - 1] === k) r0--;
    let r1 = bi; while (r1 < AL - 1 && A[r1 + 1] === k) r1++;
    const r = bi - r0, n = r1 - r0 + 1, p = (r + s / N) / n;
    const L1 = this.layerG[1], L2 = this.layerG[2], P = this.P, D = this.D, sd = 60 / S.bpm / 4, beat = sd * 4;
    const at = (pt, i) => pt && pt[i % pt.length] === 'x';
    const lin = k === 'I', lout = k === 'O', gs = k === 'G', drop = k === 'F' || k === 'H' || gs, brk = k === 'X', dip = k === 'D', cyc = lin || lout ? 0 : (bi - LI) % 4, root = (gs ? S.rootsG : S.roots)[cyc];
    const open = k === 'A' ? 0.35 : k === 'U' ? 0.4 + 0.6 * p : k === 'V' ? 0.35 + 0.65 * p : brk ? 0.55 : dip ? 0.5 - 0.1 * p : k === 'S' ? 0.85 - 0.5 * p : 1;
    const lvl = k === 'A' ? 0.78 : k === 'U' ? 0.8 + 0.2 * p : k === 'V' ? 0.78 + 0.22 * p : brk ? 0.85 : dip ? 0.75 : k === 'S' ? 0.95 - 0.17 * p : 1;
    if (s === 0) { this.arcFx = true; this.rev.gain.setTargetAtTime(S.revAmt, t, 0.05); this.fb.gain.setTargetAtTime(S.delFb, t, 0.05); this.revHP.frequency.setValueAtTime(S.revHP || 300, t); this.revHi.gain.setValueAtTime(1, t); this.revFull.gain.setValueAtTime(0, t); }
    // game-triggered fill (setIntensity): roll out the rest of the bar, crash on the next downbeat
    if (this.fill === 1 && s >= N / 2) { this.fill = 2; for (let i = s; i < N; i++) this.fmSnare(t + (i - s) * sd, D[2], 0.4 + 0.5 * (i - N / 2) / (N / 2), 0.2); }
    if (this.fill === 2 && s === 0) { this.fill = 0; this.fmCrash(t, L2, 0.8); }
    if (lin || lout) return this.fightLead(lin, s, t, S, sd, L1, L2, D, P);
    // crashes mark the sections; the drops land with a low impact under them
    if (s === 0 && (((k === 'F' || gs) && r % 4 === 0) || (k === 'H' && r % 2 === 0) || ((brk || dip || k === 'A' || k === 'V') && r === 0) || (k === 'U' && r === 2)))
      this.fmCrash(t, L2, drop ? 1 : 0.7, drop && r % 4 === 0 ? (k === 'H' ? 1.2 : 1) : brk ? 0.6 : 0);
    // kick: d-beat groove, 8ths in the dip, double-kick 16ths in the drops (and ramping into them)
    const kp = drop ? S.kickF : brk ? S.brkKick[r % 4] : dip ? S.kickD : k === 'U' ? [S.kickA, S.kickA, S.kickD, S.kickF][r] : k === 'V' ? [S.kickD, S.kickD, S.kickF, S.kickF][r] : k === 'S' ? (r < 1 ? S.kickF : r < 2 ? S.kickD : S.kickA) : S.kickA;
    if (at(kp, s)) this.fmKick(t, D[0], (s % 4 === 0 ? 1 : s % 2 === 0 ? 0.78 : 0.62) * (k === 'A' || dip ? 0.85 : 1), kp === S.kickF);
    if (s % 4 === 0 && S.pump && !brk) this.pumpAt(t, S.pump, beat);
    // snare: backbeat on 2 and 4; rolls at the end of the swells; a broken beat with toms in the breakdown
    const roll = (k === 'U' && r === 3) || k === 'V';
    if (roll) {
      const div = k === 'U' ? (s < 8 ? 2 : 1) : [4, 2, 1, 1][r], v = k === 'U' ? 0.4 + 0.4 * s / N : 0.3 + 0.5 * p;
      if (s % div === 0 || s === 4 || s === 12) this.fmSnare(t, D[2], s === 4 || s === 12 ? Math.max(v, 0.85) : v, 0.25);
      if (k === 'V' && r === 3 && s >= 8) { this.fmSnare(t + sd / 2, D[2], v * 0.5, 0.1); if (s % 2 === 0) this.fmTom(t, 210 - 100 * (s - 8) / 8, D[1], 0.75); }
    } else if (brk) {
      if (at(S.brkSnare[r % 4], s)) this.fmSnare(t, D[2], s === 4 || s === 12 ? 0.85 : 0.5, 0.55);
      const tm = r % 2 === 1 ? '..........x.x.xx' : '......x.......x.';
      if (at(tm, s)) this.fmTom(t, [190, 160, 130, 105][(s >> 1) % 4], D[1], 0.7);
    } else if (s === 4 || s === 12) { this.fmSnare(t, D[2], k === 'A' ? 0.78 : dip ? 0.8 : 1, drop ? 0.35 : 0.3); if (drop) this.clap(t, D[1], k === 'H' ? 0.7 : 0.5); }
    else if (drop && at(S.ghost, s)) this.fmSnare(t, D[2], 0.28, 0.05);   // ghost notes between the backbeats
    // turnaround fills: toms into the dip, snare/tom pickups at the end of the final-drop phrases
    // short tom pickups at the end of every other bar in the drops (the bigger fills below take the 4th bar)
    if (drop && r % 2 === 1 && r % 4 !== 3 && s >= 14) this.fmTom(t, s === 14 ? 170 : 130, D[1], 0.7);
    if (S.leadIn && drop && r % 4 === 3 && s >= 8 && s < 13 && s % 2 === 0) this.fmTom(t, [230, 0, 205, 0, 185][s - 8], D[1], 0.8);
    if ((k === 'F' && r === n - 1) || ((k === 'H' || gs) && r % 4 === 3)) { if (s >= 13) { this.fmTom(t, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 180, 140, 110][s], D[1], 0.9); this.fmSnare(t + sd / 2, D[2], 0.5, 0.15); } }
    // risers: two bars into the first drop, four bars into the final one
    if (s === 0 && ((k === 'U' && r === 2) || (k === 'V' && r === 0))) this.fmRiser(t, sd * N * (k === 'U' ? 2 : 4), L2);
    // cymbals: 16th hats in the grooves, ride 8ths (bell on the beat) in the drops, china on the off-beats of the final drop
    if (drop) {
      if (s % 2 === 0) this.ride(t, L2, s % 4 === 0 ? 1 : 0.7);
      else this.hat(t, false, L1, 0.35);
      if ((k === 'H' || S.leadIn) && (s === 6 || s === 14)) this.china(t, L2, k === 'H' ? 0.6 : 0.45);
      if (S.leadIn && s % 2 === 0) this.hat(t, false, L1, 0.22);
    } else if (brk) { if (s % 4 === 2) this.hat(t, true, L2, 0.75); else if (s % 2 === 0) this.hat(t, false, L1, 0.45); }
    else this.hat(t, false, L1, (s % 4 === 2 ? 0.95 : s % 2 === 0 ? 0.65 : 0.4) * (k === 'A' ? 0.75 : 1));
    // the riff: palm-muted 16ths and open power chords, double-tracked; the breakdown keeps only ringing stabs
    const rp = (gs ? S.riffG : S.riff)[cyc], q = rp[s] || (S.riff16 && drop ? { n: 0, o: false } : null);
    const gl = drop ? (k === 'H' ? 1.2 : 1) : k === 'U' ? 0.7 + 0.3 * p : k === 'V' ? 0.55 + 0.4 * p : dip ? 0.62 : k === 'S' ? 0.85 - 0.3 * p : k === 'A' ? 0.55 : 0.75;
    if (q && !(brk && !q.o && s !== 0)) {
      const op = q.o || brk; let len = 1; if (op && !(S.riff16 && drop)) while (s + len < N && !rp[s + len] && len < (brk ? 6 : 4)) len++;
      this.fmGtr(t, NOTE(S.riffRoot + root + q.n), sd * len * (op ? 0.95 : 0.85), L1, op && !dip, (S.riffVol || 1) * gl * (op ? 1 : s % 4 === 0 ? 1 : 0.85), open);
    }
    // bass: short punchy plucks on the 8ths and the stabs (thins out at the start of the breakdown)
    if (q && (s % 2 === 0 || q.o || drop) && !(brk && r < 1 && s !== 0)) this.fmBass(t, NOTE(S.bassRoot + root + q.n), q.o ? sd * 1.7 : sd * (drop ? 0.9 : 1.1), L1, (S.bassVol || 1) * lvl * (s % 4 === 0 ? 1 : s % 2 === 0 ? 0.85 : 0.7), open, (S.bassSub || 0) * (dip || k === 'A' ? 0.6 : 1));
    // low dark pad, one chord per bar
    if (s === 0) this.darkPad(t, (gs ? S.chordsG : S.chords)[cyc].map(NOTE), sd * N, P[0], lvl * (brk ? 1.35 : dip ? 1.15 : 1), 0.8 + 0.6 * open);
    // second, punchier bass locked to the kick accents
    if (S.punch && drop) {
      let bn = S.bassRoot + root;
      if (S.bassLock) { bn = S.shredRoot + this.shredAt(this.shredLine(S, k, r, cyc), s); while (bn >= 48) bn -= 12; while (bn < 36) bn += 12; }
      if (S.bassLock || at(k === 'F' ? S.punch : S.punchH, s)) this.punchBass(t, NOTE(bn), sd * 0.85, L1, (S.punchVol || 1) * (s % 4 === 0 ? 1 : s % 2 === 0 ? 0.82 : 0.7));
    }
    // the crystal hook
    let mel = null, br = 1, lg = 1, dbl = 0;
    if (k === 'A') { mel = S.hookA[r % 4]; br = 0.45; lg = 0.75; }
    else if (k === 'U') { mel = r < 2 ? S.hookA[r % 4] : S.hook[r % 4]; br = 0.5 + 0.5 * p; lg = 0.8 + 0.2 * p; }
    else if (k === 'F') mel = S.hook[r % 4];
    else if (dip) { mel = S.hook[r % 4]; br = 0.6; lg = 0.85; }
    else if (brk) { mel = S.hookX[r % 4]; br = 0.75; lg = 0.95; }
    else if (k === 'V') { mel = S.hook[r % 4]; br = 0.5 + 0.5 * p; lg = 0.85 + 0.15 * p; }
    else if (k === 'H') { mel = S.hookH[r % 4]; dbl = 0.6; lg = 1.2; }
    else if (gs) mel = null;
    else if (k === 'S') { mel = r < 2 ? S.hook[r % 4] : S.hookA[r % 4]; br = 0.9 - 0.45 * p; lg = 0.95 - 0.2 * p; }
    const nt = mel && mel[s];
    if (nt && nt !== '-') {
      let len = 1; while (s + len < N && !mel[s + len] && len < 4) len++;
      const f = NOTE(S.leadRoot + nt.n), g = (S.leadGain || 1) * lg;
      this.crystal(t, f, sd * len, L2, g * (S.shredF ? 0.32 : 1), br * (S.shredF ? 0.6 : 1));
      if (dbl) this.crystal(t, f / 2, sd * len, L2, g * dbl * (S.shredF ? 0.32 : 1), br * 0.7);
    }
    // shredding lead guitar: every 16th, all the way through
    if (S.shredF) { const sp = this.shredLine(S, k, r, cyc); this.shredNote(sp, s, t, S, sd, L2, k === 'H' || gs ? 1.1 : 1); }
  },
  // which shred line plays this bar: the section's line, alternating with its second version every 4-bar phrase
  shredLine(S, k, r, cyc) {
    const alt = Math.floor(r / 4) % 2 === 1, sec = k === 'H' ? 'H' : k === 'G' ? 'G' : 'F';
    return ((alt && S['shred' + sec + '2']) || S['shred' + sec])[cyc];
  },
  // the lead note sounding at step s of a line (held '-' steps and rests return the last note played)
  shredAt(sp, s) { for (let i = s; i >= 0; i--) if (sp[i] && sp[i] !== '-') return sp[i].n; return 0; },
  // one 16th of a shred line: '-' extends the previous note (the held note gets vibrato)
  shredNote(sp, s, t, S, sd, out, vol = 1) {
    const q = sp[s]; if (!q || q === '-') return;
    let len = 1; while (s + len < 16 && sp[s + len] === '-') len++;
    this.shred(t, NOTE(S.shredRoot + q.n), sd * len * 0.96, out, (S.shredVol || 1) * vol * (s % 4 === 0 ? 1 : 0.85), len > 1);
  },
  // lead-in (a rising shred run over a tom and snare build into the first drop) and lead-out (a final hit, a falling
  // shred run and a ringing power chord that dies out before the area music returns)
  fightLead(lin, s, t, S, sd, L1, L2, D, P) {
    if (lin) {
      if (s === 0) { this.fmRiser(t, sd * 16, L2); this.darkPad(t, S.chords[0].map(NOTE), sd * 16, P[0], 0.9, 1); }
      if (s % 4 === 0) this.fmKick(t, D[0], 1);
      if (s < 8 ? s % 2 === 0 : true) this.fmSnare(t, D[2], 0.35 + 0.6 * s / 15, 0.2);
      if (s >= 8 && s % 2 === 0) this.fmTom(t, 240 - 15 * (s - 8), D[1], 0.85);
      if (s % 2 === 0) this.fmGtr(t, NOTE(S.riffRoot), sd * 0.85, L1, false, (S.riffVol || 1) * (0.6 + 0.4 * s / 15), 0.4 + 0.6 * s / 15);
      this.shredNote(S.shredIn, s, t, S, sd, L2, 0.8 + 0.3 * s / 15);
    } else {
      if (s === 0) { this.fmCrash(t, L2, 1.1, 1.2); this.fmKick(t, D[0], 1); this.fmSnare(t, D[2], 1, 0.6); this.clap(t, D[1], 0.8);
        this.fmGtr(t, NOTE(S.riffRoot), sd * 15, L1, true, (S.riffVol || 1) * 0.9, 0.8); this.fmBass(t, NOTE(S.bassRoot), sd * 6, L1, S.bassVol || 1, 0.8, S.bassSub || 0);
        this.darkPad(t, S.chords[0].map(NOTE), sd * 16, P[0], 1, 0.8); }
      if (s === 8) this.fmTom(t, 120, D[1], 0.6);
      this.shredNote(S.shredOut, s, t, S, sd, L2, 1 - 0.4 * s / 15);
    }
  },
  // punchy picked bass: saw + square with a filter that snaps shut in ~40 ms, a short sine body an octave up for the
  // 100-200 Hz punch and a pick click; high-passed at 55 Hz so it hits rather than booms
  punchBass(t, f, dur, out, vol = 1) {
    const A = Audio2, c = A.ctx, lp = c.createBiquadFilter(), hp = c.createBiquadFilter(), g = c.createGain(), end = t + dur;
    lp.type = 'lowpass'; lp.Q.value = 4; lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(260, t + 0.04);
    hp.type = 'highpass'; hp.frequency.value = 55; hp.Q.value = 0.7;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.34 * vol, t + 0.002); g.gain.exponentialRampToValueAtTime(0.12 * vol, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, end);
    lp.connect(hp); hp.connect(g); g.connect(out);
    for (const [ty, det, v] of [['sawtooth', -8, 0.55], ['square', 8, 0.45]]) { const o = c.createOscillator(), og = c.createGain(); o.type = ty; o.frequency.value = f; o.detune.value = det; og.gain.value = v; o.connect(og); og.connect(lp); o.start(t); o.stop(end + 0.02); }
    A.osc('sine', f * 2, t, 0.06, out, 0.22 * vol, f * 1.6);
    A.osc('triangle', f * 8, t, 0.012, out, 0.12 * vol, f * 5);
  },
  // shred lead guitar: single-coil-ish saw + square into a hot fuzz, cab-filtered, with a slide up into each note
  // (scoop), a short pick click, and vibrato on held notes; panned a little right of centre with some room
  shred(t, f, dur, out, vol = 1, vib = false) {
    const A = Audio2, c = A.ctx, end = t + dur + 0.04;
    if (!this.shredCurve) { const cv = Audio2.shapeCurve(2048, x => Math.tanh(7 * x) / Math.tanh(7)); this.shredCurve = cv; }
    const pre = c.createBiquadFilter(), drive = c.createGain(), ws = c.createWaveShaper(), hp = c.createBiquadFilter(), mid = c.createBiquadFilter(), lp = c.createBiquadFilter(), g = c.createGain();
    pre.type = 'highpass'; pre.frequency.value = 260; drive.gain.value = 2.6; ws.curve = this.shredCurve; ws.oversample = '4x';
    hp.type = 'highpass'; hp.frequency.value = 200; mid.type = 'peaking'; mid.frequency.value = 1100; mid.Q.value = 0.8; mid.gain.value = 4;
    lp.type = 'lowpass'; lp.frequency.value = 3400; lp.Q.value = 0.6;   // rounder, less fizzy top (was 5.2 kHz with a 1.7 kHz +7 dB honk)
    const v = 0.09 * vol; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.setValueAtTime(v * 0.85, Math.max(t + 0.005, end - 0.03)); g.gain.linearRampToValueAtTime(0.0001, end);
    pre.connect(drive); drive.connect(ws); ws.connect(hp); hp.connect(mid); mid.connect(lp); lp.connect(g);
    if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = 0.18; g.connect(pn); pn.connect(out); } else g.connect(out);
    const rs = c.createGain(); rs.gain.value = 0.22; g.connect(rs); rs.connect(this.room());
    let lfo = null, lg = null; if (vib && dur > 0.15) { lfo = c.createOscillator(); lg = c.createGain(); lfo.frequency.value = 6.5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.025, t + Math.min(dur, 0.25)); lfo.connect(lg); lfo.start(t); lfo.stop(end); }
    for (const [ty, det, ov] of [['sawtooth', -4, 0.6], ['square', 5, 0.4]]) {
      const o = c.createOscillator(), og = c.createGain(); o.type = ty; o.detune.value = det; og.gain.value = ov;
      o.frequency.setValueAtTime(f * 0.97, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.018);
      if (lg) lg.connect(o.frequency);
      o.connect(og); og.connect(pre); o.start(t); o.stop(end + 0.02);
    }
    A.noiseHit(t, 0.008, g, 0.12 * vol, 'bandpass', 2500);
  },
  // ---- "Rotblade" (combat) voices ----
  // metal kick: fast pitch dive, short tight body (tighter still for double-kick 16ths) and a beater click on top
  fmKick(t, out, vol = 1, tight = false) {
    const A = Audio2, c = A.ctx, o = c.createOscillator(), g = c.createGain(), kd = tight ? 0.065 : 0.12, kv = vol * ((this.song && this.song.kickVol) || 1), bv = tight ? 0.75 : 1;
    o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(74, t + 0.022); o.frequency.exponentialRampToValueAtTime(52, t + kd);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.75 * kv * bv, t + 0.002); g.gain.setValueAtTime(0.7 * kv * bv, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + kd);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + kd + 0.02);
    A.osc('triangle', 2400, t, 0.014, out, 0.3 * kv, 800); A.noiseHit(t, 0.012, out, 0.32 * kv, 'highpass', 3200);
  },
  // punchy snare: tuned body + bright noise crack, a little of the room (room = send amount)
  fmSnare(t, out, vol = 1, room = 0.3) {
    const A = Audio2, c = A.ctx, sn = c.createGain(); sn.gain.value = 1; sn.connect(out);
    if (room > 0) { const rs = c.createGain(); rs.gain.value = room; sn.connect(rs); rs.connect(this.room()); }
    A.osc('triangle', 245, t, 0.1, sn, 0.6 * vol, 175); A.osc('sine', 340, t, 0.05, sn, 0.2 * vol, 300);
    A.noiseHit(t, 0.17, sn, 0.85 * vol, 'bandpass', 2100, 1400, 0.8);
    A.noiseHit(t, 0.07, sn, 0.45 * vol, 'highpass', 5000);
  },
  fmTom(t, f, out, vol = 1) { Audio2.osc('triangle', f, t, 0.24, out, 0.42 * vol, f * 0.62); Audio2.noiseHit(t, 0.04, out, 0.12 * vol, 'lowpass', 1600); },
  // ride: inharmonic square partials high up plus a short noise wash
  ride(t, out, acc = 1) {
    const A = Audio2, c = A.ctx, hp = c.createBiquadFilter(), g = c.createGain(); hp.type = 'highpass'; hp.frequency.value = 3000; g.gain.value = acc; hp.connect(g); g.connect(out);
    [1, 1.47, 2.09].forEach((m, i) => A.osc('square', 1560 * m, t, 0.2 - i * 0.04, hp, 0.024 - i * 0.006));
    A.noiseHit(t, 0.14, g, 0.12, 'bandpass', 7500, 5500, 1.2);
  },
  china(t, out, vol = 1) { Audio2.noiseHit(t, 0.45, out, 0.15 * vol, 'bandpass', 4200, 2600, 1.1); Audio2.noiseHit(t, 0.25, out, 0.1 * vol, 'highpass', 7000); },
  // big crash (into the room); imp > 0 adds a low impact boom + noise slam under it
  fmCrash(t, out, vol = 1, imp = 0) {
    const A = Audio2, c = A.ctx, g = c.createGain(); g.gain.value = vol; g.connect(out); const rs = c.createGain(); rs.gain.value = 0.35; g.connect(rs); rs.connect(this.room());
    A.noiseHit(t, 2.2, g, 0.24, 'highpass', 6500, 3200, 0.5); A.noiseHit(t, 0.6, g, 0.16, 'bandpass', 3300, 2000, 0.7);
    if (imp) { A.osc('sine', 110, t, 0.5, this.D[0], 0.32 * imp, 40); A.noiseHit(t, 0.35, out, 0.2 * imp, 'lowpass', 1800, 300, 0.7); }
  },
  // pre-drop riser: band-passed noise sweep and two detuned saws climbing from E2 to E5, into the room
  fmRiser(t, d, out) {
    const A = Audio2, c = A.ctx, sn = c.createGain(); sn.gain.value = 1; sn.connect(out); const rs = c.createGain(); rs.gain.value = 0.4; sn.connect(rs); rs.connect(this.room());
    A.noiseHit(t, d, sn, 0.1, 'bandpass', 300, 6000, 1.4);
    A.osc('sawtooth', 82.4, t, d, sn, 0.025, 659, d * 0.85); A.osc('sawtooth', 83.2, t, d, sn, 0.022, 665, d * 0.85);
  },
  // synth metal guitar, double-tracked (two takes panned hard-ish left / right, slightly different detune and a few ms
  // apart): root + fifth + octave saws driven into a clipper, then a cab band (high-pass 100 Hz, mid scoop, presence,
  // low-pass that `open` moves). openCh = ringing power chord, otherwise a tight palm mute.
  fmGtr(t, f, dur, out, openCh, gv = 1, open = 1) {
    const A = Audio2, c = A.ctx, end = t + dur;
    if (!this.gtrCurve) { const cv = Audio2.shapeCurve(2048, x => Math.tanh(9 * x) * 0.9 + 0.1 * Math.tanh(30 * x)); this.gtrCurve = cv; }
    for (const side of [-1, 1]) {
      const t0 = t + (side > 0 ? 0.004 : 0), pre = c.createBiquadFilter(), drive = c.createGain(), ws = c.createWaveShaper(), hp = c.createBiquadFilter(), scoop = c.createBiquadFilter(), pres = c.createBiquadFilter(), lp = c.createBiquadFilter(), g = c.createGain();
      pre.type = 'lowpass'; pre.Q.value = 0.8;
      if (openCh) pre.frequency.setValueAtTime(4200, t0); else { pre.frequency.setValueAtTime(1900, t0); pre.frequency.exponentialRampToValueAtTime(480, t0 + 0.07); }
      drive.gain.value = 3.2; ws.curve = this.gtrCurve; ws.oversample = '2x';
      hp.type = 'highpass'; hp.frequency.value = 135; scoop.type = 'peaking'; scoop.frequency.value = 400; scoop.Q.value = 1; scoop.gain.value = -6;
      pres.type = 'peaking'; pres.frequency.value = 2200; pres.Q.value = 0.8; pres.gain.value = 4 + 5 * open;
      lp.type = 'lowpass'; lp.Q.value = 0.8; lp.frequency.value = 1500 + 3300 * open;
      const v = (openCh ? 0.16 : 0.2) * gv;
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + 0.003);
      if (openCh) { g.gain.setValueAtTime(v * 0.8, end - 0.03); g.gain.linearRampToValueAtTime(0.0001, end); } else g.gain.exponentialRampToValueAtTime(0.001, end);
      pre.connect(drive); drive.connect(ws); ws.connect(hp); hp.connect(scoop); scoop.connect(pres); pres.connect(lp); lp.connect(g);
      if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = side * 0.7; g.connect(pn); pn.connect(out); } else g.connect(out);
      for (const [mul, det] of [[1, side * 7], [1.4983, -side * 5], [2, side * 3]]) {
        const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * mul; o.detune.value = det + (Math.random() - 0.5) * 4;
        o.connect(pre); o.start(t0); o.stop(end + 0.02);
      }
    }
  },
  // tight bass: saw + square through a fast-closing resonant low-pass and a 40 Hz high-pass (punch, no boom)
  fmBass(t, f, dur, out, vol = 1, open = 1, sub = 0) {
    const c = Audio2.ctx, fl = c.createBiquadFilter(), hp = c.createBiquadFilter(), g = c.createGain(), end = t + dur;
    fl.type = 'lowpass'; fl.Q.value = 3; fl.frequency.setValueAtTime(900 + 1400 * open, t); fl.frequency.exponentialRampToValueAtTime(220, t + Math.min(dur, 0.09));
    hp.type = 'highpass'; hp.frequency.value = 40; hp.Q.value = 0.7;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3 * vol, t + 0.003); g.gain.setValueAtTime(0.24 * vol, t + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.001, end);
    fl.connect(hp); hp.connect(g); g.connect(out);
    for (const [ty, mul, det, v] of [['sawtooth', 1, -6, 0.5], ['square', 1, 6, 0.4], ['sine', 1, 0, 0.5]]) { const o = c.createOscillator(), og = c.createGain(); o.type = ty; o.frequency.value = f * mul; o.detune.value = det; og.gain.value = v; o.connect(og); og.connect(fl); o.start(t); o.stop(end + 0.02); }
    // sub octave: a clean sine one octave down with a short punchy envelope, so the low end hits without booming
    if (sub > 0) { const o = c.createOscillator(), sg = c.createGain(), se = t + Math.min(dur, 0.16); o.type = 'sine'; o.frequency.value = f / 2; sg.gain.setValueAtTime(0.0001, t); sg.gain.linearRampToValueAtTime(0.42 * vol * sub, t + 0.004); sg.gain.exponentialRampToValueAtTime(0.001, se); o.connect(sg); sg.connect(out); o.start(t); o.stop(se + 0.02); }
  },
  // arranged songs (`arc`: one letter per bar, 16 steps, used by combat "Grind"): a written dynamic arc instead of
  // the intensity-driven sections. A groove (kick, filtered rolling bass, pad, 16th hats, half-time snare, trill
  // fragments) / U swell (filter opens, riff fades in, snare roll + riser, the last half-bar drops kick and bass) /
  // F drop (everything, snare on 2 and 4) / D dip (filters close, riff out, back to half-time) / X drum breakdown
  // (broken beat, clangs, big room, filtered bass back after the first bar) / V big swell (longer roll with toms) / H final drop (half-time
  // snare + clap in the big room, open hats, high variation of the line doubled an octave down) / S settle (thins
  // back to the groove so the loop end runs into its start)
  schedArc(step, t) {
    const S = this.song, N = 16, s = step % N, bar = Math.floor(step / N), A = S.arc, AL = A.length;
    const bi = ((bar % AL) + AL) % AL, k = A[bi];
    let r0 = bi; while (r0 > 0 && A[r0 - 1] === k) r0--;
    let r1 = bi; while (r1 < AL - 1 && A[r1 + 1] === k) r1++;
    const r = bi - r0, n = r1 - r0 + 1, p = (r + s / N) / n;
    const L1 = this.layerG[1], L2 = this.layerG[2], P = this.P, D = this.D, sd = 60 / S.bpm / 4, beat = sd * 4;
    const at = (pt, i) => pt && pt[i % pt.length] === 'x';
    const build = k === 'U' || k === 'V', drop = k === 'F' || k === 'H', brk = k === 'X', dip = k === 'D';
    const rb = k === 'V' ? 3 : 2, rr = build ? r - (n - rb) : -1;   // rr >= 0: the roll bars at the end of a swell
    const gap = build && r === n - 1 && s >= N / 2;   // the half-bar before a drop: only the roll and the riser
    const cyc = bi % 4, root = (drop || rr >= 0 ? S.rootsHot : S.roots)[cyc];
    // openness (filters) and level per section: lean groove, swelling builds, full drops, dips never silent
    const open = k === 'A' ? 0.4 : k === 'U' ? 0.4 + 0.6 * p : k === 'V' ? 0.45 + 0.55 * p : brk ? 0.3 : dip ? 0.7 - 0.35 * p : k === 'S' ? 0.85 - 0.45 * p : 1;
    const lvl = k === 'A' ? 0.8 : k === 'U' ? 0.8 + 0.2 * p : k === 'V' ? 0.8 + 0.2 * p : brk ? 0.85 : dip ? 0.85 - 0.1 * p : k === 'S' ? 0.95 - 0.2 * p : 1;
    if (s === 0) { this.arcFx = true; this.rev.gain.setTargetAtTime(S.revAmt != null ? S.revAmt : 0.35, t, 0.05); this.fb.gain.setTargetAtTime(S.delFb != null ? S.delFb : 0.38, t, 0.05); }
    // game-triggered fill (setIntensity): roll out the rest of the bar, crash on the next downbeat
    if (this.fill === 1 && s >= N / 2) { this.fill = 2; for (let i = s; i < N; i++) this.grindSnare(t + (i - s) * sd, D[2], 0.35 + 0.5 * (i - N / 2) / (N / 2), 0.2); }
    if (this.fill === 2 && s === 0) { this.fill = 0; this.crash(t, L2); }
    // crashes mark the section starts
    if (s === 0 && ((k === 'F' && r === 0) || (k === 'H' && r % 4 === 0) || (brk && r === 0))) this.crash(t, L2);
    // kick (+ a light pump on the pad / riff)
    const kp = brk ? S.brkKick[r % S.brkKick.length] : k === 'H' && r % 4 === 3 ? S.kickH : S.kick;
    if (!gap && at(kp, s)) { this.grindKick(t, D[0], k === 'A' || dip ? 0.88 : k === 'S' ? 0.95 - 0.1 * p : 1); if (S.pump) this.pumpAt(t, S.pump * (drop ? 1 : 0.7), beat); }
    // snare: build roll (quarters -> 8ths -> 16ths), broken beat, 2 and 4 in the first drop, half-time (beat 3) elsewhere
    if (rr >= 0) {
      const div = rr === rb - 1 ? (s >= N / 2 || k === 'V' ? 1 : 2) : rr === rb - 2 ? 2 : 4;
      if (s % div === 0) this.grindSnare(t, D[2], 0.3 + 0.6 * (rr + s / N) / rb, 0.15 + 0.3 * (rr + s / N) / rb);
      if (k === 'V' && rr === rb - 1 && s >= N / 2 && s % 2 === 1) this.tom(t, 180 - 90 * (s - N / 2) / (N / 2), D[1]);
    } else if (brk) { if (at(S.brkSnare[r % S.brkSnare.length], s)) this.grindSnare(t, D[2], s === 8 ? 1 : 0.55, s === 8 ? 1 : 0.4); }
    else if (k === 'F') { if (s === 4 || s === 12) { this.grindSnare(t, D[2], 0.95, 0.55); this.clap(t, D[1]); } }
    else if (s === 8) { this.grindSnare(t, D[2], k === 'H' ? 1.1 : k === 'S' ? 0.9 - 0.25 * p : 0.85, k === 'H' ? 1.1 : 0.8); if (k === 'H') this.clap(t, D[1]); }
    else if (k === 'H' && r % 4 === 3 && (s === 14 || s === 15)) this.grindSnare(t, D[2], 0.45 + 0.15 * (s - 14), 0.3);
    if (build && r === n - rb && s === 0) this.grindRiser(t, sd * N * rb - sd * N / 2);
    // industrial metal: sparse clangs, more of them in the drops and the breakdown
    const mp = brk ? S.brkMetal[r % S.brkMetal.length] : k === 'H' ? S.metalH : (drop || (k === 'A' && r % 2 === 1) || (dip && r < 2)) ? S.metal : null;
    if (!gap && at(mp, s)) this.clang(t, D[1], brk ? 0.9 : 0.7, (s === 14 ? 1 : 1.33) * (bi % 2 ? 196 : 185));
    // hats: tight 16ths (accent on the off-beat 8th), open hats on the off-beats in the drops, 8ths in the dip
    if (brk) { if (at(S.brkHat, s)) this.hat(t, false, L1, s % 4 === 2 ? 0.9 : 0.4); }
    else if (gap) { }
    else if (dip || (k === 'S' && r >= 2)) { if (s % 2 === 0) this.hat(t, false, L1, s % 4 === 2 ? 0.75 : 0.35); }
    else if (drop && s % 4 === 2) this.hat(t, true, L2, k === 'H' ? 0.85 : 0.7);
    else this.hat(t, false, L1, (s % 4 === 2 ? 0.85 : 0.32) * (k === 'A' ? 0.85 : 1));
    // grinding reese bass: every 16th between the kicks, filter tracking the section
    if (!gap && !(brk && r < 1)) {
      const b = S.bass[s];
      if (b && b !== '-') this.grindBass(t, NOTE(S.bassRoot + root + b.n), sd * 0.92, P[1], (S.bassVol || 1) * Math.min(1, lvl) * (s % 4 === 2 ? 1 : 0.8), brk ? 0.2 + 0.1 * r : open * (s % 4 === 2 ? 1 : 0.75));
    }
    // low riff (C - Db - G - Gb; stays on C over the G / Gb bass bars, moves up with the Db bars) in the swells and
    // drops, fading at the dip and the settle
    const rl = drop ? 1 : k === 'U' && r >= 1 ? 0.3 + 0.7 * p : k === 'V' ? 0.35 + 0.65 * p : dip && r < 2 ? 0.7 - 0.25 * r : k === 'S' && r < 2 ? 0.7 - 0.3 * r : 0;
    if (rl && !gap) {
      const q = S.riff[s];
      if (q && q !== '-') { let len = 1; while (s + len < N && !S.riff[s + len]) len++; this.grindRiff(t, NOTE(S.riffRoot + (root === 1 ? 1 : 0) + q.n), sd * len * 0.88, P[2], (S.riffVol || 1) * rl, open); }
    }
    // low dark pad: one held chord per bar, Cm / Cm / Db / Cdim
    if (s === 0) this.darkPad(t, S.chords[cyc].map(NOTE), sd * N, P[0], lvl, 0.8 + 0.5 * open);
    // the grim top line
    let mel = null, br = 1, lg = 1, dbl = 0;
    if (k === 'A') { mel = S.leadG[r % 4]; br = 0.3; lg = 0.7; }
    else if (k === 'U') { mel = r < 2 ? S.leadG[r % 4] : S.lead[r % 4]; br = 0.3 + 0.7 * p; lg = 0.75 + 0.25 * p; }
    else if (k === 'F') mel = S.lead[r % 8];
    else if (dip) { mel = S.lead[r % 4]; br = 0.6 - 0.35 * p; lg = 0.85; }
    else if (brk) { mel = S.leadX[r % 4]; br = 0.35; lg = 0.8; }
    else if (k === 'V') { mel = S.lead[4 + r % 4]; br = 0.45 + 0.55 * p; lg = 0.85 + 0.15 * p; }
    else if (k === 'H') { mel = S.leadH[r % 8]; dbl = 0.45; lg = 1.05; }
    else if (k === 'S') { mel = S.lead[r % 4]; br = 0.8 - 0.5 * p; lg = 0.9 - 0.2 * p; }
    const nt = mel && mel[s];
    if (nt && nt !== '-' && !(gap && s > N / 2)) {
      let len = 1; while (s + len < N && !mel[s + len]) len++;
      const f = NOTE(S.leadRoot + nt.n), g = (S.leadGain || 1) * lg;
      this.grimLead(t, f, sd * len * 0.94, L2, g, br);
      if (dbl) this.grimLead(t, f / 2, sd * len * 0.94, L2, g * dbl, br * 0.6, true);
    }
  },
  // "Fight" arrangement (`fightDnb`: one letter per bar, 16 steps). G groove (full two-step break, filtered bass, pad,
  // the hook half-lit) / U swell (bass and hook open, snare roll over the last 2 bars, riser, only the last beat drops
  // the kick and bass) / F drop (impact, everything open, open hats, amen fills) / D dip (bass and hook close, hats thin,
  // the backbeat keeps running) / X drum breakdown (pads, choir and a lone chopped break, the bass creeps back) /
  // V bigger build (3-bar roll to 32nds) / H final drop (higher hook doubled an octave down, busier kicks, bass and
  // shakers) / S settle (filters close, a fill hands straight back to G)
  schedDnb(step, t) {
    const S = this.song, N = 16, s = step % N, bar = Math.floor(step / N), A = S.fightDnb, AL = A.length;
    const bi = ((bar % AL) + AL) % AL, k = A[bi];
    let r0 = bi; while (r0 > 0 && A[r0 - 1] === k) r0--;
    let r1 = bi; while (r1 < AL - 1 && A[r1 + 1] === k) r1++;
    const r = bi - r0, n = r1 - r0 + 1, p = (r + s / N) / n;
    const L1 = this.layerG[1], L2 = this.layerG[2], P = this.P, D = this.D, sd = 60 / S.bpm / 4, beat = sd * 4;
    const at = (pt, i) => pt && pt[i % pt.length] === 'x';
    const build = k === 'U' || k === 'V', drop = k === 'F' || k === 'H', brk = k === 'X', dip = k === 'D';
    const rb = k === 'V' ? 3 : 2, rr = build ? r - (n - rb) : -1;   // rr >= 0: the roll bars at the end of a build
    const gap = build && r === n - 1 && s >= 12;   // the last beat before a drop: roll and riser only
    const cyc = bi % 4, root = S.roots[cyc], last = r === n - 1;
    const open = k === 'G' ? 0.45 : k === 'U' ? 0.45 + 0.55 * p : drop ? 1 : dip ? 0.7 - 0.35 * p : brk ? 0.15 + 0.3 * p : k === 'V' ? 0.3 + 0.7 * p : 0.95 - 0.45 * p;
    const lvl = k === 'G' ? 0.62 : build ? 0.68 + 0.32 * p : k === 'F' ? 1.22 : k === 'H' ? 1.32 : dip ? 0.65 : brk ? 0.7 : 1 - 0.3 * p;
    this.fdDv = k === 'G' ? 0.8 : dip ? 0.78 : brk ? 0.9 : build ? 0.85 + 0.15 * p : k === 'S' ? 1 - 0.15 * p : k === 'H' ? 1.08 : 1;   // drum level per section
    if (s === 0) { this.arcFx = true; this.rev.gain.setTargetAtTime(S.revAmt, t, 0.05); this.fb.gain.setTargetAtTime(S.delFb, t, 0.05); this.revHP.frequency.setValueAtTime(S.revHP || 300, t); this.revHi.gain.setValueAtTime(1, t); this.revFull.gain.setValueAtTime(0, t); }
    // game-triggered fill (setIntensity): roll out the rest of the bar, crash on the next downbeat
    if (this.fill === 1 && s >= N / 2) { this.fill = 2; for (let i = s; i < N; i++) this.fdSnare(t + (i - s) * sd, D[2], 0.35 + 0.55 * (i - N / 2) / (N / 2), 0.1); }
    if (this.fill === 2 && s === 0) { this.fill = 0; this.crash(t, L2); }
    // crashes + impacts mark the section starts
    if (s === 0 && ((drop && r % 4 === 0) || (brk && r === 0) || (k === 'G' && r === 0) || (dip && r === 0))) this.crash(t, L2);
    if (s === 0 && drop && r === 0) this.fdImpact(t, L1, k === 'H' ? 1.2 : 1);
    // ---- drums ----
    const hit = (ch, v) => { if (ch === 'k') this.fdKick(t, D[0], 0.95 * v); else if (ch === 's') this.fdSnare(t, D[2], 0.85 * v, 0.25); else if (ch === 'g') this.fdSnare(t, D[2], 0.28 * v, 0); };
    if (brk) {   // the lone break: chopped amen-style kit, a touch quieter in its first bar
      const ch = S.brk[r % S.brk.length][s]; if (ch !== '.') hit(ch, r === 0 ? 0.85 : 1);
      if (ch === 'k' && S.pump) this.pumpAt(t, S.pump * 0.5, beat);
      if (s % 2 === 0) this.hat(t, false, L1, s % 4 === 2 ? 0.8 : 0.35);
      else if (r >= 2) this.fdShaker(t, L1, 0.5);
    } else {
      const kp = (k === 'H' ? S.kickH : S.kick)[cyc];
      const end8 = last && !build && s >= 8 && (drop || k === 'S' || dip) ? S.fills8[bi % S.fills8.length][s - 8] : null;
      const end4 = !end8 && !build && s >= 12 && cyc === 3 && (drop || k === 'G' || k === 'S') ? S.fills[(bi >> 2) % S.fills.length][s - 12] : null;
      if (end8 || end4) { const ch = end8 || end4; if (ch !== '.') hit(ch, 0.75 + 0.25 * (s - 8) / 8); }
      else if (!gap) {
        if (at(kp, s)) { this.fdKick(t, D[0], k === 'G' || dip ? 0.92 : 1); if (S.pump) this.pumpAt(t, S.pump * (drop ? 1 : 0.7), beat); }
        if (rr < 0 || (rr < rb - 1 && s % 8 === 4)) { if (s === 4 || s === 12) this.fdSnare(t, D[2], k === 'H' ? 1.05 : dip ? 0.85 : 0.95, k === 'H' ? 0.35 : 0.22); else if (at(S.ghost[cyc], s)) hit('g', 1); }
      }
      // build roll: quarters -> 8ths -> 16ths, 32nds over the last beat
      if (rr >= 0) {
        const div = rr === rb - 1 ? 1 : rr === rb - 2 ? 2 : 4, v = (0.2 + 0.32 * (rr + s / N) / rb) * (div === 1 ? 0.75 : 1);
        if (s % div === 0 && !(rr < rb - 1 && (s === 4 || s === 12))) this.fdSnare(t, D[2], v, 0.1 + 0.25 * v);
        if (gap) this.fdSnare(t + sd / 2, D[2], v * 0.8, 0.2);
        if (k === 'V' && rr === rb - 1 && s >= 8 && s % 2 === 1 && !gap) this.tom(t, 190 - 80 * (s - 8) / 8, D[1]);
      }
      // hats: rolling 16ths (accent on the off-8th), open hats on the off-8ths in the drops, shakers in the final drop
      if (!gap) {
        if (dip) { if (s % 2 === 0) this.hat(t, false, L1, s % 4 === 2 ? 0.85 : 0.4); }
        else {
          const ha = s % 4 === 2 ? 0.95 : s % 2 === 1 ? 0.5 : 0.3;
          if (drop && s % 4 === 2) this.hat(t, true, L2, k === 'H' ? 0.85 : 0.7); else this.hat(t, false, L1, ha * (k === 'G' ? 0.85 : 1));
          if (k === 'H' || (k === 'F' && r >= 4) || (k === 'V' && rr >= 0)) this.fdShaker(t, L1, s % 2 ? 0.7 : 0.4);
        }
      }
    }
    if (build && r === n - rb && s === 0) { const rg = Audio2.ctx.createGain(); rg.gain.value = 0.3; rg.connect(L2); this.voidRiser(t, sd * (N * rb - 4), rg); }
    // ---- neuro bass + short sub ----
    const bassOn = !gap && !(brk && r < 2);
    if (bassOn) {
      const bp = (k === 'H' ? S.bassH : S.bass)[cyc], b = bp[s];
      if (b && b !== '-') {
        let len = 1; while (s + len < N && bp[s + len] === '-') len++;
        const m = S.bassRoot + root + b.n, bv = (S.bassVol || 1) * lvl * (brk ? 0.6 : 1);
        this.fdNeuro(t, NOTE(m), sd * len * 0.9, P[1], bv, open, (s * 3 + cyc + (k === 'H' ? 1 : 0)) % 4, k === 'H' ? 1.3 : 1);
        if (!brk && b.n < 12) this.fdSub(t, NOTE(m - 12), Math.min(sd * len * 0.85, 0.3), P[1], (S.subVol || 1) * Math.min(1, lvl));
      }
    }
    // ---- low dark pad (every bar) and a dark choir in the breakdown and the builds ----
    if (s === 0) {
      this.darkPad(t, S.chords[cyc].map(NOTE), sd * N, P[0], lvl * (brk ? 1.5 : dip ? 1.2 : 1), 0.8 + 0.6 * (brk ? 0.8 : open));
      if (brk || (k === 'V' && r < 2) || dip) this.voidChoir(t, S.chords[cyc].map(x => x + 12), sd * N, P[0], brk ? 1.6 : 1);
    }
    // ---- the crystal hook ----
    let mel = S.hook[cyc], br = 1, hg = 1, dbl = 0, only = null;
    if (k === 'G') { br = 0.35 + 0.1 * r; hg = 0.75; if (r < 2) only = x => x < 9; }
    else if (k === 'U') { br = 0.45 + 0.55 * p; hg = 0.8 + 0.2 * p; }
    else if (dip) { br = 0.6 - 0.3 * p; hg = 0.8; only = x => x === 0 || x === 6 || x === 12; }
    else if (brk) { br = 0.3 + 0.15 * r; hg = 0.8; only = x => x === 0 || (r >= 2 && x === 6); }
    else if (k === 'V') { br = 0.3 + 0.7 * p; hg = 0.8 + 0.2 * p; if (r === 0) only = x => x < 9; }
    else if (k === 'H') { mel = S.hookH[cyc]; dbl = 0.5; hg = 1.05; }
    else if (k === 'S') { br = 0.9 - 0.4 * p; hg = 1 - 0.2 * p; }
    const nt = mel && mel[s];
    if (nt && nt !== '-' && !gap && (!only || only(s))) {
      let len = 1; while (s + len < N && !mel[s + len]) len++;
      const f = NOTE(S.hookRoot + nt.n), g = (S.hookGain || 1) * hg;
      this.crystal(t, f, sd * len, L2, g, br);
      if (dbl) this.crystal(t, f / 2, sd * len, L2, g * dbl, 0.7);
    }
  },
  // ---- "Fight" (combat) voices ----
  // d&b kick: fast pitch dive into a short body, lightly driven, plus a click; tight so the break stays clean at 174
  fdKick(t, out, vol = 1) {
    const c = Audio2.ctx, o = c.createOscillator(), g = c.createGain(), ws = c.createWaveShaper(), post = c.createGain();
    if (!this.gkCurve) { const cv = Audio2.shapeCurve(1024, x => Math.tanh(2.6 * x) / Math.tanh(2.6)); this.gkCurve = cv; }
    vol *= this.fdDv || 1; ws.curve = this.gkCurve; post.gain.value = 0.6 * vol * (this.song.kickVol || 1);
    o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(64, t + 0.03); o.frequency.exponentialRampToValueAtTime(52, t + 0.13);
    g.gain.setValueAtTime(1, t); g.gain.setValueAtTime(0.85, t + 0.025); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(ws); ws.connect(g); g.connect(post); post.connect(out); o.start(t); o.stop(t + 0.16);   // shaper before the envelope: no DC left behind
    Audio2.noiseHit(t, 0.007, out, 0.3 * vol, 'highpass', 3200);
    Audio2.osc('triangle', 140, t, 0.03, out, 0.12 * vol, 90);
  },
  // d&b snare: tuned body + bright cracking noise, a short tail; room = send into the big dark room (0 = ghost, dry)
  fdSnare(t, out, vol = 1, room = 0.2) {
    const A = Audio2, c = A.ctx, sn = c.createGain(); sn.gain.value = 1.3 * (this.fdDv || 1); sn.connect(out);
    if (room > 0) { const rs = c.createGain(); rs.gain.value = room; sn.connect(rs); rs.connect(this.room()); }
    A.osc('triangle', 245, t, 0.09, sn, 0.6 * vol, 175);
    A.osc('sine', 330, t, 0.04, sn, 0.25 * vol, 260);
    A.noiseHit(t, 0.16, sn, 0.95 * vol, 'bandpass', 2300, 1500, 0.8);
    A.noiseHit(t, 0.06, sn, 0.7 * vol, 'highpass', 4500);
  },
  fdShaker(t, out, acc = 1) { Audio2.noiseHit(t, 0.028, out, 0.05 * acc, 'bandpass', 8500, 6500, 1.4); },
  // drop impact: a short low thump dropping an octave plus a dark noise burst (kept short so the low end stays tight)
  fdImpact(t, out, vol = 1) {
    const A = Audio2;
    A.osc('sine', 110, t, 0.45, out, 0.35 * vol, 38);
    A.noiseHit(t, 0.7, out, 0.22 * vol, 'lowpass', 2400, 200, 0.7);
    A.noiseHit(t, 1.2, this.room(), 0.25 * vol, 'bandpass', 900, 300, 0.8);
  },
  // neuro mid-bass: detuned saws + an FM growl, driven into a clipper, then a resonant formant pair whose motion
  // changes with `shape` (0 rising "yoi", 1 falling, 2 8th wobble, 3 up-down), high-passed so the weight sits in the
  // low mids; `open` scales the filter range, `bite` the resonance and drive
  fdNeuro(t, f, dur, out, vol, open, shape, bite = 1) {
    const c = Audio2.ctx, pre = c.createGain(), ws = c.createWaveShaper(), lp = c.createBiquadFilter(), pk = c.createBiquadFilter(), hp = c.createBiquadFilter(), g = c.createGain(), end = t + dur;
    pre.gain.value = 1.4 * bite; ws.curve = this.grindCurve(); ws.oversample = '2x';
    const lo = 220 + 200 * open, hi = 500 + 2600 * open * open, a = shape === 1 ? hi : lo, b = shape === 1 ? lo : hi;
    lp.type = 'lowpass'; lp.Q.value = 5 * bite; pk.type = 'peaking'; pk.Q.value = 3; pk.gain.value = 9;
    lp.frequency.setValueAtTime(a, t);
    if (shape === 2) { lp.frequency.setValueAtTime((lo + hi) / 2, t); const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = this.song.bpm / 30; lg.gain.value = (hi - lo) * 0.45; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(t); lfo.stop(end + 0.02); }
    else if (shape === 3) { lp.frequency.exponentialRampToValueAtTime(hi, t + dur * 0.4); lp.frequency.exponentialRampToValueAtTime(lo, end); }
    else lp.frequency.exponentialRampToValueAtTime(b, t + Math.max(0.04, dur * 0.85));
    pk.frequency.setValueAtTime(shape === 1 ? 1400 : 600, t); pk.frequency.exponentialRampToValueAtTime(shape === 1 ? 600 : 1300, end);
    hp.type = 'highpass'; hp.frequency.value = 110; hp.Q.value = 0.8;
    const v = 0.22 * vol;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.003); g.gain.setValueAtTime(v * 0.85, end - 0.025); g.gain.linearRampToValueAtTime(0.0001, end);
    pre.connect(ws); ws.connect(lp); lp.connect(pk); pk.connect(hp); hp.connect(g); g.connect(out);
    for (const [det, pan] of [[-14, -0.35], [14, 0.35]]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = pan; o.connect(pn); pn.connect(pre); } else o.connect(pre);
      o.start(t); o.stop(end + 0.02);
    }
    const car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), cg = c.createGain();
    car.type = 'sine'; car.frequency.value = f * 2; mod.type = 'sine'; mod.frequency.value = f * (shape === 2 ? 1.5 : 1);
    mg.gain.setValueAtTime(f * (1 + 3 * open), t); mg.gain.exponentialRampToValueAtTime(f * 0.6, end);
    mod.connect(mg); mg.connect(car.frequency); cg.gain.value = 0.5; car.connect(cg); cg.connect(pre);
    for (const x of [car, mod]) { x.start(t); x.stop(end + 0.02); }
  },
  // short clean sub under the neuro bass (sine, fast decay, never longer than ~0.3 s so it never booms)
  fdSub(t, f, dur, out, vol = 1) {
    const c = Audio2.ctx, o = c.createOscillator(), g = c.createGain(), v = 0.2 * vol;
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.setValueAtTime(v * 0.9, t + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
  },
  // "Rave" (environment / radio track, `fightRave`: one letter per bar, 16 steps): hard dark rave with a written arc. Every section
  // keeps a kick on every beat and the 2-and-4 backbeat so the momentum never stops (only the drum breakdown breaks
  // the beat up). A intro groove (kick, clap backbeat, 8th off-beat bass, hats, filtered pedal-stab teaser) / U build
  // (filters open, hook comes in, roll quarters -> 8ths -> 16ths, riser, the last beat is roll only) / F drop (impact,
  // galloping bass, open hats, rim gallop, ghost snares, full hook) / D dip (bass back to 8ths, hook filtered, 8th hats)
  // / X drum breakdown (broken kick + snare, toms, pad, hook echoes, bass back for the last 2 bars) / V bigger build
  // (6 bars: 3-bar roll up to 32nds with toms, longer riser, half-bar gap) / H final drop (impact, peak bass, the
  // running hook variation doubled an octave down, 16th rims, kick pickups) / S settle (thins to the intro so it loops)
  schedRave(step, t) {
    const S = this.song, N = 16, s = step % N, bar = Math.floor(step / N), A = S.fightRave, AL = A.length;
    const bi = ((bar % AL) + AL) % AL, k = A[bi];
    let r0 = bi; while (r0 > 0 && A[r0 - 1] === k) r0--;
    let r1 = bi; while (r1 < AL - 1 && A[r1 + 1] === k) r1++;
    const r = bi - r0, n = r1 - r0 + 1, p = (r + s / N) / n;
    const L1 = this.layerG[1], L2 = this.layerG[2], P = this.P, D = this.D, sd = 60 / S.bpm / 4, beat = sd * 4;
    const at = (pt, i) => pt && pt[i % pt.length] === 'x';
    const build = k === 'U' || k === 'V', drop = k === 'F' || k === 'H', brk = k === 'X', dip = k === 'D', calm = k === 'A' || k === 'S';
    const rb = k === 'V' ? 3 : 2, rr = build ? r - (n - rb) : -1;   // rr >= 0: the roll bars at the end of a build
    const gap = build && r === n - 1 && s >= (k === 'V' ? N / 2 : 12);   // before a drop: roll + riser only
    const cyc = k === 'V' && r >= 4 ? r - 2 : r % 8, root = S.roots[cyc];
    // filter openness and level per section
    const open = k === 'A' ? 0.35 : k === 'U' ? 0.4 + 0.6 * p : drop ? 1 : dip ? 0.55 - 0.15 * p : brk ? 0.35 + 0.2 * p : k === 'V' ? 0.35 + 0.65 * p : 0.85 - 0.5 * p;
    const lvl = k === 'A' ? 0.75 : build ? 0.78 + 0.22 * p : drop ? 1 : dip ? 0.78 : brk ? 0.85 : 0.97 - 0.2 * p;
    if (s === 0) { this.arcFx = true; this.rev.gain.setTargetAtTime(S.revAmt, t, 0.05); this.fb.gain.setTargetAtTime(S.delFb, t, 0.05); this.revHi.gain.setValueAtTime(1, t); this.revFull.gain.setValueAtTime(0, t); }
    // game-triggered fill (setIntensity): roll out the rest of the bar, crash on the next downbeat
    if (this.fill === 1 && s >= N / 2) { this.fill = 2; for (let i = s; i < N; i++) this.raveSnare(t + (i - s) * sd, D[2], 0.35 + 0.5 * (i - N / 2) / (N / 2), 0.15); }
    if (this.fill === 2 && s === 0) { this.fill = 0; this.crash(t, L2); }
    // impacts and crashes on the section downbeats
    if (s === 0 && r === 0 && drop) { this.raveImpact(t, D[0], k === 'H' ? 1.15 : 1); this.crash(t, L2); }
    else if (s === 0 && ((drop && r % 4 === 0) || (brk && r === 0) || (dip && r === 0) || (k === 'A' && r === 0))) this.crash(t, L2);
    // kick: every beat (broken in the breakdown), pickups at the end of 4-bar phrases in the final drop
    const kp = brk ? S.brkKick[r % 4] : k === 'H' && r % 4 === 3 ? 'x...x...x...x.x.' : k === 'F' && r % 8 === 7 ? 'x...x...x...x.xx' : 'x...x...x...x...';
    if (!gap && at(kp, s)) { this.raveKick(t, D[0], calm ? 0.92 : dip ? 0.82 : 1); this.pumpAt(t, S.pump * (drop ? 1 : 0.7), beat); }
    // snare + clap: the backbeat, broken beat in the breakdown, the roll at the end of builds
    if (rr >= 0) {
      const div = k === 'V' ? (rr === 0 ? 4 : rr === 1 ? 2 : 1) : rr === 0 ? 2 : 1, v = 0.3 + 0.65 * (rr + s / N) / rb;
      if (s % div === 0) this.raveSnare(t, D[2], v, 0.1 + 0.3 * v);
      if (k === 'V' && rr === rb - 1 && s >= N / 2) { this.raveSnare(t + sd / 2, D[2], v * 0.75, 0.2); if (s % 2 === 1) this.tom(t, 200 - 100 * (s - N / 2) / (N / 2), D[1]); }
      if (rr === 0 && s % 8 === 4 && div > 1) this.clap(t, D[1], 0.8);
    } else if (brk) {
      if (at(S.brkSnare[r % 4], s)) { this.raveSnare(t, D[2], s === 4 || s === 12 ? 1 : 0.6, 0.45); if (s === 4 || s === 12) this.clap(t, D[1], 0.9); }
      if (r % 2 === 1 && s >= 8 && s % 2 === 0 && !at(S.brkSnare[r % 4], s)) this.tom(t, 230 - 12 * (s - 8), D[1]);
    } else {
      if (s === 4 || s === 12) { this.raveSnare(t, D[2], calm ? 0.85 : dip ? 0.8 : 1, drop ? 0.3 : 0.22); this.clap(t, D[1], calm ? 0.75 : dip ? 0.6 : 1); }
      if ((drop || dip) && at(S.ghost, s)) this.raveSnare(t, D[2], 0.28, 0);
      if (k === 'H' && r % 4 === 3 && s >= 13) this.raveSnare(t, D[2], 0.5 + 0.15 * (s - 13), 0.1);
    }
    if (build && r === n - rb && s === 0) this.voidRiser(t, sd * N * rb, L2);
    if (k === 'V' && r === 0 && s === 0) this.voidRiser(t, sd * N * (n - rb), L2);
    // hats: galloping 16ths (accent on the off-beat 8th), open hats on the off-beats in the drops; rim clicks gallop
    if (!gap) {
      if (brk) { if (s % 2 === 0 || r >= 2) this.hat(t, false, L1, s % 4 === 2 ? 0.8 : 0.35); }
      else if (dip) { if (s % 2 === 0) this.hat(t, false, L1, s % 4 === 2 ? 0.8 : 0.4); if (s % 4 === 2) this.hat(t, true, L2, 0.45); }
      else {
        this.hat(t, false, L1, (s % 4 === 2 ? 0.85 : s % 4 === 0 ? 0.3 : 0.5) * (calm ? 0.8 : 1));
        if (s % 4 === 2 && (drop || (build && p > 0.5))) this.hat(t, true, L2, k === 'H' ? 0.85 : 0.7);
      }
      if (drop && at(k === 'H' ? S.rimH : S.rim, s)) this.rim(t, D[1], 0.7);
      else if ((build || calm) && at(S.rim, s) && s > 8) this.rim(t, D[1], 0.45);
    }
    // off-beat stabbing bass
    if (!gap && !(brk && r < 2)) {
      const bp = k === 'H' ? S.bassPeak : k === 'F' || (build && rr >= 0) ? S.bassDrive : S.bassLite, b = bp[s];
      if (b && b !== '-') this.raveBass(t, NOTE(28 + 12 + root + b.n), sd * (s % 4 === 2 ? 0.95 : 0.8), P[1], (S.bassVol || 1) * Math.min(1, lvl) * (s % 4 === 3 ? 0.8 : 1), open);
    }
    // low dark pad, one chord per bar (louder in the dip and the breakdown, where it carries the harmony)
    if (s === 0) this.darkPad(t, S.chords[cyc].map(NOTE), sd * N, P[0], dip || brk ? 1.25 : calm ? 0.85 : 1, 0.7 + 0.6 * open);
    // the crystal hook
    let mel = null, br = 1, lg = 1, dbl = 0;
    if (calm) { mel = S.hookA[cyc % 4]; br = k === 'A' ? 0.35 : 0.7 - 0.35 * p; lg = 0.75; }
    else if (k === 'U') { mel = r < 2 ? S.hookA[cyc % 4] : S.hook[cyc]; br = 0.4 + 0.6 * p; lg = 0.8 + 0.2 * p; }
    else if (k === 'F') mel = S.hook[cyc];
    else if (dip) { mel = S.hook[cyc]; br = 0.45; lg = 0.75; }
    else if (brk) { mel = r >= 2 ? S.hookA[cyc % 4] : null; br = 0.35; lg = 0.7; }
    else if (k === 'V') { mel = r < 2 ? S.hookA[cyc % 4] : S.hook[cyc]; br = 0.35 + 0.65 * p; lg = 0.8 + 0.2 * p; }
    else if (k === 'H') { mel = S.hookH[cyc]; dbl = 0.5; lg = 1.05; }
    const nt = mel && mel[s];
    if (nt && nt !== '-' && !gap) {
      const f = NOTE(S.leadRoot + nt.n), g = (S.leadGain || 1) * lg * (s % 4 === 0 ? 1 : 0.85);
      this.crystal(t, f, sd * 1.6, L2, g, br);
      if (dbl) this.crystal(t, f / 2, sd * 1.2, L2, g * dbl, 0.7);
    }
  },
  // ---- "Rave" (combat) voices ----
  // short distorted kick: fast pitch dive from 200 Hz, tail tuned near E1 and cut at ~0.15 s so it punches, not booms
  raveKick(t, out, vol = 1) {
    const c = Audio2.ctx, o = c.createOscillator(), g = c.createGain(), ws = c.createWaveShaper(), hp = c.createBiquadFilter(), post = c.createGain();
    if (!this.rkCurve) { const cv = Audio2.shapeCurve(1024, x => Math.tanh(3.2 * x) / Math.tanh(3.2)); this.rkCurve = cv; }
    ws.curve = this.rkCurve; hp.type = 'highpass'; hp.frequency.value = 32; post.gain.value = 0.15 * vol * (this.song.kickVol || 1);
    o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(62, t + 0.035); o.frequency.exponentialRampToValueAtTime(48, t + 0.15);
    g.gain.setValueAtTime(1, t); g.gain.setValueAtTime(0.85, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g); g.connect(ws); ws.connect(hp); hp.connect(post); post.connect(out); o.start(t); o.stop(t + 0.18);
    Audio2.noiseHit(t, 0.007, out, 0.25 * vol, 'highpass', 3000);
    Audio2.osc('triangle', 1400, t, 0.012, out, 0.06 * vol, 400);
  },
  // tight snare: tuned body + bright crack, a dash of the room (room = send amount)
  raveSnare(t, out, vol = 1, room = 0.25) {
    const A = Audio2, c = A.ctx, sn = c.createGain(); sn.gain.value = 1; sn.connect(out);
    if (room > 0) { const rs = c.createGain(); rs.gain.value = room; sn.connect(rs); rs.connect(this.room()); }
    A.osc('triangle', 230, t, 0.09, sn, 0.42 * vol, 175);
    A.noiseHit(t, 0.13, sn, 0.68 * vol, 'bandpass', 2200, 1400, 0.8);
    A.noiseHit(t, 0.045, sn, 0.45 * vol, 'highpass', 4500);
  },
  // rim click: short resonant blip, the 16th gallop between hats and snare
  rim(t, out, vol = 1) { Audio2.noiseHit(t, 0.03, out, 0.22 * vol, 'bandpass', 1900, null, 9); Audio2.osc('triangle', 820, t, 0.025, out, 0.08 * vol); },
  // drop impact: a short low thud (pitch-dived, no long boom) and a dark noise burst into the room
  raveImpact(t, out, vol = 1) {
    const A = Audio2, c = A.ctx, rs = c.createGain(); rs.gain.value = 0.5; rs.connect(this.room());
    A.osc('sine', 150, t, 0.4, out, 0.5 * vol, 38);
    A.noiseHit(t, 0.5, out, 0.25 * vol, 'lowpass', 2500, 200, 0.7); A.noiseHit(t, 0.6, rs, 0.35 * vol, 'bandpass', 900, 300, 0.8);
  },
  // stabbing off-beat bass: detuned saws + a square through a snappy resonant low-pass, high-passed so the weight
  // sits at 70-250 Hz; a faint sine gives the root without boom. Short and tight between the kicks.
  raveBass(t, f, dur, out, vol, open) {
    const c = Audio2.ctx, fl = c.createBiquadFilter(), hp = c.createBiquadFilter(), g = c.createGain(), end = t + dur;
    hp.type = 'highpass'; hp.frequency.value = 95; hp.Q.value = 0.8; fl.type = 'lowpass'; fl.Q.value = 6;
    const pk = c.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 200; pk.Q.value = 1; pk.gain.value = 5;
    const lo = 180 + 260 * open, hi = 900 + 2600 * open;
    fl.frequency.setValueAtTime(hi, t); fl.frequency.exponentialRampToValueAtTime(lo, t + Math.max(0.04, dur * 0.7));
    const v = 0.22 * vol;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.003); g.gain.setValueAtTime(v * 0.85, t + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.001, end);
    for (const [ty, det, a] of [['sawtooth', -8, 0.5], ['sawtooth', 8, 0.5], ['square', 0, 0.3]]) {
      const o = c.createOscillator(), og = c.createGain(); o.type = ty; o.frequency.value = f; o.detune.value = det; og.gain.value = a; o.connect(og); og.connect(fl); o.start(t); o.stop(end + 0.02);
    }
    fl.connect(hp); hp.connect(pk); pk.connect(g); g.connect(out);
    const so = c.createOscillator(), sg = c.createGain(); so.type = 'sine'; so.frequency.value = f; sg.gain.setValueAtTime(0.0001, t); sg.gain.linearRampToValueAtTime(0.03 * vol, t + 0.004); sg.gain.exponentialRampToValueAtTime(0.001, end); so.connect(sg); sg.connect(out); so.start(t); so.stop(end + 0.02);
  },
  // ---- "Grind" (combat) voices ----
  // a big dark room for the half-time snare and the clangs: its own convolver (darkened, high-passed so the low end
  // stays dry), built once per audio context into the music out
  room() {
    const c = Audio2.ctx, S = this.song || {};
    if (this._room && this._room.c === c && this._room.o === this.out) return this._room.i;
    return Audio2.outside(() => {   // shared and persistent: never part of a note's group
      const sr = c.sampleRate, len = Math.floor(sr * 2.4), ir = c.createBuffer(2, len, sr), a = Math.exp(-2 * Math.PI * 2400 / sr);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { lp = lp * a + (Math.random() * 2 - 1) * Math.exp(-i / sr * 2.4) * (1 - a); d[i] = i < sr * 0.014 ? 0 : lp; } }
      const i = c.createGain(), hp = c.createBiquadFilter(), cv = c.createConvolver(), ret = c.createGain();
      hp.type = 'highpass'; hp.frequency.value = 260; cv.buffer = ir; ret.gain.value = S.roomAmt || 0.5;
      i.connect(hp); hp.connect(cv); cv.connect(ret); ret.connect(this.out);
      this._room = { c, o: this.out, i }; return i;
    });
  },
  // techno kick: short pitch dive, tight tail (song.kickDecay), lightly driven so it knocks instead of booming
  grindKick(t, out, vol = 1) {
    const c = Audio2.ctx, o = c.createOscillator(), g = c.createGain(), ws = c.createWaveShaper(), post = c.createGain(), kd = this.song.kickDecay || 0.17;
    if (!this.gkCurve) { const cv = Audio2.shapeCurve(1024, x => Math.tanh(2.6 * x) / Math.tanh(2.6)); this.gkCurve = cv; }
    ws.curve = this.gkCurve; post.gain.value = 0.55 * vol * (this.song.kickVol || 1);
    o.frequency.setValueAtTime(165, t); o.frequency.exponentialRampToValueAtTime(56, t + 0.045); o.frequency.exponentialRampToValueAtTime(49, t + kd);
    g.gain.setValueAtTime(1, t); g.gain.setValueAtTime(0.9, t + 0.04); g.gain.exponentialRampToValueAtTime(0.001, t + kd);
    o.connect(g); g.connect(ws); ws.connect(post); post.connect(out); o.start(t); o.stop(t + kd + 0.02);
    Audio2.noiseHit(t, 0.008, out, 0.22 * vol, 'highpass', 2800);
  },
  // heavy snare: low tuned body + dark noise crack, with a send into the big room (room = send amount)
  grindSnare(t, out, vol = 1, room = 0.6) {
    const A = Audio2, c = A.ctx, sn = c.createGain(); sn.gain.value = 1; sn.connect(out);
    if (room > 0) { const rs = c.createGain(); rs.gain.value = room; sn.connect(rs); rs.connect(this.room()); }
    A.osc('triangle', 190, t, 0.13, sn, 0.4 * vol, 128);
    A.noiseHit(t, 0.19, sn, 0.6 * vol, 'bandpass', 1700, 900, 0.7);
    A.noiseHit(t, 0.05, sn, 0.4 * vol, 'highpass', 3200);
  },
  // industrial clang: inharmonic square partials through a band-pass, plus a short metallic noise ring
  clang(t, out, vol, f) {
    const A = Audio2, c = A.ctx, bp = c.createBiquadFilter(), g = c.createGain();
    bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 1.6; g.gain.value = vol; bp.connect(g); g.connect(out);
    const rs = c.createGain(); rs.gain.value = 0.7; g.connect(rs); rs.connect(this.room());
    [1, 1.41, 2.13, 2.92, 3.71].forEach((m, i) => A.osc('square', f * m, t, 0.32 - i * 0.04, bp, 0.07 - i * 0.008, f * m * 0.985));
    A.noiseHit(t, 0.05, g, 0.12, 'bandpass', 2600, null, 9);
  },
  grindCurve() { if (!this.gbCurve) { const cv = Audio2.shapeCurve(2048, x => Math.tanh(4 * x) / Math.tanh(4)); this.gbCurve = cv; } return this.gbCurve; },
  // grinding reese: detuned saws + a square driven into a clipper, then high-passed, low-mid boost and a low-pass that
  // tracks `open`; only a faint unison sine under it so the weight sits at 100-400 Hz, not in the sub
  grindBass(t, f, dur, out, vol, open) {
    const c = Audio2.ctx, pre = c.createGain(), ws = c.createWaveShaper(), hp = c.createBiquadFilter(), pk = c.createBiquadFilter(), fl = c.createBiquadFilter(), g = c.createGain();
    pre.gain.value = 1.6; ws.curve = this.grindCurve(); ws.oversample = '2x';
    hp.type = 'highpass'; hp.frequency.value = 95; hp.Q.value = 0.7;
    pk.type = 'peaking'; pk.frequency.value = 260; pk.Q.value = 0.9; pk.gain.value = 6;
    const cut = 260 + 1100 * open, end = t + dur;
    fl.type = 'lowpass'; fl.Q.value = 3.5; fl.frequency.setValueAtTime(cut * 2.4, t); fl.frequency.exponentialRampToValueAtTime(cut, t + dur * 0.6);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.2 * vol, t + 0.004); g.gain.setValueAtTime(0.17 * vol, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.001, end);
    pre.connect(ws); ws.connect(hp); hp.connect(pk); pk.connect(fl); fl.connect(g); g.connect(out);
    for (const [ty, det, v] of [['sawtooth', -16, 0.5], ['sawtooth', 15, 0.5], ['square', 0, 0.3]]) { const o = c.createOscillator(), og = c.createGain(); o.type = ty; o.frequency.value = f; o.detune.value = det; og.gain.value = v; o.connect(og); og.connect(pre); o.start(t); o.stop(end + 0.02); }
    const so = c.createOscillator(), sg = c.createGain(); so.type = 'sine'; so.frequency.value = f; sg.gain.setValueAtTime(0.0001, t); sg.gain.linearRampToValueAtTime(0.035 * vol, t + 0.004); sg.gain.exponentialRampToValueAtTime(0.001, end); so.connect(sg); sg.connect(out); so.start(t); so.stop(end + 0.02);
  },
  // low riff voice: wide detuned saws, overdriven, resonant low-pass closing over the note (C3 register)
  grindRiff(t, f, dur, out, vol, open) {
    const c = Audio2.ctx, pre = c.createGain(), ws = c.createWaveShaper(), hp = c.createBiquadFilter(), fl = c.createBiquadFilter(), g = c.createGain(), end = t + dur;
    pre.gain.value = 1.3; ws.curve = this.grindCurve(); hp.type = 'highpass'; hp.frequency.value = 100;
    const cut = 420 + 1500 * open;
    fl.type = 'lowpass'; fl.Q.value = 5; fl.frequency.setValueAtTime(cut * 2, t); fl.frequency.exponentialRampToValueAtTime(cut * 0.6, end);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12 * vol, t + 0.006); g.gain.setValueAtTime(0.1 * vol, end - 0.03); g.gain.linearRampToValueAtTime(0.0001, end);
    pre.connect(ws); ws.connect(hp); hp.connect(fl); fl.connect(g); g.connect(out);
    let side = -1;
    for (const det of [-12, 12]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = side * 0.45; o.connect(pn); pn.connect(pre); } else o.connect(pre);
      side = -side; o.start(t); o.stop(end + 0.02);
    }
  },
  // cold top line: two detuned squares + a faint triangle an octave down, short glide, low-pass that `bright` opens;
  // legato (each note holds to the next), into the delay. noGlide for the octave double.
  grimLead(t, f, dur, out, vol = 1, bright = 1, noGlide = false) {
    const c = Audio2.ctx, fl = c.createBiquadFilter(), g = c.createGain();
    let from = f;
    if (!noGlide) { if (this.lastLeadF && Math.abs(Math.log2(this.lastLeadF / f)) < 0.6) from = this.lastLeadF; this.lastLeadF = f; }
    fl.type = 'lowpass'; fl.Q.value = 2.5; fl.frequency.setValueAtTime(900 + 2800 * bright, t); fl.frequency.setTargetAtTime(600 + 1500 * bright, t + 0.01, 0.07);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.055 * vol, t + 0.006); g.gain.setValueAtTime(0.047 * vol, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.03);
    let node = g; this.panFlip = -this.panFlip;
    if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = this.panFlip * 0.12; g.connect(pn); node = pn; }
    node.connect(out);
    const ld = this.song.leadDel; if (ld) { const dg = c.createGain(); dg.gain.value = ld; g.connect(dg); dg.connect(this.delIn); }
    for (const [ty, mul, det, v] of [['square', 1, -9, 0.45], ['square', 1, 9, 0.45], ['triangle', 0.5, 0, 0.3]]) {
      const o = c.createOscillator(), og = c.createGain(); o.type = ty; o.detune.value = det; og.gain.value = v;
      o.frequency.setValueAtTime(from * mul, t); if (from !== f) o.frequency.exponentialRampToValueAtTime(f * mul, t + 0.02);
      o.connect(og); og.connect(fl); o.start(t); o.stop(t + dur + 0.05);
    }
    fl.connect(g);
  },
  // swell riser: a band-passed noise sweep and a low detuned saw climbing two octaves, into the room
  grindRiser(t, d) {
    const A = Audio2, out = this.layerG[2], c = A.ctx, sn = c.createGain(); sn.gain.value = 1; sn.connect(out);
    const rs = c.createGain(); rs.gain.value = 0.4; sn.connect(rs); rs.connect(this.room());
    A.noiseHit(t, d, sn, 0.16, 'bandpass', 300, 4200, 1.4);
    A.osc('sawtooth', 65.4, t, d, sn, 0.035, 261.6, d * 0.85); A.osc('sawtooth', 69.3, t, d, sn, 0.03, 277.2, d * 0.85);
  },
  // dark industrial arrangement (`ind`: one letter per bar, 16 steps; combat only). A grind (kick, light off-beat
  // rumble, 16th noise hats, sparse clanks, a filtered motif) / U build (motif and hats open, full rumble, snare roll +
  // noise riser, half-bar gap) / F peak (everything: rolling rumble, claps, open hats, clanks) / X drum breakdown
  // (broken kick, toms and clanks, the bass and the motif creep back in) / H second peak (higher motif with stabs,
  // tritone in the rumble, denser clanks) / T taper (filters close, layers thin) / S settle (lean, small fill into the loop)
  schedInd(step, t) {
    const S = this.song, N = 16, s = step % N, bar = Math.floor(step / N), A = S.ind, AL = A.length;
    const bi = ((bar % AL) + AL) % AL, k = A[bi];
    let r0 = bi; while (r0 > 0 && A[r0 - 1] === k) r0--;
    let r1 = bi; while (r1 < AL - 1 && A[r1 + 1] === k) r1++;
    const r = bi - r0, n = r1 - r0 + 1, p = (r + s / N) / n;
    const L1 = this.layerG[1], L2 = this.layerG[2], P = this.P, D = this.D, sd = 60 / S.bpm / 4, beat = sd * 4;
    const at = (pt, i) => pt && pt[i % pt.length] === 'x';
    const peak = k === 'F' || k === 'H', brk = k === 'X', lastBar = r === n - 1;
    const gap = (k === 'U' && lastBar && s >= N / 2) || (brk && lastBar && s >= N / 2);
    // openness: closed in the grind/settle, opening through the build, wide in the peaks, closing in the taper
    const op = k === 'A' ? 0.45 : k === 'U' ? 0.45 + 0.55 * p : k === 'F' ? 1 : brk ? 0.5 : k === 'H' ? 1.1 : k === 'T' ? 1 - 0.5 * p : 0.45;
    this.cut = Math.min(1, op);
    if (s === 0) { this.arcFx = true; this.rev.gain.setTargetAtTime(S.revAmt, t, 0.05); this.fb.gain.setTargetAtTime(S.delFb, t, 0.05); }
    if (this.fill === 1 && s >= N / 2) { this.fill = 2; for (let i = s; i < N; i++) this.snare(t + (i - s) * sd, D[2], 0.35 + 0.5 * (i - N / 2) / (N / 2), false); }
    if (this.fill === 2 && s === 0) { this.fill = 0; this.crash(t, L2); }
    if (s === 0 && ((peak && (r === 0 || r === 4)) || (brk && r === 0))) { this.crash(t, L2); if (peak && r === 0) this.indSweep(t, sd * N, L1, false); }
    // kick
    const kp = brk ? S.brkKick[r % S.brkKick.length] : k === 'H' && r % 4 === 3 ? S.kickH : S.kick;
    if (!gap && at(kp, s)) { this.indKick(t, D[0], k === 'A' || k === 'S' ? 0.75 : brk ? 0.85 : k === 'T' ? 1 - 0.2 * p : 1); this.pumpAt(t, S.pump, beat); }
    else if (gap && s % 4 === 0) this.pumpAt(t, S.pump * 0.5, beat);
    // snare / clap: soft clap in the grind, clap + snare in the peaks, rolls into the drops and the loop point
    const roll = (k === 'U' && r >= n - 2) || (brk && lastBar && s >= N / 2) || (k === 'S' && lastBar && s >= 12);
    if (roll) {
      const q = k === 'U' ? (r - (n - 2) + s / N) / 2 : brk ? (s - N / 2) / (N / 2) : 0.6 + (s - 12) / 10;
      const div = k === 'U' ? (q < 0.5 ? 2 : 1) : 1;
      if (s % div === 0) this.snare(t, D[2], 0.25 + 0.6 * q, false);
      if (brk && s % 2 === 1) this.tom(t, 180 - 80 * q, D[1]);
    } else if (brk) { if (at(S.brkSnare[r % S.brkSnare.length], s)) this.snare(t, D[2], 0.8, false); }
    else if (at(S.clap, s)) {
      this.clap(t, D[1], peak ? 1 : k === 'T' ? 0.8 : 0.55);
      if (peak || (k === 'T' && r < 2)) this.snare(t, D[2], 0.5, false);
    }
    if (k === 'U' && r === n - 2 && s === 0) this.indSweep(t, sd * N * 2, L2, true);
    if (brk && lastBar && s === 0) this.indSweep(t, sd * N, L2, true);
    // toms in the breakdown
    if (brk && !lastBar && (s === 7 || s === 15) && r % 2 === 1) this.tom(t, s === 7 ? 150 : 110, D[1]);
    // hats: 16th noise all the way (the drive), open hats on the off-beats from the second half of the build on
    if (brk) { if (at(S.brkHat, s)) this.hat(t, false, L1, s % 4 === 2 ? 0.9 : 0.5); }
    else {
      const hv = k === 'A' || k === 'S' ? 0.75 : k === 'U' ? 0.75 + 0.25 * p : k === 'T' ? 1 - 0.25 * p : 1;
      this.hat(t, false, L1, hv * (s % 4 === 2 ? 1 : s % 2 === 0 ? 0.55 : 0.4));
      if (s % 4 === 2 && (peak || (k === 'U' && p >= 0.5) || (k === 'T' && r < 2))) this.hat(t, true, L2, 0.8);
    }
    // metallic clanks
    const cp = brk ? S.clankX : peak ? S.clank : k === 'T' && r < 2 ? S.clank : S.clankA;
    if (at(cp, s)) this.clank(t, L1, brk ? 1 : peak ? 0.85 : 0.6, S.clankF[(bar * 3 + s) % S.clankF.length]);
    // rolling distorted rumble: off-beat 16ths in the peaks, off-beat 8ths in the lean parts
    if (!gap && !(brk && r < 2)) {
      const full = peak || (k === 'U' && r >= 2) || (k === 'T' && r < 2);
      const bp = k === 'H' ? S.rumbleH : full ? S.rumble : S.rumbleLite, b = bp[s];
      if (b && b !== '-') {
        const m = S.bassRoot + S.roots[bi % S.roots.length] + b.n;
        this.rumble(t, NOTE(m), sd * (full ? 0.9 : 1.6), P[1], S.bassVol * (s % 4 === 2 ? 1 : 0.8) * (full ? 1 : 0.7), op);
      }
    }
    // dark pad bed: one held chord per bar
    if (s === 0) this.darkPad(t, S.chords[bi % S.chords.length].map(NOTE), sd * N, P[0], k === 'A' || k === 'S' ? 0.7 : brk ? 0.8 : peak ? 1.1 : 0.95, 0.6 + 0.5 * Math.min(1, op));
    // the motif
    let mel = null, br = op, lg = 1;
    if (k === 'A' || k === 'S') { mel = S.motif[bi % 4]; lg = 0.65; br = 0.4; }
    else if (k === 'U' || k === 'F' || k === 'T') mel = S.motif[bi % 4];
    else if (brk) { mel = S.motifX[r % 4]; br = 0.6; }
    else if (k === 'H') mel = S.motifH[bi % 4];
    const nt = mel && mel[s];
    if (nt && nt !== '-' && !gap) {
      let len = 1; while (len < 3 && s + len < N && mel[s + len] === null) len++;
      this.iron(t, NOTE(S.leadRoot + nt.n), sd * len * 0.92, L2, (S.leadGain || 1) * lg, br);
    }
  },
  indCurve() { if (!this.ikCurve) { const cv = Audio2.shapeCurve(1024, x => Math.tanh(4 * x) / Math.tanh(4)); this.ikCurve = cv; } return this.ikCurve; },
  // distorted industrial kick: a fast pitch dive into a short saturated tail, high-passed so nothing sits under 40 Hz
  indKick(t, out, vol = 1) {
    const c = Audio2.ctx, o = c.createOscillator(), g = c.createGain(), ws = c.createWaveShaper(), hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), post = c.createGain();
    const kd = this.song.kickDecay || 0.2;
    ws.curve = this.indCurve(); hp.type = 'highpass'; hp.frequency.value = 50; hp.Q.value = 0.6; lp.type = 'lowpass'; lp.frequency.value = 5000;
    post.gain.value = 0.42 * vol * (this.song.kickVol || 1);
    o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.04); o.frequency.exponentialRampToValueAtTime(50, t + kd);
    g.gain.setValueAtTime(1.2, t); g.gain.setValueAtTime(1.0, t + 0.06); g.gain.exponentialRampToValueAtTime(0.001, t + kd);
    o.connect(g); g.connect(ws); ws.connect(hp); hp.connect(lp); lp.connect(post); post.connect(out); o.start(t); o.stop(t + kd + 0.02);
    Audio2.noiseHit(t, 0.008, out, 0.25 * vol, 'highpass', 2500);
    Audio2.noiseHit(t, 0.05, out, 0.1 * vol, 'bandpass', 900, 300, 1.2);   // grit on the attack
  },
  // rolling rumble bass: sine + detuned saws through a closing low-pass into a tanh drive, high-passed at 45 Hz
  rumble(t, f, dur, out, vol = 1, open = 1) {
    const c = Audio2.ctx, fl = c.createBiquadFilter(), dr = c.createGain(), ws = c.createWaveShaper(), hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), g = c.createGain();
    fl.type = 'lowpass'; fl.Q.value = 2; fl.frequency.setValueAtTime(260 + 420 * open, t); fl.frequency.exponentialRampToValueAtTime(160, t + dur);
    dr.gain.value = 3; ws.curve = this.indCurve(); hp.type = 'highpass'; hp.frequency.value = 45; hp.Q.value = 0.7; lp.type = 'lowpass'; lp.frequency.value = 1400;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.17 * vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    fl.connect(dr); dr.connect(ws); ws.connect(hp); hp.connect(lp); lp.connect(g); g.connect(out);
    for (const [ty, det, v] of [['sine', 0, 0.8], ['sawtooth', -12, 0.3], ['sawtooth', 12, 0.3]]) {
      const o = c.createOscillator(), og = c.createGain(); o.type = ty; o.frequency.value = f; o.detune.value = det; og.gain.value = v; o.connect(og); og.connect(fl); o.start(t); o.stop(t + dur + 0.02);
    }
  },
  // metallic clank: inharmonic FM (ratio 1.41) with a fast-decaying index plus a narrow noise ping, panned side to side
  clank(t, out, vol = 1, f = 800) {
    const c = Audio2.ctx, o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain(), g = c.createGain(), hp = c.createBiquadFilter();
    let node = g; this.panFlip = -this.panFlip;
    if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = this.panFlip * 0.4; g.connect(pn); node = pn; }
    node.connect(out); g.connect(this.rev);
    hp.type = 'highpass'; hp.frequency.value = 400;
    o.type = 'sine'; o.frequency.value = f; m.type = 'sine'; m.frequency.value = f * 1.41;
    mg.gain.setValueAtTime(f * 2.4, t); mg.gain.exponentialRampToValueAtTime(f * 0.15, t + 0.12); m.connect(mg); mg.connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16 * vol, t + 0.001); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.16);
    o.connect(hp); hp.connect(g); o.start(t); m.start(t); o.stop(t + 0.18); m.stop(t + 0.18);
    Audio2.noiseHit(t, 0.03, node, 0.05 * vol, 'bandpass', f * 3.1, null, 6);
  },
  // noise sweep: up = riser into a drop (band-pass opening), down = a falling wash after the drop lands
  indSweep(t, d, out, up) {
    if (up) Audio2.noiseHit(t, d, out, 0.13, 'bandpass', 300, 4500, 1.6);
    else Audio2.noiseHit(t, d, out, 0.12, 'lowpass', 4000, 250, 0.8);
  },
  // cold motif voice: two detuned squares plus a metallic FM partial, through a resonant low-pass; held, not plucked
  iron(t, f, len, out, vol = 1, bright = 1) {
    const c = Audio2.ctx, g = c.createGain(), fl = c.createBiquadFilter(), hp = c.createBiquadFilter(), end = t + Math.max(0.06, len);
    let node = g; this.panFlip = -this.panFlip;
    if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = this.panFlip * 0.15; g.connect(pn); node = pn; }
    node.connect(out);
    const dg = c.createGain(); dg.gain.value = this.song.leadDel || 0.3; g.connect(dg); dg.connect(this.delIn);
    fl.type = 'lowpass'; fl.Q.value = 3; fl.frequency.setValueAtTime(Math.min(6000, 4800 * bright), t); fl.frequency.exponentialRampToValueAtTime(Math.max(600, 2000 * bright), t + Math.min(0.3, len + 0.05));
    hp.type = 'highpass'; hp.frequency.value = 160;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.055 * vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.03 * vol, end); g.gain.exponentialRampToValueAtTime(0.0005, end + 0.06);
    for (const det of [-9, 9]) { const o = c.createOscillator(), og = c.createGain(); o.type = 'square'; o.frequency.value = f; o.detune.value = det; og.gain.value = 0.4; o.connect(og); og.connect(fl); o.start(t); o.stop(end + 0.08); }
    const o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain(), og = c.createGain();
    o.type = 'sine'; o.frequency.value = f; m.type = 'sine'; m.frequency.value = f * 1.41;
    mg.gain.setValueAtTime(f * 1.3, t); mg.gain.exponentialRampToValueAtTime(f * 0.2, end); m.connect(mg); mg.connect(o.frequency);
    og.gain.value = 0.35; o.connect(og); og.connect(fl);
    fl.connect(hp); hp.connect(g);
    for (const x of [o, m]) { x.start(t); x.stop(end + 0.08); }
  },
  // ---------------- 'void' (combat) voices ----------------
  // rolling bass: two detuned saws + a square through a resonant low-pass whose height follows `open` (the section
  // macro) and whose envelope follows the accent; high-passed at 40 Hz so it stays tight above the kick
  voidBass(t, f, dur, open, q, acc, out, vol = 1) {
    const c = Audio2.ctx, fl = c.createBiquadFilter(), hp = c.createBiquadFilter(), g = c.createGain(), end = t + dur;
    hp.type = 'highpass'; hp.frequency.value = (this.song && this.song.bassHP) || 50; hp.Q.value = 0.7; fl.type = 'lowpass'; fl.Q.value = q;
    const lo = 120 + 300 * open, hi = lo + (300 + 2400 * open * open) * acc;
    fl.frequency.setValueAtTime(lo, t); fl.frequency.linearRampToValueAtTime(hi, t + 0.006); fl.frequency.exponentialRampToValueAtTime(lo, t + Math.max(0.05, dur * 0.85));
    const v = 0.3 * vol * (0.7 + 0.3 * acc);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.setValueAtTime(v * 0.8, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.001, end);
    for (const [ty, det, a] of [['sawtooth', -10, 0.5], ['sawtooth', 10, 0.5], ['square', 0, 0.25]]) {
      const o = c.createOscillator(), og = c.createGain(); o.type = ty; o.frequency.value = f; o.detune.value = det; og.gain.value = a; o.connect(og); og.connect(fl); o.start(t); o.stop(end + 0.02);
    }
    fl.connect(hp); hp.connect(g); g.connect(out);
  },
  // ominous drone: detuned saws on the root, the moving top voice and the octave, high-passed clear of the bass and
  // kick, through a slowly breathing low-pass; one per bar, cross-faded so it reads as one continuous bed
  voidDrone(t, notes, dur, out, gm = 1, open = 1) {
    const c = Audio2.ctx, fl = c.createBiquadFilter(), hp = c.createBiquadFilter(), g = c.createGain(), lvl = 0.045 * gm;
    hp.type = 'highpass'; hp.frequency.value = 140; fl.type = 'lowpass'; fl.Q.value = 3;
    fl.frequency.setValueAtTime(380 * open + 200, t); fl.frequency.linearRampToValueAtTime(900 * open + 250, t + dur * 0.6); fl.frequency.linearRampToValueAtTime(420 * open + 200, t + dur + 0.4);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(lvl, t + 0.25); g.gain.setValueAtTime(lvl, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.45);
    fl.connect(hp); hp.connect(g); g.connect(out); g.connect(this.rev);
    let side = -1;
    notes.forEach((m, i) => { for (const det of [-12, 0, 12]) {
      const o = c.createOscillator(), og = c.createGain(); o.type = 'sawtooth'; o.frequency.value = NOTE(m); o.detune.value = det; og.gain.value = i === 2 ? 0.5 : 1;
      if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = side * 0.6 * (det ? 1 : 0); o.connect(og); og.connect(pn); pn.connect(fl); } else { o.connect(og); og.connect(fl); }
      side = -side; o.start(t); o.stop(t + dur + 0.5);
    } });
  },
  // dark choir: detuned saws through two vowel formants ("oo"/"oh"), slow attack, mostly into the reverb
  voidChoir(t, notes, dur, out, gm = 1) {
    const c = Audio2.ctx, f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter(), g = c.createGain(), lvl = 0.05 * gm;
    f1.type = 'bandpass'; f1.frequency.setValueAtTime(420, t); f1.frequency.linearRampToValueAtTime(560, t + dur); f1.Q.value = 3;
    f2.type = 'bandpass'; f2.frequency.value = 850; f2.Q.value = 4;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(lvl, t + 0.35); g.gain.setValueAtTime(lvl, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.5);
    f1.connect(g); f2.connect(g); g.connect(out); g.connect(this.rev);
    let side = -1;
    for (const m of notes) for (const det of [-9, 9]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = NOTE(m); o.detune.value = det + (Math.random() - 0.5) * 6;
      let node = o; if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = side * 0.5; o.connect(pn); node = pn; }
      node.connect(f1); node.connect(f2); side = -side; o.start(t); o.stop(t + dur + 0.55);
    }
  },
  // cold FM bell: sine carrier with a 2:1 modulator (hollow, odd partials) whose index falls fast, plus a filtered
  // square for body; bright < 1 closes the filter and lowers the FM index. Alternately panned, into the delay.
  voidBell(t, f, out, vol = 1, bright = 1, dec = 0.2) {
    const c = Audio2.ctx, g = c.createGain(), fl = c.createBiquadFilter(), d = dec + 0.08 * bright;
    let node = g; this.panFlip = -this.panFlip;
    if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = this.panFlip * 0.25; g.connect(pn); node = pn; }
    node.connect(out);
    const dg = c.createGain(); dg.gain.value = (this.song && this.song.seqDel) || 0.3; g.connect(dg); dg.connect(this.delIn);
    fl.type = 'lowpass'; fl.Q.value = 1.5; fl.frequency.setValueAtTime(900 + 5500 * bright, t); fl.frequency.exponentialRampToValueAtTime(500 + 1400 * bright, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07 * vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    const o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain(), og = c.createGain();
    o.type = 'sine'; o.frequency.value = f; m.type = 'sine'; m.frequency.value = f * 2;
    mg.gain.setValueAtTime(f * (0.8 + 2.4 * bright), t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + d * 0.7); m.connect(mg); mg.connect(o.frequency);
    og.gain.value = 0.8; o.connect(og); og.connect(fl);
    const sq = c.createOscillator(), sg = c.createGain(); sq.type = 'square'; sq.frequency.value = f; sq.detune.value = 6; sg.gain.value = 0.3; sq.connect(sg); sg.connect(fl);
    fl.connect(g);
    for (const x of [o, m, sq]) { x.start(t); x.stop(t + d + 0.02); }
  },
  // noise riser: white noise through a band-pass sweeping up with a slow swell; no pitched siren
  voidRiser(t, d, out) {
    const A = Audio2;
    A.noiseHit(t, d, out, 0.16, 'bandpass', 350, 7000, 1.6);
    A.noiseHit(t + d * 0.5, d * 0.5, out, 0.1, 'highpass', 1500, 9000, 0.8);
  },
  // ---------------- drums ----------------
  kick(t, out, vol = 1) {   // song.kickDecay shortens the tail (fast songs: stops the kicks smearing into one sub drone)
    const c = Audio2.ctx, o = c.createOscillator(), g = c.createGain(), kd = (this.song && this.song.kickDecay) || 0.36;
    const kt = (this.song && this.song.kickTune) || [170, 48, 40];
    o.frequency.setValueAtTime(kt[0], t); o.frequency.exponentialRampToValueAtTime(kt[1], t + (kt[3] || 0.09)); o.frequency.exponentialRampToValueAtTime(kt[2], t + 0.35);
    const kv = vol * ((this.song && this.song.kickVol) || 1);
    g.gain.setValueAtTime(kv, t); g.gain.setValueAtTime(0.95 * kv, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + kd);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + kd + 0.02);
    Audio2.noiseHit(t, 0.012, out, 0.3, 'highpass', 2500);
  },
  // hardtek kick: a fast pitch dive into a long saturated tail (overdriven through its own shaper), plus a click
  hardKick(t, out, vol = 1) {
    const c = Audio2.ctx, o = c.createOscillator(), g = c.createGain(), ws = c.createWaveShaper(), post = c.createGain();
    if (!this.hkCurve) { const cv = Audio2.shapeCurve(1024, x => Math.tanh(5 * x) / Math.tanh(5)); this.hkCurve = cv; }
    ws.curve = this.hkCurve; post.gain.value = 0.42 * vol * ((this.song && this.song.kickVol) || 1);
    o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(62, t + 0.045); o.frequency.exponentialRampToValueAtTime(46, t + 0.26);
    g.gain.setValueAtTime(1.0, t); g.gain.setValueAtTime(0.9, t + 0.14); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    o.connect(g); g.connect(ws); ws.connect(post); post.connect(out); o.start(t); o.stop(t + 0.3);
    Audio2.noiseHit(t, 0.01, out, 0.38, 'highpass', 3000);
  },
  // 80s gated-reverb snare: tone + crack + a held noise body that is chopped off abruptly
  snare(t, out, vol = 0.8, gated = true) {
    const A = Audio2, c = A.ctx;
    A.osc('triangle', 210, t, 0.08, out, 0.32 * vol, 160);
    A.noiseHit(t, 0.1, out, 0.4 * vol, 'highpass', 1600, null, 0.5);
    if (!gated) return;
    const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = A.noise; fl.type = 'bandpass'; fl.frequency.value = 1900; fl.Q.value = 0.6;
    const gl = 0.2 + 0.25 * (60 / this.song.bpm - 0.4);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16 * vol, t + 0.01); g.gain.linearRampToValueAtTime(0.11 * vol, t + gl); g.gain.linearRampToValueAtTime(0.0001, t + gl + 0.015);
    s.connect(fl); fl.connect(g); g.connect(out); g.connect(this.snRev); s.start(t, Math.random()); s.stop(t + gl + 0.05);
  },
  clap(t, out, vol = 1) { const A = Audio2; for (let i = 0; i < 3; i++) A.noiseHit(t + i * 0.011, 0.03 + (i === 2 ? 0.12 : 0), out, 0.26 * vol, 'bandpass', 1300, null, 1.4); },
  hat(t, open, out, acc = 1) { const S = this.song || {}; acc *= S.hatGain || 1; Audio2.noiseHit(t, open ? S.ohatLen || 0.22 : S.hatLen || 0.035, out, (open ? 0.11 : 0.12) * acc, 'highpass', open ? 6500 : 8000, null, 0.5); },
  tom(t, f, out) { Audio2.osc('sine', f, t, 0.16, out, 0.4, f * 0.55); },
  metal(t, out) { const A = Audio2; A.osc('square', 523, t, 0.25, out, 0.04, 515); A.osc('square', 739, t, 0.25, out, 0.03, 730); A.noiseHit(t, 0.08, out, 0.12, 'bandpass', 3500, null, 8); },
  crash(t, out) { Audio2.noiseHit(t, 1.6, out, 0.2, 'highpass', 5000, 3000, 0.4); Audio2.noiseHit(t, 0.3, out, 0.15, 'bandpass', 3000, null, 0.8); },
  // white-noise riser + pitch sweep into the next downbeat, on the music bus (ducks with it)
  riser(t0, d0) {
    const A = Audio2, c = A.ctx, t = t0 || c.currentTime, d = d0 || Math.max(0.4, 60 / this.song.bpm * 2);
    A.noiseHit(t, d, this.layerG[2], 0.2, 'bandpass', 400, 6000, 1.2);
    A.osc('sawtooth', 110, t, d, this.layerG[2], 0.045, 880, d * 0.8);
  },
  // ---------------- synths ----------------
  // crystal lead: a bright square pluck doubled by a glassy FM bell an octave up, short and sparkling, into the delay
  // bright < 1 closes its filter (arc builds open it); song.leadDel scales the delay send
  crystal(t, f, len, out, vol = 1, bright = 1) {
    const A = Audio2, c = A.ctx, g = c.createGain(), fl = c.createBiquadFilter(), d = Math.max(0.09, Math.min(0.32, len * 1.4));
    let node = g; this.panFlip = -this.panFlip;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = this.panFlip * 0.2; g.connect(p); node = p; }
    node.connect(out);
    const ld = this.song && this.song.leadDel;
    if (ld != null) { const dg = c.createGain(); dg.gain.value = ld; g.connect(dg); dg.connect(this.delIn); } else g.connect(this.delIn);
    fl.type = 'lowpass'; fl.Q.value = 2; fl.frequency.setValueAtTime(9000 * bright, t); fl.frequency.exponentialRampToValueAtTime(Math.max(500, 2600 * bright), t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.075 * vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    const sq = c.createOscillator(); sq.type = 'square'; sq.frequency.value = f; const sqg = c.createGain(); sqg.gain.value = 0.55; sq.connect(sqg); sqg.connect(fl);
    const o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain(), og = c.createGain();
    o.type = 'sine'; o.frequency.value = f * 2; m.type = 'sine'; m.frequency.value = f * 7;
    mg.gain.setValueAtTime(f * 2.2, t); mg.gain.exponentialRampToValueAtTime(f * 0.08, t + d); m.connect(mg); mg.connect(o.frequency);
    og.gain.value = 0.7; o.connect(og); og.connect(fl); fl.connect(g);
    for (const x of [sq, o, m]) { x.start(t); x.stop(t + d + 0.02); }
  },
  // metal guitar: root + fifth + octave from detuned saws, driven hard into a clipper, then a speaker-cab style
  // band (high-pass 90 Hz, low-pass ~3.2 kHz with a mid scoop). muted = palm-muted: darker, short and tight.
  chug(t, f, dur, out, muted, gv = 1) {
    const A = Audio2, c = A.ctx;
    if (!this.gtrCurve) { const cv = Audio2.shapeCurve(2048, x => Math.tanh(9 * x) * 0.9 + 0.1 * Math.tanh(30 * x)); this.gtrCurve = cv; }
    const pre = c.createBiquadFilter(), drive = c.createGain(), ws = c.createWaveShaper(), hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), scoop = c.createBiquadFilter(), g = c.createGain();
    pre.type = 'lowpass'; pre.Q.value = 0.8;
    if (muted) { pre.frequency.setValueAtTime(2200, t); pre.frequency.exponentialRampToValueAtTime(520, t + 0.09); } else pre.frequency.setValueAtTime(5000, t);
    drive.gain.value = 3.2; ws.curve = this.gtrCurve; ws.oversample = '2x';
    hp.type = 'highpass'; hp.frequency.value = 110; lp.type = 'lowpass'; lp.frequency.value = 4800; lp.Q.value = 0.9;
    scoop.type = 'peaking'; scoop.frequency.value = 450; scoop.Q.value = 1.0; scoop.gain.value = -6;
    const pres = c.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 2400; pres.Q.value = 0.8; pres.gain.value = 9;
    const end = t + dur, vol = (muted ? 0.75 : 0.6) * gv;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.004);
    if (muted) g.gain.exponentialRampToValueAtTime(0.001, end); else { g.gain.setValueAtTime(vol * 0.85, end - 0.03); g.gain.linearRampToValueAtTime(0.0001, end); }
    pre.connect(drive); drive.connect(ws); ws.connect(hp); hp.connect(scoop); scoop.connect(pres); pres.connect(lp); lp.connect(g); g.connect(out);
    for (const [mul, det] of [[1, -9], [1, 9], [1.4983, -6], [1.4983, 6], [2, 0]]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * mul; o.detune.value = det + (Math.random() - 0.5) * 4;
      o.connect(pre); o.start(t); o.stop(end + 0.02);
    }
    // sub weight under the chug (bypasses the distortion)
    const so = c.createOscillator(), sg = c.createGain(); so.type = 'sine'; so.frequency.value = f / 2;
    sg.gain.setValueAtTime(0.0001, t); sg.gain.linearRampToValueAtTime(Math.max(0.0001, (this.song && this.song.gtrSub != null ? this.song.gtrSub : 0.1) * gv), t + 0.004); sg.gain.exponentialRampToValueAtTime(0.001, end + 0.04);
    so.connect(sg); sg.connect(out); so.start(t); so.stop(end + 0.06);
  },
  bass(t, f, dur, type, out, vol = 1) {
    const A = Audio2, c = A.ctx, g0 = c.createGain(), g = c.createGain(), fl = c.createBiquadFilter(); fl.type = 'lowpass';
    g0.gain.value = vol; g.connect(g0);
    const end = t + dur, os = [];
    if (type === 'sub') { // drain / drone: sine + soft triangle, slow swell
      os.push([c.createOscillator(), 'sine', f, 0, 1], [c.createOscillator(), 'triangle', f * 2, 0, 0.25]);
      fl.frequency.value = this.cf(700); fl.Q.value = 0.7;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.42, t + Math.min(0.12, dur * 0.3)); g.gain.setValueAtTime(0.38, t + dur * 0.75); g.gain.linearRampToValueAtTime(0.0001, end);
    } else if (type === 'reese') { // two detuned saws + sub, slow filter: the noir bass
      os.push([c.createOscillator(), 'sawtooth', f, -14, 0.5], [c.createOscillator(), 'sawtooth', f, 14, 0.5], [c.createOscillator(), 'sine', f / 2, 0, 0.7]);
      fl.Q.value = 1.5; fl.frequency.setValueAtTime(this.cf(260), t); fl.frequency.linearRampToValueAtTime(this.cf(700), t + dur * 0.5); fl.frequency.linearRampToValueAtTime(this.cf(320), end);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.03); g.gain.setValueAtTime(0.27, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, end);
    } else if (type === 'roll') { // hardtek rolling bass: saw + sine sub, short punchy pluck between kicks
      const rs = (this.song && this.song.rollSub) || [0.5, 0.45];
      os.push([c.createOscillator(), 'sawtooth', f, -6, 0.6], [c.createOscillator(), 'sawtooth', f, 6, 0.6], [c.createOscillator(), 'sine', f * rs[0], 0, rs[1]]);
      fl.Q.value = 5; fl.frequency.setValueAtTime(this.cf(2600), t); fl.frequency.exponentialRampToValueAtTime(this.cf(320), t + Math.max(0.04, dur * 0.9));
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.25, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, end);
    } else { // pulse / acid: saw + square sub-octave, plucky filter envelope
      const acid = type === 'acid';
      os.push([c.createOscillator(), 'sawtooth', f, 0, 1], [c.createOscillator(), 'square', f / 2, 0, 0.45]);
      fl.Q.value = acid ? 11 : 3;
      fl.frequency.setValueAtTime(this.cf(acid ? 300 : 220), t); fl.frequency.linearRampToValueAtTime(this.cf(acid ? 1800 + Math.random() * 1400 : 1300), t + 0.012); fl.frequency.exponentialRampToValueAtTime(this.cf(acid ? 220 : 260), end);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.005); g.gain.setValueAtTime(0.26, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.001, end);
    }
    for (const [o, ty, fr, det, v] of os) { o.type = ty; o.frequency.value = fr; o.detune.value = det; const og = c.createGain(); og.gain.value = v; o.connect(og); og.connect(fl); o.start(t); o.stop(end + 0.02); }
    fl.connect(g); g0.connect(out);
  },
  pad(t, freqs, dur, out, kind = 'saw') {
    const A = Audio2, c = A.ctx, choir = kind === 'choir';
    if (kind === 'dark') return this.darkPad(t, freqs, dur, out);
    const fl = c.createBiquadFilter(); fl.type = choir ? 'bandpass' : 'lowpass';
    if (choir) { fl.frequency.setValueAtTime(650, t); fl.frequency.linearRampToValueAtTime(1050, t + dur * 0.5); fl.frequency.linearRampToValueAtTime(700, t + dur); fl.Q.value = 2.2; }
    else { fl.Q.value = 1.2; fl.frequency.setValueAtTime(this.cf(600), t); fl.frequency.linearRampToValueAtTime(this.cf(2200), t + dur * 0.5); fl.frequency.linearRampToValueAtTime(this.cf(900), t + dur); }
    const lvl = (choir ? 0.1 : 0.05) * 3 / freqs.length;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(lvl, t + 0.4); g.gain.setValueAtTime(lvl, t + dur - 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6);
    fl.connect(g); g.connect(out);
    let side = -1;
    for (const f of freqs) for (const det of [-11, 11]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det + (choir ? Math.random() * 6 : 0);
      if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = side * 0.55; o.connect(p); p.connect(fl); } else o.connect(fl);
      side = -side; o.start(t); o.stop(t + dur + 0.7);
    }
  },
  // low dark pad: detuned saws plus a sub-octave square, through a low, slowly breathing resonant filter; it holds
  // across the bar line (each chord overlaps the next) so it reads as one continuous dark bed under the track
  darkPad(t, freqs, dur, out, gm = 1, open = 1) {
    const c = Audio2.ctx, fl = c.createBiquadFilter(), g = c.createGain(), lvl = gm * (this.song.padGain || 1) * 0.05 * 3 / freqs.length;
    fl.type = 'lowpass'; fl.Q.value = 4; fl.frequency.setValueAtTime(260 * open, t); fl.frequency.linearRampToValueAtTime(520 * open, t + dur * 0.6); fl.frequency.linearRampToValueAtTime(300 * open, t + dur + 0.3);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(lvl, t + 0.12); g.gain.setValueAtTime(lvl, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.35);
    fl.connect(g); g.connect(out); g.connect(this.rev);
    let side = -1;
    for (const f of freqs) for (const det of [-14, 0, 13]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = side * 0.6 * (det ? 1 : 0); o.connect(p); p.connect(fl); } else o.connect(fl);
      side = -side; o.start(t); o.stop(t + dur + 0.4);
    }
    const sq = c.createOscillator(), sg = c.createGain(); sq.type = 'square'; sq.frequency.value = freqs[0] / 2; sg.gain.value = this.song.padSub != null ? this.song.padSub : 0.5; sq.connect(sg); sg.connect(fl); sq.start(t); sq.stop(t + dur + 0.4);
  },
  // brass stab: a saw chord slammed through a fast filter envelope (Carpenter-style)
  stab(t, freqs, dur, out) {
    const A = Audio2, c = A.ctx, fl = c.createBiquadFilter(), g = c.createGain();
    fl.type = 'lowpass'; fl.Q.value = 2; fl.frequency.setValueAtTime(this.cf(400), t); fl.frequency.linearRampToValueAtTime(this.cf(3800), t + 0.02); fl.frequency.exponentialRampToValueAtTime(this.cf(700), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    fl.connect(g); g.connect(out); g.connect(this.delIn);
    for (const f of freqs) for (const det of [-8, 8]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(fl); o.start(t); o.stop(t + dur + 0.02); }
  },
  // arp voices: square pluck, bright saw, or a glassy FM "crystal" bell; alternately panned, into the delay
  arpNote(t, f, len, out, inst = 'square') {
    const A = Audio2, c = A.ctx, g = c.createGain();
    let node = g; this.panFlip = -this.panFlip;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = this.panFlip * 0.35; g.connect(p); node = p; }
    node.connect(out); g.connect(this.delIn);
    if (inst === 'glass') {
      const o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain();
      o.type = 'sine'; o.frequency.value = f; m.type = 'sine'; m.frequency.value = f * 3.5;
      mg.gain.setValueAtTime(f * 1.6, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.5);
      m.connect(mg); mg.connect(o.frequency); o.connect(g);
      g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.9);
      o.start(t); m.start(t); o.stop(t + 0.92); m.stop(t + 0.92); return;
    }
    const o = c.createOscillator(), fl = c.createBiquadFilter(); o.type = inst === 'saw' ? 'sawtooth' : 'square'; o.frequency.value = f;
    fl.type = 'lowpass'; fl.Q.value = 4; fl.frequency.setValueAtTime(this.cf(3600), t); fl.frequency.exponentialRampToValueAtTime(this.cf(500), t + Math.min(0.18, len));
    const d = Math.max(0.08, Math.min(0.22, len * 0.9));
    g.gain.setValueAtTime(0.055 * ((this.song && this.song.arpGain) || 1), t); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.connect(fl); fl.connect(g); o.start(t); o.stop(t + d + 0.02);
  },
  harp(t, f, out, vol = 0.07) { // harpsichord-ish pluck: bright saw through a fast-closing filter
    const A = Audio2, c = A.ctx, o = c.createOscillator(), fl = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.value = f; fl.type = 'lowpass'; fl.Q.value = 3; fl.frequency.setValueAtTime(5000, t); fl.frequency.exponentialRampToValueAtTime(600, t + 0.3);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.6);
    o.connect(fl); fl.connect(g); g.connect(out); g.connect(this.delIn); o.start(t); o.stop(t + 0.62);
  },
  strings(t, freqs, dur, out) { // slow-bowed ensemble: detuned saws, soft attack, gentle vibrato
    const A = Audio2, c = A.ctx;
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1500; fl.Q.value = 0.7;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.045, t + dur * 0.35); g.gain.setValueAtTime(0.045, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.4);
    const vib = c.createOscillator(); vib.frequency.value = 4.8; const vg = c.createGain(); vg.gain.value = 3; vib.connect(vg);
    fl.connect(g); g.connect(out);
    for (const f of freqs) for (const det of [-11, 0, 10]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; vg.connect(o.detune); o.connect(fl); o.start(t); o.stop(t + dur + 0.5); }
    vib.start(t); vib.stop(t + dur + 0.5);
  },
  violin(t, f, dur, out) { // solo bowed line with delayed vibrato
    const A = Audio2, c = A.ctx;
    const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 1500; fl.Q.value = 0.8;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07, t + Math.min(0.15, dur * 0.3)); g.gain.setValueAtTime(0.06, t + dur * 0.85); g.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.15);
    const vib = c.createOscillator(); vib.frequency.value = 5.6; const vg = c.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.012, t + Math.min(0.4, dur)); vib.connect(vg);
    for (const det of [-6, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; vg.connect(o.frequency); o.connect(fl); o.start(t); o.stop(t + dur + 0.2); }
    vib.start(t); vib.stop(t + dur + 0.2);
    fl.connect(g); g.connect(out); g.connect(this.delIn);
  },
  // lead: detuned saw pair + square an octave down, portamento from the last note, filter envelope, delayed vibrato
  lead(t, f, dur, out, glide = 0) {
    const A = Audio2, c = A.ctx;
    const from = glide && this.lastLeadF ? this.lastLeadF : f; this.lastLeadF = f;
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 3;
    fl.frequency.setValueAtTime(this.cf(1200), t); fl.frequency.linearRampToValueAtTime(this.cf(4200), t + 0.03); fl.frequency.setTargetAtTime(this.cf(2400), t + 0.05, 0.2);
    const lg = (this.song && this.song.leadGain) || 1, g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07 * lg, t + 0.015); g.gain.setValueAtTime(0.06 * lg, t + dur * 0.85); g.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.1);
    const vib = c.createOscillator(); vib.frequency.value = 5.4; const vg = c.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(18, t + Math.min(0.5, dur)); vib.connect(vg);
    for (const [ty, mul, det, v] of [['sawtooth', 1, -11, 0.5], ['sawtooth', 1, 11, 0.5], ['square', 0.5, 0, 0.35]]) {
      const o = c.createOscillator(), og = c.createGain(); o.type = ty; o.detune.value = det; og.gain.value = v;
      o.frequency.setValueAtTime(from * mul, t); if (from !== f) o.frequency.exponentialRampToValueAtTime(f * mul, t + glide);
      vg.connect(o.detune); o.connect(og); og.connect(fl); o.start(t); o.stop(t + dur + 0.12);
    }
    vib.start(t); vib.stop(t + dur + 0.12);
    fl.connect(g); g.connect(out); g.connect(this.delIn);
  }
};
// every one-shot entry point runs as a node group (see Audio2.group): its nodes are disconnected once it has finished
for (const k of ['play', 'ui', 'sting', 'lullaby', 'speak', 'grunt', 'lowAmmoTick']) { const f = Audio2[k]; Audio2[k] = function () { return Audio2.group(() => f.apply(Audio2, arguments)); }; }
for (const k of ['thunder', 'update', 'flyby', 'chirp', 'siren']) { const f = Ambience[k]; Ambience[k] = function () { return Audio2.group(() => f.apply(Ambience, arguments)); }; }
{ const f = Music.riser; Music.riser = function () { return Audio2.group(() => f.apply(Music, arguments)); }; }

// ---- event hooks: hit/kill feedback (dedupe in Audio2.play collapses double calls from other workers) ----
if (typeof Bus !== 'undefined') {
  Bus.on('hit', (e, dmg, crit) => Audio2.play('hitmarker', null, crit ? 0.7 : 0.45, crit ? 1.25 : 1));
  Bus.on('kill', () => Audio2.play('killconfirm', null, 0.6));
  Bus.on('headshot', () => Audio2.play('headshot', null, 0.8));
  Bus.on('slide', () => Audio2.play('slide', null, 0.6));
  Bus.on('dash', () => Audio2.play('dash', null, 0.7));
  Bus.on('multikill', n => { if (n >= 2) Audio2.sting('multikill'); });
}
