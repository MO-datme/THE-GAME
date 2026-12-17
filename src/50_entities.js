// ===================================================================
// Player, enemies, NPCs, pickups, props, projectiles, particles, combat
// ===================================================================
const P = {
  // ---------- derived stats ----------
  stat(s) { const p = Game.player; return p.stats[s] + (p.tempStats?.[s] || 0); },
  has(perk) { return Game.player.perks.includes(perk); },
  maxHp() { const p = Game.player; return Math.round(70 + this.stat('VIT') * 11 + (p.level - 1) * 7 + (p.mutated ? 20 : 0)); },
  armorRes(dtype) {
    const p = Game.player; let r = 0;
    for (const slot of ['body', 'head']) { const a = p.armor[slot]; if (a) r += ARMOR[a].res[dtype] || 0; }
    if (dtype === 'toxic') r += this.stat('VIT') * 0.025 + (this.has('toxin') ? 0.4 : 0) + (p.antitox > 0 ? 1 : 0);
    if (this.has('thick')) r += 0.1;
    if (p.berserk > 0) r += 0.25;
    if (p.mutated && dtype === 'toxic') r += 0.25;
    return clamp(r, 0, 0.9);
  },
  speed() {
    const p = Game.player; let s = 3.3 * (1 + (this.stat('REF') - 3) * 0.022);
    if (p.armor.body) s *= ARMOR[p.armor.body].speed || 1;
    if (this.has('fleet')) s *= 1.12;
    if (p.stimT > 0) s *= 1.15;
    return s;
  },
  crit() { const p = Game.player; return 0.03 + this.stat('REF') * 0.012 + (this.has('deadeye') ? 0.12 : 0) + (p.armor.head && ARMOR[p.armor.head].crit || 0); },
  critMul() { return this.has('deadeye') ? 2.5 : 1.8; },
  ammoMax(t) { return Math.round(AMMO[t].max * (this.has('mule') ? 1.5 : 1)); },
  priceMul() { return clamp(1.25 - this.stat('NRV') * 0.045 - (this.has('silver') ? 0.15 : 0), 0.55, 1.3); },
  check(stat, n) { let v = this.stat(stat); if (stat === 'NRV' && this.has('silver')) v++; if (stat === 'TEC' && this.has('circuit')) v++; return v >= n; },
  meetsReq(req) { for (const k in req) if (this.stat(k) < req[k]) return false; return true; },
  reqText(req) { return Object.keys(req).map(k => `${k} ${req[k]}`).join(', '); },
  weaponDmgMul(w) {
    const W = WEAPONS[w.id]; let m = QUALITY[w.q].mul;
    const sv = this.stat(W.stat);
    m *= 1 + (sv - 3) * 0.09;
    if (W.melee) { if (this.has('heavy')) m *= 1.3; const b = Game.player.armor.body; if (b && ARMOR[b].melee) m *= 1 + ARMOR[b].melee; if (Game.player.berserk > 0) m *= 2; }
    if (W.dtype === 'energy') { m *= 1 + (this.stat('TEC') - 3) * 0.05; if (this.has('circuit')) m *= 1.2; if (Game.player.bg === 'runner') m *= 1.1; }
    if (!this.meetsReq(W.req)) m *= 0.7;
    return m;
  },
  spreadMul(w) { let s = 1 - (this.stat('REF') - 3) * 0.055; if (this.has('steady')) s *= 0.7; if (!this.meetsReq(WEAPONS[w.id].req)) s *= 1.6; return clamp(s, 0.25, 2); },
  cdMul() { let m = 1 - (this.stat('NRV') - 3) * 0.04; if (this.has('cool')) m *= 0.7; return clamp(m, 0.4, 1.2); },
  xpNext(l) { return Math.round(120 * Math.pow(l, 1.45)); },
  weaponName(w) { const q = QUALITY[w.q]; return (q.name ? q.name + ' ' : '') + WEAPONS[w.id].name; }
};

// ---------- sprite entity base ----------
let ENT_ID = 1;
// soft halo: blurred silhouette of the sprite, drawn just behind it as dim glow glyphs
function makeGlow(tex, w, h, col) {
  const im = tex.image, pad = 0.55;
  const cv = document.createElement('canvas'); cv.width = Math.round(im.width * (1 + pad * 2)); cv.height = Math.round(im.height * (1 + pad));
  const g = cv.getContext('2d');
  const tmp = document.createElement('canvas'); tmp.width = cv.width; tmp.height = cv.height;
  const tg = tmp.getContext('2d'); tg.drawImage(im, im.width * pad, im.height * pad - im.height * 0.06); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = '#fff'; tg.fillRect(0, 0, tmp.width, tmp.height);
  g.filter = `blur(${Math.round(im.width * 0.09)}px)`; g.drawImage(tmp, 0, 0); g.drawImage(tmp, 0, 0); g.filter = 'none';
  const t = new THREE.CanvasTexture(cv); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  const W = w * (1 + pad * 2), H = h * (1 + pad);
  const geo = new THREE.PlaneGeometry(W, H); geo.translate(0, H / 2 - h * 0.06, 0);
  const c = new THREE.Color(col);
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: t }, uCol: { value: new THREE.Vector3(c.r, c.g, c.b) }, uT: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `precision highp float; uniform sampler2D map; uniform vec3 uCol; uniform float uT; varying vec2 vUv;
void main(){ float a=texture2D(map,vUv).a; float k=a*(0.82+0.18*sin(uT*2.4)); if(k<0.04) discard; gl_FragColor=vec4(uCol*(k*k*1.9+k*0.45),0.); }`,
    depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor
  });
  const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = -1;
  Game.scene.add(mesh); return mesh;
}
function makeSprite(tex, w, h, mat) {
  const geo = new THREE.PlaneGeometry(w, h); geo.translate(0, h / 2, 0);
  const m = R.spriteMaterial(tex, mat);
  const mesh = new THREE.Mesh(geo, m);
  Game.scene.add(mesh);
  return mesh;
}
class Ent {
  constructor(kind, x, y) { this.id = ENT_ID++; this.kind = kind; this.x = x; this.y = y; this.z = Game.level.floorAt(x, y); this.r = 0.25; this.h = 0.8; this.dead = false; this.remove = false; }
  setLight() {
    if (!this.mesh) return;
    const t = Game.level.T(this.x, this.y), p = Game.level.L(this.x, this.y);
    const b = hexToArr(t.lth || t.lf || 0x808080);
    this.mesh.material.uniforms.uLight.value.set(b[0] * 0.9 + p[0] * 0.8, b[1] * 0.9 + p[1] * 0.8, b[2] * 0.9 + p[2] * 0.8);
  }
  place() { if (this.mesh) { this.mesh.position.set(this.x, this.z + (this.zOff || 0), this.y); this.mesh.rotation.y = R.camera.rotation.y; } if (this.glow) { const c = R.camera.position, dx = this.x - c.x, dz = this.y - c.z, d = Math.hypot(dx, dz) || 1; this.glow.position.set(this.x + dx / d * 0.06, this.z + (this.zOff || 0), this.y + dz / d * 0.06); this.glow.rotation.y = R.camera.rotation.y; this.glow.material.uniforms.uT.value = Game.t || 0; this.glow.visible = !!this.mesh && this.mesh.visible; } }
  // DOOM-style rotation: pick view 0..4 from facing vs camera, mirror 5..7 with uFlip
  updateView() {
    const m = this.mesh, sp = this.spr; if (!m || !sp) return;
    const cam = R.camera, e = cam.matrixWorld.elements, fa = this.faceA || 0;
    const rel = angDiff(fa, Math.atan2(cam.position.z - this.y, cam.position.x - this.x));
    let v = sp.omni ? 0 : Math.min(4, Math.round(Math.abs(rel) / (Math.PI / 4)));
    // hysteresis: hold the current view until well past the boundary (no flicker when strafing on a seam)
    if (this.view !== undefined && v !== this.view && Math.abs(Math.abs(rel) / (Math.PI / 4) - (v + this.view) / 2) < 0.08) v = this.view;
    this.view = v;
    const flip = v > 0 && v < 4 && Math.cos(fa) * e[0] + Math.sin(fa) * e[2] < 0 ? 1 : 0;
    const f = this.frame || 0, key = v * 8 + f;
    if (key !== this.vKey) { this.vKey = key; m.material.uniforms.map.value = sp.view(v)[f]; }
    m.material.uniforms.uFlip.value = flip;
    if (this.glow) this.glow.scale.x = v === 2 ? 0.78 : v === 1 || v === 3 ? 0.9 : 1;
  }
  turnTo(tgt, rate, dt) { const d = angDiff(this.faceA, tgt), st = rate * dt; this.faceA += d > st ? st : d < -st ? -st : d; }
  destroy() { if (this.mesh) { Game.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh = null; } if (this.glow) { Game.scene.remove(this.glow); this.glow.geometry.dispose(); this.glow.material.dispose(); this.glow = null; } this.remove = true; }
}

