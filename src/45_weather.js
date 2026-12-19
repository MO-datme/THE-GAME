// ===================================================================
// Weather (3D rain streaks, wind-driven rain sheets, puddle ripples,
// neon glow mist, storm cycle, forked lightning) and sky traffic
// (flying vehicles on lanes above the streets).
// Skyline: the far city seen from every outdoor district: THE WALL (a lit
// levee + glass dome ring), HELIX TOWER with its knotted-helix hologram,
// arcologies with window grids, giant holo billboards, traffic light trails.
// Everything far is real geometry (parallax-correct), merged, emissive,
// animated in shaders (no lights, no per-frame allocation).
// ===================================================================
const Weather = {
  N: 2200, rain: null, pos: null, drops: [], level: null, base: 0, k: 0, storm: 0, stormT: 0, gust: 0, gustT: 0, wind: [0.9, 0.35],
  cars: [], lightT: 6, sheets: null, ripples: null, ripT: null, ripN: 48, ripI: 0, neonSpots: [], mistAcc: 0, strikeT: 0, flash: 0,

  mat(hex, m, emis, fogMul = 1) {
    const c = new THREE.Color(hex);
    return new THREE.ShaderMaterial({
      uniforms: { uCol: { value: new THREE.Vector3(c.r, c.g, c.b) }, uMat: { value: m }, uEmis: { value: emis ? 1 : 0 }, uBlink: { value: 1 }, uFogMul: { value: fogMul }, fogColor: R.fog.color, fogNear: R.fog.near, fogFar: R.fog.far, uExp: R.exposure },
      vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `
precision highp float;
uniform vec3 uCol, fogColor; uniform float uMat, uEmis, uBlink, fogNear, fogFar, uExp, uFogMul; varying vec3 vN; varying vec3 vW;
// surface grit for the flat-coloured props: pixel grain, grime blotches and rust/water streaks running down,
// in world space on the face's own plane (so merged boxes need no UVs), snapped to 16 texels a unit like the art
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
vec3 grit(vec3 c, vec3 n, vec3 w){
  vec3 a=abs(n); vec2 uv = a.y>a.x&&a.y>a.z ? w.xz : (a.x>a.z ? w.zy : w.xy);
  uv=floor(uv*16.)/16.;
  float g=h2(floor(uv*16.))-.5;                                   // per-texel grain
  float b=vn(uv*1.7)*.65+vn(uv*5.3)*.35;                          // grime blotches
  float s=a.y<.5 ? vn(vec2(uv.x*9.,uv.y*.35))*smoothstep(.55,.9,vn(vec2(uv.x*2.3,7.))) : 0.;   // streaks on walls
  c*=1.+g*.16;
  c=mix(c,vec3(.13,.10,.07)*length(c),smoothstep(.45,.85,b)*.55);
  c=mix(c,c*vec3(.75,.55,.4),s*.6);
  return c;
}
void main(){
  float d=length(cameraPosition-vW);
  vec3 n=normalize(vN);
  float l=0.35+0.65*max(dot(n,normalize(vec3(0.3,-1.,0.2))*-1.),0.)+0.25*max(dot(n,vec3(0.,-1.,0.)),0.);
  vec3 c=(uEmis>0.5?uCol:grit(uCol,n,vW))*l*uExp*0.55;
  float m=uMat;
  if(uEmis>0.5){ c=uCol*1.3*uBlink; }
  c=mix(c,fogColor,smoothstep(fogNear*uFogMul,fogFar*uFogMul*1.3,d)*(uEmis>0.5?0.45:0.95));
  gl_FragColor=vec4(c,(m+.5)/32.);
}`
    });
  },

  setup(level, scene) {
    this.level = level; this.cars = []; this.neonSpots = this.neonSpots || [];
    this.base = level.def.rain || 0;
    this.storm = this.base > 0.6 ? 0.7 : 0.25; this.stormT = 14; this.stormTarget = this.storm;
    this.flash = 0; this.strikeT = 0; this.lightT = rand(4, 9);
    // ---- rain streaks (near the camera) ----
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
    this.sheets = null; this.ripples = null;
    if (this.base > 0) {
      scene.add(this.rain);
      this.sheets = this.makeSheets(0); scene.add(this.sheets);
      if (level.def.sky) { this.ripples = this.makeRipples(); scene.add(this.ripples); }
    }
    // ---- sky traffic + skyline (only districts with open sky) ----
    if (level.def.sky) {
      try { Skyline.build(level, scene); } catch (e) { console.warn('skyline', e); }
      if (this.base > 0 || Skyline.above) this.spawnTraffic(scene);
      // the Sprawl's rain seen from above the dome: sheets outside the ring only
      if (this.base <= 0 && Skyline.above && Skyline.ring) { this.sheets = this.makeSheets(1); this.sheets.material.uniforms.uK.value = 0.9; scene.add(this.sheets); }
    } else Skyline.clear();
  },

  // wind-driven rain curtains 12..60 units out, fully animated on the GPU
  makeSheets(outside) {
    const n = 2400, pos = new Float32Array(n * 6), sd = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) {
      const a = Math.random(), b = Math.random(), c = Math.random(), l = rand(0.8, 1.6);
      for (let e = 0; e < 2; e++) { const o = (i * 2 + e) * 4; sd[o] = a; sd[o + 1] = b; sd[o + 2] = c; sd[o + 3] = e * l; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('sd', new THREE.BufferAttribute(sd, 4));
    const R0 = Skyline.ring || [0, 0, 0, 0];
    const mat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uK: { value: 0 }, uWind: { value: new THREE.Vector2(1, 0.4) }, uCam: { value: new THREE.Vector3() }, uOut: { value: outside ? 1 : 0 }, uRing: { value: new THREE.Vector3(R0[0], R0[1], R0[2]) }, uFlash: { value: 0 } },
      vertexShader: `attribute vec4 sd; uniform float uT, uK, uOut; uniform vec2 uWind; uniform vec3 uCam, uRing; varying float vA;
void main(){
  float span = uOut>0.5 ? 220. : 110.;
  vec2 drift = uWind*uT*(uOut>0.5?6.:9.);
  vec2 p = uCam.xz + (fract(sd.xy + drift/span) - 0.5)*span;
  float fall = fract(sd.z - uT*(uOut>0.5?0.35:0.9));
  float y = uOut>0.5 ? -70. + fall*72. : uCam.y - 6. + fall*26.;
  y += sd.w*(uOut>0.5?6.:2.2);
  p -= uWind*sd.w*(uOut>0.5?2.4:0.9);
  float d = length(p-uCam.xz);
  // sweeping curtains: density bands perpendicular to the wind, moving with it
  vec2 wn = normalize(uWind+vec2(0.001));
  float band = sin(dot(p, wn)*0.11 - uT*2.2 + sin(dot(p, vec2(-wn.y, wn.x))*0.05)*2.) * 0.5 + 0.5;
  float vis = step(1.-uK*0.85, band*0.75 + sd.x*0.25*fract(sd.y*7.));
  if(uOut<0.5){ vis *= step(12., d); } else { vis *= step(uRing.z+6., length(p-uRing.xy)); }
  vA = vis*(0.55+0.45*band);
  gl_Position = projectionMatrix*viewMatrix*vec4(p.x, y, p.y, 1.);
  if(vis<0.5) gl_Position=vec4(9.,9.,9.,1.);
}`,
      fragmentShader: `precision highp float; uniform float uK, uFlash; varying float vA; void main(){ if(vA<0.01) discard; gl_FragColor=vec4(vec3(.34,.46,.62)*(0.45+uK*0.5)*vA + vec3(.5,.55,.8)*uFlash*0.6,(16.+.5)/32.); }`,
      depthWrite: false
    });
    const ls = new THREE.LineSegments(geo, mat); ls.frustumCulled = false; ls.renderOrder = 4;
    return ls;
  },

  // expanding rings on wet floors near the camera
  makeRipples() {
    const n = this.ripN, S = 10, pos = new Float32Array(n * S * 2 * 3), rp = new Float32Array(n * S * 2 * 4);
    for (let i = 0; i < n; i++) for (let s = 0; s < S; s++) for (let e = 0; e < 2; e++) {
      const a = (s + e) / S * TAU, o = ((i * S + s) * 2 + e);
      pos[o * 3] = Math.cos(a); pos[o * 3 + 1] = 0; pos[o * 3 + 2] = Math.sin(a);
      rp[o * 4] = 0; rp[o * 4 + 1] = -99; rp[o * 4 + 2] = 0; rp[o * 4 + 3] = -9;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('rp', new THREE.BufferAttribute(rp, 4));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uK: { value: 1 } },
      vertexShader: `attribute vec4 rp; uniform float uT; varying float vA; void main(){ float age=uT-rp.w; float r=0.04+age*0.42; vA=clamp(1.-age/0.75,0.,1.); vec3 p=rp.xyz+vec3(position.x*r,0.,position.z*r); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); if(age>0.75||age<0.) gl_Position=vec4(9.,9.,9.,1.); }`,
      fragmentShader: `precision highp float; uniform float uK; varying float vA; void main(){ gl_FragColor=vec4(vec3(.5,.66,.8)*(0.25+0.6*vA)*uK,(9.+.5)/32.); }`,
      depthWrite: false
    });
    const ls = new THREE.LineSegments(geo, mat); ls.frustumCulled = false;
    this.ripT = new Float32Array(n).fill(-9);
    return ls;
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
    for (const s of [-1, 1]) { box(0.08, 0.14, 0.22, L / 2 + 0.04, 0.05, s * Wd * 0.32, 0xfff4d0, MAT.NEON, true); box(0.08, 0.12, 0.3, -L / 2 - 0.04, 0.05, s * Wd * 0.3, 0xff2030, MAT.NEON, true); }
    const ug = box(L * 0.8, 0.05, Wd * 0.7, 0, -H / 2 - 0.05, 0, [0x40e0ff, 0xff4fb0, 0xa8ff3c][Math.floor(Math.random() * 3)], MAT.NEON, true);
    lights.push({ m: ug, rate: 3, soft: true });
    if (pol) { lights.push({ m: box(0.3, 0.12, 0.3, 0, H * 1.25, -0.2, 0xff2030, MAT.NEON, true), rate: 6, blink: true }); lights.push({ m: box(0.3, 0.12, 0.3, 0, H * 1.25, 0.2, 0x3060ff, MAT.NEON, true), rate: 6, blink: true, ph: Math.PI }); }
    if (big) for (let i = 0; i < 4; i++) box(0.6, 0.1, Wd + 0.02, -L * 0.4 + i * 0.9, H * 0.2, 0, 0xffb040, MAT.NEON, true);
    return { g, lights, speed: big ? rand(5, 8) : pol ? rand(14, 18) : rand(9, 15), len: L };
  },

  spawnTraffic(scene) {
    const L = this.level, n = 12, lo = Skyline.above ? -26 : 9, hi = Skyline.above ? -8 : 19;
    for (let i = 0; i < n; i++) {
      const kind = i === 0 ? 'blimp' : i % 5 === 1 ? 'hauler' : i % 7 === 3 ? 'police' : 'car';
      const v = this.vehicle(kind);
      const alongX = Math.random() < 0.6;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const lane = alongX ? rand(-6, L.h + 6) : rand(-6, L.w + 6);
      const h = kind === 'blimp' ? (Skyline.above ? rand(14, 22) : rand(20, 26)) : rand(lo, hi);
      const span = (alongX ? L.w : L.h) + 60;
      const c = { ...v, alongX, dir, lane, h, t: rand(0, span), span, bob: rand(0, TAU) };
      if (!alongX) v.g.rotation.y = Math.PI / 2;
      if (dir < 0) v.g.rotation.y += Math.PI;
      scene.add(v.g); this.cars.push(c);
    }
  },

  // forked lightning + skyline flash; thunder through the ambience bus
  strike() {
    this.strikeT = 0.62;
    Skyline.bolt();
    if (typeof Ambience !== 'undefined' && Ambience.thunder && typeof Audio2 !== 'undefined' && Audio2.ctx) { try { Ambience.thunder(); } catch (e) {} }
    if (typeof Game !== 'undefined') Game.flashSky = Skyline.above ? Math.min(Game.flashSky || 0, 0.25) : Math.max(Game.flashSky || 0, 0.9);
    this._fs = (typeof Game !== 'undefined' && Game.flashSky) || 0;
  },

  update(dt) {
    const L = this.level; if (!L) return;
    const cam = R.camera.position, T = (typeof Game !== 'undefined' && Game.t) || 0;
    // ---- storm cycle: drizzle <-> downpour, wind gusts, lightning ----
    this.stormT -= dt;
    if (this.stormT <= 0) { this.stormT = rand(20, 45); this.stormTarget = this.base >= 0.9 ? rand(0.35, 1.25) : rand(0.15, 0.75); }
    this.storm = lerp(this.storm, this.stormTarget ?? this.storm, dt * 0.1);
    this.gustT -= dt; if (this.gustT <= 0) { this.gustT = rand(3, 8); this.gustTarget = rand(-0.6, 1.4 + this.storm * 0.8); }
    this.gust = lerp(this.gust, this.gustTarget || 0, dt * 0.7);
    const out = Game.rainK ?? 1;
    const inten = this.base * (0.35 + this.storm * 0.9);
    this.k = inten;
    if (L.def.sky && (this.base > 0 || Skyline.above)) {
      this.lightT -= dt * (0.35 + this.storm * 1.6);
      if (this.lightT <= 0) { this.lightT = rand(5, 14); if (this.storm > 0.35 || Skyline.above) this.strike(); }
      // the ambience bed throws its own thunder (it sets Game.flashSky): give it a bolt too
      const fs = Game.flashSky || 0;
      if (fs > 0.95 && (this._fs || 0) < 0.5 && this.strikeT <= 0) { this.strikeT = 0.62; Skyline.bolt(); if (Skyline.above) Game.flashSky = 0.25; }
      this._fs = Game.flashSky || 0;
    }
    // flash envelope: bright, gap, re-strike, decay
    if (this.strikeT > 0) {
      this.strikeT -= dt; const s = this.strikeT;
      this.flash = s > 0.5 ? 1 : s > 0.42 ? 0.15 : s > 0.34 ? 0.85 : Math.max(0, s / 0.34) * 0.5;
    } else this.flash = 0;
    // fog thickens a little in heavy rain
    if (L.def.fog) { R.fog.far.value = lerp(R.fog.far.value, L.def.fog.far * VIEW_K * (1 - inten * 0.15), dt * 0.5); }
    const wx = this.wind[0] * (0.5 + this.gust), wz = this.wind[1] * (0.5 + this.gust * 0.6);
    // ---- rain streaks around the camera ----
    if (this.base > 0) {
      const active = inten * 0.85;
      let splash = 0, rip = 0;
      for (let i = 0; i < this.N; i++) {
        const d = this.drops[i], o = i * 6;
        if (!d.init || Math.abs(d.x - cam.x) > 15 || Math.abs(d.y - cam.z) > 15) { d.x = cam.x + rand(-15, 15); d.y = cam.z + rand(-15, 15); d.z = cam.y + rand(-1, 13); d.init = true; }
        d.z -= d.v * dt; d.x += wx * dt * 2.6; d.y += wz * dt * 2.6;
        const tx = Math.floor(d.x), ty = Math.floor(d.y);
        const t = L.T(tx, ty);
        const roofed = t.c !== null && t.c !== undefined;
        const fl = t.solid ? (t.h || 3) : L.floorAt ? L.floorAt(d.x, d.y) : 0;
        if (d.z < fl) {
          if (!roofed && !t.solid && d.on < active && Math.abs(d.x - cam.x) < 7 && Math.abs(d.y - cam.z) < 7) {
            if (splash < 6) { splash++; Game.particle(d.x, d.y, fl + 0.03, rand(-0.5, 0.5), rand(-0.5, 0.5), rand(0.8, 1.4), [0.55, 0.7, 0.85], 0.025, MAT.RAIN, 0.22, 9); }
            if (this.ripples && rip < 2 && (d.x - cam.x) ** 2 + (d.y - cam.z) ** 2 > 1.2) { rip++; this.ripple(d.x, fl + 0.016, d.y, T); }
          }
          d.x = cam.x + rand(-15, 15); d.y = cam.z + rand(-15, 15); d.z = cam.y + rand(6, 13); d.on = Math.random();
        }
        const cd2 = (d.x - cam.x) ** 2 + (d.y - cam.z) ** 2;
        const vis = d.on < active && !roofed && cd2 > 3.2; // keep streaks out of the player's face / off nearby actors
        if (!vis) { this.pos[o] = this.pos[o + 3] = 0; this.pos[o + 1] = this.pos[o + 4] = -999; this.pos[o + 2] = this.pos[o + 5] = 0; continue; }
        const sl = 0.42 + this.storm * 0.25;
        this.pos[o] = d.x; this.pos[o + 1] = d.z; this.pos[o + 2] = d.y;
        this.pos[o + 3] = d.x - wx * 0.09; this.pos[o + 4] = d.z + sl; this.pos[o + 5] = d.y - wz * 0.09;
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
      this.rain.material.uniforms.uK.value = inten * out;
      if (this.ripples) { const u = this.ripples.material.uniforms; u.uT.value = T; u.uK.value = Math.min(1, inten * 1.2); if (this._ripDirty) { this.ripples.geometry.attributes.rp.needsUpdate = true; this._ripDirty = false; } }
      // ---- glow mist: rain hitting neon kicks up coloured haze ----
      const sp = this.neonSpots;
      if (sp.length && L.def.sky) {
        this.mistAcc += dt * (6 + inten * 22);
        let tries = 0;
        while (this.mistAcc > 1 && tries++ < 40) {
          const s = sp[(Math.random() * sp.length) | 0];
          if (Math.abs(s[0] - cam.x) > 11 || Math.abs(s[1] - cam.z) > 11) continue;
          this.mistAcc--;
          const k = rand(0.35, 0.6);
          Game.particle(s[0] + rand(-0.35, 0.35), s[1] + rand(-0.35, 0.35), s[2] + rand(-0.3, 0.2), wx * 0.25 + rand(-0.1, 0.1), wz * 0.25 + rand(-0.1, 0.1), rand(-0.15, 0.1), [s[3] * k, s[4] * k, s[5] * k], rand(0.05, 0.09), MAT.FX, rand(0.6, 1.3), -0.05);
        }
        if (this.mistAcc > 3) this.mistAcc = 0;
      }
    }
    if (this.sheets) {
      const u = this.sheets.material.uniforms;
      u.uT.value = T; u.uCam.value.copy(cam); u.uWind.value.set(wx, wz); u.uFlash.value = this.flash;
      if (!u.uOut.value) u.uK.value = Math.min(1, inten * (0.75 + this.storm * 0.4));
    }
    // ---- sky traffic ----
    for (const c of this.cars) {
      c.t += c.speed * dt; if (c.t > c.span) c.t -= c.span;
      const along = -30 + c.t;
      const p = c.dir > 0 ? along : c.span - 30 - c.t;
      const y = c.h + Math.sin(T * 0.6 + c.bob) * 0.25;
      if (c.alongX) c.g.position.set(p, y, c.lane); else c.g.position.set(c.lane, y, p);
      c.g.rotation.z = Math.sin(T * 0.8 + c.bob) * 0.04;
      for (const l of c.lights) {
        const ph = T * l.rate + (l.ph || 0);
        l.m.material.uniforms.uBlink.value = l.blink ? (Math.sin(ph * 2) > 0 ? 1.2 : 0.15) : l.soft ? 0.75 + 0.25 * Math.sin(ph) : 1;
      }
    }
    Skyline.update(dt, T, this.flash);
  },

  ripple(x, y, z, T) {
    const i = this.ripI = (this.ripI + 1) % this.ripN;
    if (T - this.ripT[i] < 0.75) return;
    this.ripT[i] = T;
    if (typeof Game !== 'undefined' && Game.fxp && Math.random() < 0.6) Game.fxp('splash', x, z, y + 0.05, 0, 0, 0, [0.42, 0.55, 0.7], rand(0.12, 0.2), MAT.LIQUID, 0.4, 0, 1.2);   // RD splash crown (three coords: y is height)
    const a = this.ripples.geometry.attributes.rp.array, S = 20;
    for (let v = 0; v < S; v++) { const o = (i * S + v) * 4; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = T; }
    this._ripDirty = true;
  }
};

