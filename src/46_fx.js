// ===================================================================
// Fx: pooled particles, fireballs, shock rings, floor decals, fx lights
// Coords follow the game: (x, y) on the map, z = height. three = (x, z, y).
// Hooks Bus itself: 'hit', 'kill', 'explode', 'hurt', 'level'. Safe before a level loads.
// ===================================================================
const Fx = {
  CAP: 1600, DCAP: 110, ready: false, _sk: 0, root: null, head: 0, dHead: 0, lastBoom: null, collapses: [],
  K: { plain: 0, fire: 1, smoke: 2, blood: 3, debris: 4, spark: 5, glass: 6, neon: 7, gib: 8, ember: 9, steam: 10, splash: 11, drop: 12 },
  // Retro Diffusion particle art (assets/art/pfx_atlas.png, tools/pfx_pack.py): kind -> [atlas row, first col, mode]
  // mode 0: the row's 8 frames play over the particle's life; 1: one of 4 still variants (picked by phase), tumbling.
  // Rows: 0 smoke, 1 fire, 2 spark, 3 blood, 4 steam, 5 splash, 6 debris|glass, 7 gib|drop. plain stays a plain dot.
  TILE: { 1: [1, 0, 0], 2: [0, 0, 0], 3: [3, 0, 0], 4: [6, 0, 1], 5: [2, 0, 0], 6: [6, 4, 1], 7: [2, 0, 0], 8: [7, 0, 1], 9: [2, 0, 0], 10: [4, 0, 0], 11: [5, 0, 0], 12: [7, 4, 1] },

  init() {
    if (this.ready) return;
    const C = this.CAP;
    const F = n => new Float32Array(n);
    Object.assign(this, { x: F(C), y: F(C), z: F(C), vx: F(C), vy: F(C), vz: F(C), life: F(C), max: F(C), s0: F(C), s1: F(C), cr: F(C), cg: F(C), cb: F(C), kind: new Uint8Array(C), mat: new Uint8Array(C), grav: F(C), drag: F(C), ph: F(C), rot: F(C) });
    this.pPos = F(C * 3); this.pCol = F(C * 3); this.pSize = F(C); this.pMat = F(C); this.pTile = F(C * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    geo.setAttribute('pcol', new THREE.BufferAttribute(this.pCol, 3));
    geo.setAttribute('psize', new THREE.BufferAttribute(this.pSize, 1));
    geo.setAttribute('pmat', new THREE.BufferAttribute(this.pMat, 1));
    geo.setAttribute('ptile', new THREE.BufferAttribute(this.pTile, 3));
    this.uScale = { value: 30 };
    this.atlas = this.atlasTex();
    this.pMatl = new THREE.ShaderMaterial({
      uniforms: { uScale: this.uScale, fogColor: R.fog.color, fogNear: R.fog.near, fogFar: R.fog.far, uAtlas: { value: this.atlas }, uAtlasOn: this.atlasOn = { value: 0 } },
      vertexShader: `
attribute vec3 pcol; attribute float psize; attribute float pmat; attribute vec3 ptile; uniform float uScale, uAtlasOn; varying vec3 vC; varying float vM; varying float vD; varying float vRound; varying vec2 vT;
void main(){ vC=pcol; vM=pmat; vT=uAtlasOn>0.5?ptile.xy:vec2(-1.,0.); vec4 mv=modelViewMatrix*vec4(position,1.); vD=-mv.z;
  float sz=psize*(vT.x>=0.?ptile.z:1.);   // the art doesn't fill its cell: grow textured points so the visible part keeps the old size
  float ps=min(sz*uScale/max(-mv.z,.01),uScale*(vT.x>=0.?0.16:0.1)); gl_PointSize=max(1.,ps); vRound=ps>5.?1.:0.; if(ps<3.) vT.x=-1.;
  gl_Position=projectionMatrix*mv; if(psize<=0. || -mv.z<0.35) gl_Position=vec4(9.,9.,9.,1.); }`,   // capped, and dropped right at the lens, so gore / smoke never fills the screen
      fragmentShader: `
precision highp float; uniform vec3 fogColor; uniform float fogNear, fogFar; uniform sampler2D uAtlas; varying vec3 vC; varying float vM; varying float vD; varying float vRound; varying vec2 vT;
void main(){ vec3 c=vC;
  if(vT.x>=0.){
    vec2 q=gl_PointCoord-.5; float cs=cos(vT.y), sn=sin(vT.y); q=vec2(cs*q.x-sn*q.y, sn*q.x+cs*q.y)+.5;
    if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) discard;
    q=clamp(q,.5/32.,1.-.5/32.);
    vec4 t=texture2D(uAtlas, vec2((mod(vT.x,8.)+q.x)/8., 1.-(floor(vT.x/8.)+q.y)/8.));
    if(t.a<0.5) discard;
    c=vC*dot(t.rgb/t.a,vec3(.3,.59,.11))*2.;   // tinted by luminance: the code still owns each particle's colour over its life
  } else if(vRound>0.5){ vec2 q=gl_PointCoord-.5; if(dot(q,q)>0.25) discard; }
  if(vM<9.5 || vM>10.5) c=mix(c,fogColor,smoothstep(fogNear,fogFar,vD)*0.8); gl_FragColor=vec4(c,(vM+.5)/32.); }`
    });
    this.points = new THREE.Points(geo, this.pMatl); this.points.frustumCulled = false;
    this.root = new THREE.Group(); this.root.add(this.points);
    // ---- fireballs: noisy emissive spheres that cool into smoke ----
    const sg = new THREE.IcosahedronGeometry(1, 3);
    this.balls = [];
    for (let i = 0; i < 5; i++) {
      const m = new THREE.ShaderMaterial({
        uniforms: { uAge: { value: 1 }, uSeed: { value: i * 7.3 }, time: R.time, uTint: { value: new THREE.Vector3(1, 0.55, 0.15) } },
        vertexShader: `
uniform float uAge, uSeed, time; varying vec3 vN; varying vec3 vW; varying float vNz;
float h3(vec3 p){ p=fract(p*0.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
void main(){ vec3 n=normalize(position); float d=n3(n*2.6+vec3(uSeed,uSeed*.7,time*1.7))*0.6+n3(n*5.3+vec3(time*2.3))*0.4; vNz=d;
  vec3 p=position*(0.72+d*(0.45+uAge*0.5)); vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*n); gl_Position=projectionMatrix*viewMatrix*w; }`,
        fragmentShader: `
precision highp float; uniform float uAge; uniform vec3 uTint; varying vec3 vN; varying vec3 vW; varying float vNz;
void main(){ float fr=abs(dot(normalize(vN),normalize(cameraPosition-vW)));
  if(vNz<uAge*1.3-0.3) discard;
  float dc=length(cameraPosition-vW); if(dc<0.9+0.6*fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)) discard;   // camera inside: dither the near shell away
  float heat=clamp((1.-uAge)*(0.5+0.7*fr)+vNz*0.25-0.1,0.,1.);
  vec3 c=mix(vec3(0.34,0.31,0.3)*(0.6+0.4*fr),uTint*0.95,smoothstep(0.08,0.35,heat));
  c=mix(c,vec3(1.,0.9,0.55),smoothstep(0.35,0.7,heat)); c=mix(c,vec3(1.3,1.25,1.1),smoothstep(0.72,0.95,heat));
  float m=heat>0.12?10.:0.;
  gl_FragColor=vec4(c,(m+.5)/32.); }`
      });
      const mesh = new THREE.Mesh(sg, m); mesh.visible = false; mesh.frustumCulled = false;
      this.root.add(mesh); this.balls.push({ mesh, t: 1, dur: 0.7, r: 1, x: 0, y: 0, z: 0 });
    }
    // ---- shock rings ----
    const rg = new THREE.RingGeometry(0.8, 1, 48, 1); rg.rotateX(-Math.PI / 2);
    this.rings = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.ShaderMaterial({
        uniforms: { uK: { value: 0 }, uCol: { value: new THREE.Vector3(1, 0.7, 0.3) } }, side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `precision highp float; uniform float uK; uniform vec3 uCol; void main(){ if(uK<=0.01) discard; gl_FragColor=vec4(uCol*(0.4+uK*1.3),(10.+.5)/32.); }`
      });
      const mesh = new THREE.Mesh(rg, m); mesh.visible = false; mesh.frustumCulled = false;
      this.root.add(mesh); this.rings.push({ mesh, t: 1, dur: 0.4, r: 1 });
    }
    // ---- floor decals (one buffer, ring-allocated quads) ----
    const D = this.DCAP;
    this.dPos = F(D * 12); this.dUv = F(D * 8); this.dCol = F(D * 12); this.dMat = F(D * 4);
    const idx = []; for (let i = 0; i < D; i++) { const b = i * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(this.dPos, 3));
    dg.setAttribute('uv', new THREE.BufferAttribute(this.dUv, 2));
    dg.setAttribute('dcol', new THREE.BufferAttribute(this.dCol, 3));
    dg.setAttribute('dmat', new THREE.BufferAttribute(this.dMat, 1));
    dg.setIndex(idx);
    this.dGeo = dg;
    const dm = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.decalTex() }, fogColor: R.fog.color, fogNear: R.fog.near, fogFar: R.fog.far, uExp: R.exposure },
      vertexShader: `attribute vec3 dcol; attribute float dmat; varying vec2 vUv; varying vec3 vC; varying float vM; varying vec3 vW;
void main(){ vUv=uv; vC=dcol; vM=dmat; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `precision highp float; uniform sampler2D map; uniform vec3 fogColor; uniform float fogNear, fogFar, uExp; varying vec2 vUv; varying vec3 vC; varying float vM; varying vec3 vW;
void main(){ vec4 t=texture2D(map,vUv); if(t.a<0.45) discard; vec3 c=t.rgb*vC; if(vM>9.5&&vM<10.5) c*=1.; else c=mix(c,fogColor,smoothstep(fogNear,fogFar,length(cameraPosition-vW)));
  gl_FragColor=vec4(c,(vM+.5)/32.); }`,
      depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4
    });
    this.decals = new THREE.Mesh(dg, dm); this.decals.frustumCulled = false; this.decals.renderOrder = 1;
    this.root.add(this.decals);
    // ---- fx light slots: R.lights 8..11 ----
    this.lts = []; for (let i = 0; i < 4; i++) this.lts.push({ x: 0, y: 0, z: 0, c: [0, 0, 0], r: 1, life: 0, max: 1 });
    this.ready = true;
    this.reset();
  },
  atlasTex() {
    const t = new THREE.Texture(); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.premultiplyAlpha = true;
    const on = () => { const im = typeof Art !== 'undefined' && Art.on && Art.img.pfx_atlas; if (!im || !Art.ok(im)) return false; t.image = im; t.needsUpdate = true; this.atlasOn.value = 1; return true; };
    if (typeof Art !== 'undefined' && Art.ready) Art.ready.then(() => on()); setTimeout(on, 0);
    return t;
  },
  decalTex() {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const g = cv.getContext('2d');
    const r = mulberry(4242);
    const splat = (ox, oy, col, n, rr) => { g.fillStyle = col; g.beginPath(); g.arc(ox + 32, oy + 32, rr, 0, TAU); g.fill();
      for (let i = 0; i < n; i++) { const a = r() * TAU, d = rr * (0.6 + r() * 1.1), s = 2 + r() * 6; g.beginPath(); g.arc(ox + 32 + Math.cos(a) * d, oy + 32 + Math.sin(a) * d, s, 0, TAU); g.fill(); } };
    splat(0, 0, '#a01008', 14, 15); g.fillStyle = '#5a0604'; g.beginPath(); g.arc(30, 33, 8, 0, TAU); g.fill();         // blood
    const sg = g.createRadialGradient(96, 32, 2, 96, 32, 30); sg.addColorStop(0, 'rgba(8,6,6,1)'); sg.addColorStop(0.6, 'rgba(26,20,18,1)'); sg.addColorStop(0.8, 'rgba(40,30,26,0.5)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sg; g.fillRect(64, 0, 64, 64);                                                                       // scorch
    for (let i = 0; i < 12; i++) { const a = r() * TAU; g.strokeStyle = 'rgba(10,8,8,1)'; g.lineWidth = 3; g.beginPath(); g.moveTo(96, 32); g.lineTo(96 + Math.cos(a) * 30, 32 + Math.sin(a) * 30); g.stroke(); }
    g.fillStyle = '#18181a'; g.beginPath(); g.arc(32, 96, 9, 0, TAU); g.fill(); g.fillStyle = '#050505'; g.beginPath(); g.arc(32, 96, 4.5, 0, TAU); g.fill(); // bullet hole
    splat(64, 64, '#7adc20', 12, 14); g.fillStyle = '#c8ff50'; g.beginPath(); g.arc(94, 98, 6, 0, TAU); g.fill();       // bloom goo
    const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    return t;
  },
  reset() {
    if (!this.ready) return;
    this.life.fill(0); this.pSize.fill(0); this.dPos.fill(0); this.dHead = 0; this.head = 0; this.collapses.length = 0; this.lastBoom = null;
    for (const b of this.balls) { b.t = 1; b.mesh.visible = false; }
    for (const g of this.rings) { g.t = 1; g.mesh.visible = false; }
    for (const l of this.lts) l.life = 0;
    this.dGeo.attributes.position.needsUpdate = true;
    this._dirtyP = true;
  },
  attach() {
    if (typeof R === 'undefined' || !R.renderer) return false;
    if (!this.ready) this.init();
    if (typeof Game === 'undefined' || !Game.scene) return false;
    if (this.root.parent !== Game.scene) { if (this.root.parent) this.root.parent.remove(this.root); this.reset(); Game.scene.add(this.root); }
    return !!Game.level;
  },

  // ---------------- spawning ----------------
  spawn(kind, x, y, z, vx, vy, vz, life, s0, s1, r, g, b, mat, grav, drag) {
    if (R.quality === 0 && (this._sk ^= 1)) return -1;   // low quality: half the particles
    const i = this.head; this.head = (this.head + 1) % this.CAP;
    this.x[i] = x; this.y[i] = y; this.z[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.life[i] = life; this.max[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.cr[i] = r; this.cg[i] = g; this.cb[i] = b;
    this.kind[i] = kind; this.mat[i] = mat; this.grav[i] = grav; this.drag[i] = drag || 0; this.ph[i] = Math.random() * 10; this.rot[i] = this.ph[i];
    return i;
  },
  // kind: blood | bloom | sparks | debris | glass | smoke | embers | shock | gib | neon | fire
  burst(x, y, z, kind, o) {
    if (!(isFinite(x) && isFinite(y) && isFinite(z)) || !this.attach()) return;
    o = o || {};
    const K = this.K, n0 = o.n, dir = o.dir, sp = o.speed || 1, col = o.col;
    const dx = dir ? dir[0] : 0, dy = dir ? dir[1] : 0;
    const R3 = (s) => { const a = Math.random() * TAU, u = Math.random() * 2 - 1, k = Math.sqrt(1 - u * u) * s; return [Math.cos(a) * k, Math.sin(a) * k, u * s]; };
    switch (kind) {
      case 'blood': case 'bloom': {
        const n = n0 || 12, bl = kind === 'bloom';
        for (let i = 0; i < n; i++) { const v = R3(rand(0.6, 2.2) * sp); const c = bl ? (i % 3 ? [0.5, 1, 0.12] : [0.85, 1, 0.3]) : (i % 4 ? [rand(0.55, 0.85), 0.03, 0.02] : [1, 0.12, 0.08]);
          this.spawn(K.blood, x, y, z, v[0] + dx * rand(1, 3), v[1] + dy * rand(1, 3), Math.abs(v[2]) + rand(0.3, 1.6), rand(0.5, 1.1), rand(0.03, 0.075), 0.03, c[0], c[1], c[2], bl && i % 2 ? MAT.FX : MAT.GORE, 9, 0.4); }
        if (bl) for (let i = 0; i < Math.ceil(n / 4); i++) this.spawn(K.smoke, x + rand(-0.1, 0.1), y + rand(-0.1, 0.1), z, rand(-0.3, 0.3), rand(-0.3, 0.3), rand(0.1, 0.4), rand(0.8, 1.4), 0.08, 0.3, 0.3, 0.6, 0.12, MAT.BLOOM, -0.2, 1.5);
        break;
      }
      case 'sparks': {
        const n = n0 || 10;
        for (let i = 0; i < n; i++) { const v = R3(rand(2, 6) * sp); this.spawn(K.spark, x, y, z, v[0] + dx * 2, v[1] + dy * 2, v[2] + 1.2, rand(0.15, 0.5), 0.03, 0.015, col ? col[0] : 1, col ? col[1] : 0.85, col ? col[2] : 0.5, MAT.FX, 8, 0.6); }
        break;
      }
      case 'debris': {
        const n = n0 || 8;
        for (let i = 0; i < n; i++) { const v = R3(rand(1.5, 4.5) * sp); const k = rand(0.2, 0.45); this.spawn(K.debris, x, y, z, v[0], v[1], Math.abs(v[2]) + 2, rand(1.4, 2.4), rand(0.05, 0.11), 0.05, col ? col[0] : k, col ? col[1] : k * 0.95, col ? col[2] : k * 0.9, MAT.METAL, 10, 0.2); }
        break;
      }
      case 'glass': {
        const n = n0 || 12;
        for (let i = 0; i < n; i++) { const v = R3(rand(1, 3.5) * sp); this.spawn(K.glass, x, y, z, v[0], v[1], Math.abs(v[2]) + 0.8, rand(0.8, 1.6), 0.03, 0.025, 0.65, 0.9, 1, MAT.WINDOW, 9, 0.3); }
        break;
      }
      case 'smoke': {
        const n = n0 || 6;
        for (let i = 0; i < n; i++) { const k = rand(0.18, 0.3); this.spawn(K.smoke, x + rand(-0.2, 0.2) * sp, y + rand(-0.2, 0.2) * sp, z + rand(0, 0.3), rand(-0.3, 0.3), rand(-0.3, 0.3), rand(0.5, 1.4) * sp, rand(1.4, 2.8), rand(0.12, 0.2) * sp, rand(0.45, 0.8) * sp, k, k * 0.95, k * 1.02, MAT.SKY, -0.25, 0.8); }
        break;
      }
      case 'embers': {
        const n = n0 || 14;
        for (let i = 0; i < n; i++) { const v = R3(rand(0.8, 3) * sp); this.spawn(K.ember, x, y, z, v[0], v[1], Math.abs(v[2]) + rand(0.5, 2), rand(0.9, 2.2), 0.03, 0.015, 1, 0.55, 0.12, MAT.FX, -0.3, 0.9); }
        break;
      }
      case 'gib': {
        const n = n0 || 10, bl = o.mutant;
        for (let i = 0; i < n; i++) { const v = R3(rand(2, 5) * sp); const c = i % 5 === 0 ? [0.85, 0.78, 0.65] : bl ? [0.35, 0.6, 0.1] : [rand(0.45, 0.7), 0.05, 0.05];
          this.spawn(K.gib, x, y, z, v[0] + dx * 2, v[1] + dy * 2, Math.abs(v[2]) + 2, rand(1.8, 3), rand(0.07, 0.13), 0.07, c[0], c[1], c[2], MAT.GORE, 10, 0.2); }
        break;
      }
      case 'neon': {
        const n = n0 || 10, c = col || [0.25, 0.9, 1];
        for (let i = 0; i < n; i++) { const v = R3(rand(0.8, 2.6) * sp); this.spawn(K.neon, x, y, z, v[0], v[1], v[2] + 0.6, rand(0.4, 0.9), 0.045, 0.02, c[0], c[1], c[2], MAT.FX, 2, 1); }
        break;
      }
      case 'shock': this.ring(x, y, z, o.r || 1.5, col); break;
      case 'fire': this.fireball(x, y, z, o.r || 1); break;
    }
  },
  fireball(x, y, z, r) {
    if (!(isFinite(x) && isFinite(y) && isFinite(z)) || !this.attach()) return;
    r = isFinite(r) && r > 0 ? r : 1;
    let b = this.balls[0]; for (const c of this.balls) if (c.t > b.t) b = c;
    Object.assign(b, { t: 0, dur: 0.55 + r * 0.12, r, x, y, z });
    b.mesh.visible = true; b.mesh.material.uniforms.uSeed.value = Math.random() * 50;
  },
  ring(x, y, z, r, col) {
    if (!(isFinite(x) && isFinite(y) && isFinite(z)) || !this.attach()) return;
    r = isFinite(r) && r > 0 ? r : 1.5;
    let g = this.rings[0]; for (const c of this.rings) if (c.t > g.t) g = c;
    g.t = 0; g.r = r; g.mesh.position.set(x, z, y); g.mesh.visible = true;
    const c = col || [1, 0.65, 0.3]; g.mesh.material.uniforms.uCol.value.set(c[0], c[1], c[2]);
  },
  // kind: blood | scorch | bullet | goo
  decal(x, y, z, kind = 'blood', size) {
    if (!(isFinite(x) && isFinite(y)) || !this.attach()) return;
    const L = Game.level, t = L.T(Math.floor(x), Math.floor(y));
    if (!t || t.solid || t.liquid) return;
    const f = L.floorAt(x, y); if (!isFinite(f)) return;
    if (z !== undefined && z !== null && z > f + 1.2) return;
    const cell = { blood: [0, 0], scorch: [1, 0], bullet: [0, 1], goo: [1, 1] }[kind] || [0, 0];
    const s = size || { blood: rand(0.35, 0.6), scorch: 1.2, bullet: 0.14, goo: rand(0.4, 0.6) }[kind] || 0.4;
    const i = this.dHead; this.dHead = (this.dHead + 1) % this.DCAP;
    const a = Math.random() * TAU, ca = Math.cos(a) * s / 2, sa = Math.sin(a) * s / 2, h = f + 0.012 + i * 0.00002;
    const P = this.dPos, b = i * 12;
    const corners = [[-ca + sa, -sa - ca], [ca + sa, sa - ca], [ca - sa, sa + ca], [-ca - sa, -sa + ca]];
    for (let k = 0; k < 4; k++) { P[b + k * 3] = x + corners[k][0]; P[b + k * 3 + 1] = h; P[b + k * 3 + 2] = y + corners[k][1]; }
    const U = this.dUv, ub = i * 8, u0 = cell[0] * 0.5, v0 = 1 - cell[1] * 0.5 - 0.5;
    U.set([u0, v0, u0 + 0.5, v0, u0 + 0.5, v0 + 0.5, u0, v0 + 0.5], ub);
    // baked light from the tile so decals sit in the scene
    const lc = hexToArr(t.lf || t.lth || 0x808080), pl = (L.L && L.L(x, y)) || [0.3, 0.3, 0.3];
    const lk = clamp((lc[0] + lc[1] + lc[2]) / 3 * 1.6 + (pl[0] + pl[1] + pl[2]) * 0.3, 0.35, 1.3) * R.exposure.value * 0.45;
    const C = this.dCol; for (let k = 0; k < 4; k++) { C[i * 12 + k * 3] = lk; C[i * 12 + k * 3 + 1] = lk; C[i * 12 + k * 3 + 2] = lk; }
    const mm = kind === 'blood' ? MAT.GORE : kind === 'goo' ? MAT.BLOOM : kind === 'bullet' ? MAT.METAL : MAT.FLOOR;
    for (let k = 0; k < 4; k++) this.dMat[i * 4 + k] = mm;
    const at = this.dGeo.attributes; at.position.needsUpdate = true; at.uv.needsUpdate = true; at.dcol.needsUpdate = true; at.dmat.needsUpdate = true;
  },
  light(x, y, z, col, r = 3, life = 0.3) {
    if (!(isFinite(x) && isFinite(y) && isFinite(z)) || !col || !this.attach()) return;
    let l = this.lts[0]; for (const c of this.lts) if (c.life < l.life) l = c;
    const c = typeof col === 'number' ? hexToArr(col) : col;
    Object.assign(l, { x, y, z, r, life, max: life }); l.c[0] = c[0]; l.c[1] = c[1]; l.c[2] = c[2];
  },
  // death collapse: squash/tilt the pain frame for a beat, then hand back the corpse frame
  collapse(e) {
    if (!e.mesh || !e.spr || !e.frames) return;
    const u = e.mesh.material.uniforms; if (!u.uCollapse) return;
    const v = e.view || 0; const vf = e.spr.view(v);
    u.map.value = vf[4] || e.frames[0]; u.uMat.value = e.T.mat; u.uCollapse.value = 0.001; u.uSide.value = Math.random() < 0.5 ? -1 : 1;
    this.collapses.push({ e, t: 0 });
  },

  // ---------------- per frame (called from R.render in every state) ----------------
  frame(rdt) {
    if (!this.ready || typeof Game === 'undefined' || !Game.scene || !this.root || this.root.parent !== Game.scene || !Game.level) { this.clearLights(); return; }
    const st = Game.state, active = st === 'play' || st === 'dead';
    const dt = active ? rdt * (FX.timeScale ?? 1) * (st === 'dead' ? 0.5 : 1) : 0;
    this.uScale.value = R.rows * R.camera.projectionMatrix.elements[5];
    const L = Game.level, K = this.K;
    const X = this.x, Y = this.y, Z = this.z, VX = this.vx, VY = this.vy, VZ = this.vz, LF = this.life, MX = this.max;
    const PP = this.pPos, PC = this.pCol, PS = this.pSize, PM = this.pMat, PT = this.pTile;
    let any = false;
    const tm = R.time.value;
    for (let i = 0; i < this.CAP; i++) {
      if (LF[i] <= 0) { if (PS[i] !== 0) { PS[i] = 0; any = true; } continue; }
      any = true;
      if (dt > 0) {
        LF[i] -= dt; if (LF[i] <= 0) { PS[i] = 0; continue; }
        const kd = this.kind[i];
        VZ[i] -= this.grav[i] * dt;
        const dr = 1 - Math.min(0.9, this.drag[i] * dt); VX[i] *= dr; VY[i] *= dr; if (this.grav[i] <= 0) VZ[i] *= dr;
        if (kd === K.ember || kd === K.smoke) { VX[i] += Math.sin(tm * 2.1 + this.ph[i]) * dt * 0.6; VY[i] += Math.cos(tm * 1.7 + this.ph[i]) * dt * 0.6; }
        const nx = X[i] + VX[i] * dt, ny = Y[i] + VY[i] * dt;
        const t = L.T(Math.floor(nx), Math.floor(ny));
        if (!t || !(nx === nx) || !(ny === ny) || !(Z[i] === Z[i])) { LF[i] = 0; PS[i] = 0; continue; }   // off-map / NaN: kill
        if (t.solid && Z[i] < (t.h || 3)) { VX[i] *= -0.3; VY[i] *= -0.3; } else { X[i] = nx; Y[i] = ny; }
        Z[i] += VZ[i] * dt;
        if (this.grav[i] > 0) {
          const f = L.floorAt(X[i], Y[i]);
          if (f === f && Z[i] < f) {
            Z[i] = f + 0.008;
            if (kd === K.blood) { if (VZ[i] < -1.5 && Math.random() < 0.12) this.decal(X[i], Y[i], f, this.mat[i] === MAT.GORE ? 'blood' : 'goo', rand(0.15, 0.3)); VX[i] = VY[i] = VZ[i] = 0; this.grav[i] = 0; this.drag[i] = 0; }
            else if (kd === K.gib && VZ[i] < -2 && Math.random() < 0.35) { this.decal(X[i], Y[i], f, this.cg[i] > 0.4 ? 'goo' : 'blood', rand(0.2, 0.35)); VZ[i] = -VZ[i] * 0.3; VX[i] *= 0.5; VY[i] *= 0.5; }
            else if (VZ[i] < -0.8) { VZ[i] = -VZ[i] * (kd === K.spark ? 0.45 : 0.32); VX[i] *= 0.6; VY[i] *= 0.6; }
            else { VZ[i] = 0; VX[i] *= 0.8; VY[i] *= 0.8; }
          }
        } else if (kd === K.smoke) { const t2 = L.T(Math.floor(X[i]), Math.floor(Y[i])); if (t2 && t2.c !== null && t2.c !== undefined && Z[i] > t2.c - 0.2) { Z[i] = t2.c - 0.2; VZ[i] = 0; } }
      }
      // look
      const k = LF[i] / MX[i], kd = this.kind[i];
      let r = this.cr[i], g = this.cg[i], b = this.cb[i], s = this.s1[i] + (this.s0[i] - this.s1[i]) * k, m = this.mat[i];
      if (kd === K.spark) { const q = 0.6 + k * 1.2; r *= q; g *= 0.5 + k * 0.7; b *= k; }
      else if (kd === K.ember) { const fl = 0.7 + 0.3 * Math.sin(tm * 23 + this.ph[i] * 9); const q = Math.min(1, k * 2.2) * fl * 1.3; r *= q; g *= q * (0.6 + 0.4 * k); b *= q * k; }
      else if (kd === K.neon) { const q = 0.5 + k; r *= q; g *= q; b *= q; }
      else if (kd === K.glass) { const fl = 0.45 + 0.55 * Math.abs(Math.sin(tm * 17 + this.ph[i] * 7)); r *= fl; g *= fl; b *= fl; }
      else if (kd === K.smoke) { const q = Math.min(1, k * 1.6); r *= q; g *= q; b *= q; s = this.s1[i] + (this.s0[i] - this.s1[i]) * k * k; }
      else if (kd === K.fire) { const t2 = 1 - k; if (t2 < 0.2) { r = 1.3; g = 1.1; b = 0.7; } else if (t2 < 0.5) { r = 1.1; g = 0.55; b = 0.12; } else if (t2 < 0.8) { r = 0.7; g = 0.16; b = 0.05; } else { r = g = b = 0.15; m = MAT.SKY; } }
      PP[i * 3] = X[i]; PP[i * 3 + 1] = Z[i]; PP[i * 3 + 2] = Y[i];
      PC[i * 3] = r; PC[i * 3 + 1] = g; PC[i * 3 + 2] = b; PS[i] = s; PM[i] = m;
      const tl = this.TILE[kd];
      if (!tl) PT[i * 3] = -1;
      else if (tl[2] === 0) { PT[i * 3] = tl[0] * 8 + Math.min(7, Math.floor((1 - k) * 8)); PT[i * 3 + 1] = tl[0] === 2 || tl[0] === 3 ? Math.floor(this.ph[i]) * 1.5708 : 0; PT[i * 3 + 2] = 1.6; }   // sparks / blood: any of 4 turns
      else {   // stills tumble while they fly, and lie still once landed (raindrops never turn)
        PT[i * 3] = tl[0] * 8 + tl[1] + (Math.floor(this.ph[i] * 7) & 3); PT[i * 3 + 2] = 1.1;
        if (dt > 0 && kd !== K.drop && Math.abs(VX[i]) + Math.abs(VY[i]) + Math.abs(VZ[i]) > 0.3) this.rot[i] += dt * (5 + this.ph[i] % 4) * (this.ph[i] % 2 < 1 ? 1 : -1);
        PT[i * 3 + 1] = this.rot[i]; }
    }
    if (any || this._dirtyP) { const a = this.points.geometry.attributes; a.position.needsUpdate = true; a.pcol.needsUpdate = true; a.psize.needsUpdate = true; a.pmat.needsUpdate = true; a.ptile.needsUpdate = true; this._dirtyP = false; }
    // fireballs
    for (const b of this.balls) {
      if (b.t >= 1) continue;
      b.t = Math.min(1, b.t + dt / b.dur);
      const e = 1 - Math.pow(1 - b.t, 3), sc = b.r * (0.35 + 0.75 * e);
      b.mesh.scale.set(sc, sc * 0.9, sc); b.mesh.position.set(b.x, b.z + b.r * 0.25 + b.t * b.r * 0.6, b.y);
      b.mesh.material.uniforms.uAge.value = b.t;
      if (b.t >= 1) b.mesh.visible = false;
    }
    for (const g of this.rings) {
      if (g.t >= 1) continue;
      g.t = Math.min(1, g.t + dt / g.dur);
      const e = 1 - Math.pow(1 - g.t, 2), sc = g.r * (0.2 + 2.0 * e);
      g.mesh.scale.set(sc, 1, sc); g.mesh.material.uniforms.uK.value = 1 - g.t;
      if (g.t >= 1) g.mesh.visible = false;
    }
    // collapses
    for (let i = this.collapses.length - 1; i >= 0; i--) {
      const c = this.collapses[i], e = c.e;
      if (!e.mesh) { this.collapses.splice(i, 1); continue; }
      c.t += dt / 0.36;
      const u = e.mesh.material.uniforms;
      if (c.t >= 1) { u.uCollapse.value = 0; u.map.value = e.frames[5]; u.uMat.value = MAT.GORE; this.collapses.splice(i, 1); }
      else u.uCollapse.value = Math.max(0.001, c.t);
    }
    // fx lights -> R.lights slots 8..11
    for (let i = 0; i < 4; i++) {
      const l = this.lts[i], s = 8 + i;
      if (s >= R.lights.pos.length) break;
      if (l.life > 0) { l.life -= dt; const k = Math.max(0, l.life / l.max); R.lights.pos[s].set(l.x, l.z, l.y, l.r); R.lights.col[s].set(l.c[0] * 1.5 * k, l.c[1] * 1.5 * k, l.c[2] * 1.5 * k); }
      else { R.lights.pos[s].set(0, -999, 0, 0.001); R.lights.col[s].set(0, 0, 0); }
    }
  },
  clearLights() { for (let s = 8; s < R.lights.pos.length; s++) { R.lights.pos[s].set(0, -999, 0, 0.001); R.lights.col[s].set(0, 0, 0); } },

  // ---------------- event hooks ----------------
  enemyKind(e) { return e.T && e.T.robot ? 'robot' : (e.faction === 'mutant' || (e.T && (e.T.mat === MAT.CREATURE || e.T.mat === MAT.BLOOM)) ? 'mutant' : 'human'); },
  onHit(e, d, crit) {
    if (!e || !isFinite(e.x) || !isFinite(e.y) || !this.attach()) return;
    d = +d || 0;
    const p = Game.player, z = (e.z || 0) + (e.zOff || 0) + (e.h || 1.6) * 0.6, er = e.r || 0.35;
    let dx = 0, dy = 0; if (p) { const dd = Math.hypot(e.x - p.x, e.y - p.y) || 1; dx = (e.x - p.x) / dd; dy = (e.y - p.y) / dd; }
    e._fxHit = d; e._fxHitT = R.time.value;
    const k = this.enemyKind(e), n = Math.round(5 + Math.min(14, d / 3)) * (crit ? 2 : 1);
    const bx = e.x - dx * er * 0.8, by = e.y - dy * er * 0.8;
    if (k === 'robot') { this.burst(bx, by, z, 'sparks', { n: n + 4, dir: [-dx, -dy] }); if (crit || d > 20) this.burst(bx, by, z, 'debris', { n: 3 }); this.light(bx, by, z, [1, 0.8, 0.5], 2.2, 0.09); }
    else this.burst(bx, by, z, k === 'mutant' ? 'bloom' : 'blood', { n, dir: [dx, dy] });
    if (crit) { this.light(bx, by, z, [1, 0.9, 0.6], 2.5, 0.12); FX.flash = Math.max(FX.flash, 0.05); FX.flashCol = [1, 0.95, 0.85]; }
  },
  onKill(e) {
    if (!e || !isFinite(e.x) || !isFinite(e.y) || !this.attach()) return;
    const k = this.enemyKind(e), z = (e.z || 0) + (e.zOff || 0) + (e.h || 1.6) * 0.5, now = R.time.value;
    const lb = this.lastBoom, boom = lb && now - lb.t < 0.3 && dist2(lb.x, lb.y, e.x, e.y) < lb.r + 1;
    const over = (e._fxHit || 0) > (e.maxHp || 50) * 0.5 && now - (e._fxHitT || 0) < 0.3;
    if (k === 'robot') {
      this.burst(e.x, e.y, z, 'sparks', { n: 26, speed: 1.3 }); this.burst(e.x, e.y, z, 'debris', { n: 10 }); this.burst(e.x, e.y, z, 'neon', { n: 10, col: [1, 0.45, 0.15] });
      this.burst(e.x, e.y, z, 'smoke', { n: 4 }); this.decal(e.x, e.y, null, 'scorch', 0.9);
    } else {
      const mut = k === 'mutant';
      this.burst(e.x, e.y, z, mut ? 'bloom' : 'blood', { n: 26, speed: 1.2 });
      this.decal(e.x + rand(-0.15, 0.15), e.y + rand(-0.15, 0.15), null, mut ? 'goo' : 'blood', rand(0.6, 0.9));
      if ((over || boom) && !e.boss) { this.burst(e.x, e.y, z + 0.1, 'gib', { n: 14, mutant: mut }); this.burst(e.x, e.y, z, mut ? 'bloom' : 'blood', { n: 30, speed: 1.8 }); this.decal(e.x + rand(-0.5, 0.5), e.y + rand(-0.5, 0.5), null, mut ? 'goo' : 'blood', 0.8); FX.flash = Math.max(FX.flash, 0.1); FX.flashCol = mut ? [0.6, 1, 0.3] : [1, 0.3, 0.2]; }
      else if (!e.boss) this.collapse(e);
    }
    FX.flash = Math.max(FX.flash, 0.06); if (FX.flash <= 0.06) FX.flashCol = [1, 0.95, 0.85];
  },
  onExplode(x, y, z, r, big) {
    if (!isFinite(x) || !isFinite(y) || !this.attach()) return;
    r = r || 1.5; if (!isFinite(z)) z = Game.level.floorAt(x, y) + 0.3;
    this.lastBoom = { x, y, r, t: R.time.value };
    const f = Game.level.floorAt(x, y);
    this.fireball(x, y, Math.max(z, f + 0.2), big ? r * 0.85 : r * 0.5);
    if (big) this.ring(x, y, f + 0.08, r);
    this.burst(x, y, z, 'sparks', { n: big ? 18 : 8, speed: 1.4 });
    this.burst(x, y, z, 'embers', { n: big ? 30 : 10 });
    this.burst(x, y, z + 0.2, 'smoke', { n: big ? 12 : 4, speed: big ? 1.3 : 0.8 });
    if (big) this.burst(x, y, z, 'debris', { n: 12 });
    // fire core particles that cool (hot -> orange -> red -> soot)
    for (let i = 0; i < (big ? 24 : 8); i++) { const a = Math.random() * TAU, s = rand(0.5, 2.5) * (big ? 1 : 0.6); this.spawn(this.K.fire, x, y, z + 0.1, Math.cos(a) * s, Math.sin(a) * s, rand(0.5, 2.5), rand(0.4, 0.9), rand(0.1, 0.2), 0.3, 1, 1, 1, MAT.FX, -0.6, 2); }
    this.decal(x, y, null, 'scorch', big ? r * 1.1 : r * 0.7);
    this.light(x, y, z + 0.6, [1, 0.62, 0.25], r * (big ? 4.5 : 3), big ? 0.8 : 0.45);
    const p = Game.player; if (!p) return;
    const d = dist2(x, y, p.x, p.y), near = Math.max(0, 1 - d / (r * 4));
    if (near > 0) {
      FX.warp = Math.max(FX.warp, near * (big ? 0.45 : 0.18));
      FX.chroma = Math.max(FX.chroma, near * (big ? 0.5 : 0.2));
      FX.flash = Math.max(FX.flash, near * (big ? 0.3 : 0.12)); FX.flashCol = [1, 0.7, 0.35];
    }
  },
  onHurt(d, dtype) {
    d = isFinite(d) && d > 0 ? d : 5;
    FX.chroma = Math.max(FX.chroma, Math.min(1, 0.28 + d / 25));
    FX.flash = Math.max(FX.flash, Math.min(0.32, 0.07 + d / 70));
    FX.flashCol = dtype === 'toxic' ? [0.4, 1, 0.15] : dtype === 'energy' ? [0.3, 0.6, 1] : [1, 0.12, 0.06];
    FX.vignette = Math.max(FX.vignette, Math.min(1, 0.3 + d / 30));
  }
};
Bus.on('hit', (e, d, c) => Fx.onHit(e, d, c));
Bus.on('kill', e => Fx.onKill(e));
Bus.on('explode', (x, y, z, r, big) => Fx.onExplode(x, y, z, r, big));
Bus.on('hurt', (d, t) => Fx.onHurt(d, t));
Bus.on('level', () => { Fx.attach(); Fx.reset(); });