// ---------- Enemy ----------
class Enemy extends Ent {
  constructor(type, x, y, opts = {}) {
    super('enemy', x, y);
    const T = this.T = ENEMY_TYPES[type];
    this.type = type; this.name = opts.name || T.name;
    const diff = Game.diffMul();
    this.maxHp = this.hp = Math.round(T.hp * (opts.hpMul || 1) * diff.hp);
    this.r = T.r; this.h = T.h; this.speed = T.speed * (opts.spdMul || 1);
    this.state = 'idle'; this.timer = rand(0, 1); this.cd = rand(0.5, 1.5); this.frame = 0; this.anim = rand(0, 1);
    this.faction = T.faction; this.tag = opts.tag;
    this.friendly = opts.friendly || false;
    this.fly = T.fly || 0; this.bob = rand(0, TAU);
    const sp = Sprites.get(opts.sprKey || type, opts.spr || T.spr, T.w, T.h);
    this.spr = sp; this.frames = sp.frames;
    this.mesh = makeSprite(this.frames[0], T.w, T.h, T.mat);
    this.faceA = opts.face !== undefined ? opts.face : rand(0, TAU); this.faceT = this.faceA; this.moveA = this.faceA; this.vKey = -1;
    this.idleT = rand(0.5, 3.5); this.shuffle = 0; this.gest = 0;
    this.flash = 0; this.stun = 0; this.dot = 0; this.dotDps = 0; this.buff = 0;
    this.lastSeen = 0; this.losT = 0; this.hasLos = false; this.burstLeft = 0;
    this.boss = T.boss; this.phase = 0; this.spawned = 0;
    this.home = { x, y };
    this.xp = Math.round(T.xp * (opts.xpMul || 1));
    this.onDeath = opts.onDeath;
    if (T.cloak) this.mesh.material.uniforms.uAlpha.value = 0.35;
    this.z = Game.level.floorAt(x, y);
  }
  get hostile() {
    if (this.friendly) return false;
    if (this.faction === 'ward' && !Game.flags.ward_hostile) return false;
    if (this.tag === 'rotter' && Game.flags.rotter_peace) return false;
    return true;
  }
  alert() {
    if (this.state === 'idle' && !this.dead) {
      this.state = 'chase'; Audio2.grunt(this.T.voice, 'alert', this);
      // wake nearby allies
      for (const e of Game.enemies) if (!e.dead && e !== this && e.state === 'idle' && e.faction === this.faction && dist2(e.x, e.y, this.x, this.y) < 5) { e.state = 'chase'; e.timer = rand(0.2, 0.6); }
    }
  }
  damage(amt, dtype, src = 'player', opts = {}) {
    if (this.dead) return 0;
    if (this.dormant) { if (this.friendly || Game.flags.mother_calm) return 0; Game.wakeBoss(); }
    let res = this.T.res[dtype] || 0;
    let d = amt * (1 - res);
    if (opts.crit) d *= 1;
    d = Math.max(1, Math.round(d));
    this.hp -= d; this.flash = 1;
    if (src === 'player') {
      if (this.friendly || (!this.hostile)) { this.friendly = false; if (this.faction === 'ward') { Game.flags.ward_hostile = true; Game.msg('The Ward marks you as hostile!', 0xff5040); } if (this.tag === 'rotter') { Game.flags.rotter_peace = false; } }
      this.alert();
    }
    Game.floater(this.x, this.y, this.z + this.h * 0.9, (opts.crit ? '*' : '') + d, opts.crit ? 0xffd040 : dtype === 'energy' ? 0x60e0ff : dtype === 'toxic' ? 0xb0ff40 : 0xffffff);
    if (this.hp <= 0) { this.die(opts, d); return d; }
    if (!this.boss && Math.random() < this.T.pain * (opts.stagger ? 2 : 1) && this.state !== 'charge') { this.state = 'pain'; this.timer = 0.28; Audio2.grunt(this.T.voice, 'pain', this); }
    else if (Math.random() < 0.25) Audio2.grunt(this.T.voice, 'pain', this);
    if (opts.stun) { this.stun = Math.max(this.stun, opts.stun); }
    // morale
    if (P.has('presence') && !this.boss && this.hp < this.maxHp * 0.35 && Math.random() < 0.3 && !this.T.robot) { this.state = 'flee'; this.timer = 3; }
    return d;
  }
  die(opts = {}, lastHit = 0) {
    this.dead = true; this.state = 'dead'; this.hp = 0;
    Audio2.grunt(this.T.voice, 'death', this);
    if (this.T.robot) { Game.explode(this.x, this.y, this.z + this.h * 0.5, 1.2, 15, 'player', true); }
    const gib = !this.T.robot && (lastHit > this.maxHp * 0.6 || opts.explosive) && !this.boss;
    Game.blood(this.x, this.y, this.z + this.h * 0.6, gib ? 40 : 14, this.T.robot ? [0.5, 0.5, 0.55] : this.faction === 'mutant' ? [0.45, 0.6, 0.1] : [0.6, 0.05, 0.05]);
    if (gib) Audio2.play('gib', this, 0.8);
    this.mesh.material.uniforms.uMat.value = MAT.GORE;
    this.mesh.material.uniforms.uAlpha.value = 1;
    this.mesh.material.map = this.frames[5]; this.mesh.material.uniforms.map.value = this.frames[5];
    this.mesh.material.uniforms.uFlip.value = 0; this.mesh.scale.y = 1; this.vKey = -1;
    Game.gainXp(this.xp);
    if (P.has('bloodlust')) Game.heal(6, true);
    if (P.has('overcharge') && opts.dtype === 'energy') Game.explode(this.x, this.y, this.z + 0.4, 1.6, 30, 'player', false, 0x40e0ff);
    const c = this.T.creds; if (c[1] > 0) { const n = randi(c[0], c[1]); if (n > 0) Game.spawnPickup(this.x + rand(-0.2, 0.2), this.y + rand(-0.2, 0.2), { creds: n }); }
    for (const [what, ch] of this.T.drops) if (Math.random() < ch * (Game.difficulty === 0 ? 1.3 : 1)) {
      if (AMMO[what]) Game.spawnPickup(this.x + rand(-0.3, 0.3), this.y + rand(-0.3, 0.3), { ammo: what, n: { bullets: 12, shells: 4, cells: 25, grenades: 2, gel: 15 }[what] });
      else Game.spawnPickup(this.x + rand(-0.3, 0.3), this.y + rand(-0.3, 0.3), { item: what });
    }
    if (!this.boss && Math.random() < 0.045) Game.spawnPickup(this.x, this.y, { weapon: Game.randomLootWeapon(), q: Game.randomQuality() });
    Game.stats.kills++;
    if (this.onDeath) this.onDeath(this);
    Story.onKill(this);
  }
  update(dt) {
    if (!this.mesh) return;
    const L = Game.level, pl = Game.player;
    this.flash = Math.max(0, this.flash - dt * 6);
    this.mesh.material.uniforms.uFlash.value = this.flash * 0.8;
    if (this.dead) { this.z = L.floorAt(this.x, this.y) - (this.fly ? 0 : 0); this.zOff = 0; this.setLight(); this.place(); return; }
    if (this.dot > 0) { this.dot -= dt; this.dotTick = (this.dotTick || 0) + dt; if (this.dotTick > 0.5) { this.dotTick = 0; this.damage(this.dotDps * 0.5, 'toxic', 'player'); if (this.dead) return; } }
    const dx = pl.x - this.x, dy = pl.y - this.y, d = Math.sqrt(dx * dx + dy * dy);
    const eyeZ = this.z + this.h * 0.8 + (this.fly ? 0 : 0);
    this.losT -= dt;
    if (this.losT <= 0) { this.losT = 0.2 + Math.random() * 0.1; this.hasLos = d < 30 && L.los(this.x, this.y, eyeZ, pl.x, pl.y, pl.z + 0.55); }
    if (this.dormant) {
      this.anim += dt; this.applyFrame(Math.floor(this.anim * 0.7) % 2 ? 1 : 0);
      if (!this.friendly && !Game.flags.mother_calm && !Game.hasItem('song') && d < 5.5) Game.wakeBoss();
      this.finishUpdate(dt); return;
    }
    const hostile = this.hostile && !Game.player.dead;
    this.anim += dt * (this.state === 'chase' ? this.speed * 2.2 : 1);
    let frame = 0;
    if (this.stun > 0) { this.stun -= dt; frame = 4; this.applyFrame(frame); this.finishUpdate(dt); return; }
    this.cd -= dt; this.timer -= dt;
    const stealth = (pl.armor.body && ARMOR[pl.armor.body].stealth) || 1;
    switch (this.state) {
      case 'idle':
        if (hostile && this.hasLos && d < this.T.alert * stealth) this.alert();
        if (hostile && d < 1.6) this.alert();
        if (!hostile && this.T.speed > 0 && this.timer < 0) { this.timer = rand(2, 5); this.wander = rand(0, TAU); }
        if (!hostile && this.wander !== undefined && this.timer > 1) { this.moveDir(Math.cos(this.wander), Math.sin(this.wander), this.speed * 0.4, dt); frame = (Math.floor(this.anim * 2) % 2) + 1; }
        if (this.state === 'idle') frame = this.idleLife(dt, d, dx, dy, hostile, frame);
        break;
      case 'pain': frame = 4; if (this.timer <= 0) this.state = 'chase'; break;
      case 'flee': {
        frame = (Math.floor(this.anim) % 2) + 1;
        this.moveDir(-dx / d, -dy / d, this.speed * 1.1, dt);
        if (this.timer <= 0) this.state = 'chase';
        break;
      }
      case 'chase': {
        if (!hostile) { this.state = 'idle'; break; }
        const A = this.T.atk;
        if (this.boss) { this.bossThink(dt, d, dx, dy); frame = this.bossFrame; break; }
        const inRange = d <= A.range && (A.type === 'melee' || A.type === 'charge' ? true : this.hasLos);
        if (inRange && this.cd <= 0 && (this.hasLos || d < 1.2)) {
          this.state = 'windup'; this.timer = A.wind * (this.buff > 0 ? 0.6 : 1); this.face = Math.atan2(dy, dx);
          if (A.type === 'charge') { Audio2.play('charge', this); Audio2.grunt(this.T.voice, 'taunt', this); }
          else if (A.type === 'scream') { Audio2.grunt(this.T.voice, 'taunt', this); }
          else if (Math.random() < 0.4) Audio2.grunt(this.T.voice, 'attack', this);
          break;
        }
        if (this.T.still) { frame = 0; break; }
        const keep = this.T.keep || 0;
        let mx = 0, my = 0, sp = this.speed * (this.buff > 0 ? 1.4 : 1);
        if (this.hasLos && d > 0.01) {
          if (d > keep + 0.5 || A.type === 'melee' || A.type === 'charge') { mx = dx / d; my = dy / d; }
          else { // strafe around the player at range
            this.strafe = this.strafe || (Math.random() < 0.5 ? 1 : -1);
            if (Math.random() < dt * 0.4) this.strafe *= -1;
            mx = -dy / d * this.strafe; my = dx / d * this.strafe; sp *= 0.6;
            if (d < keep - 1) { mx -= dx / d * 0.7; my -= dy / d * 0.7; }
          }
        } else {
          const dir = Game.flowDir(this.x, this.y);
          if (dir) { mx = dir[0]; my = dir[1]; }
        }
        if (mx || my) { this.moveDir(mx, my, sp, dt); frame = (Math.floor(this.anim) % 2) + 1; }
        break;
      }
      case 'windup': {
        frame = 3;
        if (this.timer <= 0) this.attack(d, dx, dy);
        break;
      }
      case 'burst': {
        frame = 3;
        if (this.timer <= 0) { this.fireHitscan(d); this.burstLeft--; this.timer = 0.12; if (this.burstLeft <= 0) { this.state = 'chase'; } }
        break;
      }
      case 'charge': {
        frame = (Math.floor(this.anim * 3) % 2) + 1;
        const cs = this.T.atk.chargeSpeed;
        const moved = this.moveDir(Math.cos(this.face), Math.sin(this.face), cs, dt);
        if (d < this.r + 0.35 && !this.hitDone) { this.hitDone = true; Game.hurtPlayer(this.T.atk.dmg * Game.diffMul().dmg, 'phys', this); Game.kick(Math.cos(this.face) * 6, Math.sin(this.face) * 6); Audio2.play('stomp', this); }
        if (!moved || this.timer <= 0) { this.state = moved ? 'chase' : 'pain'; this.timer = moved ? 0 : 0.8; if (!moved) Audio2.play('stomp', this, 0.8); }
        break;
      }
    }
    if (this.buff > 0) this.buff -= dt;
    // facing: attackers square up to the player, movers look where they go, idlers turn slowly
    const st = this.state, toP = Math.atan2(dy, dx);
    if (st !== 'idle') this.faceT = st === 'windup' || st === 'burst' || st === 'pain' ? toP : st === 'charge' ? this.face : st === 'flee' ? this.moveA : (this.hasLos || this.boss || this.T.still) ? toP : this.moveA;
    this.turnTo(this.faceT, st === 'idle' ? 2.6 : st === 'windup' || st === 'burst' ? 16 : 7, dt);
    this.applyFrame(frame);
    this.finishUpdate(dt);
  }
  // idle behaviour: look around, shuffle near home, twitch/gesture, turn toward heard movement
  idleLife(dt, d, dx, dy, hostile, frame) {
    const S = this.T.spr;
    if (frame) { this.faceT = this.moveA; return frame; }
    this.idleT -= dt;
    if (hostile && !this.hasLos && d < this.T.alert * 1.4 && Math.random() < dt * 1.2) { this.faceT = Math.atan2(dy, dx) + rand(-0.35, 0.35); this.shuffle = 0; this.idleT = Math.max(this.idleT, 1.5); }
    if (this.idleT <= 0) {
      this.idleT = rand(1.4, 4.2);
      const r = Math.random(), canMove = this.T.speed > 0 && !this.T.still;
      if (r < 0.45) this.faceT = this.faceA + rand(0.6, 1.9) * (Math.random() < 0.5 ? -1 : 1);
      else if (r < 0.8 && canMove) {
        let a = rand(0, TAU);
        if (dist2(this.x, this.y, this.home.x, this.home.y) > 1.8) a = Math.atan2(this.home.y - this.y, this.home.x - this.x) + rand(-0.5, 0.5);
        this.shufA = a; this.shuffle = rand(0.5, 1.3);
      } else this.gest = rand(0.3, 0.5);
    }
    if (this.shuffle > 0) {
      this.shuffle -= dt; this.faceT = this.shufA;
      if (Math.abs(angDiff(this.faceA, this.shufA)) < 0.7) { this.moveDir(Math.cos(this.shufA), Math.sin(this.shufA), this.speed * 0.28, dt); return (Math.floor(this.anim * 3.2) % 2) + 1; }
    }
    if (S.kind === 'drone') return (Math.floor(this.anim * 14) % 2) + 1; // rotors keep spinning
    if (this.gest > 0) { this.gest -= dt; return (S.kind === 'humanoid' && !S.gun) || S.kind === 'crawler' ? 3 : S.kind === 'humanoid' ? 4 : 0; }
    return 0;
  }
  // optional hook for Game.noise: idle enemies just outside alert range turn toward the sound
  hear(x, y) { if (this.dead || this.state !== 'idle') return; this.faceT = Math.atan2(y - this.y, x - this.x); this.shuffle = 0; this.idleT = rand(1.5, 2.8); }
  finishUpdate(dt) {
    const L = Game.level;
    const fz = L.floorAt(this.x, this.y);
    if (this.fly) { this.bob += dt * 2; this.z = fz; this.zOff = this.fly + Math.sin(this.bob) * 0.06; }
    else { this.z += (fz - this.z) * Math.min(1, dt * 12); this.zOff = 0; }
    const k = this.T.spr.kind, breathe = (k === 'humanoid' || k === 'crawler') && (this.frame === 0 || this.frame === 3 && this.state === 'idle');
    this.mesh.scale.y = breathe ? 1 + Math.sin(this.anim * 2.4 + this.bob) * 0.016 : 1;
    this.updateView();
    this.setLight(); this.place();
  }
  applyFrame(f) { this.frame = f; } // texture is chosen per view in updateView()
  moveDir(mx, my, sp, dt) {
    const L = Game.level;
    const nx = this.x + mx * sp * dt, ny = this.y + my * sp * dt;
    let moved = false;
    if (Game.canStand(nx, this.y, this.r, this.z, this)) { this.x = nx; moved = true; }
    if (Game.canStand(this.x, ny, this.r, this.z, this)) { this.y = ny; moved = true; }
    if (moved && (mx || my)) this.moveA = Math.atan2(my, mx);
    // open doors in the way
    const tx = Math.floor(this.x + mx * 0.6), ty = Math.floor(this.y + my * 0.6);
    const door = L.doorAt(tx, ty);
    if (door && !door.lock && door.target === 0) Game.openDoor(door, true);
    // separation
    for (const e of Game.enemies) if (e !== this && !e.dead) {
      const ddx = this.x - e.x, ddy = this.y - e.y, dd = ddx * ddx + ddy * ddy, rr = (this.r + e.r) * 0.9;
      if (dd < rr * rr && dd > 0.0001) { const k = (rr - Math.sqrt(dd)) * 0.5; const q = Math.sqrt(dd); const px = this.x + ddx / q * k, py = this.y + ddy / q * k; if (Game.canStand(px, py, this.r, this.z, this)) { this.x = px; this.y = py; } }
    }
    return moved;
  }
  attack(d, dx, dy) {
    const A = this.T.atk, pl = Game.player, dm = Game.diffMul().dmg;
    this.cd = A.cd * rand(0.85, 1.2) * (this.buff > 0 ? 0.6 : 1);
    this.state = 'chase';
    if (A.type === 'melee') {
      if (A.leap && d > 0.5 && d < 2) { this.moveDir(dx / d, dy / d, 8, 0.08); }
      if (d < A.range + this.r + 0.15 && this.hasLos) { Game.hurtPlayer(A.dmg * dm, A.dtype, this); Audio2.play('fleshHit', pl, 0.8); }
      else Audio2.play('swing', this, 0.6);
    } else if (A.type === 'hitscan') {
      this.burstLeft = A.burst || 1; this.state = 'burst'; this.timer = 0;
    } else if (A.type === 'proj') {
      this.shoot(A.proj, A.dmg * dm, A.dtype);
    } else if (A.type === 'charge') {
      this.state = 'charge'; this.timer = 1.3; this.hitDone = false; this.face = Math.atan2(dy, dx);
    } else if (A.type === 'scream') {
      Audio2.play('scream', this, 1.2);
      Game.ring(this.x, this.y, this.z + this.h * 0.7, [1, 0.4, 0.8], 3);
      if (d < A.range && this.hasLos) { Game.hurtPlayer(A.dmg * dm, A.dtype, this); Game.glitch = 1; }
      for (const e of Game.enemies) if (!e.dead && e.faction === 'mutant' && dist2(e.x, e.y, this.x, this.y) < 6) e.buff = 5;
    }
  }
  shoot(proj, dmg, dtype, angOff = 0, target = null) {
    const pl = Game.player;
    const sz = this.z + this.h * 0.65 + (this.zOff || 0);
    const tx = (target || pl).x + (pl.vx || 0) * 0.25, ty = (target || pl).y + (pl.vy || 0) * 0.25, tz = pl.z + 0.45;
    const dx = tx - this.x, dy = ty - this.y, dd = Math.sqrt(dx * dx + dy * dy) || 1;
    const a = Math.atan2(dy, dx) + angOff;
    const tFlight = dd / proj.speed;
    let vz = (tz - sz) / tFlight + (proj.grav ? proj.grav * tFlight * 0.5 : 0);
    Game.spawnProj({ x: this.x + Math.cos(a) * (this.r + 0.1), y: this.y + Math.sin(a) * (this.r + 0.1), z: sz, vx: Math.cos(a) * proj.speed, vy: Math.sin(a) * proj.speed, vz, owner: 'enemy', dmg, dtype, ...proj, src: this });
    Audio2.play(dtype === 'toxic' ? 'spit' : this.type === 'warden' ? 'rocket' : 'bolt', this, 0.8);
  }
  fireHitscan(d) {
    const A = this.T.atk, pl = Game.player;
    Audio2.play(A.snd || 'enemyShot', this, 0.85);
    Game.muzzle(this.x, this.y, this.z + this.h * 0.6, A.tracer || 0xffd080);
    if (!this.hasLos) return;
    const moving = Math.hypot(pl.vx || 0, pl.vy || 0) > 1.5 ? 0.15 : 0;
    const n = A.pellets || 1;
    let total = 0;
    for (let i = 0; i < n; i++) {
      const p = clamp(0.95 - d * A.spread * 1.6 - moving, 0.12, 0.95);
      if (Math.random() < p) total += A.dmg;
    }
    Game.tracer(this.x, this.y, this.z + this.h * 0.6, pl.x + rand(-0.3, 0.3), pl.y + rand(-0.3, 0.3), pl.z + 0.4, A.tracer || 0xffd080);
    if (total > 0) Game.hurtPlayer(total * Game.diffMul().dmg, A.dtype, this);
  }
  // ---------- bosses ----------
  bossThink(dt, d, dx, dy) {
    const A = this.T.atk, dm = Game.diffMul().dmg;
    this.bossFrame = (Math.floor(this.anim) % 2) + 1;
    const hpf = this.hp / this.maxHp;
    if (this.type === 'mother') {
      if (this.cd <= 0) {
        this.bossFrame = 3;
        const roll = Math.random();
        const alive = Game.enemies.filter(e => !e.dead && e.type === 'skitter').length;
        if (roll < 0.3 && alive < 7) {
          Audio2.play('spawn', this, 1.2); Audio2.grunt(this.T.voice, 'taunt', this);
          for (let i = 0; i < 3; i++) { const a = rand(0, TAU); const e = Game.spawnEnemy('skitter', this.x + Math.cos(a) * 1.4, this.y + Math.sin(a) * 1.4); if (e) e.alert(); }
          this.cd = 3;
        } else if (d < 2.6) {
          Audio2.play('stomp', this, 1.2); Game.ring(this.x, this.y, this.z + 0.2, [0.6, 1, 0.2], 3.5);
          Game.hurtPlayer(22 * dm, 'phys', this); Game.kick(dx / d * 9, dy / d * 9); this.cd = 1.8;
        } else {
          const n = hpf < 0.5 ? 7 : 5;
          for (let i = 0; i < n; i++) this.shoot(A.proj, A.dmg * dm, 'toxic', (i - (n - 1) / 2) * 0.12);
          Audio2.grunt(this.T.voice, 'attack', this);
          this.cd = hpf < 0.5 ? 1.6 : 2.3;
        }
      }
      // slow drift toward player
      if (d > 3) this.moveDir(dx / d, dy / d, this.speed, dt);
    } else if (this.type === 'warden') {
      if (hpf < 0.5 && this.phase === 0) { this.phase = 1; Audio2.speak('Security! Deploy everything!', VOICES.kade, this); for (let i = 0; i < 3; i++) { const e = Game.spawnEnemy('drone', this.x + rand(-2, 2), this.y + rand(-2, 2)); if (e) { e.friendly = false; e.faction = 'helix'; e.alert(); } } }
      if (hpf < 0.25 && this.phase === 1) { this.phase = 2; Audio2.speak('You think this ends with me?', VOICES.kade, this); this.speed *= 1.4; }
      if (this.laser > 0) {
        this.laser -= dt; this.bossFrame = 3;
        this.laserA += angDiff(this.laserA, Math.atan2(dy, dx)) * dt * 1.3;
        Game.beam(this.x, this.y, this.z + 1.3, this.laserA, 20, 0xff3020);
        const off = Math.abs(angDiff(this.laserA, Math.atan2(dy, dx)));
        this.laserTick = (this.laserTick || 0) - dt;
        if (off < 0.08 && this.hasLos && this.laserTick <= 0) { this.laserTick = 0.15; Game.hurtPlayer(6 * dm, 'energy', this); }
        if (this.laser <= 0) this.cd = 1.2;
        return;
      }
      if (this.cd <= 0) {
        this.bossFrame = 3;
        const roll = Math.random();
        if (d < 3) { Audio2.play('stomp', this, 1.4); Game.ring(this.x, this.y, this.z + 0.2, [1, 0.6, 0.2], 3.5); Game.hurtPlayer(25 * dm, 'phys', this); Game.kick(dx / d * 10, dy / d * 10); this.cd = 1.5; }
        else if (roll < 0.4) { this.laser = 1.6; this.laserA = Math.atan2(dy, dx) - 0.5 * (Math.random() < 0.5 ? 1 : -1); Audio2.play('laser', this, 1.2); Audio2.play('laser', this, 1, 0.5); }
        else { const n = this.phase >= 1 ? 4 : 3; for (let i = 0; i < n; i++) setTimeout(() => { if (!this.dead) this.shoot(A.proj, A.dmg * 2 * dm, 'phys', rand(-0.15, 0.15)); }, i * 180); this.cd = this.phase >= 2 ? 1.2 : 1.8; }
      }
      if (d > 5) this.moveDir(dx / d, dy / d, this.speed, dt);
      else if (d < 3.5) this.moveDir(-dx / d, -dy / d, this.speed * 0.7, dt);
    }
  }
}