// ===================================================================
// Skyline
// ===================================================================
const Skyline = {
  root: null, above: false, ring: null, mat: null, lineMat: null, boards: [], cones: [], holo: null, boltGeo: null, boltT: 0, tops: [], beam: null,
  // billboard copy from the design doc, verbatim, split into pages big enough to read through the glyphs
  SLOGANS: {
    stillwater: { col: 0x40e0ff, pages: [['STILLWATER.'], ['ONE MORE WEEK'], ['WITH THE'], ['PEOPLE'], ['YOU LOVE.'], ['28 CR.']] },
    helix: { col: 0x50ffa0, pages: [['HELIX'], ['BIODYNE.'], ['WE MAKE'], ['TOMORROW'], ['LAST.']] },
    courier: { col: 0xffc040, pages: [['BE A'], ['COURIER.'], ['SEE THE SUN.', '*Must pass implant suitability.']] },
    ward: { col: 0xff5040, pages: [['REPORT'], ['TURNING.'], ['A REPORTED'], ['NEIGHBOUR'], ['IS A SAFE'], ['NEIGHBOUR.']] },
    saint: { col: 0xff4fb0, pages: [['SAINT ROT'], ['SAVES.'], ['CHEAP.'], ['WHO PAYS'], ['THE ROT?']], hacked: true },
    evergreen: { col: 0x60ffa0, pages: [['EVERGREEN,'], ['MONTHLY.'], ['RENEW BEFORE'], ['YOU NOTICE.']] },
    wallwell: { col: 0xffd080, pages: [['THE WALL'], ['KEEPS US'], ['WELL.']] },
  },
  DISTRICT: { rustline: ['stillwater', 'ward', 'helix', 'courier'], market: ['saint', 'courier', 'stillwater', 'helix'], terrace: ['evergreen', 'wallwell', 'helix'] },

  clear() { if (this.root && this.root.parent) this.root.parent.remove(this.root); this.root = null; this.cloudMat = null; this.backMat = null; this.traffic = null; this.boards = []; this.cones = []; this.holo = null; this.ring = null; this.above = false; this.beam = null; },

  // how open the horizon is in each of N directions, seen from the outdoor streets
  scan(L, N) {
    const sc = new Float32Array(N), W = L.w, H = L.h;
    for (let y = 1; y < H - 1; y += 2) for (let x = 1; x < W - 1; x += 2) {
      const t = L.T(x, y); if (t.solid || (t.c !== null && t.c !== undefined)) continue;
      const eye = (t.f || 0) + 0.62;
      for (let k = 0; k < N; k++) {
        const a = k / N * TAU, dx = Math.cos(a), dy = Math.sin(a); let mx = 0;
        for (let d = 0.8; d < 40; d += 0.8) {
          const px = x + 0.5 + dx * d, py = y + 0.5 + dy * d;
          if (px < 0 || py < 0 || px >= W || py >= H) break;
          const b = L.T(px, py); if (!b.solid) continue;
          const e = (b.h - eye) / d; if (e > mx) mx = e;
        }
        sc[k] += mx < 0.3 ? 1 : mx < 0.6 ? 0.5 : mx < 1 ? 0.15 : 0;
      }
    }
    const out = new Float32Array(N);
    for (let k = 0; k < N; k++) out[k] = sc[k] * 0.5 + (sc[(k + 1) % N] + sc[(k + N - 1) % N]) * 0.25;
    return out;
  },

  build(L, scene) {
    this.clear();
    const id = L.def.id, sky = L.def.sky || {};
    const above = this.above = id === 'terrace' || !!(L.def.skyline && L.def.skyline.mode === 'above');
    const rnd = mulberry(strHash(id + '_skyline')), RR = (a, b) => a + (b - a) * rnd();
    const root = this.root = new THREE.Group(); scene.add(root);
    const W = L.w, H = L.h, cx = W / 2, cz = H / 2;
    const N = 32, sc = this.scan(L, N);
    const order = [...Array(N).keys()].sort((a, b) => sc[b] - sc[a]);
    const angOf = k => k / N * TAU;
    const edge = a => Math.min(Math.abs((W / 2) / (Math.cos(a) || 1e-6)), Math.abs((H / 2) / (Math.sin(a) || 1e-6)));
    // ---- geometry accumulators: one merged mesh (bodies/windows/neon) + one line set ----
    const P = [], Nn = [], C = [], K = [];
    const lp = [], lc = [];
    const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), nm = new THREE.Matrix3();
    const BOXG = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    const CYL8 = new THREE.CylinderGeometry(1, 1, 1, 8, 1).toNonIndexed();
    const CONE8 = new THREE.CylinderGeometry(0.06, 1, 1, 8, 1).toNonIndexed();
    const put = (geo, x, y, z, sx, sy, sz, ry, col, kind, seed, wsz) => {
      tmpM.compose(tmpV.set(x, y, z), tmpQ.setFromEuler(tmpE.set(0, ry, 0)), tmpS.set(sx, sy, sz)); nm.getNormalMatrix(tmpM);
      const p = geo.attributes.position, n = geo.attributes.normal, c = hexToArr(col);
      for (let i = 0; i < p.count; i++) {
        tmpV.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(tmpM); P.push(tmpV.x, tmpV.y, tmpV.z);
        tmpV.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix3(nm).normalize(); Nn.push(tmpV.x, tmpV.y, tmpV.z);
        C.push(c[0], c[1], c[2]); K.push(kind, seed, wsz);
      }
    };
    const box = (x, y, z, w, h, d, ry, col, kind, seed = 0, wsz = 2) => put(BOXG, x, y + h / 2, z, w, h, d, ry, col, kind, seed, wsz);
    const line = (x0, y0, z0, x1, y1, z1, col, k = 1) => { const c = hexToArr(col); lp.push(x0, y0, z0, x1, y1, z1); lc.push(c[0] * k, c[1] * k, c[2] * k, c[0] * k, c[1] * k, c[2] * k); };
    const tops = this.tops = [];
    // distance from the level centre to the Wall's outer face along direction a (Infinity if the ray misses the ring)
    const wallDist = (a, ox = cx, oz = cz) => { const dx = Math.cos(a), dz = Math.sin(a), fx = ox - this.ring[0], fz = oz - this.ring[1], b = fx * dx + fz * dz, c = fx * fx + fz * fz - (this.ring[2] + 9) ** 2, D = b * b - c; return D < 0 ? Infinity : -b - Math.sqrt(D) > 0 ? -b - Math.sqrt(D) : Infinity; };
    // anything standing in front of the Wall stays well under its lit rim as seen from the streets
    const capH = (x, z, h) => { if (above) return h; const a = Math.atan2(z - cz, x - cx), d = Math.hypot(x - cx, z - cz), wd = wallDist(a); return d < wd ? Math.min(h, Math.max(8, d / wd * wallH * 0.62)) : h; };
    // ---- placement of the Wall ring and Helix Tower ----
    let wa, ringR, ringX, ringZ, wallH, base, domeH, wallFront = 0;
    if (above) {
      // the level sits on the Wall's inner rim; the drop (best view) faces outward
      const k = order[0]; const da = angOf(k);
      wa = da + Math.PI; // tower lies behind us
      const towerD = edge(wa) + 70;
      ringX = cx + Math.cos(wa) * towerD; ringZ = cz + Math.sin(wa) * towerD;
      ringR = towerD + edge(da) + 3;
      wallH = 46; base = -46; domeH = 120;
    } else {
      // close enough that the levee reads as a horizon-wide cliff of light (~28 deg) over the street ends, with the Lid's dome
      // and Helix Tower rising behind it, all inside a normal view without looking up
      const k = order[0]; wa = angOf(k);
      ringR = 250; const near = wallFront = edge(wa) + 75;
      ringX = cx + Math.cos(wa) * (near + ringR); ringZ = cz + Math.sin(wa) * (near + ringR);
      wallH = 62; base = -1; domeH = 125;
    }
    this.ring = [ringX, ringZ, ringR, base, wallH];
    const wallTop = base + wallH;
    // ---- THE WALL: levee ring, ship-lit ----
    const SEG = above ? 120 : 160;
    for (let i = 0; i < SEG; i++) {
      const a = i / SEG * TAU, a1 = (i + 1) / SEG * TAU, am = (a + a1) / 2;
      const chord = 2 * ringR * Math.sin(Math.PI / SEG) + 0.6;
      const px = ringX + Math.cos(am) * ringR, pz = ringZ + Math.sin(am) * ringR, ry = -am + Math.PI / 2;
      put(BOXG, px, base + wallH / 2, pz, chord, wallH, 7, ry, 0x23222a, 3, i, 2);
      put(BOXG, ringX + Math.cos(am) * (ringR + 7), base + wallH * 0.22, ringZ + Math.sin(am) * (ringR + 7), chord * 1.04, wallH * 0.44, 9, ry, 0x1c1c22, 3, i, 2);
      if (i % 6 === 0) { // watch towers with blinking beacons
        const tx = ringX + Math.cos(am) * (ringR + 1), tz = ringZ + Math.sin(am) * (ringR + 1);
        box(tx, wallTop - 1, tz, 5, 9, 5, ry, 0x2a2a32, 0, 500 + i, 1.6);
        box(tx, wallTop + 8, tz, 6, 0.6, 6, ry, 0xffb060, 1, 0);
        box(tx, wallTop + 11, tz, 0.8, 0.8, 0.8, 0, 0xff3020, 2, i * 0.13);
        tops.push([tx, wallTop + 9, tz]);
      }
    }
    // dome lattice: meridians + parallels (1px lines never vanish with distance)
    const domeCol = above ? 0xffd8a0 : 0x9fd8ff, dk = above ? 0.5 : 0.4;
    const MER = 36, LAT = 7, STEP = 14;
    const domePt = (a, th) => [ringX + Math.cos(a) * ringR * Math.cos(th), wallTop + Math.sin(th) * domeH, ringZ + Math.sin(a) * ringR * Math.cos(th)];
    for (let m = 0; m < MER; m++) { const a = m / MER * TAU; for (let s = 0; s < STEP; s++) { const p0 = domePt(a, s / STEP * Math.PI / 2), p1 = domePt(a, (s + 1) / STEP * Math.PI / 2); line(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], domeCol, dk); } }
    for (let l = 1; l < LAT; l++) { const th = l / LAT * Math.PI / 2; for (let m = 0; m < MER * 2; m++) { const p0 = domePt(m / (MER * 2) * TAU, th), p1 = domePt((m + 1) / (MER * 2) * TAU, th); line(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], domeCol, dk * 0.8); } }
    // wall rim light lines
    for (let i = 0; i < SEG; i++) { const a = i / SEG * TAU, a1 = (i + 1) / SEG * TAU; line(ringX + Math.cos(a) * (ringR + 3.6), wallTop + 0.2, ringZ + Math.sin(a) * (ringR + 3.6), ringX + Math.cos(a1) * (ringR + 3.6), wallTop + 0.2, ringZ + Math.sin(a1) * (ringR + 3.6), 0xffc070, 1.1); }
    // ---- HELIX TOWER at the ring centre ----
    const tx = ringX, tz = ringZ, tb = above ? -10 : wallTop - 12, HS = above ? 1 : 2, HV = above ? 1 : 1.3;
    put(CYL8, tx, tb + 15 * HV, tz, 30 * HS, 30 * HV, 30 * HS, Math.PI / 8, 0xd8e0e4, 0, 1200, 3 * HS);
    put(CYL8, tx, tb + 90 * HV, tz, 15 * HS, 120 * HV, 15 * HS, Math.PI / 8, 0xe0e8ec, 0, 1300, 3.2 * HS);
    put(CYL8, tx, tb + 180 * HV, tz, 10 * HS, 60 * HV, 10 * HS, 0, 0xe0e8ec, 0, 1400, 3 * HS);
    put(CONE8, tx, tb + 240 * HV, tz, 7 * HS, 60 * HV, 7 * HS, 0, 0xe8f0f4, 0, 1500, 3 * HS);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; box(tx + Math.cos(a) * 15.3 * HS, tb + 30 * HV, tz + Math.sin(a) * 15.3 * HS, 0.9 * HS, 118 * HV, 0.9 * HS, -a, i % 2 ? 0x50ffa0 : 0xe8fff4, 1, 0); }
    for (const hh of [30, 75, 120, 150, 210]) put(CYL8, tx, tb + hh * HV, tz, (hh >= 150 ? 10.6 : 16.5) * HS, 1.2 * HS, (hh >= 150 ? 10.6 : 16.5) * HS, Math.PI / 8, 0x60ffb0, 1, 0);
    // corner fins with chasing green light (kind 1 = emissive)
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 8; box(tx + Math.cos(a) * 10.4 * HS, tb + 150 * HV, tz + Math.sin(a) * 10.4 * HS, 0.6 * HS, 60 * HV, 0.6 * HS, -a, 0xc8fff0, 1, 0); }
    box(tx, tb + 268 * HV, tz, 2.4 * HS, 2.4 * HS, 2.4 * HS, 0, 0xffffff, 2, 0.5);
    tops.push([tx, tb + 268 * HV, tz]); this.helixTop = tb + 268 * HV;
    // Helix Tower beacon beam
    {
      const cone = new THREE.CylinderGeometry(1.2, 22, 380, 12, 1, true); cone.translate(0, 190, 0);
      const m = new THREE.Mesh(cone, this.coneMat(0x9fffd0, 0.16)); m.position.set(tx, this.helixTop, tz); m.frustumCulled = false; m.renderOrder = 5; root.add(m); this.beam = m;
    }
    // knotted-helix logo hologram around the upper shaft
    {
      const kg = new THREE.TorusKnotGeometry(above ? 30 : 46, above ? 1.5 : 2.6, 260, 5, 2, 5);
      const km = new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 }, uFlick: { value: 1 } },
        vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `precision highp float; uniform float uT, uFlick; varying vec3 vP; void main(){ float a=atan(vP.z,vP.x); float band=0.55+0.45*sin(a*6.-uT*3.+vP.y*0.2); float scan=step(0.25,fract(vP.y*0.35-uT*1.5)); vec3 c=mix(vec3(.2,1.,.6),vec3(.7,1.,1.),band)*(0.55+0.7*band)*(0.6+0.4*scan)*uFlick; gl_FragColor=vec4(c,(3.+.5)/32.); }`,
        side: THREE.DoubleSide
      });
      const k = new THREE.Mesh(kg, km); k.position.set(tx, tb + 190 * (above ? 1 : 1.3), tz); k.rotation.x = Math.PI / 2; k.scale.set(1, 1, 1.6); k.frustumCulled = false; root.add(k); this.holo = k;
    }
    // ---- searchlights sweeping from the Wall ----
    {
      const n = above ? 4 : 6, dirToLevel = Math.atan2(cz - ringZ, cx - ringX);
      for (let i = 0; i < n; i++) {
        const a = dirToLevel + (i - (n - 1) / 2) * (above ? 0.09 : 0.13) + RR(-0.03, 0.03);
        const sx = ringX + Math.cos(a) * (ringR + 2), sz = ringZ + Math.sin(a) * (ringR + 2);
        const cone = new THREE.CylinderGeometry(0.8, 11, 200, 12, 1, true); cone.translate(0, 100, 0);
        const m = new THREE.Mesh(cone, this.coneMat(i % 3 === 1 ? 0xffd8a0 : 0xd8ecff, 0.2)); m.position.set(sx, wallTop + 10, sz); m.frustumCulled = false; m.renderOrder = 5; root.add(m);
        this.cones.push({ m, base: a, ph: RR(0, TAU), sp: RR(0.15, 0.3), tilt: above ? RR(1.7, 2.1) : RR(0.75, 1.15) });
      }
    }
    // ---- arcologies / megastructures ----
    const pal = [[1, 0.68, 0.32], [1, 0.62, 0.25], [0.4, 0.9, 1], [1, 0.4, 0.75], [1, 0.85, 0.55]];
    const crowns = [0xff4fb0, 0x40e0ff, 0xffb340, 0xa8ff3c, 0xc070ff, 0xff5040];
    const placed = [];
    const freeAt = (x, z, r) => placed.every(p => Math.hypot(p[0] - x, p[1] - z) > p[2] + r);
    const inRing = (x, z, m) => Math.hypot(x - ringX, z - ringZ) < ringR + m;
    const tower = (x, z, w, d, h, ry, seed, baseY) => {
      const wsz = Math.max(1.8, Math.hypot(x - cx, z - cz) * 0.024);
      let y = baseY, ww = w, dd = d; const tiers = 1 + Math.floor(rnd() * 3);
      for (let t = 0; t < tiers; t++) {
        const th = (h - (y - baseY)) * (t === tiers - 1 ? 1 : RR(0.45, 0.7));
        box(x, y, z, ww, th, dd, ry, rnd() < 0.5 ? 0x1c1e26 : 0x222028, 0, seed + t * 0.37, wsz);
        if (rnd() < 0.6) box(x, y + th - 0.8, z, ww + 0.5, 0.7, dd + 0.5, ry, crowns[(rnd() * crowns.length) | 0], 1, 0);
        y += th; ww *= RR(0.55, 0.8); dd *= RR(0.55, 0.8);
      }
      if (rnd() < 0.5) { box(x, y, z, 0.5, RR(6, 18), 0.5, 0, 0x30343a, 0, seed, wsz); box(x, y + 18, z, 1, 1, 1, 0, 0xff2020, 2, rnd()); }
      if (rnd() < 0.35) { const c = crowns[(rnd() * crowns.length) | 0]; for (const s of [-1, 1]) box(x + Math.cos(-ry) * s * w * 0.51, baseY + 4, z + Math.sin(-ry) * s * w * 0.51, 0.6, (y - baseY) * 0.8, 0.6, ry, c, 1, 0); }
      tops.push([x, y, z]); placed.push([x, z, Math.max(w, d) * 0.7]);
      return y;
    };
    // billboards: on the best remaining sightlines, mounted on their own towers
    const boardsWant = (this.DISTRICT[id] || ['helix', 'stillwater', 'courier']).slice();
    const used = [];
    const wk = order[0];
    for (const k of order) {
      if (!boardsWant.length) break;
      const a = angOf(k);
      if (!above && wallDist(a) < 1e6) continue;
      if (above && Math.abs(angDiff(a, wa)) < 1.4) continue;
      if (used.some(u => Math.abs(angDiff(u, a)) < 0.85)) continue;
      used.push(a);
      const d = edge(a) + (above ? 26 : 11) + RR(0, 6);
      const bx = cx + Math.cos(a) * d, bz = cz + Math.sin(a) * d;
      const face = Math.atan2(cz - bz, cx - bx), ry = -face + Math.PI / 2;
      const bw = above ? 40 : RR(28, 34), bh = bw / 4;
      const by = above ? RR(-4, 8) : RR(30, 38);
      const bxT = bx - Math.cos(face) * 8, bzT = bz - Math.sin(face) * 8;
      const top = tower(bxT, bzT, bw * 0.55, 10, by + bh + RR(14, 40) - (above ? base : 0), ry, 7 + used.length, above ? base : 0);
      void top;
      // support struts
      box(bx - Math.cos(face) * 1.5, by - 1.5, bz - Math.sin(face) * 1.5, bw * 0.9, 1, 3, ry, 0x2a2c34, 0, 0, 2);
      this.makeBoard(root, bx, by + bh / 2, bz, bw, bh, face, boardsWant.shift(), rnd);
    }
    void wk;
    // rooftop holo boards hanging over the district's own streets (readable from the street)
    {
      const want = (this.DISTRICT[id] || ['helix', 'stillwater', 'courier']).slice();
      const cand = [], D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const outOpen = (x, y) => { const t = L.T(x, y); return t !== L.OOB && !t.solid && (t.c === null || t.c === undefined); };
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const B = L.T(x, y); if (!B.solid || B === L.OOB || B.low || B.h < 2.5) continue;
        for (const [dx, dy] of D4) {
          if (!outOpen(x + dx, y + dy)) continue;
          let depth = 0; while (depth < 14 && outOpen(x + dx * (depth + 1), y + dy * (depth + 1))) depth++;
          if (depth < 4) continue;
          // run along the facade
          const ax = dy !== 0 ? 1 : 0, ay = dx !== 0 ? 1 : 0; let a = 0, b = 0;
          const okF = (i) => { const T2 = L.T(x + ax * i, y + ay * i); return T2.solid && !T2.low && T2.h >= 2.5 && T2 !== L.OOB && outOpen(x + ax * i + dx, y + ay * i + dy); };
          while (a < 7 && okF(-(a + 1))) a++; while (b < 7 && okF(b + 1)) b++;
          if (a + b + 1 < 5 || a !== b && Math.abs(a - b) > 1) continue;
          cand.push({ x, y, dx, dy, len: a + b + 1, depth, h: B.h, sc: depth + (a + b) * 0.5 + rnd() * 3 });
        }
      }
      cand.sort((p, q) => q.sc - p.sc);
      const got = [], nWant = { rustline: 4, market: 4, terrace: 2 }[id] || 3;
      for (const c of cand) {
        if (got.length >= nWant) break;
        if (got.some(g => Math.hypot(g.x - c.x, g.y - c.y) < 11)) continue;
        got.push(c);
        const bw = Math.min(c.len * 0.95, 13), bh = bw / 4;
        const px = c.x + 0.5 - c.dx * 0.1, pz = c.y + 0.5 - c.dy * 0.1, py = c.h + bh / 2 + 0.5;
        const face = Math.atan2(c.dy, c.dx);
        // frame + struts
        const ry = c.dx !== 0 ? Math.PI / 2 : 0;
        box(px - c.dx * 0.25, c.h, pz - c.dy * 0.25, 0.25, bh + 0.6, 0.25, ry, 0x2a2c34, 0, 0, 2);
        line(px + (c.dy ? bw / 2 : 0), py - bh / 2 - 0.05, pz + (c.dx ? bw / 2 : 0), px - (c.dy ? bw / 2 : 0), py - bh / 2 - 0.05, pz - (c.dx ? bw / 2 : 0), 0xffffff, 0.5);
        this.makeBoard(root, px, py, pz, bw, bh, face, want[(got.length - 1) % want.length], rnd, 1);
      }
    }
    // the forest of towers
    const nT = above ? 46 : 54;
    for (let i = 0, tries = 0; i < nT && tries < 600; tries++) {
      const a = rnd() * TAU, e = edge(a), d = e + RR(above ? 18 : 22, 230);
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (inRing(x, z, 14)) continue;
      const w = RR(10, 22) + d * 0.04, dd = RR(10, 22) + d * 0.04;
      if (!freeAt(x, z, Math.max(w, dd) * 0.7)) continue;
      const near = d - e < 60;
      let h = above ? RR(8, 40) + (rnd() < 0.2 ? RR(30, 70) : 0) : (near ? RR(28, 70) : RR(45, 140));
      h = capH(x, z, h); void wallFront;
      tower(x, z, w, dd, h, Math.round(rnd() * 4) / 4 * Math.PI / 2 + (rnd() < 0.3 ? RR(-0.3, 0.3) : 0), 20 + i * 1.37, above ? base : -2);
      i++;
    }
    // sky bridges between neighbouring towers, with running rail lights
    for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i], b = placed[j], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (d > 45 || d < 18 || rnd() > 0.35) continue;
      const hy = (above ? base : 0) + RR(18, 34), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, ry = -Math.atan2(b[1] - a[1], b[0] - a[0]);
      box(mx, hy, mz, d, 1.4, 3, ry, 0x23252c, 0, 0, 2);
      line(a[0], hy + 1.5, a[1], b[0], hy + 1.5, b[1], 0xffc070, 0.9);
      line(a[0], hy - 0.1, a[1], b[0], hy - 0.1, b[1], 0x40e0ff, 0.6);
    }
    // ---- build the merged mesh ----
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
    geo.setAttribute('col', new THREE.Float32BufferAttribute(C, 3));
    geo.setAttribute('ks', new THREE.Float32BufferAttribute(K, 3));
    const hz = new THREE.Color(sky.bot || 0x101018).add(new THREE.Color(sky.glow || 0x200818).multiplyScalar(0.6));
    const mat = this.mat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uFlash: { value: 0 }, uHaze: { value: hz }, uRing: { value: new THREE.Vector4(ringX, ringZ, ringR, base) }, uWallH: { value: wallH }, uAbove: { value: above ? 1 : 0 } },
      vertexShader: `attribute vec3 col; attribute vec3 ks; varying vec3 vC, vW, vN, vK; void main(){ vC=col; vK=ks; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normal; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `precision highp float;
