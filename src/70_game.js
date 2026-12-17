// ===================================================================
// Game: state machine, level loading, player control, combat, effects
// ===================================================================
const Game = {
  state: 'boot', level: null, scene: null, player: null, enemies: [], npcs: [], pickups: [], props: [], projs: [], parts: [], floaters: [], lights: [],
  flags: {}, rep: {}, quests: {}, stats: { kills: 0, time: 0 }, msgs: [], difficulty: 1, pendingMusic: null, flashSky: 0, glitch: 0, shake: 0,
  settings: { v: 2, fov: 112, sens: 1, master: 0.85, music: 0.35, sfx: 0.9, solid: false, invert: false, detail: 1, edges: true },
  explored: null, flow: null, flowFrom: -1, flowT: 0, endingKind: null, t: 0,

  diffMul() { return [{ hp: 0.75, dmg: 0.6 }, { hp: 1, dmg: 1 }, { hp: 1.25, dmg: 1.4 }][this.difficulty]; },
  wantsPointerLock() { return this.state === 'play'; },
  setState(s) {
    const prev = this.state; this.state = s;
    if (s === 'play') { Input.requestLock(R.renderer.domElement); }
    else if (prev === 'play') { Input.releaseLock(); }
  },
  openPause() { if (this.state === 'play') { this.setState('pause'); UIS.menuSel = 0; } },

  init() {
    R.init(); VM.init();
    Input.init(R.renderer.domElement);
    const s = Store.get('settings'); if (s) { if (!s.v) { s.v = 2; s.music = Math.min(s.music ?? 0.35, 0.35); } Object.assign(this.settings, s); }
    this.applySettings();
    this.loadLevel('rustline', { preview: true });
    this.setState('title');
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      try { this.frame(dt); } catch (e) { console.error(e); this.lastError = e; }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    document.getElementById('boot').style.display = 'none';
  },
  applySettings() {
    Audio2.vol.master = this.settings.master; Audio2.vol.music = this.settings.music; Audio2.vol.sfx = this.settings.sfx; Audio2.vol.voice = Math.min(1.6, this.settings.sfx * 1.5 + 0.1);
    Audio2.setVolumes(); R.solid = this.settings.solid ? 1 : 0; R.post.uniforms.uEdge.value = this.settings.edges ? 1 : 0;
    if (R._det !== this.settings.detail) R.resize(); else R.applyFov();
    Store.set('settings', this.settings);
  },

  // ---------------- new game / save ----------------
  newPlayer(cfg) {
    const bg = BACKGROUNDS.find(b => b.id === cfg.bg);
    const p = {
      name: cfg.name || 'RUNNER', bg: bg.id, stats: Object.assign({}, cfg.stats), level: 1, xp: 0, statPoints: 0, perkPoints: 0, perks: [],
      hp: 100, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0, pitch: 0,
      weapons: [], cur: 0, armor: { body: bg.armor, head: null }, armorOwned: [bg.armor], items: {}, ammo: { bullets: 48, shells: 12, cells: 0, grenades: 0, gel: 0 }, creds: 60,
      ability: bg.ability, abilityCd: 0, mutated: false, antitox: 0, stimT: 0, berserk: 0, secondUsed: false, dead: false
    };
    for (const w of bg.start) p.weapons.push({ id: w, q: 1, mag: WEAPONS[w].mag || 0 });
    for (const k in bg.items) p.items[k] = bg.items[k];
    return p;
  },
  startNew(cfg) {
    this.flags = {}; this.rep = { lantern: 0, ward: 0, bloom: 0 }; this.quests = {}; this.stats = { kills: 0, time: 0 }; this.msgs = [];
    this.difficulty = cfg.diff;
    this.player = this.newPlayer(cfg);
    this.player.hp = P.maxHp();
    this.loadLevel('rustline');
  },
  snapshot() {
    return JSON.parse(JSON.stringify({ player: this.player, flags: this.flags, rep: this.rep, quests: this.quests, stats: this.stats, difficulty: this.difficulty, level: this.level.def.id, v: 1 }));
  },
  save() { if (this.levelSnap) Store.set('save', this.levelSnap); },
  loadSave(s) {
    this.player = JSON.parse(JSON.stringify(s.player)); this.flags = s.flags; this.rep = s.rep; this.quests = s.quests; this.stats = s.stats; this.difficulty = s.difficulty;
    this.player.dead = false; this.player.hp = Math.max(this.player.hp, P.maxHp() * 0.6); this.msgs = [];
    this.loadLevel(s.level, { fromSave: true });
  },

  // ---------------- level loading ----------------
  loadLevel(id, opts = {}) {
    if (this.scene) { this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); }); }
    const def = LEVELS[id];
    this.scene = new THREE.Scene(); R.scene = this.scene;
    this.level = new Level(def);
    this.level.build(this.scene);
    Decor.build(this.level, this.scene);
    Life.setup(this.level, this.scene);
    if (def.sky) this.scene.add(R.makeSky(def.sky));
    Weather.setup(this.level, this.scene);
    R.exposure.value = def.exposure || 2.6; R.fog.color.value.setHex(def.fog.color); R.fog.near.value = def.fog.near * VIEW_K; R.fog.far.value = def.fog.far * VIEW_K;
    if (!R.particles) R.initParticles(1200);
    this.scene.add(R.particles);
    this.enemies = []; this.npcs = []; this.pickups = []; this.props = []; this.projs = []; this.parts = []; this.floaters = []; this.lights = [];
    this.explored = new Uint8Array(this.level.w * this.level.h);
    this.flow = new Int16Array(this.level.w * this.level.h); this.flowFrom = -1;
    this.preview = !!opts.preview;
    let start = { x: 2.5, y: 2.5 };
    for (const mk of this.level.marks) {
      const m = mk.m, x = mk.x + 0.5, y = mk.y + 0.5;
      if (m.player) { start = { x, y }; continue; }
      if (m.prop) { this.props.push(new Prop(x, y, m)); continue; }
      if (this.preview) { if (m.npc && hash(mk.x, mk.y) < 0.6) this.npcs.push(new NPC(m.npc, x, y)); continue; }
      if (m.npc) { if (!this.flags[m.npc + '_gone'] && !(m.npc === 'hush2' && !this.flags.hush_saved && !this.flags.hush_done && false)) this.npcs.push(new NPC(m.npc, x, y)); continue; }
      if (m.enemy) {
        if (m.tag === 'rotter' && this.flags.saint_dead === undefined && false) continue;
        const e = this.spawnEnemy(m.enemy, x, y, { tag: m.tag });
        if (id === 'rustline' && mk.y < 7 && mk.x < 14) e.alley = true;
        continue;
      }
      if (m.boss) {
        if (m.boss === 'mother' && (this.flags.mother_killed)) continue;
        const e = this.spawnEnemy(m.boss, x, y, {});
        e.dormant = true; if (this.flags.mother_calm) e.friendly = true;
        continue;
      }
      if (m.item && this.flags['got_' + m.item]) continue;
      if (m.weapon && this.flags['got_w_' + id + mk.x + '_' + mk.y]) continue;
      const pk = this.spawnPickup(x, y, m);
      if (m.weapon) pk.uniq = 'got_w_' + id + mk.x + '_' + mk.y;
    }
    this.spawnCrowd(id, start);
    for (const d of this.level.doors) if (d.lock && this.flags[d.lock]) d.lock = null;
    if (this.player && !this.preview) {
      const p = this.player;
      p.x = start.x; p.y = start.y; p.z = this.level.floorAt(p.x, p.y); p.vx = p.vy = p.vz = 0;
      p.a = this.startAngle(start.x, start.y); p.pitch = 0; p.secondUsed = false; p.dead = false;
      this.levelSnap = this.snapshot();
      this.save();
      this.setState('intro_card'); this.cardT = 0;
      Story.onEnterLevel(id);
    } else {
      this.cam = { x: 6, y: 14.5, a: 0 };
    }
    Music.play(this.preview ? 'title' : def.music);
    if (Audio2.ready) Ambience.start(this.preview ? 'rain' : def.ambience, def.emitters || this.level.emitters);
  },
  startAngle(x, y) {
    let best = 0, bd = -1;
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; const r = this.level.rayDist(x, y, Math.cos(a), Math.sin(a), 20); if (r.d > bd) { bd = r.d; best = a; } }
    return best;
  },
  spawnCrowd(id, start) {
    const n = { rustline: 9, market: 16, drain: 3 }[id] || 0; if (!n) return;
    const L = this.level; let made = 0;
    for (let k = 0; k < 600 && made < n; k++) {
      const tx = Math.floor(rand(1, L.w - 1)), ty = Math.floor(rand(1, L.h - 1));
      const t = L.T(tx, ty);
      if (t.solid || t.hurt || t.liquid || t.doorRef || t.exit) continue;
      const x = tx + 0.5, y = ty + 0.5;
      if (dist2(x, y, start.x, start.y) < 4) continue;
      if (this.enemies.some(e => dist2(x, y, e.x, e.y) < 7)) continue;
      if (this.npcs.some(o => dist2(x, y, o.x, o.y) < 1.5)) continue;
      const key = 'walker_' + id + '_' + made;
      this.npcs.push(new NPC(key, x, y, makeWalkerDef(key)));
      made++;
    }
  },
  spawnEnemy(type, x, y, opts = {}) { const e = new Enemy(type, x, y, opts); this.enemies.push(e); return e; },
  spawnPickup(x, y, data) { const p = new Pickup(x, y, data); this.pickups.push(p); return p; },
  spawnProj(o) { o.life = o.life || 5; o.hit = new Set(); this.projs.push(o); },

  // ---------------- per frame ----------------
  frame(dt) {
    this.t += dt; R.time.value += dt;
    UI.clear();
    const st = this.state;
    if (st === 'play') this.update(dt);
    else if (st === 'dialogue') { Dialog.update(dt); this.updateWorld(dt * 0.0); }
    else if (st === 'intro_card') { this.cardT += dt; if (this.cardT > 3.2 || (this.cardT > 0.6 && (Input.hit('Space') || Input.hit('Enter') || Input.clicked[0]))) this.setState('play'); }
    else if (st === 'dead') { this.updateWorld(dt * 0.3); }
    if (this.preview) this.titleCam(dt); else if (this.player) this.updateCamera(dt);
    this.updateFx(st === 'play' || st === 'dead' ? dt : 0);
    this.updateLights(dt);
    // screen tint decay
    R.tintAmt = Math.max(0, R.tintAmt - dt * 1.8);
    if (this.level) { const lt = this.player && !this.preview ? this.level.T(this.player.x, this.player.y) : null; const out = !lt || lt.c === null || lt.c === undefined; this.rainK = lerp(this.rainK ?? 1, out ? 1 : 0, Math.min(1, dt * 4)); R.rain = 0; Weather.update(dt); Life.update(dt); }
    this.glitch = Math.max(0, this.glitch - dt * 1.5);
    R.post.uniforms.uGlitch.value = this.glitch;
    if (this.flashSky > 0) { this.flashSky -= dt * 2; R.post.uniforms.uBright.value = 1 + Math.max(0, this.flashSky) * 0.6; } else R.post.uniforms.uBright.value = 1;
    VM.update(dt);
    UIS.draw(dt);
    R.render();
    Input.endFrame();
  },
  titleCam(dt) {
    const c = this.cam; c.a += dt * 0.08;
    const x = 22 + Math.sin(c.a * 0.7) * 14, y = 14.5;
    R.camera.position.set(x, 0.7, y);
    R.camera.rotation.set(0.05, -(Math.sin(c.a * 0.5) * 0.9) - Math.PI / 2 + Math.PI, 0);
    Audio2.listener = { x, y, a: 0 };
    for (const n of this.npcs) n.update(dt);
    for (const p of this.props) p.update(dt);
  },
  updateCamera(dt) {
    const p = this.player;
    const bob = p.bobAmt || 0;
    const sh = this.shake > 0 ? this.shake : 0; this.shake = Math.max(0, this.shake - dt * 3);
    R.camera.position.set(p.x + rand(-1, 1) * sh * 0.05, p.z + 0.62 + Math.sin(p.bob || 0) * 0.022 * bob - (p.landK || 0) * 0.11 + (p.dead ? -0.45 : 0), p.y + rand(-1, 1) * sh * 0.05);
    R.camera.rotation.set(p.pitch + (p.dead ? 0.3 : 0), -p.a - Math.PI / 2, p.dead ? 0.4 : (p.roll || 0));
    Audio2.listener = { x: p.x, y: p.y, a: p.a };
  },

  update(dt) {
    const p = this.player;
    this.stats.time += dt;
    // hotkeys to screens
    if (Input.hit('Escape')) { this.openPause(); return; }
    if (Input.hit('KeyI')) { this.setState('inventory'); UIS.invSel = 0; Audio2.ui('open'); return; }
    if (Input.hit('KeyC')) { this.setState('character'); Audio2.ui('open'); return; }
    if (Input.hit('KeyJ')) { this.setState('journal'); Audio2.ui('open'); return; }
    if (Input.hit('Tab') || Input.hit('KeyM')) { this.setState('map'); Audio2.ui('open'); return; }
    if (Input.hit('KeyG')) { this.settings.solid = !this.settings.solid; this.applySettings(); this.msg('Render mode: ' + (this.settings.solid ? 'Solid Glyphs' : 'Glyphs'), 0x80e0ff); }
    this.updatePlayer(dt);
    this.updateWorld(dt);
  },

  updatePlayer(dt) {
    const p = this.player, L = this.level;
    if (p.dead) return;
    const sens = 0.0022 * this.settings.sens;
    p.a += Input.mouseDX * sens;
    p.pitch = clamp(p.pitch - Input.mouseDY * sens * (this.settings.invert ? -1 : 1), -1.15, 1.15);
    if (Input.keys['ArrowLeft']) p.a -= dt * 2.4;
    if (Input.keys['ArrowRight']) p.a += dt * 2.4;
    let fx = 0, fy = 0;
    if (Input.keys['KeyW'] || Input.keys['ArrowUp']) fy += 1;
    if (Input.keys['KeyS'] || Input.keys['ArrowDown']) fy -= 1;
    if (Input.keys['KeyA']) fx -= 1;
    if (Input.keys['KeyD']) fx += 1;
    const cs = Math.cos(p.a), sn = Math.sin(p.a);
    let mx = cs * fy - sn * fx, my = sn * fy + cs * fx;
    const ml = Math.hypot(mx, my); if (ml > 0) { mx /= ml; my /= ml; }
    const t = L.T(p.x, p.y);
    let sp = P.speed() * (Input.keys['ShiftLeft'] || Input.keys['ShiftRight'] ? 1.45 : 1) * (t.slow || 1);
    // ---- jumping & bunny hopping (Quake-style air strafing) ----
    const fz0 = L.floorAt(p.x, p.y);
    const grounded = p.z <= fz0 + 0.02 && (p.vz || 0) <= 0;
    p.jumpBuf = Math.max(0, (p.jumpBuf || 0) - dt);
    if (Input.hit('Space')) p.jumpBuf = 0.16;
    p.groundT = grounded ? (p.groundT || 0) + dt : 0;
    if (!grounded) p.airTop = Math.max(p.airTop ?? p.z, p.z);
    const baseSp = P.speed() * (t.slow || 1);
    if (grounded && (p.jumpBuf > 0 || Input.keys['Space'])) {
      p.vz = 5.3; p.jumpBuf = 0; p.groundT = 0; p.airTop = p.z;
      const hs = Math.hypot(p.vx, p.vy);
      if (hs > baseSp * 0.6) { const k = Math.min(1.06, baseSp * 2.1 / hs); p.vx *= k; p.vy *= k; } // small gain per chained hop
      Audio2.play('jump', null, 0.55); p.landK = -0.25;
    } else if (grounded && p.groundT > 0.045) {
      // ground: accelerate + friction (skipped for the first frames after landing so hops chain)
      const acc = 14;
      p.vx += (mx * sp - p.vx) * Math.min(1, dt * acc);
      p.vy += (my * sp - p.vy) * Math.min(1, dt * acc);
    } else if (!grounded) {
      // air: only add speed along wishdir up to a small cap -> strafe + turn builds speed
      if (ml > 0) {
        const cur = p.vx * mx + p.vy * my, add = sp * 0.32 - cur;
        if (add > 0) { const a = Math.min(add, sp * 11 * dt); p.vx += mx * a; p.vy += my * a; }
      }
      const hs = Math.hypot(p.vx, p.vy), cap = baseSp * 2.2;
      if (hs > cap) { p.vx *= cap / hs; p.vy *= cap / hs; }
    }
    if (p.kx) { p.vx += p.kx; p.vy += p.ky; p.kx = p.ky = 0; }
    const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
    if (this.canStand(nx, p.y, 0.22, p.z, null)) p.x = nx; else p.vx *= 0.2;
    if (this.canStand(p.x, ny, 0.22, p.z, null)) p.y = ny; else p.vy *= 0.2;
    // bump-open doors
    if (ml > 0) { const d = L.doorAt(Math.floor(p.x + mx * 0.5), Math.floor(p.y + my * 0.5)); if (d && d.target === 0 && !d.lock) this.openDoor(d); }
    // vertical
    const fz = L.floorAt(p.x, p.y);
    if (fz > p.z && (p.vz || 0) <= 0) p.z = Math.min(fz, p.z + dt * 4.5);
    else {
      p.vz = (p.vz || 0) - 14 * dt; p.z += p.vz * dt;
      if (p.z <= fz) {
        const impact = -p.vz;
        if (impact > 2.2) { Audio2.play('land', null, clamp(impact / 9, 0.25, 1.1), clamp(1.2 - impact / 20, 0.7, 1.1)); p.landK = clamp(impact / 9, 0.15, 1); }
        const drop = (p.airTop ?? fz) - fz;
        if (drop > 2.5) this.hurtPlayer((drop - 2.5) * 12, 'phys', null, true);
        p.airTop = undefined; p.z = fz; p.vz = 0;
      }
    }
    p.landK = lerp(p.landK || 0, 0, Math.min(1, dt * 7));
    // bob & footsteps
    const spd = Math.hypot(p.vx, p.vy);
    p.bobAmt = p.z > fz + 0.02 ? lerp(p.bobAmt || 0, 0, Math.min(1, dt * 8)) : clamp(spd / 3.3, 0, 1.5);
    const prevB = p.bob || 0; p.bob = prevB + dt * spd * 3.2;
    if (p.z <= fz + 0.02 && Math.floor(prevB / Math.PI) !== Math.floor(p.bob / Math.PI) && spd > 0.5) Audio2.play('step_' + (t.step || (t.c === null ? 'concrete' : 'concrete')), null, 0.6);
    p.roll = lerp(p.roll || 0, -fx * 0.012, dt * 6);
    // hazards
    if (t.hurt && p.z <= fz + 0.05) { p.hurtT = (p.hurtT || 0) + dt; if (p.hurtT > 0.5) { p.hurtT = 0; this.hurtPlayer(t.hurt, 'toxic', null, true); Audio2.play('sizzle', null, 0.5); } }
    // explore
    const px = Math.floor(p.x), py = Math.floor(p.y);
    for (let y = py - 5; y <= py + 5; y++) for (let x = px - 6; x <= px + 6; x++) if (x >= 0 && y >= 0 && x < L.w && y < L.h) this.explored[y * L.w + x] = 1;
    // timers
    p.abilityCd = Math.max(0, p.abilityCd - dt);
    p.antitox = Math.max(0, p.antitox - dt); p.berserk = Math.max(0, p.berserk - dt);
    if (p.stimT > 0) { p.stimT -= dt; this.heal(P.maxHp() * 0.1 * dt, true); }
    const regen = (p.armor.head && ARMOR[p.armor.head].regen || 0) + (p.mutated ? 0.8 : 0) + (P.stat('VIT') >= 7 ? 0.5 : 0);
    if (regen && p.hp < P.maxHp()) p.hp = Math.min(P.maxHp(), p.hp + regen * dt);
    if (p.hp < P.maxHp() * 0.3) { p.heartT = (p.heartT || 0) - dt; if (p.heartT <= 0) { p.heartT = 0.6 + p.hp / P.maxHp() * 2; Audio2.play('heart', null, 0.8); } }
    // weapons
    Weap.update(dt);
    // ability
    if (Input.hit('KeyQ')) this.useAbility();
    if (Input.hit('KeyH')) { if (!this.useItem('medkit')) this.useItem('stim'); }
    // interact
    this.interactTarget = this.findInteract();
    if (Input.hit('KeyE')) this.interact();
    // exits
    if (t.exit && !this.preview) this.exitTo(t.exit);
    // flow field
    this.flowT -= dt;
    const pt = py * L.w + px;
    if (pt !== this.flowFrom && this.flowT <= 0) { this.computeFlow(px, py); this.flowT = 0.3; }
    // music intensity
    let fighting = 0; for (const e of this.enemies) if (!e.dead && e.state !== 'idle' && e.hostile && dist2(e.x, e.y, p.x, p.y) < 14) fighting++;
    const boss = this.enemies.find(e => e.boss && !e.dead && !e.dormant);
    Music.setIntensity(boss ? 1 : clamp(fighting / 3, 0, 1));
  },

  updateWorld(dt) {
    if (dt <= 0) return;
    this.level.updateDoors(dt);
    for (const e of this.enemies) e.update(dt);
    for (const n of this.npcs) n.update(dt);
    for (const pk of this.pickups) pk.update(dt);
    for (const pr of this.props) pr.update(dt);
    this.enemies = this.enemies.filter(e => !e.remove);
    this.pickups = this.pickups.filter(e => !e.remove);
    this.props = this.props.filter(e => !e.remove);
    this.updateProjs(dt);
    Ambience.update();
  },

  // ---------------- collision ----------------
  canStand(x, y, r, z, self) {
    const L = this.level;
    for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
      const st = !self && L.T(tx, ty); if (st && st.solid && st.low && z >= st.h - 0.03) continue; // player can stand on low crates once above them
      if (L.blocked(tx, ty, z, !!self, self && self.fly)) {
        const cx = clamp(x, tx, tx + 1), cy = clamp(y, ty, ty + 1);
        if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) return false;
      }
    }
    for (const pr of this.props) if (pr.solid && !pr.dead) { if ((x - pr.x) ** 2 + (y - pr.y) ** 2 < (r + pr.r) ** 2) return false; }
    if (!self) {
      for (const e of this.enemies) if (!e.dead && !e.fly) { if ((x - e.x) ** 2 + (y - e.y) ** 2 < (r + e.r * 0.8) ** 2) return false; }
      for (const n of this.npcs) { if ((x - n.x) ** 2 + (y - n.y) ** 2 < (r + n.r) ** 2) return false; }
    } else {
      const p = this.player;
      if (p && !p.dead && (x - p.x) ** 2 + (y - p.y) ** 2 < (r + 0.2) ** 2) return false;
      for (const n of this.npcs) { if (n !== self && (x - n.x) ** 2 + (y - n.y) ** 2 < (r + n.r) ** 2) return false; }
    }
    return true;
  },
  entitiesNear(x, y, r) {
    const p = this.player;
    if (p && dist2(p.x, p.y, x, y) < r) return true;
    for (const e of this.enemies) if (!e.dead && dist2(e.x, e.y, x, y) < r) return true;
    return false;
  },
  computeFlow(px, py) {
    const L = this.level, W = L.w, H = L.h, f = this.flow;
    f.fill(32767);
    const q = new Int32Array(W * H); let qh = 0, qt = 0;
    const s = py * W + px; f[s] = 0; q[qt++] = s; this.flowFrom = s;
    while (qh < qt) {
      const c = q[qh++], cx = c % W, cy = (c / W) | 0, cd = f[c];
      if (cd > 60) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = ny * W + nx; if (f[n] <= cd + 1) continue;
        const t = L.T(nx, ny); if (t.solid) continue;
        if (t.doorRef && t.doorRef.lock) continue;
        f[n] = cd + 1; q[qt++] = n;
      }
    }
  },
  flowDir(x, y) {
    const L = this.level, W = L.w, tx = Math.floor(x), ty = Math.floor(y);
    const cur = this.flow[ty * W + tx];
    if (cur === undefined || cur >= 32767) return null;
    let best = cur, bx = 0, by = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const nx = tx + dx, ny = ty + dy;
      if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h) continue;
      if (dx && dy && (L.T(tx + dx, ty).solid || L.T(tx, ty + dy).solid)) continue;
      const v = this.flow[ny * W + nx];
      if (v < best) { best = v; bx = dx; by = dy; }
    }
    if (best === cur) return null;
    const tgx = tx + bx + 0.5 - x, tgy = ty + by + 0.5 - y, l = Math.hypot(tgx, tgy) || 1;
    return [tgx / l, tgy / l];
  },

  // ---------------- doors / interaction / exits ----------------
  openDoor(d, byEnemy = false) {
    if (d.lock) {
      if (byEnemy) return false;
      if (this.hasItem(d.lock) || this.flags[d.lock]) { d.lock = null; this.msg('Unlocked.', 0x80ff80); Audio2.play('key'); }
      else if (d.hack && P.check('TEC', d.hack)) {
        d.lock = null; this.msg(`[TEC ${d.hack}] Lock bypassed.`, 0x60e0ff); Audio2.play('hack'); this.gainXp(40);
        if (d.t.door.lock === 'rot_door') Game.flags.rot_door = true;
        if (d.t.door.lock === 'hatch_open') { Game.flags.hatch_open = true; Story.quest('drain', 'key'); }
      }
      else { if (!this._lockMsgT || this.t - this._lockMsgT > 1.5) { this.msg(d.msg || 'Locked.', 0xff8060); Audio2.play('locked', { x: d.x + 0.5, y: d.y + 0.5 }); this._lockMsgT = this.t; } return false; }
    }
    if (d.target === 0) { d.target = 1; d.timer = 0; Audio2.play('door', { x: d.x + 0.5, y: d.y + 0.5 }, 0.9); }
    return true;
  },
  openLockedDoorsByFlag(flag) { for (const d of this.level.doors) if (d.lock === flag) { d.lock = null; } },
  findInteract() {
    const p = this.player; let best = null, bd = 1.7;
    const consider = (e, label, kind) => {
      const d = dist2(p.x, p.y, e.x, e.y); if (d > bd) return;
      const ang = Math.abs(angDiff(p.a, Math.atan2(e.y - p.y, e.x - p.x)));
      if (ang > 0.7 && d > 0.7) return;
      best = { e, label, kind }; bd = d;
    };
    for (const n of this.npcs) consider(n, 'Talk to ' + n.name, 'npc');
    for (const pr of this.props) if (pr.propId === 'terminal') consider(pr, 'Use terminal', 'term');
    for (const e of this.enemies) if (e.dormant && !e.dead) { const d = dist2(p.x, p.y, e.x, e.y); if (d < 4.2) best = { e, label: e.friendly ? 'The Mother sleeps' : 'Approach the Bloom Mother', kind: 'mother' }; }
    if (!best) {
      const fx = Math.floor(p.x + Math.cos(p.a) * 0.9), fy = Math.floor(p.y + Math.sin(p.a) * 0.9);
      const d = this.level.doorAt(fx, fy);
      if (d && d.open < 0.5) best = { d, label: d.lock ? 'Locked door' : 'Open door', kind: 'door' };
    }
    return best;
  },
  interact() {
    const it = this.interactTarget; if (!it) return;
    if (it.kind === 'npc') { const D = DIALOGS[it.e.npc] || DIALOGS[it.e.D.dialog]; if (D) { it.e.flash = 0.3; Dialog.speaker = it.e; it.e.talkT = 0.6; Dialog.open(D(), it.e); } }
    else if (it.kind === 'term') { Audio2.play('hack', it.e, 0.4); Story.terminal(it.e.data.id); }
    else if (it.kind === 'mother') { if (!it.e.friendly) Dialog.open(DIALOGS.mother(), it.e); }
    else if (it.kind === 'door') this.openDoor(it.d);
  },
  exitTo(id) {
    if (this.exiting) return; this.exiting = true;
    this.msg('Entering ' + LEVELS[id].name + '...', 0xffd040);
    setTimeout(() => { this.exiting = false; this.loadLevel(id); }, 300);
  },

  // ---------------- player resources ----------------
  msg(text, col = 0xd8f0ff) { this.msgs.push({ text, col, t: 0 }); if (this.msgs.length > 6) this.msgs.shift(); },
  floater(x, y, z, text, col) { this.floaters.push({ x, y, z, text: String(text), col, t: 0 }); },
  gainXp(n) {
    const p = this.player; if (!p) return;
    p.xp += n;
    while (p.xp >= P.xpNext(p.level)) {
      p.xp -= P.xpNext(p.level); p.level++; p.statPoints += 1; p.perkPoints += 1;
      p.hp = P.maxHp();
      this.msg(`LEVEL UP! Level ${p.level}. Press C to spend points.`, 0xffd040);
      Audio2.play('levelup'); R.tint = [1, 0.85, 0.3]; R.tintAmt = 0.5;
    }
  },
  heal(n, silent = false) { const p = this.player; const m = P.maxHp(); const before = p.hp; p.hp = Math.min(m, p.hp + n); if (!silent && p.hp > before) { R.tint = [0.3, 1, 0.5]; R.tintAmt = 0.3; } },
  addCreds(n) { this.player.creds += n; this.msg(`+${n} creds`, 0xffe070); Audio2.play('creds'); },
  addAmmo(t, n) { const p = this.player; p.ammo[t] = Math.min(P.ammoMax(t), (p.ammo[t] || 0) + n); },
  hasItem(id) { return (this.player.items[id] || 0) > 0; },
  giveItem(id, n = 1) { const p = this.player; p.items[id] = (p.items[id] || 0) + n; this.msg(`Got ${ITEMS[id].name}${n > 1 ? ' x' + n : ''}`, 0x80ff80); },
  takeItem(id, n = 1) { const p = this.player; p.items[id] = Math.max(0, (p.items[id] || 0) - n); if (!p.items[id]) delete p.items[id]; },
  giveWeapon(id, q = 1) {
    const p = this.player;
    const w = { id, q, mag: WEAPONS[id].mag || 0 };
    p.weapons.push(w);
    this.msg(`Got ${P.weaponName(w)}`, QUALITY[q].col);
    if (!P.meetsReq(WEAPONS[id].req)) this.msg(`(Needs ${P.reqText(WEAPONS[id].req)} to use well)`, 0xffa060);
    Audio2.play('pickup');
  },
  collect(d) {
    const p = this.player;
    if (d.ammo) {
      if (p.ammo[d.ammo] >= P.ammoMax(d.ammo)) return false;
      const n = Math.round(d.n * (P.has('scav') ? 1.5 : 1));
      this.addAmmo(d.ammo, n); this.msg(`+${n} ${AMMO[d.ammo].name}`, AMMO[d.ammo].color); Audio2.play('ammo'); return true;
    }
    if (d.creds) { this.addCreds(Math.round(d.creds * (P.has('scav') ? 1.5 : 1))); return true; }
    if (d.weapon) {
      this.giveWeapon(d.weapon, d.q ?? 1);
      if (WEAPONS[d.weapon].ammo) this.addAmmo(WEAPONS[d.weapon].ammo, Math.ceil((WEAPONS[d.weapon].mag || 10) * 0.5));
      if (d.uniq) this.flags[d.uniq] = true;
      return true;
    }
    if (d.armor) {
      if (p.armorOwned.includes(d.armor)) { this.addCreds(Math.round(ARMOR[d.armor].price * 0.3)); return true; }
      p.armorOwned.push(d.armor); this.msg(`Got ${ARMOR[d.armor].name} (equip in Inventory: I)`, 0x80c0ff); Audio2.play('armor'); return true;
    }
    if (d.item) {
      const I = ITEMS[d.item];
      this.giveItem(d.item, 1); Audio2.play(I.type === 'key' ? 'key' : d.item === 'medkit' || d.item === 'stim' ? 'health' : 'pickup');
      if (I.type === 'key') this.flags['got_' + d.item] = true;
      Story.onPickup(d.item);
      return true;
    }
    return false;
  },
  useItem(id) {
    const p = this.player; if (!this.hasItem(id)) return false;
    const fm = P.has('fieldmed') ? 1.5 : 1, med = p.bg === 'medic' ? 1.25 : 1;
    if (id === 'medkit') { if (p.hp >= P.maxHp()) { this.msg('Already at full health.', 0xa0a0a0); return true; } this.heal(45 * fm * med); Audio2.play('health'); }
    else if (id === 'stim') { if (p.hp >= P.maxHp()) { this.msg('Already at full health.', 0xa0a0a0); return true; } this.heal(20 * fm * med); Audio2.play('stim'); }
    else if (id === 'antitox') { p.antitox = 10; p.dotT = 0; Audio2.play('drink'); this.msg('Toxins purged. Immune for 10s.', 0xb0ff40); }
    else if (id === 'battery') { p.abilityCd = 0; Audio2.play('ability'); this.msg('Ability recharged.', 0x60e0ff); }
    else return false;
    this.takeItem(id); return true;
  },
  useAbility() {
    const p = this.player;
    const ab = p.mutated && (Input.keys['ShiftLeft'] || p.ability === 'spore') ? 'spore' : p.ability;
    if (p.abilityCd > 0) { Audio2.ui('error'); return; }
    const cdm = P.cdMul();
    p.abilityCd = ABILITIES[ab].cd * cdm;
    Audio2.play('ability');
    if (ab === 'flashbang') {
      Audio2.play('flash'); R.tint = [1, 1, 1]; R.tintAmt = 0.8;
      for (const e of this.enemies) if (!e.dead && dist2(e.x, e.y, p.x, p.y) < 9 && Math.abs(angDiff(p.a, Math.atan2(e.y - p.y, e.x - p.x))) < 1.1 && this.level.los(p.x, p.y, p.z + 0.6, e.x, e.y, e.z + e.h * 0.6)) { e.stun = e.boss ? 0.8 : 3; e.alert(); }
      this.addLight(p.x + Math.cos(p.a) * 2, p.y + Math.sin(p.a) * 2, p.z + 0.6, 0xffffff, 8, 0.4);
    } else if (ab === 'stim') { p.stimT = 4; Audio2.play('stim'); R.tint = [0.3, 1, 0.6]; R.tintAmt = 0.4; }
    else if (ab === 'overload') {
      Audio2.play('zap'); Audio2.play('arc');
      this.ring(p.x, p.y, p.z + 0.5, [0.4, 0.9, 1], 4);
      this.addLight(p.x, p.y, p.z + 0.6, 0x40c0ff, 7, 0.5);
      for (const e of this.enemies) if (!e.dead && dist2(e.x, e.y, p.x, p.y) < 4.5) { e.damage((35 + P.stat('TEC') * 6) * (e.T.robot ? 2.5 : 1), 'energy', 'player', { stun: 1.5 }); this.lightning(p.x, p.y, p.z + 0.5, e.x, e.y, e.z + e.h * 0.5); }
    } else if (ab === 'berserk') { p.berserk = 6; Audio2.play('berserk'); R.tint = [1, 0.1, 0.1]; R.tintAmt = 0.6; }
    else if (ab === 'spore') {
      Audio2.play('spore');
      for (let i = 0; i < 60; i++) { const a = rand(0, TAU), s = rand(1, 4); this.particle(p.x, p.y, p.z + 0.4, Math.cos(a) * s, Math.sin(a) * s, rand(0, 1), [0.6, 1, 0.2], 0.08, MAT.FX, 1.2, 0.2); }
      for (const e of this.enemies) if (!e.dead && dist2(e.x, e.y, p.x, p.y) < 4) { e.damage(20 + P.stat('VIT') * 4, 'toxic', 'player'); e.dot = 5; e.dotDps = 10; if (e.faction === 'mutant' && !e.boss) { e.state = 'flee'; e.timer = 2; } }
    }
  },
  hurtPlayer(amt, dtype, src, quiet = false) {
    const p = this.player; if (p.dead || this.state !== 'play' && this.state !== 'dialogue') return;
    if (this.state === 'dialogue' && src) return;
    let d = amt * (1 - P.armorRes(dtype));
    if (p.berserk > 0) d *= 0.75;
    d = Math.max(1, Math.round(d));
    p.hp -= d;
    R.tint = dtype === 'toxic' ? [0.4, 1, 0.1] : dtype === 'energy' ? [0.3, 0.7, 1] : [1, 0, 0];
    R.tintAmt = Math.min(1, R.tintAmt + 0.35 + d / 40);
    this.shake = Math.min(1, this.shake + d / 30);
    if (src) { p.hurtFrom = Math.atan2(src.y - p.y, src.x - p.x); p.hurtT2 = 1; }
    if (!quiet && Math.random() < 0.6) Audio2.grunt(VOICES.player, 'pain', null);
    Audio2.play('hurt', null, 0.7);
    if (p.hp <= 0) {
      if (P.has('second') && !p.secondUsed) { p.secondUsed = true; p.hp = P.maxHp() * 0.3; this.msg('SECOND WIND!', 0xffd040); Audio2.play('levelup'); return; }
      p.hp = 0; p.dead = true; Audio2.grunt(VOICES.player, 'death', null);
      this.setState('dead'); this.deadT = 0; Music.setIntensity(0);
    }
  },
  kick(vx, vy) { this.player.kx = vx * 0.3; this.player.ky = vy * 0.3; },
  npcToEnemy(id, type, opts) {
    const n = this.npcs.find(x => x.npc === id); if (!n) return;
    this.npcs = this.npcs.filter(x => x !== n); n.destroy();
    const e = this.spawnEnemy(type, n.x, n.y, Object.assign({ spr: NPC_DEFS[id].spr, sprKey: 'npc_' + id }, opts));
    e.npcKill = opts.npcKill; e.friendly = false; e.faction = type === 'trooper' ? 'ward' : e.faction; e.tag = opts.tag || (id === 'saint' ? 'rotter' : undefined);
    e.alert(); e.cd = 0.8;
    this.flags[id + '_gone'] = true;
    if (id === 'vance') for (const d of this.enemies) if (d.faction === 'ward') d.alert();
  },
  wakeBoss() {
    const m = this.enemies.find(e => e.dormant); if (!m) return;
    m.dormant = false; m.friendly = false; m.state = 'chase'; m.cd = 1.5;
    Audio2.grunt(m.T.voice, 'alert', m); Audio2.play('scream', m, 1.5);
    this.shake = 1; Music.play('boss');
    this.msg(m.name.toUpperCase() + ' AWAKENS', 0xff60c0);
  },
  kadeFight() {
    const n = this.npcs.find(x => x.npc === 'kade'); if (!n) return;
    this.npcs = this.npcs.filter(x => x !== n); n.destroy(); this.flags.kade_gone = true;
    const e = this.spawnEnemy('warden', n.x, n.y + 1.5, { hpMul: this.flags.kade_exposed ? 0.75 : 1 });
    e.state = 'chase'; e.cd = 2;
    Audio2.play('stomp', e, 1.5); Music.play('boss'); this.shake = 1;
    this.msg('HELIX WARDEN ONLINE', 0xff6020);
  },
  mutate() {
    const p = this.player; p.mutated = true; this.flags.mutated = true; p.ability2 = 'spore';
    if (p.ability !== 'spore') { p.prevAbility = p.ability; }
    p.ability = 'spore'; p.hp = P.maxHp(); p.abilityCd = 0;
    R.tint = [0.6, 1, 0.2]; R.tintAmt = 1; Audio2.play('spore'); this.glitch = 1;
    this.msg('MUTATION: Spore Burst (Q), +20 Max HP, toxin resistance, regeneration.', 0xb0ff40);
  },
  randomLootWeapon() { const lv = this.level.def.id; const pool = { rustline: ['pistol', 'smg', 'shotgun', 'pipe'], market: ['smg', 'shotgun', 'revolver', 'baton', 'nail'], drain: ['shotgun', 'nail', 'revolver', 'autoshotgun', 'launcher'], tower: ['plasma', 'autoshotgun', 'katana', 'rail', 'arc'] }[lv] || ['pistol']; return pick(pool); },
  randomQuality() { const r = Math.random(); return r < 0.3 ? 0 : r < 0.75 ? 1 : r < 0.93 ? 2 : r < 0.99 ? 3 : 4; },

  // ---------------- projectiles ----------------
  updateProjs(dt) {
    const L = this.level, p = this.player;
    for (const pr of this.projs) {
      if (pr.dead) continue;
      pr.life -= dt;
      if (pr.fuse !== undefined) { pr.fuse -= dt; if (pr.fuse <= 0) { this.projHit(pr, null); continue; } }
      if (pr.life <= 0) { pr.dead = true; continue; }
      const sp = Math.hypot(pr.vx, pr.vy, pr.vz); const steps = Math.max(1, Math.ceil(sp * dt / 0.12));
      const sdt = dt / steps;
      for (let s = 0; s < steps && !pr.dead; s++) {
        if (pr.grav) pr.vz -= pr.grav * sdt;
        const ox = pr.x, oy = pr.y, oz = pr.z;
        pr.x += pr.vx * sdt; pr.y += pr.vy * sdt; pr.z += pr.vz * sdt;
        const t = L.T(pr.x, pr.y);
        const fl = t.solid ? t.h : (t.f || 0), cl = t.solid ? 99 : (t.c ?? 99);
        const door = t.doorRef && t.doorRef.open < 0.85;
        if ((t.solid && pr.z < t.h) || door || pr.z < fl || pr.z > cl) {
          if (pr.bounce) {
            if (pr.z < fl && !t.solid) { pr.z = fl + 0.01; pr.vz = Math.abs(pr.vz) * 0.5; pr.vx *= 0.7; pr.vy *= 0.7; }
            else if (pr.z > cl) { pr.z = cl - 0.01; pr.vz = -Math.abs(pr.vz) * 0.5; }
            else {
              const tx = L.T(pr.x, oy), ty = L.T(ox, pr.y);
              if ((tx.solid && oz < tx.h) || (tx.doorRef && tx.doorRef.open < 0.85)) pr.vx = -pr.vx * 0.55; else pr.vy = -pr.vy * 0.55;
              pr.x = ox; pr.y = oy;
            }
            if (Math.abs(pr.vz) > 1) Audio2.play('metalHit', pr, 0.4);
          } else { pr.x = ox; pr.y = oy; pr.z = oz; this.projHit(pr, null); }
          continue;
        }
        if (pr.owner === 'player') {
          for (const e of this.enemies) {
            if (e.dead || pr.hit.has(e)) continue;
            const ez = e.z + (e.zOff || 0);
            if ((pr.x - e.x) ** 2 + (pr.y - e.y) ** 2 < (e.r + pr.size) ** 2 && pr.z > ez - 0.05 && pr.z < ez + e.h + 0.1) {
              if (pr.pierce) { pr.hit.add(e); e.damage(pr.dmg, pr.dtype, 'player', { crit: pr.crit }); this.blood(pr.x, pr.y, pr.z, 4, e.T.robot ? [0.6, 0.6, 0.6] : [0.6, 0.05, 0.05]); }
              else { this.projHit(pr, e); }
              break;
            }
          }
          for (const pp of this.props) if (pp.data.explode && !pp.dead && (pr.x - pp.x) ** 2 + (pr.y - pp.y) ** 2 < 0.08 && pr.z < pp.z + 0.6) { pp.damage(pr.dmg); if (!pr.pierce) this.projHit(pr, null); }
        } else {
          if (!p.dead && (pr.x - p.x) ** 2 + (pr.y - p.y) ** 2 < (0.24 + pr.size) ** 2 && pr.z > p.z - 0.05 && pr.z < p.z + 0.85) { this.projHit(pr, 'player'); }
        }
      }
      if (!pr.dead && Math.random() < 0.6) this.particle(pr.x, pr.y, pr.z, rand(-0.2, 0.2), rand(-0.2, 0.2), rand(-0.2, 0.2), hexToArr(pr.col).map(v => v * 0.7), pr.size * 0.5, MAT.FX, 0.25, 0);
    }
    this.projs = this.projs.filter(p => !p.dead);
  },
  projHit(pr, target) {
    pr.dead = true;
    if (pr.splash) {
      this.explode(pr.x, pr.y, pr.z, pr.splash, pr.dmg, pr.owner, pr.splash > 2, pr.col, pr.src, pr.dtype);
      if (target && target !== 'player') { target.damage(pr.dmg * 0.5, pr.dtype, 'player', { crit: pr.crit }); if (pr.dot) { target.dot = 4; target.dotDps = pr.dot; } }
    } else if (target === 'player') { this.hurtPlayer(pr.dmg, pr.dtype, pr.src); }
    else if (target) {
      target.damage(pr.dmg, pr.dtype, 'player', { crit: pr.crit });
      this.blood(pr.x, pr.y, pr.z, 5, target.T.robot ? [0.6, 0.6, 0.6] : target.faction === 'mutant' ? [0.45, 0.6, 0.1] : [0.6, 0.05, 0.05]);
      Audio2.play(target.T.robot ? 'metalHit' : 'fleshHit', target, 0.6);
    } else { this.sparks(pr.x, pr.y, pr.z, hexToArr(pr.col)); Audio2.play('wallHit', pr, 0.5); }
    if (pr.dot && target === 'player') this.player.dotT = 3;
  },
  explode(x, y, z, r, dmg, owner, big = true, col = 0xff9030, src = null, dtype = 'phys') {
    Audio2.play(big ? 'explosion' : 'splat', { x, y }, big ? 1.1 : 0.8);
    const c = hexToArr(col);
    this.addLight(x, y, z + 0.3, col, r * 3.2, 0.45);
    for (let i = 0; i < (big ? 50 : 18); i++) { const a = rand(0, TAU), s = rand(0.5, big ? 5 : 2.5); this.particle(x, y, z, Math.cos(a) * s, Math.sin(a) * s, rand(0.5, 4), i % 3 ? c : [1, 0.9, 0.5], rand(0.04, 0.1), MAT.FX, rand(0.3, 0.9), 6); }
    if (big) { this.ring(x, y, z, c, r); this.shake = Math.min(1.2, this.shake + 0.8 / (1 + dist2(x, y, this.player.x, this.player.y) * 0.2)); }
    for (const e of this.enemies) {
      if (e.dead) continue; const d = dist2(x, y, e.x, e.y); if (d > r + e.r) continue;
      if (!this.level.los(x, y, z + 0.2, e.x, e.y, e.z + e.h * 0.5)) continue;
      const k = 1 - clamp(d / (r + e.r), 0, 1) * 0.6;
      if (owner === 'player' || src !== e) e.damage(dmg * k, dtype, owner === 'player' ? 'player' : 'enemy', { explosive: big });
    }
    const p = this.player; const dp = dist2(x, y, p.x, p.y);
    if (dp < r + 0.2 && this.level.los(x, y, z + 0.2, p.x, p.y, p.z + 0.5)) { this.hurtPlayer(dmg * (1 - dp / (r + 0.2) * 0.6) * (owner === 'player' ? 0.45 : 1), dtype, { x, y }); if (big) this.kick((p.x - x) * 4, (p.y - y) * 4); }
    for (const pr of this.props) if (pr.data.explode && !pr.dead && dist2(x, y, pr.x, pr.y) < r) setTimeout(() => pr.damage(99), 120);
  },

  // ---------------- particles / fx ----------------
  particle(x, y, z, vx, vy, vz, col, size, mat, life, grav = 9) {
    if (this.parts.length > 1000) this.parts.shift();
    this.parts.push({ x, y, z, vx, vy, vz, col, size, mat, life, max: life, grav });
  },
  blood(x, y, z, n, col) { for (let i = 0; i < n; i++) this.particle(x, y, z, rand(-1.5, 1.5), rand(-1.5, 1.5), rand(0, 2.5), col.map(v => v * rand(0.7, 1.2)), rand(0.03, 0.07), MAT.GORE, rand(0.4, 1.2), 9); },
  sparks(x, y, z, col) { for (let i = 0; i < 6; i++) this.particle(x, y, z, rand(-1.5, 1.5), rand(-1.5, 1.5), rand(0, 2), col || [1, 0.8, 0.4], 0.03, MAT.FX, rand(0.15, 0.35), 6); },
  ring(x, y, z, col, r) { for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; this.particle(x, y, z, Math.cos(a) * r * 2.2, Math.sin(a) * r * 2.2, 0, col, 0.06, MAT.FX, 0.4, 0); } },
  muzzle(x, y, z, col) { this.addLight(x, y, z, col, 3, 0.08); },
  tracer(ax, ay, az, bx, by, bz, col) { const c = hexToArr(col); const n = Math.ceil(dist2(ax, ay, bx, by) * 2.5); for (let i = 0; i < n; i++) { const t = i / n; this.particle(lerp(ax, bx, t), lerp(ay, by, t), lerp(az, bz, t), 0, 0, 0, c, 0.025, MAT.FX, 0.06 + t * 0.04, 0); } },
  lightning(ax, ay, az, bx, by, bz) { const n = Math.ceil(dist2(ax, ay, bx, by) * 5); for (let i = 0; i <= n; i++) { const t = i / n; this.particle(lerp(ax, bx, t) + rand(-0.08, 0.08), lerp(ay, by, t) + rand(-0.08, 0.08), lerp(az, bz, t) + rand(-0.08, 0.08), 0, 0, 0, [0.7, 0.6, 1], 0.035, MAT.FX, 0.1, 0); } this.addLight(bx, by, bz, 0x8060ff, 3, 0.1); },
  beam(x, y, z, a, len, col) { const c = hexToArr(col); const r = this.level.rayDist(x, y, Math.cos(a), Math.sin(a), len); for (let d = 0.5; d < r.d; d += 0.25) this.particle(x + Math.cos(a) * d, y + Math.sin(a) * d, z - d * 0.04, 0, 0, 0, c, 0.06, MAT.FX, 0.05, 0); this.addLight(x + Math.cos(a) * r.d, y + Math.sin(a) * r.d, z, col, 3, 0.05); },
  addLight(x, y, z, col, r, life) { this.lights.push({ x, y, z, col: hexToArr(col), r, life, max: life }); },
  updateFx(dt) {
    const L = this.level;
    for (const q of this.parts) {
      q.life -= dt; if (q.life <= 0) continue;
      q.vz -= q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      const f = L.floorAt(q.x, q.y);
      if (q.z < f) { q.z = f + 0.005; q.vx *= 0.3; q.vy *= 0.3; q.vz = 0; if (q.mat === MAT.GORE) q.grav = 0; }
    }
    this.parts = this.parts.filter(q => q.life > 0);
    // write to gpu buffers
    const cap = R.pCap; let i = 0;
    const write = (x, y, z, c, s, m) => { if (i >= cap) return; R.pPos[i * 3] = x; R.pPos[i * 3 + 1] = z; R.pPos[i * 3 + 2] = y; R.pCol[i * 3] = c[0]; R.pCol[i * 3 + 1] = c[1]; R.pCol[i * 3 + 2] = c[2]; R.pSize[i] = s; R.pMat[i] = m; i++; };
    for (const q of this.parts) { const k = q.mat === MAT.FX ? clamp(q.life / q.max * 1.5, 0, 1) : 1; write(q.x, q.y, q.z, q.mat === MAT.FX ? q.col.map(v => v * (0.5 + k)) : q.col, q.size * (q.mat === MAT.FX ? (0.5 + k * 0.5) : 1), q.mat); }
    for (const pr of this.projs) write(pr.x, pr.y, pr.z, hexToArr(pr.col).map(v => v * 1.4), pr.size, MAT.FX);
    for (; i < cap; i++) R.pSize[i] = 0;
    const g = R.particles.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.pcol.needsUpdate = true; g.attributes.psize.needsUpdate = true; g.attributes.pmat.needsUpdate = true;
    for (const f of this.floaters) { f.t += dt; f.z += dt * 0.5; }
    this.floaters = this.floaters.filter(f => f.t < 1.0);
    for (const m of this.msgs) m.t += dt;
    this.msgs = this.msgs.filter(m => m.t < 6);
  },
  updateLights(dt) {
    for (const l of this.lights) l.life -= dt;
    this.lights = this.lights.filter(l => l.life > 0);
    const all = this.lights.map(l => ({ x: l.x, y: l.y, z: l.z, c: l.col, r: l.r, k: l.life / l.max }));
    for (const pr of this.projs) if (pr.light) all.push({ x: pr.x, y: pr.y, z: pr.z, c: hexToArr(pr.light), r: 2.5, k: 1 });
    const cam = R.camera.position;
    all.sort((a, b) => ((a.x - cam.x) ** 2 + (a.y - cam.z) ** 2) - ((b.x - cam.x) ** 2 + (b.y - cam.z) ** 2));
    for (let i = 0; i < 8; i++) {
      const l = all[i];
      if (l) { R.lights.pos[i].set(l.x, l.z, l.y, l.r); R.lights.col[i].set(l.c[0] * 2 * l.k, l.c[1] * 2 * l.k, l.c[2] * 2 * l.k); }
      else { R.lights.pos[i].set(0, -999, 0, 0.001); R.lights.col[i].set(0, 0, 0); }
    }
  },
  asciiPortrait(ent) {
    const img = ent.frames[0].image; const W = 22, H = 15;
    const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); g.canvas.width = img.width; g.canvas.height = img.height;
    g.drawImage(img, 0, 0);
    const crop = Math.floor(img.height * 0.62);
    const d = g.getImageData(0, 0, img.width, crop).data;
    const ramp = ' .:-=+*#%@';
    const out = [];
    for (let j = 0; j < H; j++) {
      const row = [];
      for (let i = 0; i < W; i++) {
        const x0 = Math.floor(i / W * img.width), y0 = Math.floor(j / H * crop);
        const k = (y0 * img.width + x0) * 4;
        if (d[k + 3] < 100) { row.push([' ', 0]); continue; }
        const r = d[k], gg = d[k + 1], b = d[k + 2];
        const lum = (r * 0.3 + gg * 0.59 + b * 0.11) / 255;
        const ch = ramp[clamp(Math.floor(lum * 1.4 * ramp.length), 1, ramp.length - 1)];
        const m = Math.max(r, gg, b, 1); const boost = 255 / m * (0.5 + lum * 0.6);
        row.push([ch, rgb(Math.min(255, r * boost), Math.min(255, gg * boost), Math.min(255, b * boost))]);
      }
      out.push(row);
    }
    return out;
  }
};