// ---------- NPC ----------
const NPC_DEFS = {
  okoro: { name: 'Mama Okoro', voice: 'okoro', spr: { kind: 'humanoid', skin: '#6a4030', cloth: '#e0e8e8', cloth2: '#3a4a50', coat: '#d8e0e0', bulk: 1.2, scarf: '#30a060', eyes: '#202020', head: 1, headShape: 'skull', hair: '#d0d0d0', sleeves: '#d8e0e0' } },
  rook: { name: 'Rook', voice: 'rook', spr: { kind: 'humanoid', skin: '#b08060', cloth: '#4a5a40', cloth2: '#2a2a2a', bulk: 1.05, hair: '#202020', beard: '#3a3030', vest: '#6a5030', eyes: '#202020', headShape: 'box', belt: '#2a2018' } },
  rook2: { name: 'Rook', voice: 'rook', spr: { kind: 'humanoid', skin: '#b08060', cloth: '#4a5a40', cloth2: '#2a2a2a', bulk: 1.05, hair: '#202020', beard: '#3a3030', vest: '#6a5030', eyes: '#202020', headShape: 'box', belt: '#2a2018' } },
  vance: { name: 'Sgt. Vance', voice: 'vance', killable: 'vance', spr: { kind: 'humanoid', skin: '#c09070', cloth: '#d0a020', cloth2: '#202020', bulk: 1.15, helmet: '#303030', visor: '#ffd040', vest: '#2a2a2a', gun: 'rifle', pads: '#d0a020', headShape: 'box' } },
  hush: { name: 'Hush', voice: 'hush', spr: { kind: 'humanoid', skin: '#8a70a0', cloth: '#4a3a5a', cloth2: '#2a2030', bulk: 0.85, spots: '#c0ff60', eyes: '#d0ff80', head: 1.1, coat: '#3a2a4a', hood: '#2a1a3a', headShape: 'long', mask: '#5a4a6a' } },
  hush2: { name: 'Hush', voice: 'hush', spr: { kind: 'humanoid', skin: '#8a70a0', cloth: '#4a3a5a', cloth2: '#2a2030', bulk: 0.85, spots: '#c0ff60', eyes: '#d0ff80', head: 1.1, coat: '#3a2a4a', hood: '#2a1a3a', headShape: 'long', mask: '#5a4a6a' } },
  pixel: { name: 'Pixel', voice: 'pixel', scale: 0.7, spr: { kind: 'humanoid', skin: '#d0a080', cloth: '#ff8020', cloth2: '#304060', bulk: 0.8, goggles: '#40e0ff', hair: '#ff40a0', head: 1.25, headShape: 'dome', sleeves: '#304060', belt: '#ffd040' } },
  noodle: { name: 'Noodle Vendor Sun', voice: 'citizen1', spr: { kind: 'humanoid', skin: '#d0a070', cloth: '#ffffff', cloth2: '#303030', bulk: 1.1, hat: '#e0e0e0', eyes: '#202020', apron: '#e8e8e8', headShape: 'skull', sleeves: '#e0e0e0' } },
  beggar: { name: 'Twitchy Lem', voice: 'citizen2', spr: { kind: 'humanoid', skin: '#a09070', cloth: '#5a5040', cloth2: '#3a3020', bulk: 0.9, hunch: 0.2, tumors: '#a0c060', eyes: '#e0ff80', hood: '#4a4030', headShape: 'wedge' } },
  grinder: { name: 'Grinder', voice: 'grinder', shop: 'guns', spr: { kind: 'humanoid', skin: '#a07050', cloth: '#504030', cloth2: '#2a2018', bulk: 1.5, goggles: '#ffb040', apron: '#4a3420', armBig: true, headShape: 'box', beard: '#3a2a20', hands: '#202020' } },
  patch: { name: 'Patch', voice: 'patch', shop: 'armor', spr: { kind: 'humanoid', skin: '#e0b090', cloth: '#3060a0', cloth2: '#202030', bulk: 0.95, hair: '#ffd040', vest: '#a04040', eyes: '#202020', pads: '#c05050', headShape: 'wedge' } },
  wen: { name: 'Old Wen', voice: 'wen', shop: 'bar', spr: { kind: 'humanoid', skin: '#c0a080', cloth: '#802030', cloth2: '#201010', bulk: 1.0, hunch: 0.12, beard: '#d0d0d0', eyes: '#202020', headShape: 'long', apron: '#3a1a10', hat: '#402020' } },
  tally: { name: 'Tally Sixx', voice: 'tally', spr: { kind: 'humanoid', skin: '#e0c0a0', cloth: '#c040ff', cloth2: '#202030', bulk: 0.85, mohawk: '#40ffe0', visor: '#ff40a0', collar: '#ffffff', headShape: 'wedge', sleeves: '#202030' } },
  saint: { name: 'Saint Rot', voice: 'saint', killable: 'saint', spr: { kind: 'humanoid', skin: '#c0a090', cloth: '#a8ff3c', cloth2: '#202020', bulk: 1.3, crown: '#e0e0d0', vest: '#303030', gun: 'shotgun', eyes: '#ff4040', coat: '#5a7a20', headShape: 'skull', spikes: '#e0e0d0' } },
  citizenA: { name: 'Market Local', voice: 'citizen1', spr: { kind: 'humanoid', skin: '#b08060', cloth: '#40a0c0', cloth2: '#303040', bulk: 1, hair: '#202020', eyes: '#202020', headShape: 'box', belt: '#202020' } },
  citizenB: { name: 'Market Local', voice: 'citizen2', spr: { kind: 'humanoid', skin: '#e0b890', cloth: '#c04060', cloth2: '#202030', bulk: 0.9, hair: '#ffe060', eyes: '#202020', headShape: 'wedge', scarf: '#ffe060' } },
  preacher: { name: 'Bloom Preacher', voice: 'wen', spr: { kind: 'humanoid', skin: '#a09080', cloth: '#303030', cloth2: '#202020', bulk: 1.0, coat: '#1a1a1a', spots: '#c0ff60', eyes: '#c0ff60', hat: '#202020', headShape: 'long' } },
  drunk: { name: 'Snoring Patron', voice: 'grinder', spr: { kind: 'humanoid', skin: '#c09070', cloth: '#506050', cloth2: '#303030', bulk: 1.2, hunch: 0.3, eyes: '#202020', headShape: 'dome', hat: '#504030' } },
  marrow: { name: 'Dr. Ilse Marrow', voice: 'marrow', spr: { kind: 'humanoid', skin: '#e8c8b0', cloth: '#e0e8f0', cloth2: '#304050', coat: '#f0f4f8', bulk: 0.9, hair: '#c0c0c0', goggles: '#80e0ff', headShape: 'long', collar: '#304050' } },
  elder: { name: 'Elder Sough', voice: 'mother', spr: { kind: 'humanoid', skin: '#7a5a8a', cloth: '#3a2a4a', cloth2: '#2a1a3a', coat: '#4a2a5a', bulk: 1.3, hunch: 0.2, spots: '#c0ff60', eyes: '#e0ff80', crown: '#c0b0d0', head: 1.2, headShape: 'dome', hood: '#3a1a4a', eye3: true } },
  bloomkin: { name: 'Bloomborn', voice: 'hush', spr: { kind: 'humanoid', skin: '#9a80b0', cloth: '#3a3a5a', cloth2: '#2a2030', bulk: 0.9, spots: '#c0ff60', eyes: '#d0ff80', tumors: '#a080c0', headShape: 'skull', crouch: true, longArms: true } },
  kade: { name: 'Director Kade', voice: 'kade', spr: { kind: 'humanoid', skin: '#e0c0a0', cloth: '#202428', cloth2: '#101214', coat: '#2a2e34', bulk: 1.0, hair: '#d0d0d0', collar: '#ffffff', eyes: '#40e0ff', headShape: 'long', pads: '#3a3e44' } }
};
for (const k of ['citizenA', 'citizenB', 'preacher', 'bloomkin', 'beggar']) if (NPC_DEFS[k]) NPC_DEFS[k].wander = true;
// ---------- ambient walkers: procedurally dressed locals ----------
const WALKER_NAMES = ['Dock Hand', 'Courier', 'Scrap Picker', 'Off-Shift Nurse', 'Noodle Runner', 'Street Kid', 'Wire Tapper', 'Vat Worker', 'Night Vendor', 'Pipe Fitter', 'Junk Dealer', 'Tea Seller', 'Data Mule', 'Rickshaw Jockey', 'Sign Painter', 'Bloom-Scarred Elder', 'Ex-Ward Grunt', 'Busker', 'Ripperdoc Patient', 'Rain Collector'];
const WALKER_LINES = ['Keep your head down, the Ward is sweeping tonight.', 'Rain tastes like batteries again.', 'You buying or just looking?', 'Sky-cars never stop up there. Must be nice.', 'My shift starts in an hour. Or ended an hour ago. Can\'t tell anymore.', 'Watch the puddles. Some of them glow.', 'Got no creds, got no problems. Mostly.', 'Helix pays double for anyone who \'volunteers\'. Nobody comes back.', 'Hey. Nice piece. Don\'t point it at me.'];
const WALKER_RUMORS = ['Shamblers in the depot again. They like the dark and the noise.', 'Something big lives under the Drain. You can hear it hum at night.', 'Grinder will sell you anything if the creds are real.', 'Someone said the Tower lifts open for Helix keycards only.', 'The Bloom preachers say the rot is a song. I just hear screaming.', 'Saint Rot pays for scrap and pays more for silence.'];
const SKINS = ['#5a3626', '#7a4a32', '#a06a48', '#c89070', '#e0b898', '#b89a80', '#8aa080', '#9a80a8'];
const CLOTH = ['#2a3040', '#3a2a30', '#40506a', '#5a4030', '#2a4a3a', '#c04060', '#d07020', '#3090b0', '#6a3a8a', '#808890', '#a0a040', '#e0e0e0', '#202024'];
const ACC = ['#40e0ff', '#ff4fb0', '#ffc040', '#a8ff3c', '#ff5040', '#c070ff', '#f0f0f0'];
function makeWalkerDef(seed) {
  const r = mulberry(strHash(seed)), pk = a => a[Math.floor(r() * a.length)];
  const spr = { kind: 'humanoid', skin: pk(SKINS), cloth: pk(CLOTH), cloth2: pk(['#202024', '#2a2a30', '#303848', '#3a3028', '#1a2028']), bulk: 0.8 + r() * 0.45, hunch: r() < 0.25 ? r() * 0.2 : 0, headShape: pk(['box', 'wedge', 'skull', 'long', 'dome']), eyes: '#141414', head: 0.92 + r() * 0.2 };
  const top = r();
  if (top < 0.2) spr.hat = pk(CLOTH); else if (top < 0.35) spr.hood = pk(CLOTH); else if (top < 0.45) spr.mohawk = pk(ACC); else if (top < 0.8) spr.hair = pk(['#141414', '#3a2a20', '#d0d0d0', '#ffe060', ...ACC]);
  const face = r();
  if (face < 0.15) spr.goggles = pk(ACC); else if (face < 0.27) { spr.visor = pk(ACC); } else if (face < 0.4) spr.mask = pk(['#202020', '#e0e0e0', '#404850']);
  if (r() < 0.25) spr.beard = pk(['#2a2020', '#605040', '#c0c0c0']);
  const body = r();
  if (body < 0.25) spr.coat = pk(CLOTH); else if (body < 0.45) spr.vest = pk(CLOTH); else if (body < 0.58) spr.apron = pk(['#e0e0e0', '#5a4030', '#303030']);
  if (r() < 0.3) spr.scarf = pk(ACC); if (r() < 0.3) spr.belt = pk(['#2a2018', '#806030', '#404850']);
  if (r() < 0.25) spr.sleeves = pk(CLOTH); if (r() < 0.12) spr.pads = pk(CLOTH);
  if (r() < 0.1) { spr.spots = '#c0ff60'; spr.eyes = '#d0ff80'; }
  const vb = pk(VOICES_CROWD);
  const voiceProf = Object.assign({}, vb, { base: vb.base * (0.78 + r() * 0.5), formant: (vb.formant || 1) * (0.88 + r() * 0.3), speed: 12 + r() * 8, seed: seed, vib: r() * 0.03, breath: r() * 0.3, gruff: r() < 0.3 ? r() * 0.4 : 0 });
  return { name: pk(WALKER_NAMES), voice: 'citizen1', voiceProf, dialog: 'walker', walk: true, scale: 0.92 + r() * 0.14, spr };
}

