// ===================================================================
// Weather (3D rain streaks, splashes, gusts, storm cycle, lightning)
// and sky traffic (flying vehicles on lanes above the streets)
// ===================================================================
const Weather = {
  N: 1700, rain: null, pos: null, drops: [], level: null, base: 0, k: 0, storm: 0, stormT: 0, gust: 0, gustT: 0, wind: [0.9, 0.35],
  cars: [], lightT: 6,

  mat(hex, m, emis, fogMul = 1) {
    const c = new THREE.Color(hex);
    return new THREE.ShaderMaterial({
      uniforms: { uCol: { value: new THREE.Vector3(c.r, c.g, c.b) }, uMat: { value: m }, uEmis: { value: emis ? 1 : 0 }, uBlink: { value: 1 }, uFogMul: { value: fogMul }, fogColor: R.fog.color, fogNear: R.fog.near, fogFar: R.fog.far, uExp: R.exposure },
      vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `
precision highp float;
uniform vec3 uCol, fogColor; uniform float uMat, uEmis, uBlink, fogNear, fogFar, uExp, uFogMul; varying vec3 vN; varying vec3 vW;
void main(){
  float d=length(cameraPosition-vW);
  vec3 n=normalize(vN);
  float l=0.35+0.65*max(dot(n,normalize(vec3(0.3,-1.,0.2))*-1.),0.)+0.25*max(dot(n,vec3(0.,-1.,0.)),0.);
  vec3 c=uCol*l*uExp*0.55;
  float m=uMat;
  if(uEmis>0.5){ c=uCol*1.3*uBlink; }
  c=mix(c,fogColor,smoothstep(fogNear*uFogMul,fogFar*uFogMul*1.3,d)*(uEmis>0.5?0.45:0.95));
  gl_FragColor=vec4(c,(m+.5)/32.);
}`
    });
  },

  setup(level, scene) {
    this.level = level; this.cars = [];
    this.base = level.def.rain || 0;
    this.storm = this.base > 0.6 ? 0.6 : 0.2; this.stormT = 20;
    // ---- rain streaks ----
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.N * 6);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const m = new THREE.ShaderMaterial({
      uniforms: { uK: { value: 1 } },
      vertexShader: `void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `precision highp float; uniform float uK; void main(){ gl_FragColor=vec4(vec3(.36,.5,.64)*(0.6+uK*0.4),(16.+.5)/32.); }`,
      depthWrite: false
    });
    this.rain = new THREE.LineSegments(geo, m); this.rain.frustumCulled = false;
    this.drops = [];
    for (let i = 0; i < this.N; i++) this.drops.push({ x: 0, y: 0, z: rand(0, 14), v: rand(13, 18), on: Math.random(), init: false });
    if (this.base > 0) scene.add(this.rain);
    // ---- sky traffic (only districts with open sky) ----
    if (level.def.sky) this.spawnTraffic(scene);
  },

  vehicle(kind) {
    const g = new THREE.Group();
    const box = (w, h, d, x, y, z, col, mat = MAT.VEHICLE, emis = false) => { const ms = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.mat(col, mat, emis, 2)); ms.position.set(x, y, z); g.add(ms); return ms; };
    const lights = [];
    if (kind === 'blimp') {
      const b = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), this.mat(0x3a3e48, MAT.VEHICLE, false, 2)); b.scale.set(6, 1.6, 1.8); g.add(b);
      const ad = box(5.2, 1.1, 0.05, 0, -0.1, 1.82, [0xff4fb0, 0x40e0ff, 0xffc040][Math.floor(Math.random() * 3)], MAT.NEON, true); lights.push({ m: ad, rate: 0.7 });
      box(5.2, 1.1, 0.05, 0, -0.1, -1.82, 0x40e0ff, MAT.NEON, true);
      box(1.6, 0.5, 0.8, 0, -1.7, 0, 0x2a2e34);
      lights.push({ m: box(0.2, 0.2, 0.2, -6, 0, 0, 0xff3030, MAT.NEON, true), rate: 1.3, blink: true });
      return { g, lights, speed: rand(1.5, 2.5), len: 13 };
    }
    const big = kind === 'hauler', pol = kind === 'police';
    const L = big ? 5 : 2.4, Wd = big ? 1.7 : 1.1, H = big ? 1.2 : 0.5;
    const col = pol ? 0xdce2e8 : big ? 0x5a4a3a : [0x4a5060, 0x603040, 0x305060, 0x6a6a70][Math.floor(Math.random() * 4)];
    box(L, H, Wd, 0, 0, 0, col);
    box(L * 0.45, H * 0.7, Wd * 0.8, -L * 0.05, H * 0.8, 0, mulCol(col, 0.6));
    box(L * 0.3, H * 0.45, Wd * 0.82, -L * 0.05, H * 0.82, 0, 0x60d0ff, MAT.WINDOW, true);
    for (const s of [-1, 1]) box(L * 0.35, H * 0.5, 0.3, -L * 0.2, -H * 0.3, s * (Wd / 2 + 0.15), 0x2a2e34);
    // head / tail lights + underglow
    for (const s of [-1, 1]) { box(0.08, 0.14, 0.22, L / 2 + 0.04, 0.05, s * Wd * 0.32, 0xfff4d0, MAT.NEON, true); box(0.08, 0.12, 0.3, -L / 2 - 0.04, 0.05, s * Wd * 0.3, 0xff2030, MAT.NEON, true); }
    const ug = box(L * 0.8, 0.05, Wd * 0.7, 0, -H / 2 - 0.05, 0, [0x40e0ff, 0xff4fb0, 0xa8ff3c][Math.floor(Math.random() * 3)], MAT.NEON, true);
    lights.push({ m: ug, rate: 3, soft: true });
    if (pol) { lights.push({ m: box(0.3, 0.12, 0.3, 0, H * 1.25, -0.2, 0xff2030, MAT.NEON, true), rate: 6, blink: true }); lights.push({ m: box(0.3, 0.12, 0.3, 0, H * 1.25, 0.2, 0x3060ff, MAT.NEON, true), rate: 6, blink: true, ph: Math.PI }); }
    if (big) for (let i = 0; i < 4; i++) box(0.6, 0.1, Wd + 0.02, -L * 0.4 + i * 0.9, H * 0.2, 0, 0xffb040, MAT.NEON, true);
    return { g, lights, speed: big ? rand(5, 8) : pol ? rand(14, 18) : rand(9, 15), len: L };
  },

  spawnTraffic(scene) {
    const L = this.level, n = 12;
    for (let i = 0; i < n; i++) {
      const kind = i === 0 ? 'blimp' : i % 5 === 1 ? 'hauler' : i % 7 === 3 ? 'police' : 'car';
      const v = this.vehicle(kind);
      const alongX = Math.random() < 0.6;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const lane = alongX ? rand(-6, L.h + 6) : rand(-6, L.w + 6);
      const h = kind === 'blimp' ? rand(20, 26) : rand(9, 19);
      const span = (alongX ? L.w : L.h) + 60;
      const c = { ...v, alongX, dir, lane, h, t: rand(0, span), span, bob: rand(0, TAU) };
      if (!alongX) v.g.rotation.y = Math.PI / 2;
      if (dir < 0) v.g.rotation.y += Math.PI;
      scene.add(v.g); this.cars.push(c);
    }
  },

  update(dt) {
    const L = this.level; if (!L) return;
    const cam = R.camera.position;
    // ---- storm cycle: drizzle <-> downpour, wind gusts, lightning ----
    this.stormT -= dt;
    if (this.stormT <= 0) { this.stormT = rand(25, 60); this.stormTarget = this.base >= 0.9 ? rand(0.25, 1) : rand(0.1, 0.6); }
    this.storm = lerp(this.storm, this.stormTarget ?? this.storm, dt * 0.08);
    this.gustT -= dt; if (this.gustT <= 0) { this.gustT = rand(4, 10); this.gustTarget = rand(-1, 1.6); }
    this.gust = lerp(this.gust, this.gustTarget || 0, dt * 0.6);
    const out = Game.rainK ?? 1;
    const inten = this.base * (0.35 + this.storm * 0.9);
    this.k = inten;
    if (this.base > 0 && L.def.sky) {
      this.lightT -= dt * (0.3 + this.storm * 1.4);
      if (this.lightT <= 0) { this.lightT = rand(9, 22); if (this.storm > 0.45 && Audio2.ctx) Ambience.thunder(); else if (this.storm > 0.45) Game.flashSky = 1; }
    }
    // fog thickens a little in heavy rain
    if (L.def.fog) { R.fog.far.value = lerp(R.fog.far.value, L.def.fog.far * VIEW_K * (1 - inten * 0.15), dt * 0.5); }
    // ---- rain streaks around the camera ----
    if (this.base > 0) {
      const wx = this.wind[0] * (0.5 + this.gust), wz = this.wind[1] * (0.5 + this.gust * 0.6);
      const active = inten;
      let splash = 0;
      for (let i = 0; i < this.N; i++) {
        const d = this.drops[i], o = i * 6;
        if (!d.init || Math.abs(d.x - cam.x) > 15 || Math.abs(d.y - cam.z) > 15) { d.x = cam.x + rand(-15, 15); d.y = cam.z + rand(-15, 15); d.z = cam.y + rand(-1, 13); d.init = true; }
        d.z -= d.v * dt; d.x += wx * dt * 2; d.y += wz * dt * 2;
        const tx = Math.floor(d.x), ty = Math.floor(d.y);
        const t = L.T(tx, ty);
        const roofed = t.c !== null && t.c !== undefined;
        const fl = t.solid ? (t.h || 3) : L.floorAt ? L.floorAt(d.x, d.y) : 0;
        if (d.z < fl) {
          if (!roofed && !t.solid && splash < 6 && d.on < active && Math.abs(d.x - cam.x) < 7 && Math.abs(d.y - cam.z) < 7) { splash++; Game.particle(d.x, d.y, fl + 0.03, rand(-0.5, 0.5), rand(-0.5, 0.5), rand(0.8, 1.4), [0.55, 0.7, 0.85], 0.025, MAT.RAIN, 0.22, 9); }
          d.x = cam.x + rand(-15, 15); d.y = cam.z + rand(-15, 15); d.z = cam.y + rand(6, 13); d.on = Math.random();
        }
        const cd2 = (d.x - cam.x) ** 2 + (d.y - cam.z) ** 2;
        const vis = d.on < active && !roofed && cd2 > 3.2; // keep streaks out of the player's face / off nearby actors
        if (!vis) { this.pos[o] = this.pos[o + 3] = 0; this.pos[o + 1] = this.pos[o + 4] = -999; this.pos[o + 2] = this.pos[o + 5] = 0; continue; }
        const sl = 0.42;
        this.pos[o] = d.x; this.pos[o + 1] = d.z; this.pos[o + 2] = d.y;
        this.pos[o + 3] = d.x - wx * 0.06; this.pos[o + 4] = d.z + sl; this.pos[o + 5] = d.y - wz * 0.06;
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
      this.rain.material.uniforms.uK.value = inten * out;
    }
    // ---- sky traffic ----
    const tt = Game.t || 0;
    for (const c of this.cars) {
      c.t += c.speed * dt; if (c.t > c.span) c.t -= c.span;
      const along = -30 + c.t;
      const p = c.dir > 0 ? along : c.span - 30 - c.t;
      const y = c.h + Math.sin(tt * 0.6 + c.bob) * 0.25;
      if (c.alongX) c.g.position.set(p, y, c.lane); else c.g.position.set(c.lane, y, p);
      c.g.rotation.z = Math.sin(tt * 0.8 + c.bob) * 0.04;
      for (const l of c.lights) {
        const ph = tt * l.rate + (l.ph || 0);
        l.m.material.uniforms.uBlink.value = l.blink ? (Math.sin(ph * 2) > 0 ? 1.2 : 0.15) : l.soft ? 0.75 + 0.25 * Math.sin(ph) : 1;
      }
    }
  }
};