// ===================================================================
// Player weapons
// ===================================================================
const Weap = {
  cd: 0, reload: 0, swap: 0, recoil: 0, swing: 0, flash: 0, arcT: 0,
  cur() { const p = Game.player; return p.weapons[p.cur]; },
  select(i) {
    const p = Game.player; if (i === p.cur || !p.weapons[i] || this.reload > 0) return;
    p.cur = i; this.swap = this.swapT = P.has('quick') ? 0.2 : 0.35; this.cd = Math.max(this.cd, this.swap * 0.8);
    Audio2.play('reload', null, 0.4, 1.4);
  },
  update(dt) {
    const p = Game.player;
    this.cd -= dt; this.swap = Math.max(0, this.swap - dt); this.recoil = Math.max(0, this.recoil - dt * 6); this.swing = Math.max(0, this.swing - dt * 3.5); this.flash = Math.max(0, this.flash - dt); this.fireT = (this.fireT ?? 9) + dt;
    // selection
    for (let k = 1; k <= 7; k++) if (Input.hit('Digit' + k)) {
      const cat = Object.keys(WCAT).find(c => WCAT[c] === k);
      const ids = p.weapons.map((w, i) => [w, i]).filter(([w]) => WEAPONS[w.id].cat === cat);
      if (ids.length) { const pos = ids.findIndex(([, i]) => i === p.cur); this.select(ids[(pos + 1) % ids.length][1]); }
    }
    if (Input.wheel) this.select(((p.cur + Input.wheel) % p.weapons.length + p.weapons.length) % p.weapons.length);
    const w = this.cur(); if (!w) return;
    const W = WEAPONS[w.id];
    if (this.reload > 0) { this.reload -= dt; if (this.reload <= 0) this.finishReload(w); return; }
    if (Input.hit('KeyR')) this.startReload(w);
    const trigger = W.auto ? Input.mouseDown[0] : Input.clicked[0];
    if (trigger && Input.locked && this.cd <= 0 && this.swap <= 0) this.fire(w);
    else if (trigger && !Input.locked && Input.clicked[0] && this.cd <= 0 && this.swap <= 0 && !UI.hover && Game.state === 'play') this.fire(w);
  },
  startReload(w) {
    const W = WEAPONS[w.id]; if (!W.mag || w.mag >= W.mag) return;
    const have = Game.player.ammo[W.ammo]; if (have <= 0) return;
    this.reload = this.reloadT = W.reload * (1 - (P.stat('REF') - 3) * 0.05) * (P.has('quick') ? 0.6 : 1);
    Audio2.play('reload');
  },
  finishReload(w) { const W = WEAPONS[w.id], p = Game.player; const need = W.mag - w.mag; const take = Math.min(need, p.ammo[W.ammo]); w.mag += take; p.ammo[W.ammo] -= take; },
  fire(w) {
    const W = WEAPONS[w.id], p = Game.player;
    const per = W.perShot || 1;
    if (!W.melee) {
      if (w.mag < per) { if (p.ammo[W.ammo] > 0) this.startReload(w); else { Audio2.play('empty'); this.cd = 0.3; Game.msg('Out of ' + AMMO[W.ammo].name + '!', 0xff8060); } return; }
      w.mag -= per;
    }
    const rateMul = !P.meetsReq(W.req) ? 0.8 : 1;
    this.cd = 1 / (W.rate * rateMul);
    const dmgMul = P.weaponDmgMul(w);
    Audio2.play(W.snd, null, 0.9);
    const eye = { x: p.x, y: p.y, z: p.z + 0.6 };
    Game.noise(p.x, p.y, W.melee ? 3 : 14);
    this.fireT = 0; this.shots = (this.shots || 0) + 1;
    if (W.melee) { this.swing = 1; this.swingDir = -(this.swingDir || -1); this.melee(W, dmgMul); return; }
    this.recoil = 1; this.flash = 0.06; VM.onFire();
    Game.addLight(p.x + Math.cos(p.a) * 0.5, p.y + Math.sin(p.a) * 0.5, eye.z, W.dtype === 'energy' ? (W.pal.G || 0x40e0ff) : 0xffc060, 4, 0.07);
    p.pitch = Math.min(1.15, p.pitch + (W.pellets ? 0.025 : 0.008) * (W.rail ? 3 : 1));
    const spread = (W.spread || 0) * P.spreadMul(w);
    if (W.arc) return this.arcFire(W, dmgMul, eye);
    if (W.proj) {
      const a = p.a + rand(-spread, spread), pt = p.pitch + rand(-spread, spread);
      const cp = Math.cos(pt);
      const crit = Math.random() < P.crit();
      Game.spawnProj({ x: eye.x + Math.cos(a) * 0.3, y: eye.y + Math.sin(a) * 0.3, z: eye.z - 0.08, vx: Math.cos(a) * cp * W.proj.speed, vy: Math.sin(a) * cp * W.proj.speed, vz: Math.sin(pt) * W.proj.speed + (W.proj.grav ? 1.5 : 0), owner: 'player', dmg: W.dmg * dmgMul * (crit ? P.critMul() : 1), crit, dtype: W.dtype, ...W.proj, size: W.proj.size, col: W.proj.col, life: 4 });
      return;
    }
    const n = W.pellets || 1;
    for (let i = 0; i < n; i++) {
      const a = p.a + rand(-spread, spread), pt = p.pitch + rand(-spread, spread) * 0.7;
      const crit = Math.random() < P.crit();
      this.hitscan(eye, a, pt, W.dmg * dmgMul * (crit ? P.critMul() : 1), W.dtype, W.pierce || 0, crit, W.rail);
    }
  },
  hitscan(eye, a, pt, dmg, dtype, pierce, crit, rail) {
    const L = Game.level, dx = Math.cos(a), dy = Math.sin(a), tp = Math.tan(pt);
    const zAt = d => eye.z + tp * d;
    const wall = L.rayDist(eye.x, eye.y, dx, dy, 40, zAt);
    const hits = [];
    for (const e of Game.enemies) {
      if (e.dead) continue;
      const ex = e.x - eye.x, ey = e.y - eye.y; const t = ex * dx + ey * dy; if (t < 0.1 || t > wall.d) continue;
      const perp = Math.abs(ex * dy - ey * dx); if (perp > e.r * 1.15) continue;
      const z = zAt(t), ez = e.z + (e.zOff || 0), slack = 0.12 + t * 0.02;
      if (z < ez - slack || z > ez + e.h + slack) continue;
      hits.push([t, e]);
    }
    for (const pr of Game.props) if (pr.data.explode && !pr.dead) { const ex = pr.x - eye.x, ey = pr.y - eye.y; const t = ex * dx + ey * dy; if (t > 0.1 && t < wall.d && Math.abs(ex * dy - ey * dx) < 0.25 && zAt(t) < pr.z + 0.7) hits.push([t, pr]); }
    hits.sort((A, B) => A[0] - B[0]);
    let endD = wall.d, n = 0;
    for (const [t, e] of hits) {
      if (e instanceof Prop) { e.damage(dmg); endD = t; break; }
      const hz = zAt(t);
      e.damage(dmg, dtype, 'player', { crit, stagger: P.has('bone') });
      Game.blood(e.x - dx * e.r, e.y - dy * e.r, hz, crit ? 10 : 5, e.T.robot ? [0.7, 0.7, 0.7] : e.faction === 'mutant' ? [0.45, 0.6, 0.1] : [0.6, 0.05, 0.05]);
      Audio2.play(e.T.robot ? 'metalHit' : 'fleshHit', e, 0.5);
      n++; endD = t;
      if (n > pierce) break;
    }
    if (n === 0 || n <= pierce) { const hx = eye.x + dx * endD, hy = eye.y + dy * endD; if (wall.hit && endD === wall.d) { Game.sparks(hx - dx * 0.05, hy - dy * 0.05, zAt(endD)); if (Math.random() < 0.5) Audio2.play('wallHit', { x: hx, y: hy }, 0.35); } }
    if (rail) { for (let d = 0.6; d < endD; d += 0.12) Game.particle(eye.x + dx * d, eye.y + dy * d, zAt(d) - 0.06, rand(-0.05, 0.05), rand(-0.05, 0.05), rand(-0.05, 0.05), [0.5, 0.9, 1], 0.03, MAT.FX, 0.5, 0); }
  },
  melee(W, dmgMul) {
    const p = Game.player;
    let best = null, bd = 99;
    for (const e of Game.enemies) {
      if (e.dead) continue; const d = dist2(p.x, p.y, e.x, e.y);
      if (d > W.range + e.r) continue;
      if (Math.abs(angDiff(p.a, Math.atan2(e.y - p.y, e.x - p.x))) > 0.75) continue;
      if (d < bd) { bd = d; best = e; }
    }
    const tgt = best;
    setTimeout(() => {
      if (!tgt || tgt.dead) {
        for (const pr of Game.props) if (pr.data.explode && dist2(p.x, p.y, pr.x, pr.y) < W.range) { pr.damage(99); return; }
        const r = Game.level.rayDist(p.x, p.y, Math.cos(p.a), Math.sin(p.a), W.range);
        if (r.hit) { Audio2.play('wallHit', null, 0.6); Game.sparks(p.x + Math.cos(p.a) * r.d * 0.95, p.y + Math.sin(p.a) * r.d * 0.95, p.z + 0.5); }
        return;
      }
      const crit = Math.random() < P.crit() + 0.05;
      const dmg = W.dmg * dmgMul * (crit ? P.critMul() : 1);
      const dealt = tgt.damage(dmg, W.dtype, 'player', { crit, stun: W.stun && Math.random() < W.stun ? 1.2 : 0, stagger: P.has('bone') });
      if (Game.player.berserk > 0) Game.heal(dealt * 0.25, true);
      Audio2.play(W.dtype === 'energy' ? 'zap' : W.art === 'blade' ? 'bladeHit' : 'meleeHit', tgt, 0.9);
      Game.blood(tgt.x, tgt.y, tgt.z + tgt.h * 0.6, 8, tgt.T.robot ? [0.7, 0.7, 0.7] : tgt.faction === 'mutant' ? [0.45, 0.6, 0.1] : [0.6, 0.05, 0.05]);
      if ((P.has('heavy') || P.has('bone')) && !tgt.boss && !tgt.dead) { const a = Math.atan2(tgt.y - p.y, tgt.x - p.x); tgt.moveDir(Math.cos(a), Math.sin(a), 6, 0.06); }
      Game.shake = Math.min(1, Game.shake + 0.25);
    }, 110);
  },
  arcFire(W, dmgMul, eye) {
    const p = Game.player;
    let src = { x: eye.x + Math.cos(p.a) * 0.4, y: eye.y + Math.sin(p.a) * 0.4, z: eye.z - 0.1 };
    const hit = new Set();
    let cur = null, bd = W.arc.range;
    for (const e of Game.enemies) { if (e.dead) continue; const d = dist2(p.x, p.y, e.x, e.y); if (d > bd) continue; if (Math.abs(angDiff(p.a, Math.atan2(e.y - p.y, e.x - p.x))) > 0.3) continue; if (!Game.level.los(p.x, p.y, eye.z, e.x, e.y, e.z + e.h * 0.5)) continue; bd = d; cur = e; }
    if (!cur) { const r = Game.level.rayDist(p.x, p.y, Math.cos(p.a), Math.sin(p.a), W.arc.range * 0.7); Game.lightning(src.x, src.y, src.z, p.x + Math.cos(p.a) * r.d, p.y + Math.sin(p.a) * r.d, eye.z + Math.tan(p.pitch) * r.d); return; }
    for (let c = 0; c <= W.arc.chains && cur; c++) {
      hit.add(cur);
      Game.lightning(src.x, src.y, src.z, cur.x, cur.y, cur.z + cur.h * 0.5);
      cur.damage(W.dmg * dmgMul * (c === 0 ? 1 : 0.7), 'energy', 'player', { stun: Math.random() < 0.1 ? 0.4 : 0 });
      src = { x: cur.x, y: cur.y, z: cur.z + cur.h * 0.5 };
      let next = null, nd = 3.2;
      for (const e of Game.enemies) { if (e.dead || hit.has(e)) continue; const d = dist2(src.x, src.y, e.x, e.y); if (d < nd) { nd = d; next = e; } }
      cur = next;
    }
  }
};
Game.noise = function (x, y, r) { for (const e of this.enemies) { if (e.dead || e.state !== 'idle') continue; const d = dist2(x, y, e.x, e.y); if (e.hostile && d < r) e.alert(); else if (d < r * 2 && e.hear) e.hear(x, y); } };