class NPC extends Ent {
  constructor(id, x, y, def = null) {
    super('npc', x, y);
    if (def) NPC_DEFS[id] = def;
    const D = this.D = NPC_DEFS[id];
    this.npc = id; this.name = D.name; this.r = 0.25; this.h = 0.82 * (D.scale || 1);
    const sp = Sprites.get('npc_' + id, D.spr, 0.6 * (D.scale || 1), this.h);
    this.spr = sp; this.frames = sp.frames;
    this.mesh = makeSprite(this.frames[0], 0.6 * (D.scale || 1), this.h, MAT.HUMAN);
    this.faceA = rand(0, TAU); this.faceT = this.faceA; this.vKey = -1; this.frame = 0;
    this.lookT = rand(1, 5); this.chatT = 0; this.chatCd = rand(2, 8); this.chatW = null; this.scanT = rand(0, 0.5); this.gestT = 0;
    // friendly outline so people never read as targets
    this.glow = makeGlow(this.frames[0], 0.6 * (D.scale || 1), this.h, 0x40ff90);
    this.anim = rand(0, 5); this.flash = 0;
    this.voice = VOICES[D.voice];
    if (D.voiceProf) this.voiceProf = D.voiceProf;
    this.walk = !!D.walk || !!D.wander;
    this.home = { x, y }; this.wt = rand(0.5, 3); this.tgt = null; this.speed = rand(0.65, 1.05); this.wph = rand(0, 2); this.talkT = 0;
  }
  pickTarget() {
    const L = Game.level, rad = this.D.wander ? 2.5 : 7;
    for (let k = 0; k < 12; k++) {
      const tx = Math.floor(this.home.x + rand(-rad, rad)), ty = Math.floor(this.home.y + rand(-rad, rad));
      if (tx < 1 || ty < 1 || tx >= L.w - 1 || ty >= L.h - 1) continue;
      const t = L.T(tx, ty);
      if (t.solid || t.hurt || t.liquid || t.doorRef || t.exit) continue;
      if (Math.abs(L.floorAt(tx + 0.5, ty + 0.5) - this.z) > 0.3) continue;
      if (!L.los(this.x, this.y, this.z + 0.4, tx + 0.5, ty + 0.5, this.z + 0.4)) continue;
      return { x: tx + 0.5, y: ty + 0.5 };
    }
    return null;
  }
  update(dt) {
    this.anim += dt;
    let moving = false;
    const talking = Game.state === 'dialogue' && Dialog.speaker === this;
    this.talkT = Math.max(0, this.talkT - dt);
    this.chatCd -= dt;
    const p = Game.player;
    const pd2 = p ? (p.x - this.x) ** 2 + (p.y - this.y) ** 2 : 99;
    if (this.chatT > 0) { this.chatT -= dt; if (this.chatT <= 0 || !this.chatW || this.chatW.remove || talking) { this.chatT = 0; this.chatW = null; this.chatCd = rand(9, 18); } }
    if (this.walk && !talking && Game.state !== 'dialogue' && this.chatT <= 0) {
      const nearP = pd2 < 0.8;
      if (this.tgt && !nearP) {
        const dx = this.tgt.x - this.x, dy = this.tgt.y - this.y, d = Math.hypot(dx, dy);
        if (d < 0.15) { this.tgt = null; this.wt = rand(1.5, 5); }
        else {
          const sp = this.speed * dt, nx = this.x + dx / d * sp, ny = this.y + dy / d * sp;
          if (Game.canStand(nx, ny, 0.2, this.z, this)) { this.x = nx; this.y = ny; moving = true; this.faceT = Math.atan2(dy, dx); }
          else { this.tgt = null; this.wt = rand(0.4, 1.5); }
        }
      } else if (!nearP) { this.wt -= dt; if (this.wt <= 0) { this.tgt = this.pickTarget(); if (!this.tgt) this.wt = 1; } }
      // bump into a neighbour -> stop and chat for a few seconds, facing each other
      this.scanT -= dt;
      if (this.scanT <= 0 && this.chatCd <= 0) {
        this.scanT = 0.5;
        for (const o of Game.npcs) {
          if (o === this || o.remove || o.chatT > 0 || o.chatCd > 0 || Dialog.speaker === o) continue;
          if ((o.x - this.x) ** 2 + (o.y - this.y) ** 2 > 1.7 * 1.7) continue;
          const t = rand(2.2, 4.5); this.chatT = o.chatT = t; this.chatW = o; o.chatW = this; o.gestT = rand(0.4, 1.2); moving = false; break;
        }
      }
    }
    // where to look: the player when talking/close, the chat partner, else glance around now and then
    if (talking || (!moving && pd2 < 2.5 * 2.5)) this.faceT = Math.atan2(p.y - this.y, p.x - this.x);
    else if (this.chatT > 0 && this.chatW) this.faceT = Math.atan2(this.chatW.y - this.y, this.chatW.x - this.x);
    else if (!moving) { this.lookT -= dt; if (this.lookT <= 0) { this.lookT = rand(1.8, 5.5); this.faceT = Math.random() < 0.3 && this.homeA !== undefined ? this.homeA : this.faceA + rand(0.5, 1.6) * (Math.random() < 0.5 ? -1 : 1); } }
    if (this.homeA === undefined && !this.walk) this.homeA = this.faceA;
    this.turnTo(this.faceT, moving ? 6 : 3.4, dt);
    let f = 0;
    const canGest = !this.D.spr.gun;
    if (moving) { this.wph += dt * this.speed * 4.2; f = Math.floor(this.wph) % 2 ? 1 : 2; }
    else if (talking || this.talkT > 0) f = canGest && (Math.floor(this.anim * 2.2) % 5 === 0) ? 3 : 0; // gesture while speaking
    else if (this.chatT > 0) { this.gestT -= dt; if (this.gestT <= 0) this.gestT = rand(0.9, 2.2); f = canGest && this.gestT < 0.35 ? 3 : 0; }
    this.frame = this.frameNow = f;
    this.mesh.scale.y = moving ? 1 : 1 + Math.sin(this.anim * 2.1 + this.wph) * 0.014; // breathing
    this.updateView();
    this.flash = Math.max(0, this.flash - dt * 5); this.mesh.material.uniforms.uFlash.value = this.flash;
    this.z = Game.level.floorAt(this.x, this.y);
    this.setLight(); this.place();
  }
}