uniform float uT, uFlash, uWallH, uAbove; uniform vec3 uHaze; uniform vec4 uRing; varying vec3 vC, vW, vN, vK;
float h2(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  float d=length(cameraPosition-vW); vec3 n=normalize(vN);
  float kind=vK.x, seed=vK.y, wsz=vK.z; float m=1.;
  float l=0.55+0.35*max(n.y,0.)+0.1*abs(n.x);
  vec3 c=vC*0.07*l;
  float em=0.;
  if(kind<0.5){
    // tower body: procedural window grid
    if(abs(n.y)<0.5){
      float u=abs(n.x)>abs(n.z)?vW.z:vW.x; if(abs(n.x)>0.3&&abs(n.z)>0.3) u=(vW.x+vW.z)*0.7071;
      vec2 g=vec2(u/(wsz*0.8), vW.y/wsz); vec2 ci=floor(g), f=fract(g);
      float corp=step(1000.,seed);
      float on=step(corp>0.5?0.55:0.74, h2(ci+seed*17.13));
      float blink=step(0.997,h2(ci+floor(uT*0.25+h2(ci)*9.)));
      if(f.x>0.18&&f.x<0.82&&f.y>0.3&&f.y<0.82&&on>0.5&&blink<0.5){
        float pk=h2(ci*1.31+seed);
        vec3 wc = corp>0.5 ? mix(vec3(.85,1.,.95),vec3(.3,1.,.6),step(0.7,pk)) : pk<0.62?vec3(1.,.66,.3):pk<0.78?vec3(1.,.84,.55):pk<0.9?vec3(.4,.85,1.):vec3(1.,.4,.75);
        c=wc*(0.22+0.42*h2(ci+3.1)); m=4.; em=1.;
      } else if(corp>0.5) c=vC*0.34*l*(0.8+0.2*step(0.5,fract(vW.y*0.12)));
    }
    // city glow climbing the lower floors
    c+=uHaze*0.25*exp(-max(vW.y-uRing.w,0.)*0.05)*(1.-em);
  } else if(kind<1.5){ c=vC*1.15; m=3.; em=1.; }
  else if(kind<2.5){ float on=step(0.5,fract(uT*0.7+seed)); c=vC*(0.1+on*1.4); m=3.; em=1.; }
  else {
    // the Wall: ship-lit decks, chasing rim lights, buttresses
    float u=atan(vW.z-uRing.y,vW.x-uRing.x)*uRing.z; float v=(vW.y-uRing.w)/uWallH;
    c=vec3(.11,.1,.13)*l + uHaze*0.18*(1.-v);
    float rv=v*15.; float fr=fract(rv), ri=floor(rv); float cu=u/1.8; float fc=fract(cu), cI=floor(cu);
    if(abs(n.y)<0.5 && ri>0. && fr>0.3&&fr<0.7&&fc>0.2&&fc<0.8&&h2(vec2(cI,ri))>0.22){ float pk=h2(vec2(cI*1.3,ri)); c=(pk<0.8?vec3(1.,.72,.38):vec3(.7,.9,1.))*(0.5+0.55*h2(vec2(cI,ri+5.))); m=4.; em=1.; }
    // continuous deck light bands, like a liner's promenade decks
    if(abs(n.y)<0.5 && (abs(v-0.27)<0.012 || abs(v-0.74)<0.012)){ c=vec3(1.,.8,.5)*0.95; m=3.; em=1.; }
    if(abs(n.y)<0.5 && v>0.93){ float ch=fract(u/18.-uT*0.5); if(ch<0.08){ c=vec3(1.,.35,.2)*1.5; m=3.; em=1.; } else if(fract(u/4.)<0.35){ c=vec3(1.,.82,.5)*0.9; m=3.; em=1.; } }
    if(fract(u/48.)<0.04 && em<0.5) c+=vec3(.08,.07,.06);
    if(abs(n.y)<0.5 && abs(v-0.5)<0.035 && em<0.5){ c=vec3(1.,.75,.35)*0.6; m=3.; em=1.; }
  }
  // lightning: silhouettes flare pale violet on the side facing the bolt
  // aerial haze: far bodies fade toward the glowing horizon, lights hold
  float hz=(1.-exp(-d*0.0045))*(seed>=1000.?0.45:1.);
  c=mix(c,uHaze*0.45,hz*(em>0.5?0.35:0.75));
  // lightning: bodies go black against the flashing cloud deck (silhouettes), a thin rim catches the bolt
  if(em<0.5) c=mix(c, vec3(.01,.01,.03)+vec3(.5,.55,1.)*0.22*max(n.y,0.), clamp(uFlash*1.4,0.,0.92));
  gl_FragColor=vec4(c,(m+.5)/32.);
}`
    });
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; root.add(mesh);
    // lines (dome lattice, rims, bridges)
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    lg.setAttribute('col', new THREE.Float32BufferAttribute(lc, 3));
    this.lineMat = new THREE.ShaderMaterial({
      uniforms: { uFlash: { value: 0 }, uT: { value: 0 } },
      vertexShader: `attribute vec3 col; varying vec3 vC; varying float vY; void main(){ vC=col; vY=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `precision highp float; uniform float uFlash, uT; varying vec3 vC; varying float vY; void main(){ vec3 c=vC*(0.8+0.2*sin(vY*0.15-uT*1.3))+vec3(.4,.45,.8)*uFlash*0.8; gl_FragColor=vec4(c,(3.+.5)/32.); }`
    });
    const ls = new THREE.LineSegments(lg, this.lineMat); ls.frustumCulled = false; root.add(ls);
    // ---- traffic light trails: lanes ringing the Wall and crossing the sprawl ----
    this.traffic = this.makeTraffic(root, rnd, { cx, cz, ringX, ringZ, ringR, wallTop, above, base, edge });
    // ---- cloud deck lit from below by the city, and a storm backdrop that only shows in a flash ----
    {
      const cy = above ? 150 : 135;
      const cg = new THREE.PlaneGeometry(1200, 1200, 1, 1); cg.rotateX(Math.PI / 2);
      const cm = this.cloudMat = new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 }, uFlash: { value: 0 }, uHaze: { value: hz }, uC: { value: new THREE.Color(sky.glow || 0x401838) } },
        vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
        fragmentShader: `precision highp float; uniform float uT, uFlash; uniform vec3 uHaze, uC; varying vec3 vW;
float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+vec2(1.,1.)),f.x),f.y); }
void main(){
  vec2 p=vW.xz*0.011+vec2(uT*0.018,uT*0.007);
  float f=vn(p)*0.55+vn(p*2.1+3.7)*0.28+vn(p*4.3-uT*0.03)*0.17;
  float d=length(vW.xz-cameraPosition.xz);
  float dens=smoothstep(0.38,0.78,f);
  vec3 c=uC*(0.25+1.5*dens)+uHaze*0.9*dens*smoothstep(60.,420.,d);
  c+=vec3(.62,.66,1.)*uFlash*(0.25+1.2*dens);
  c*=1.-smoothstep(430.,590.,d);
  if(max(c.r,max(c.g,c.b))<0.012) discard;
  gl_FragColor=vec4(c,(0.+.5)/32.);
}`,
        side: THREE.DoubleSide, depthWrite: false
      });
      const cl = new THREE.Mesh(cg, cm); cl.position.set(cx, cy, cz); cl.frustumCulled = false; cl.renderOrder = -5; root.add(cl); // under everything: towers pierce it
      const bgG = new THREE.CylinderGeometry(560, 560, 420, 40, 1, true);
      const bm = this.backMat = new THREE.ShaderMaterial({
        uniforms: { uFlash: { value: 0 }, uT: { value: 0 } },
        vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `precision highp float; uniform float uFlash, uT; varying vec3 vP;
float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){ if(uFlash<0.02) discard; float a=atan(vP.z,vP.x); float v=(vP.y+210.)/420.;
  float n=hs(floor(vec2(a*40.,v*24.)+floor(uT*30.)));
  float k=uFlash*(0.55+0.45*n)*smoothstep(0.08,0.3,v)*(1.-smoothstep(0.8,1.,v))*(1.15-0.5*v);
  gl_FragColor=vec4(vec3(.62,.64,1.)*k*1.25,(10.+.5)/32.); }`,
        side: THREE.BackSide, depthWrite: false
      });
      const bk = new THREE.Mesh(bgG, bm); bk.position.set(cx, (above ? -60 : 0) + 100, cz); bk.frustumCulled = false; root.add(bk);
    }
    // ---- lightning bolt buffer ----
    const bg = new THREE.BufferGeometry(); this.boltPos = new Float32Array(160 * 3);
    bg.setAttribute('position', new THREE.BufferAttribute(this.boltPos, 3)); bg.setDrawRange(0, 0);
    this.boltMat = new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 } }, vertexShader: `void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `precision highp float; uniform float uK; void main(){ gl_FragColor=vec4(vec3(.85,.85,1.)*1.6*uK,(10.+.5)/32.); }` });
    const bl = new THREE.LineSegments(bg, this.boltMat); bl.frustumCulled = false; root.add(bl); this.boltGeo = bg;
    this.levelC = [cx, cz];
  },

  coneMat(col, k) {
    return new THREE.ShaderMaterial({
      uniforms: { uCol: { value: new THREE.Color(col) }, uK: { value: k } },
      vertexShader: `varying float vH; varying vec3 vN, vV; void main(){ vH=clamp(position.y/200.,0.,1.); vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform vec3 uCol; uniform float uK; varying float vH; varying vec3 vN, vV; void main(){ float e=abs(dot(normalize(vN),vV)); float a=(1.-vH)*(1.-vH)*uK*pow(e,1.5); gl_FragColor=vec4(uCol*a,0.); }`,
      side: THREE.DoubleSide, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
  },

  // text atlas for all billboard pages (one 1024x256 row per page)
  boardTex() {
    if (this._btex) return this._btex;
    const keys = Object.keys(this.SLOGANS), rows = []; keys.forEach(k => this.SLOGANS[k].pages.forEach((p, i) => rows.push([k, i, p])));
    const PH = 256, cv = document.createElement('canvas'); cv.width = 2048; cv.height = 4096;
    const g = cv.getContext('2d'); g.clearRect(0, 0, 2048, 4096);
    const font = (px, w = 'bold') => `${w} ${px}px "IBM Plex Mono","DejaVu Sans Mono",monospace`;
    const index = {};
    rows.forEach(([k, i, lines], r) => {
      const x0 = (r >> 4) * 1024, y0 = (r & 15) * PH; (index[k] = index[k] || [])[i] = r;
      g.save(); g.translate(x0, 0);
      g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(10, y0 + 10, 1004, PH - 20);
      const big = lines.filter(l => l[0] !== '*');
      const longest = Math.max(...big.map(l => l.length));
      const px = Math.min(big.length > 1 ? 112 : 190, Math.floor(960 / (longest * 0.74)));
      g.font = font(px); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
      const lh = px * 0.98, small = lines.find(l => l[0] === '*'), tot = lh * big.length;
      g.strokeStyle = '#fff'; g.lineWidth = px * 0.05; g.letterSpacing = Math.round(px * 0.12) + 'px';
      big.forEach((l, j) => { const yy = y0 + PH / 2 - tot / 2 + lh * (j + 0.5) - (small ? 22 : 0); g.strokeText(l, 512, yy); g.fillText(l, 512, yy); });
      if (small) { g.font = font(24, 'normal'); g.fillText(small.slice(1), 512, y0 + PH - 30); }
      if (k === 'saint') { // crown stencil
        g.beginPath(); g.moveTo(30, y0 + 200); g.lineTo(30, y0 + 90); g.lineTo(62, y0 + 140); g.lineTo(88, y0 + 64); g.lineTo(114, y0 + 140); g.lineTo(146, y0 + 90); g.lineTo(146, y0 + 200); g.closePath(); g.fill();
      }
      g.restore();
    });
    const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
    this._btex = { tex: t, index, rows: rows.length };
    return this._btex;
  },

  makeBoard(root, x, y, z, w, h, face, key, rnd, near) {
    const S = this.SLOGANS[key]; if (!S) return;
    const B = this.boardTex();
    const pages = B.index[key];
    const c = new THREE.Color(S.col);
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: B.tex }, uRow: { value: pages[0] }, uRows: { value: 16 }, uCol: { value: new THREE.Vector3(c.r, c.g, c.b) }, uGl: { value: 0 }, uT: { value: 0 }, uHack: { value: S.hacked ? 1 : 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `precision highp float; uniform sampler2D map; uniform float uRow, uRows, uGl, uT, uHack; uniform vec3 uCol; varying vec2 vUv;
float h(float x){ return fract(sin(x*91.7)*43758.5); }
void main(){
  vec2 uv=vUv; float row=floor(uv.y*40.);
  uv.x+= (h(row+floor(uT*24.))-0.5)*uGl*0.25*step(0.55,h(row*3.7+floor(uT*17.)));
  float col0=floor(uRow/16.), row0=mod(uRow,16.);
  vec2 tuv=vec2((col0+uv.x)*0.5,(row0+1.-uv.y)/uRows); tuv.y=1.-tuv.y;
  float a=texture2D(map,tuv).r;
  float scan=0.78+0.22*step(0.5,fract(uv.y*28.-uT*1.5));
  vec3 col=uCol; if(uHack>0.5) col=mix(uCol,vec3(.66,1.,.24),step(0.5,fract(uT*0.9+row*0.02)));
  if(a<0.42){ if(fract(uv.y*14.-uT*0.7)<0.06) { gl_FragColor=vec4(col*0.16,(3.+.5)/32.); return; } discard; }
  gl_FragColor=vec4(col*(1.15+uGl*0.8)*scan,(3.+.5)/32.);
}`,
      side: THREE.DoubleSide
    });
    mat.uniforms.uRows.value = 4096 / 256;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z); m.frustumCulled = false;
    // plane faces +Z: aim it at the district's streets (tilted down toward the viewer)
    m.lookAt(x + Math.cos(face) * 40, near ? y * 0.45 : this.above ? y + 6 : 1, z + Math.sin(face) * 40);
    root.add(m);
    this.boards.push({ mat, pages, i: 0, t: rnd() * 2, dur: 2.4 });
  },

  makeTraffic(root, rnd, o) {
    const RR = (a, b) => a + (b - a) * rnd();
    const lanes = [];
    // rings around the Wall (haulers circling the Lid)
    for (let i = 0; i < 4; i++) lanes.push({ ring: 1, x: o.ringX, z: o.ringZ, r: o.ringR + RR(14, 50), y: o.wallTop + RR(4, 26), n: 36, sp: RR(0.004, 0.008) * (i % 2 ? 1 : -1) });
    // straight skyways crossing the sprawl
    for (let i = 0; i < 9; i++) {
      const a = rnd() * TAU, off = RR(25, 120) * (rnd() < 0.5 ? -1 : 1), L = 520;
      const px = o.cx + Math.cos(a + Math.PI / 2) * off, pz = o.cz + Math.sin(a + Math.PI / 2) * off;
      const y = o.above ? RR(-30, 10) : RR(22, 60);
      lanes.push({ ring: 0, ax: px - Math.cos(a) * L / 2, az: pz - Math.sin(a) * L / 2, bx: px + Math.cos(a) * L / 2, bz: pz + Math.sin(a) * L / 2, y, n: 22, sp: RR(0.012, 0.025) });
    }
    let cars = 0; for (const l of lanes) cars += l.n;
    const pos = new Float32Array(cars * 2 * 3), A = new Float32Array(cars * 2 * 4), Bv = new Float32Array(cars * 2 * 4), col = new Float32Array(cars * 2 * 3);
    let v = 0;
    for (const l of lanes) for (let c = 0; c < l.n; c++) {
      const dir = rnd() < 0.5 ? 1 : -1, ph = rnd(), sp = l.sp * dir * RR(0.85, 1.15), off = RR(-1.5, 1.5);
      const cc = dir > 0 ? (rnd() < 0.8 ? [1, 0.95, 0.8] : [0.5, 0.9, 1]) : (rnd() < 0.85 ? [1, 0.18, 0.12] : [1, 0.5, 0.2]);
      const trail = l.ring ? 0.012 : 0.02;
      for (let e = 0; e < 2; e++) {
        if (l.ring) { A[v * 4] = l.x; A[v * 4 + 1] = l.y + off; A[v * 4 + 2] = l.z; A[v * 4 + 3] = 1; Bv[v * 4] = l.r + off * 2; Bv[v * 4 + 1] = 0; Bv[v * 4 + 2] = 0; }
        else { A[v * 4] = l.ax; A[v * 4 + 1] = l.y + off; A[v * 4 + 2] = l.az; A[v * 4 + 3] = 0; Bv[v * 4] = l.bx; Bv[v * 4 + 1] = l.y + off; Bv[v * 4 + 2] = l.bz; }
        Bv[v * 4 + 3] = 0;
        pos[v * 3] = ph; pos[v * 3 + 1] = sp; pos[v * 3 + 2] = e * trail * Math.sign(sp);
        const k = e ? 0.25 : 1; col[v * 3] = cc[0] * k; col[v * 3 + 1] = cc[1] * k; col[v * 3 + 2] = cc[2] * k;
        v++;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('la', new THREE.BufferAttribute(A, 4));
    geo.setAttribute('lb', new THREE.BufferAttribute(Bv, 4));
    geo.setAttribute('col', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 } },
      vertexShader: `attribute vec4 la, lb; attribute vec3 col; uniform float uT; varying vec3 vC;
void main(){
  float t=fract(position.x+uT*position.y)-position.z; vec3 p;
  if(la.w>0.5){ float a=t*6.28318; p=vec3(la.x+cos(a)*lb.x, la.y+sin(a*7.)*0.6, la.z+sin(a)*lb.x); vC=col; }
  else { p=mix(la.xyz,lb.xyz,t); vC=col*smoothstep(0.,0.06,t)*smoothstep(1.,0.94,t); }
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`,
      fragmentShader: `precision highp float; varying vec3 vC; void main(){ if(max(vC.r,max(vC.g,vC.b))<0.02) discard; gl_FragColor=vec4(vC*1.25,(3.+.5)/32.); }`
    });
    const ls = new THREE.LineSegments(geo, mat); ls.frustumCulled = false; root.add(ls);
    return ls;
  },

  // generate a forked bolt between the cloud deck and a tall structure (or the horizon)
  bolt() {
    if (!this.root || !this.boltGeo) return;
    const p = this.boltPos, cx = this.levelC[0], cz = this.levelC[1];
    let tgt;
    if (this.tops.length && Math.random() < 0.7) tgt = this.tops[(Math.random() * this.tops.length) | 0];
    else { const a = rand(0, TAU), d = rand(120, 260); tgt = [cx + Math.cos(a) * d, this.above ? -40 : 0, cz + Math.sin(a) * d]; }
    let n = 0;
    const seg = (x0, y0, z0, x1, y1, z1, steps, jit) => {
      let px = x0, py = y0, pz = z0;
      for (let i = 1; i <= steps && n < 158; i++) {
        const t = i / steps, j = i === steps ? 0 : jit;
        const nx = lerp(x0, x1, t) + rand(-j, j), ny = lerp(y0, y1, t), nz = lerp(z0, z1, t) + rand(-j, j);
        p[n * 3] = px; p[n * 3 + 1] = py; p[n * 3 + 2] = pz; n++;
        p[n * 3] = nx; p[n * 3 + 1] = ny; p[n * 3 + 2] = nz; n++;
        if (Math.random() < 0.12 && i < steps - 2) { const fx = nx + rand(-25, 25), fz = nz + rand(-25, 25), fy = ny - rand(20, 50); const sx = px, sy = py, sz = pz; px = nx; py = ny; pz = nz; seg(nx, ny, nz, fx, fy, fz, 5, jit * 0.7); px = sx; py = sy; pz = sz; px = nx; py = ny; pz = nz; continue; }
        px = nx; py = ny; pz = nz;
      }
    };
    const top = 230;
    seg(tgt[0] + rand(-40, 40), top, tgt[2] + rand(-40, 40), tgt[0], tgt[1], tgt[2], 22, 9);
    this.boltGeo.setDrawRange(0, n); this.boltGeo.attributes.position.needsUpdate = true;
    this.boltT = 0.55;
  },

  update(dt, T, flash) {
    if (!this.root) return;
    const u = this.mat.uniforms; u.uT.value = T; u.uFlash.value = flash;
    if (this.cloudMat) { this.cloudMat.uniforms.uT.value = T; this.cloudMat.uniforms.uFlash.value = flash; }
    if (this.backMat) { this.backMat.uniforms.uT.value = T; this.backMat.uniforms.uFlash.value = flash; }
    this.lineMat.uniforms.uFlash.value = flash; this.lineMat.uniforms.uT.value = T;
    if (this.traffic) this.traffic.material.uniforms.uT.value = T;
    if (this.holo) { this.holo.rotation.z = T * 0.12; this.holo.material.uniforms.uT.value = T; this.holo.material.uniforms.uFlick.value = Math.random() < 0.015 ? 0.3 : 1; }
    if (this.beam) this.beam.material.uniforms.uK.value = 0.1 + 0.07 * Math.sin(T * 1.7);
    for (const c of this.cones) {
      c.ph += dt * c.sp;
      const yaw = c.base + Math.sin(c.ph) * 0.55; // sweep outward over the Sprawl
      const tilt = c.tilt + Math.sin(c.ph * 1.7) * 0.12;
      c.m.rotation.set(tilt, Math.PI / 2 - yaw, 0, 'YXZ');
    }
    for (const b of this.boards) {
      b.t += dt; let gl = 0;
      if (b.t > b.dur) { b.t = 0; b.i = (b.i + 1) % b.pages.length; b.mat.uniforms.uRow.value = b.pages[b.i]; }
      if (b.t < 0.22) gl = 1 - b.t / 0.22; else if (Math.random() < dt * 0.3) gl = 0.6;
      b.mat.uniforms.uGl.value = gl; b.mat.uniforms.uT.value = T;
    }
    if (this.boltT > 0) {
      this.boltT -= dt; const s = this.boltT;
      this.boltMat.uniforms.uK.value = s > 0.45 ? 1 : s > 0.38 ? 0.1 : s > 0.28 ? 0.9 : Math.max(0, s / 0.28) * 0.4;
      if (s <= 0) this.boltGeo.setDrawRange(0, 0);
    }
  }
};