// ---------- Pickup ----------
class Pickup extends Ent {
  constructor(x, y, data) {
    super('pickup', x, y);
    this.data = data; this.r = 0.3; this.t = rand(0, TAU);
    let icon = 'crate', mat = MAT.PICKUP;
    if (data.item) icon = { medkit: 'medkit', stim: 'stim', antitox: 'antitox', battery: 'battery', key_depot: 'key', key_drain: 'key', card_helix: 'key', crate_meds: 'medcrate', bip: 'drone', sample: 'sample', song: 'stone', ledger: 'book', dataspike: 'spike' }[data.item] || 'crate';
    else if (data.ammo) icon = data.ammo; else if (data.creds) icon = 'creds'; else if (data.weapon) icon = 'weapon';
    else if (data.armor) icon = ARMOR[data.armor].slot === 'head' ? 'helmet' : 'armor';
    const big = data.item === 'crate_meds';
    this.mesh = makeSprite(Sprites.icon(icon), big ? 0.5 : 0.34, big ? 0.5 : 0.34, mat);
    this.mesh.material.uniforms.uFull.value = 0.6;
  }
  update(dt) {
    this.t += dt * 2.5; this.z = Game.level.floorAt(this.x, this.y); this.zOff = 0.05 + Math.abs(Math.sin(this.t)) * 0.06;
    this.setLight(); this.place();
    const pl = Game.player;
    if (!pl.dead && dist2(pl.x, pl.y, this.x, this.y) < 0.5 && Math.abs(pl.z - this.z) < 0.6) { if (Game.collect(this.data)) this.destroy(); }
  }
}

// ---------- Prop ----------
class Prop extends Ent {
  constructor(x, y, data) {
    super('prop', x, y);
    this.data = data; this.propId = data.prop;
    const sizes = { barrel: [0.42, 0.58], fire: [0.45, 0.5], trash: [0.6, 0.35], body: [0.7, 0.25], lamp: [0.25, 1.3], plant: [0.5, 0.6], terminal: [0.5, 0.65], pod: [0.6, 0.6] };
    const [w, h] = sizes[data.prop] || [0.5, 0.5];
    this.r = data.prop === 'barrel' ? 0.22 : data.prop === 'lamp' ? 0.1 : data.prop === 'terminal' ? 0.22 : 0;
    this.solid = this.r > 0; this.h = h;
    this.hp = data.explode ? 18 : 0;
    const icon = data.prop === 'barrel' && Game.level.def.id === 'rustline' ? 'barrelR' : data.prop;
    const mat = data.prop === 'fire' ? MAT.FX : data.prop === 'pod' ? MAT.BLOOM : data.prop === 'terminal' ? MAT.METAL : data.prop === 'body' ? MAT.GORE : MAT.WALL;
    this.mesh = makeSprite(Sprites.icon(icon), w, h, mat);
    if (data.prop === 'fire' || data.prop === 'lamp') this.mesh.material.uniforms.uFull.value = 1;
    this.t = rand(0, 10);
    this.z = Game.level.floorAt(x, y);
  }
  damage(amt, dtype) {
    if (!this.data.explode || this.dead) return 0;
    this.hp -= amt;
    if (this.hp <= 0) { this.dead = true; Game.explode(this.x, this.y, this.z + 0.3, 2.4, 70, 'player', true, Game.level.def.id === 'rustline' ? 0xff8030 : 0xa0ff30); this.destroy(); }
    return amt;
  }
  update(dt) {
    this.t += dt;
    if (this.propId === 'fire' && Math.random() < dt * 8) Game.particle(this.x + rand(-0.1, 0.1), this.y + rand(-0.1, 0.1), this.z + 0.45, rand(-0.2, 0.2), rand(-0.2, 0.2), rand(0.6, 1.2), [1, rand(0.4, 0.7), 0.1], 0.04, MAT.FX, 0.8, -0.5);
    if (this.propId === 'pod' && Math.random() < dt * 0.6) Game.particle(this.x, this.y, this.z + 0.4, rand(-0.1, 0.1), rand(-0.1, 0.1), rand(0.1, 0.3), [0.6, 1, 0.2], 0.03, MAT.FX, 2.5, -0.05);
    this.setLight(); this.place();
  }
}
