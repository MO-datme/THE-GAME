// ===================================================================
// First-person view model: low-poly 3D weapons + gloved hands rendered
// into the same character grid (so they get the ASCII treatment and
// edge outlines). Held off to the right at an angle, with per-weapon
// firing, reload, swap and melee animations.
// ===================================================================
const sm = t => t * t * (3 - 2 * t);
const seg = (u, a, b) => clamp((u - a) / (b - a), 0, 1);
const bump = (u, a, b) => Math.sin(seg(u, a, b) * Math.PI);

const VM = {
  scene: null, cam: null, visible: false, root: null, gun: null, model: null, curId: null,
  uAmb: { value: new THREE.Vector3(1, 1, 1) }, uFlash: { value: 0 }, uPulse: { value: 1 },
  mats: {}, sx: 0, sy: 0, t: 0, cylA: 0, drumA: 0, shells: [], jit: 0,

  init() {
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(58, 16 / 9, 0.05, 600);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.shellGeo = new THREE.BoxGeometry(0.008, 0.008, 0.02);
    this.slash = new THREE.Mesh(new THREE.RingGeometry(0.30, 0.335, 24, 1, 0, 1.9), this.mat(0xa0f0ff, MAT.FX, true));
    this.slash.visible = false; this.scene.add(this.slash);
  },

  mat(hex, m, emis = false) {
    const key = hex + '_' + m + '_' + (emis ? 1 : 0);
    if (this.mats[key]) return this.mats[key];
    const c = new THREE.Color(hex);
    return this.mats[key] = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uCol: { value: new THREE.Vector3(c.r, c.g, c.b) }, uMat: { value: m }, uEmis: { value: emis ? 1 : 0 }, uAmb: this.uAmb, uFlash: this.uFlash, uPulse: this.uPulse },
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vV=mv.xyz; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*mv; gl_Position.z=(gl_Position.z/gl_Position.w*0.01-0.99)*gl_Position.w; }`,
      fragmentShader: `
precision highp float;
uniform vec3 uCol, uAmb; uniform float uMat, uEmis, uFlash, uPulse;
varying vec3 vN; varying vec3 vV;
void main(){
  vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;
  vec3 key=normalize(vec3(-0.45,0.85,0.45)), rim=normalize(vec3(0.8,0.1,-0.4));
  float d=max(dot(n,key),0.);
  float band=d>0.7?1.:d>0.35?0.68:0.38;           // stepped (cel) shading reads as distinct glyph bands
  vec3 V=normalize(-vV); float sp=pow(max(dot(reflect(-key,n),V),0.),14.)*0.45;
  // readable regardless of sector darkness: keep hue, compress value range, tint by sector light
  float lum=max(uCol.r,max(uCol.g,uCol.b)); vec3 hue=uCol/max(lum,0.001);
  float am=max(uAmb.r,max(uAmb.g,uAmb.b)); vec3 tint=mix(vec3(1.),uAmb/max(am,0.001),0.45);
  float tone=mix(0.62,1.1,lum)*clamp(am,0.85,1.15);
  vec3 c=hue*tint*tone*(0.26+0.8*band+0.18*max(dot(n,rim),0.))+vec3(sp);
  c+=hue*uFlash*0.9+vec3(1.,.8,.5)*uFlash*0.25;
  float m=uMat;
  if(uEmis>0.5){ c=uCol*(0.85*uPulse); }
  gl_FragColor=vec4(c,(m+.5)/32.);
}`
    });
  },

  // ---------- model building helpers ----------
  add(parent, geo, x, y, z, col, o = {}) {
    const mesh = new THREE.Mesh(geo, this.mat(col, o.mat ?? MAT.METAL, !!o.emis));
    mesh.position.set(x, y, z);
    if (o.rx) mesh.rotation.x = o.rx; if (o.ry) mesh.rotation.y = o.ry; if (o.rz) mesh.rotation.z = o.rz;
    parent.add(mesh); return mesh;
  },
  box(parent, w, h, d, x, y, z, col, o) { return this.add(parent, new THREE.BoxGeometry(w, h, d), x, y, z, col, o); },
  cyl(parent, r1, r2, len, x, y, z, col, o = {}, seg = 10) {
    const g = new THREE.CylinderGeometry(r1, r2, len, seg);
    if (o.axis === 'z') g.rotateX(Math.PI / 2); else if (o.axis === 'x') g.rotateZ(Math.PI / 2);
    return this.add(parent, g, x, y, z, col, o);
  },
  ring(parent, r, t, x, y, z, col, o = {}) { const g = new THREE.TorusGeometry(r, t, 5, 14); return this.add(parent, g, x, y, z, col, o); },
  group(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; },

  // right hand around a grip + forearm running off the bottom right of the screen
  rightHand(g, x, y, z, tilt = -0.28) {
    const GL = 0x3a3430, SL = 0x2a3040;
    const h = this.group(g, x, y, z); h.rotation.x = tilt;
    this.box(h, 0.046, 0.07, 0.058, 0, -0.012, 0.004, GL, { mat: MAT.HUMAN });
    this.box(h, 0.05, 0.016, 0.03, -0.004, 0.022, -0.03, mulCol(GL, 1.25), { mat: MAT.HUMAN }); // trigger finger
    this.box(h, 0.012, 0.04, 0.03, -0.026, 0.0, -0.006, mulCol(GL, 1.4), { mat: MAT.HUMAN }); // thumb
    const arm = this.group(h, 0.01, -0.05, 0.1); arm.rotation.x = 0.55; arm.rotation.y = -0.15;
    this.box(arm, 0.056, 0.05, 0.08, 0, 0, -0.02, 0x7a7068, { mat: MAT.HUMAN }); // wrist cuff
    this.box(arm, 0.075, 0.07, 0.34, 0, -0.005, 0.18, SL, { mat: MAT.HUMAN });
    this.box(arm, 0.078, 0.012, 0.2, 0, 0.03, 0.2, mulCol(SL, 1.5), { mat: MAT.HUMAN }); // sleeve seam
    return h;
  },
  leftHand(g, x, y, z) {
    const GL = 0x3a3430, SL = 0x2a3040;
    const h = this.group(g, x, y, z);
    this.box(h, 0.05, 0.034, 0.064, 0, 0, 0, GL, { mat: MAT.HUMAN });
    this.box(h, 0.054, 0.016, 0.05, 0.014, 0.02, -0.004, mulCol(GL, 1.3), { mat: MAT.HUMAN }); // fingers over the top
    const arm = this.group(h, -0.03, -0.03, 0.06); arm.rotation.y = -0.75; arm.rotation.x = 0.42;
    this.box(arm, 0.054, 0.046, 0.07, 0, 0, 0, 0x7a7068, { mat: MAT.HUMAN });
    this.box(arm, 0.072, 0.066, 0.36, 0, -0.004, 0.2, SL, { mat: MAT.HUMAN });
    return h;
  },

  build(id) {
    if (this.model) { this.root.remove(this.model); }
    for (const s of this.shells) this.scene.remove(s.m); this.shells = [];
    const W = WEAPONS[id], pal = W.pal || {};
    const M = pal.M || 0x7a8490, A = pal.A || 0x404850, G = pal.G || 0x80f0ff, WD = pal.W || 0x6a4428;
    const dk = mulCol(M, 0.5), dk2 = 0x1a1c20;
    const g = new THREE.Group();
    const P = { hold: [0.165, -0.165, -0.36], ry: 0.07, muzzle: [0, 0.05, -0.2], eject: null, kick: 1, style: 'mag', magDir: [0, -1, 0.1], parts: {}, melee: false, flashCol: W.dtype === 'energy' ? G : 0xffd070 };
    const T = P.parts;
    const art = W.art;
    if (art === 'pistol') {
      this.box(g, 0.032, 0.028, 0.17, 0, 0.02, -0.05, A, { mat: MAT.ROBOT });
      T.slide = this.group(g, 0, 0.048, -0.05);
      this.box(T.slide, 0.036, 0.03, 0.19, 0, 0, 0, M);
      for (let i = 0; i < 4; i++) this.box(T.slide, 0.038, 0.024, 0.004, 0, 0, 0.055 + i * 0.009, dk);
      this.box(T.slide, 0.007, 0.01, 0.01, 0, 0.019, -0.088, M); this.box(T.slide, 0.022, 0.01, 0.01, 0, 0.019, 0.085, M);
      this.box(T.slide, 0.002, 0.005, 0.1, -0.019, 0.004, -0.02, G, { emis: true });
      this.cyl(g, 0.007, 0.007, 0.012, 0, 0.048, -0.147, dk2, { axis: 'z' });
      this.box(g, 0.006, 0.004, 0.045, 0, -0.008, -0.02, A); this.box(g, 0.006, 0.026, 0.004, 0, 0.004, -0.043, A);
      this.box(g, 0.03, 0.1, 0.046, 0, -0.04, 0.025, A, { rx: -0.28, mat: MAT.ROBOT });
      T.mag = this.group(g, 0, -0.045, 0.03); T.mag.rotation.x = -0.28;
      this.box(T.mag, 0.024, 0.1, 0.034, 0, -0.012, 0, dk); this.box(T.mag, 0.03, 0.012, 0.042, 0, -0.064, 0, M);
      this.rightHand(g, 0, -0.03, 0.03);
      P.muzzle = [0, 0.048, -0.155]; P.eject = [0.02, 0.06, -0.01]; P.kick = 1.1; P.hold = [0.13, -0.115, -0.32]; P.oneHand = true;
    } else if (art === 'revolver') {
      this.cyl(g, 0.011, 0.011, 0.17, 0, 0.052, -0.135, M, { axis: 'z' });
      this.box(g, 0.012, 0.012, 0.17, 0, 0.066, -0.135, mulCol(M, 0.8));
      this.box(g, 0.006, 0.012, 0.012, 0, 0.075, -0.212, M);
      this.box(g, 0.03, 0.05, 0.095, 0, 0.036, -0.02, M);
      T.cyl = this.group(g, 0, 0.038, -0.035);
      this.cyl(T.cyl, 0.025, 0.025, 0.05, 0, 0, 0, mulCol(M, 0.85), { axis: 'z' }, 12);
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; this.box(T.cyl, 0.007, 0.007, 0.052, Math.cos(a) * 0.021, Math.sin(a) * 0.021, 0, dk2); }
      T.hammer = this.group(g, 0, 0.062, 0.03); this.box(T.hammer, 0.009, 0.022, 0.012, 0, 0.006, 0, dk);
      this.box(g, 0.006, 0.004, 0.04, 0, 0.002, -0.025, M);
      this.box(g, 0.031, 0.1, 0.046, 0, -0.03, 0.045, WD, { rx: -0.38, mat: MAT.WALL });
      this.rightHand(g, 0, -0.022, 0.045, -0.38);
      P.muzzle = [0, 0.052, -0.225]; P.kick = 2; P.style = 'revolver'; P.hold = [0.13, -0.115, -0.34]; P.oneHand = true;
    } else if (art === 'smg') {
      this.box(g, 0.042, 0.05, 0.24, 0, 0.03, -0.04, M);
      this.box(g, 0.022, 0.012, 0.2, 0, 0.062, -0.05, A, { mat: MAT.ROBOT });
      for (let i = 0; i < 8; i++) this.box(g, 0.024, 0.006, 0.008, 0, 0.07, -0.13 + i * 0.022, dk);
      this.cyl(g, 0.017, 0.017, 0.11, 0, 0.034, -0.205, dk, { axis: 'z' });
      for (let i = 0; i < 3; i++) this.box(g, 0.036, 0.004, 0.012, 0, 0.034, -0.18 - i * 0.03, A);
      T.slide = this.group(g, -0.026, 0.045, 0.03); this.box(T.slide, 0.012, 0.012, 0.022, 0, 0, 0, A);
      this.box(g, 0.03, 0.09, 0.04, 0, -0.035, 0.055, A, { rx: -0.25, mat: MAT.ROBOT });
      T.mag = this.group(g, 0, -0.005, -0.065); T.mag.rotation.x = 0.12;
      this.box(T.mag, 0.026, 0.17, 0.04, 0, -0.07, 0, mulCol(M, 0.75)); this.box(T.mag, 0.028, 0.02, 0.042, 0, -0.15, 0, A);
      this.box(g, 0.026, 0.07, 0.03, 0, -0.025, -0.165, A, { mat: MAT.ROBOT });
      this.box(g, 0.012, 0.03, 0.13, 0.026, 0.02, 0.05, dk);
      this.box(g, 0.02, 0.026, 0.022, 0, 0.08, 0.035, dk2); this.box(g, 0.004, 0.006, 0.004, 0, 0.088, 0.023, G, { emis: true });
      this.rightHand(g, 0, -0.03, 0.06, -0.25);
      T.lhand = this.leftHand(g, 0, -0.045, -0.165);
      P.muzzle = [0, 0.034, -0.265]; P.eject = [0.024, 0.05, -0.01]; P.kick = 0.45; P.hold = [0.140, -0.125, -0.360];
    } else if (art === 'shotgun') {
      const auto = id === 'autoshotgun';
      this.cyl(g, 0.015, 0.015, 0.42, 0, 0.052, -0.2, M, { axis: 'z' });
      this.cyl(g, 0.012, 0.012, 0.32, 0, 0.022, -0.17, mulCol(M, 0.75), { axis: 'z' });
      this.box(g, 0.046, 0.065, 0.17, 0, 0.036, 0.0, mulCol(M, 0.9));
      this.box(g, 0.004, 0.03, 0.06, -0.024, 0.04, 0.0, dk2); // ejection port
      this.box(g, 0.006, 0.008, 0.006, 0, 0.07, -0.405, G, { emis: true });
      this.box(g, 0.036, 0.065, 0.22, 0, 0.0, 0.17, WD, { rx: 0.14, mat: MAT.WALL });
      this.box(g, 0.03, 0.07, 0.04, 0, -0.02, 0.065, WD, { rx: -0.3, mat: MAT.WALL });
      if (auto) {
        T.mag = this.group(g, 0, -0.03, -0.065);
        this.cyl(T.mag, 0.06, 0.06, 0.045, 0, -0.03, 0, mulCol(M, 0.7), { axis: 'x' }, 14);
        this.cyl(T.mag, 0.03, 0.03, 0.048, 0, -0.03, 0, A, { axis: 'x' }, 10);
        this.box(g, 0.03, 0.06, 0.04, 0, -0.01, -0.23, A, { mat: MAT.ROBOT });
        T.slide = this.group(g, -0.028, 0.05, 0.02); this.box(T.slide, 0.012, 0.014, 0.03, 0, 0, 0, A);
        T.lhand = this.leftHand(g, 0, -0.025, -0.23);
        P.kick = 1.5; P.eject = [0.026, 0.05, 0.0];
      } else {
        T.pump = this.group(g, 0, 0.022, -0.2);
        this.box(T.pump, 0.042, 0.042, 0.12, 0, 0, 0, WD, { mat: MAT.WALL });
        for (let i = 0; i < 5; i++) this.box(T.pump, 0.044, 0.044, 0.006, 0, 0, -0.045 + i * 0.022, mulCol(WD, 0.55), { mat: MAT.WALL });
        T.lhand = this.leftHand(T.pump, 0, -0.028, 0);
        P.kick = 2.1; P.style = 'pump'; P.eject = [0.026, 0.05, 0.0]; P.shellCol = 0xb02020;
      }
      this.rightHand(g, 0, -0.03, 0.07, -0.3);
      P.muzzle = [0, 0.052, -0.415]; P.hold = [0.140, -0.120, -0.330]; P.shellCol = 0xb02020;
    } else if (art === 'rifle') {
      this.box(g, 0.012, 0.014, 0.5, -0.02, 0.06, -0.25, M); this.box(g, 0.012, 0.014, 0.5, 0.02, 0.06, -0.25, M);
      this.box(g, 0.05, 0.008, 0.42, 0, 0.048, -0.22, dk2);
      T.coil = [];
      for (let k = 0; k < 5; k++) T.coil.push(this.ring(g, 0.03, 0.006, 0, 0.06, -0.09 - k * 0.085, G, { emis: true, mat: MAT.NEON }));
      this.box(g, 0.055, 0.075, 0.22, 0, 0.03, 0.03, A, { mat: MAT.ROBOT });
      this.box(g, 0.002, 0.04, 0.16, -0.029, 0.03, 0.03, G, { emis: true });
      this.cyl(g, 0.017, 0.017, 0.13, 0, 0.1, 0.02, M, { axis: 'z' }); this.cyl(g, 0.014, 0.014, 0.004, 0, 0.1, -0.047, G, { axis: 'z', emis: true });
      this.box(g, 0.012, 0.03, 0.012, 0, 0.078, 0.02, dk);
      T.mag = this.group(g, 0, -0.02, -0.03); this.box(T.mag, 0.036, 0.06, 0.07, 0, -0.03, 0, M); this.box(T.mag, 0.038, 0.008, 0.05, 0, -0.03, 0, G, { emis: true });
      this.box(g, 0.03, 0.085, 0.04, 0, -0.03, 0.1, A, { rx: -0.25, mat: MAT.ROBOT });
      this.box(g, 0.04, 0.07, 0.16, 0, 0.02, 0.22, mulCol(A, 0.8), { mat: MAT.ROBOT });
      this.box(g, 0.03, 0.03, 0.1, 0, 0.022, -0.2, A, { mat: MAT.ROBOT });
      this.rightHand(g, 0, -0.03, 0.1, -0.25);
      T.lhand = this.leftHand(g, 0, 0.0, -0.2);
      P.muzzle = [0, 0.06, -0.5]; P.kick = 2.4; P.hold = [0.135, -0.125, -0.340]; P.magDir = [0.3, -1, 0.2];
    } else if (art === 'energy') {
      this.box(g, 0.07, 0.08, 0.26, 0, 0.03, -0.06, M);
      this.box(g, 0.074, 0.02, 0.2, 0, 0.07, -0.06, mulCol(M, 0.7));
      for (let i = 0; i < 4; i++) this.box(g, 0.002, 0.012, 0.03, -0.036, 0.03, -0.14 + i * 0.045, G, { emis: true });
      T.mag = this.group(g, 0, 0.1, -0.03);
      this.cyl(T.mag, 0.022, 0.022, 0.12, 0, 0, 0, G, { axis: 'z', emis: true, mat: MAT.NEON });
      this.cyl(T.mag, 0.026, 0.026, 0.014, 0, 0, -0.064, A, { axis: 'z' }); this.cyl(T.mag, 0.026, 0.026, 0.014, 0, 0, 0.064, A, { axis: 'z' });
      this.cyl(g, 0.034, 0.028, 0.07, 0, 0.03, -0.225, A, { axis: 'z' });
      T.coil = [this.ring(g, 0.03, 0.006, 0, 0.03, -0.262, G, { emis: true, mat: MAT.NEON }), this.ring(g, 0.022, 0.005, 0, 0.03, -0.285, G, { emis: true, mat: MAT.NEON })];
      for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + 0.5; this.box(g, 0.008, 0.008, 0.08, Math.cos(a) * 0.04, 0.03 + Math.sin(a) * 0.04, -0.27, M); }
      this.box(g, 0.032, 0.09, 0.045, 0, -0.04, 0.04, A, { rx: -0.25, mat: MAT.ROBOT });
      this.box(g, 0.03, 0.05, 0.04, 0, -0.03, -0.15, A, { mat: MAT.ROBOT });
      this.rightHand(g, 0, -0.03, 0.045, -0.25);
      T.lhand = this.leftHand(g, 0, -0.055, -0.15);
      P.muzzle = [0, 0.03, -0.3]; P.kick = 0.4; P.hold = [0.145, -0.130, -0.360]; P.magDir = [0.15, 1, 0.3];
    } else if (art === 'arc') {
      this.box(g, 0.06, 0.07, 0.2, 0, 0.02, -0.02, M);
      this.box(g, 0.064, 0.012, 0.16, 0, 0.06, -0.03, A, { mat: MAT.ROBOT });
      for (const sx of [-1, 1]) {
        this.box(g, 0.01, 0.01, 0.16, sx * 0.03, 0.07, -0.16, M, { ry: sx * 0.18, rx: 0.15 });
        this.cyl(g, 0.012, 0.012, 0.012, sx * 0.045, 0.085, -0.235, G, { emis: true, mat: MAT.NEON }, 8);
      }
      T.coil = [];
      for (let k = 0; k < 4; k++) T.coil.push(this.ring(g, 0.022 - k * 0.003, 0.005, 0, 0.04, -0.13 - k * 0.025, G, { emis: true, mat: MAT.NEON }));
      T.mag = this.group(g, 0, -0.025, 0.07); this.box(T.mag, 0.05, 0.05, 0.06, 0, -0.02, 0, A); this.box(T.mag, 0.052, 0.01, 0.04, 0, -0.01, 0, G, { emis: true });
      this.box(g, 0.03, 0.085, 0.04, 0, -0.04, 0.03, A, { rx: -0.3, mat: MAT.ROBOT });
      this.rightHand(g, 0, -0.03, 0.035, -0.3);
      T.lhand = this.leftHand(g, 0, -0.03, -0.11);
      P.muzzle = [0, 0.06, -0.24]; P.kick = 0.15; P.hold = [0.140, -0.125, -0.350]; P.noFlash = true;
    } else if (art === 'launcher') {
      this.cyl(g, 0.036, 0.036, 0.36, 0, 0.065, -0.15, M, { axis: 'z' }, 12);
      this.cyl(g, 0.042, 0.042, 0.03, 0, 0.065, -0.325, dk, { axis: 'z' }, 12);
      this.cyl(g, 0.028, 0.028, 0.032, 0, 0.065, -0.33, dk2, { axis: 'z' }, 12);
      T.drum = this.group(g, 0, 0.0, -0.02);
      this.cyl(T.drum, 0.062, 0.062, 0.1, 0, 0, 0, mulCol(M, 0.8), { axis: 'z' }, 12);
      for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; this.cyl(T.drum, 0.016, 0.016, 0.102, Math.cos(a) * 0.036, Math.sin(a) * 0.036, 0, k === 0 ? G : A, { axis: 'z', emis: k === 0 }, 8); }
      this.box(g, 0.01, 0.04, 0.03, 0, 0.11, -0.05, A); this.box(g, 0.016, 0.006, 0.006, 0, 0.13, -0.05, G, { emis: true });
      this.box(g, 0.034, 0.09, 0.045, 0, -0.06, 0.07, A, { rx: -0.25, mat: MAT.ROBOT });
      this.box(g, 0.04, 0.06, 0.18, 0, -0.01, 0.17, mulCol(A, 0.8), { mat: MAT.ROBOT });
      this.box(g, 0.03, 0.07, 0.04, 0, 0.0, -0.2, A, { mat: MAT.ROBOT });
      this.rightHand(g, 0, -0.05, 0.075, -0.25);
      T.lhand = this.leftHand(g, 0, -0.035, -0.2);
      P.muzzle = [0, 0.065, -0.34]; P.kick = 2.2; P.style = 'drum'; P.hold = [0.145, -0.115, -0.360];
    } else if (art === 'bio') {
      const fl = 0x6a4a70;
      this.box(g, 0.06, 0.07, 0.2, 0, 0.02, -0.04, A, { rz: 0.06, mat: MAT.CREATURE });
      this.box(g, 0.05, 0.05, 0.1, 0.008, 0.03, -0.12, mulCol(A, 0.8), { rz: -0.1, ry: 0.08, mat: MAT.CREATURE });
      this.cyl(g, 0.012, 0.034, 0.09, 0, 0.03, -0.2, fl, { axis: 'z', mat: MAT.CREATURE });
      for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; this.box(g, 0.006, 0.006, 0.03, Math.cos(a) * 0.016, 0.03 + Math.sin(a) * 0.016, -0.25, 0xe0d8c0, { rx: Math.sin(a) * 0.4, ry: -Math.cos(a) * 0.4, mat: MAT.HUMAN }); }
      for (let k = 0; k < 3; k++) this.cyl(g, 0.006, 0.006, 0.16, -0.036, 0.0 + k * 0.02, -0.07, 0x9a6a50, { axis: 'z', mat: MAT.GORE }, 6);
      T.mag = this.group(g, 0, 0.075, -0.03);
      this.cyl(T.mag, 0.022, 0.022, 0.06, 0, 0.012, 0, G, { emis: true, mat: MAT.NEON }, 10);
      this.cyl(T.mag, 0.026, 0.026, 0.012, 0, -0.022, 0, M, {}, 10); this.cyl(T.mag, 0.026, 0.026, 0.012, 0, 0.046, 0, M, {}, 10);
      this.box(g, 0.032, 0.09, 0.045, 0, -0.04, 0.04, mulCol(A, 0.9), { rx: -0.28, mat: MAT.CREATURE });
      this.rightHand(g, 0, -0.03, 0.045, -0.28);
      T.lhand = this.leftHand(g, 0, -0.03, -0.12);
      P.muzzle = [0, 0.03, -0.26]; P.kick = 0.5; P.style = 'canister'; P.hold = [0.145, -0.125, -0.350];
    } else if (art === 'nail') {
      this.box(g, 0.05, 0.08, 0.18, 0, 0.03, -0.04, A, { mat: MAT.ROBOT });
      this.box(g, 0.052, 0.014, 0.14, 0, 0.0, -0.04, dk2);
      this.cyl(g, 0.012, 0.016, 0.09, 0, 0.03, -0.17, M, { axis: 'z' });
      this.cyl(g, 0.026, 0.026, 0.12, 0, -0.03, -0.07, M, { axis: 'z' }, 10);
      this.cyl(g, 0.012, 0.012, 0.01, -0.02, -0.01, -0.02, G, { axis: 'x', emis: true }, 8);
      T.mag = this.group(g, 0, 0.085, -0.02);
      this.box(T.mag, 0.014, 0.04, 0.16, 0, 0, 0, M);
      for (let i = 0; i < 9; i++) this.box(T.mag, 0.016, 0.03, 0.004, 0, 0.008, -0.07 + i * 0.017, 0xe0e4e8);
      this.box(g, 0.032, 0.09, 0.044, 0, -0.04, 0.05, mulCol(A, 0.8), { rx: -0.25, mat: MAT.ROBOT });
      this.rightHand(g, 0, -0.03, 0.055, -0.25);
      T.lhand = this.leftHand(g, 0, -0.065, -0.08);
      P.muzzle = [0, 0.03, -0.22]; P.kick = 0.45; P.hold = [0.140, -0.120, -0.340]; P.magDir = [0.2, 1, 0.6]; P.flashCol = 0xd0e0ff;
    } else if (art === 'club' || art === 'blade' || art === 'baton') {
      P.melee = true; P.style = art;
      const h = this.group(g, 0, 0, 0); T.weapon = h;
      if (art === 'club') {
        this.cyl(h, 0.013, 0.013, 0.62, 0, 0.27, 0, M, { mat: MAT.METAL }, 8);
        for (let i = 0; i < 12; i++) this.ring(h, 0.0135, 0.003, 0, 0.06 + i * 0.045, 0, mulCol(M, 0.6), { rx: Math.PI / 2 });
        for (let i = 0; i < 5; i++) this.box(h, 0.03, 0.012, 0.03, 0, -0.02 + i * 0.014, 0, A, { ry: i * 0.5, mat: MAT.ROBOT });
        this.box(h, 0.03, 0.05, 0.03, 0.006, 0.55, 0, 0x7a3020, { rz: 0.3, mat: MAT.GORE });
      } else if (art === 'blade') {
        this.cyl(h, 0.014, 0.014, 0.15, 0, -0.01, 0, dk2, { mat: MAT.ROBOT }, 8);
        for (let i = 0; i < 6; i++) this.ring(h, 0.0145, 0.003, 0, -0.07 + i * 0.024, 0, A, { rx: Math.PI / 2, emis: i % 2 === 0 });
        this.box(h, 0.07, 0.012, 0.045, 0, 0.07, 0, dk);
        this.box(h, 0.006, 0.58, 0.032, 0, 0.37, 0, M);
        this.box(h, 0.003, 0.58, 0.006, 0, 0.37, -0.018, G, { emis: true });
        this.box(h, 0.006, 0.05, 0.02, 0, 0.67, 0.006, M, { rx: 0.4 });
      } else {
        this.cyl(h, 0.015, 0.015, 0.36, 0, 0.12, 0, dk, { mat: MAT.ROBOT }, 8);
        this.box(h, 0.055, 0.085, 0.055, 0, 0.33, 0, M);
        this.box(h, 0.058, 0.01, 0.058, 0, 0.31, 0, G, { emis: true });
        T.coil = [];
        for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) T.coil.push(this.box(h, 0.008, 0.04, 0.008, sx * 0.02, 0.39, sz * 0.02, G, { emis: true, mat: MAT.NEON }));
      }
      this.rightHand(g, 0, 0.0, 0, 0.0);
      P.hold = [0.19, -0.2, -0.44];
      if (art === 'blade') h.rotation.y = 1.1;
    }
    // muzzle flash (crossed glowing quads)
    if (!P.melee) {
      const f = this.group(g, P.muzzle[0], P.muzzle[1], P.muzzle[2] - 0.03);
      const fm = this.mat(P.flashCol, MAT.FX, true), fw = this.mat(0xffffff, MAT.FX, true);
      const big = P.kick > 1.5 ? 1.5 : 1;
      const q1 = new THREE.Mesh(new THREE.PlaneGeometry(0.11 * big, 0.11 * big), fm); f.add(q1);
      const q2 = new THREE.Mesh(new THREE.PlaneGeometry(0.03 * big, 0.16 * big), fm); q2.rotation.y = Math.PI / 2; q2.position.z = -0.05; f.add(q2);
      const q3 = new THREE.Mesh(new THREE.PlaneGeometry(0.16 * big, 0.03 * big), fm); q3.rotation.x = Math.PI / 2; q3.position.z = -0.05; f.add(q3);
      const q4 = new THREE.Mesh(new THREE.PlaneGeometry(0.04 * big, 0.04 * big), fw); q4.position.z = 0.005; f.add(q4);
      f.visible = false; T.flash = f;
    }
    // remember rest transforms of animated parts
    for (const k of ['slide', 'mag', 'pump', 'lhand', 'cyl', 'hammer', 'drum']) if (T[k]) T[k].userData.rest = T[k].position.clone();
    g.scale.setScalar(P.melee ? 0.8 : 0.66);
    this.model = g; this.root.add(g); this.P = P; this.curId = id;
    this.build2d(id);
    this.cylA = 0; this.drumA = 0; this.offHand = null; this.pumped = true;
  },

  // ---------- 2D sprite guns (Retro Diffusion art, Settings > Weapon models) ----------
  // A flat card in front of the view camera, posed from the same bob / sway / recoil / reload / swing
  // numbers as the 3D model, swapping to a firing frame while the muzzle flashes.
  use2d() { return Game.settings.gunArt !== false && !!this.g2d; },
  build2d(id) {
    if (this.g2d) { this.root.remove(this.g2d); this.g2d.geometry.dispose(); this.g2d.material.dispose(); this.g2d = null; }
    const im = typeof Art !== 'undefined' && Art.gun(id); if (!im) return;
    // gun_<id>: square cells [idle, fire 1..n]; gunr_<id> (optional): square cells [reload 1..m], same size and origin
    const cut = img => { const ch = img.naturalHeight, n = Math.max(1, Math.round(img.naturalWidth / ch)), w = img.naturalWidth / n;
      return Array.from({ length: n }, (_, i) => { const c = document.createElement('canvas'); c.width = w; c.height = ch; c.getContext('2d').drawImage(img, i * w, 0, w, ch, 0, 0, w, ch); return Sprites.tex(c); }); };
    const cv = cut(im), rim = Art.gunReload && Art.gunReload(id), rl = rim ? cut(rim) : [];
    const cw = im.naturalWidth / cv.length, ch = im.naturalHeight;
    // the packer smears the arm 64px past the art's cut edge (GUN_EXT in tools/art_pack.py): put the origin on
    // that cut corner, so pose2d can park it past the screen's bottom-right corner and the wrist never shows
    // The plane runs three more card sizes past that corner, with UVs past 1 that the shader clamps: the arm's last
    // column / row smears on to the screen edge however far a swing or recoil turns or pushes the card.
    const EXT = 64, H = 1, Wd = H * cw / ch, L = -Wd * (cw - EXT) / cw, T = H * (ch - EXT) / ch, geo = new THREE.PlaneGeometry(Wd * 4, H * 4);
    geo.translate(L + Wd * 2, T - H * 2, 0);
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - L) / Wd, (pos.getY(i) - (T - H)) / H);
    this.g2d = new THREE.Mesh(geo, this.mat2d(cv[0])); this.g2d.renderOrder = 10; this.g2d.userData.tex = cv; this.g2d.userData.reload = rl; this.g2d.userData.aspect = Wd;
    this.root.add(this.g2d);
    this.rlBuild(id, cw, ch);
  },
  // the sprite-gun shader: sector-light tint, muzzle-flash lift, and uGlow for a reload's charge-up
  mat2d(tex) {
    return new THREE.ShaderMaterial({ transparent: false, depthTest: false, depthWrite: false,
      uniforms: { map: { value: tex }, uAmb: this.uAmb, uFlash: this.uFlash, uMat: { value: MAT.ROBOT }, uGlow: { value: new THREE.Vector3() } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `precision highp float; uniform sampler2D map; uniform vec3 uAmb, uGlow; uniform float uFlash, uMat; varying vec2 vUv;
void main(){ vec4 t=texture2D(map,clamp(vUv,0.,1.)); if(t.a<0.5) discard;
  float am=max(uAmb.r,max(uAmb.g,uAmb.b)); vec3 tint=mix(vec3(1.),uAmb/max(am,0.001),0.35);
  vec3 c=t.rgb*tint*clamp(am,0.9,1.15)+t.rgb*uFlash*0.25+uGlow*1.6*pow(max(t.r,max(t.g,t.b)),2.); gl_FragColor=vec4(c,(uMat+.5)/32.); }` });
  },

  // ---------- procedural 2D reloads ----------
  // gunrp_<id> (tools/reload_pack.py) cuts the idle card into parts: 0 body (mag / off-hand removed), 1 mag, 2 off-hand,
  // 3 prop the hand brings in, 4 loose bits. Each part is a card child of g2d in the idle card's own pixel frame, moved
  // here in card pixels: the gun rolls around the wrist, the mag drops out and falls away, the off-hand brings the new
  // one up and seats it, then racks / charges, on the beats of Audio2.reload's staged sounds.
  rlBuild(id, cw, ch) {
    this.rl = null;
    const D = typeof RL2D_DATA !== 'undefined' && RL2D_DATA[id], im = D && Art.gunParts && Art.gunParts(id);
    if (!D || !im) return;
    const CW = D.cw, CH = D.ch, n = Math.round(im.naturalWidth / CW);
    if (Math.abs(CW - cw) > 0.5 || Math.abs(CW - ch) > 0.5) return;   // parts must share the idle card's frame
    const tex = Array.from({ length: n }, (_, i) => { const c = document.createElement('canvas'); c.width = CW; c.height = CH; c.getContext('2d').drawImage(im, i * CW, 0, CW, CH, 0, 0, CW, CH); return Sprites.tex(c); });
    const O = CW - D.ext, L = (x, y) => [(x - O) / CW, (O - y) / CW];
    const geo = new THREE.PlaneGeometry(1, CH / CW); geo.translate(0.5 - O / CW, O / CW - CH / CW / 2, 0);
    const front = D.kind === 'revolver';
    const part = (ti, order, pivot) => {
      const g = new THREE.Group(), m = new THREE.Mesh(geo, this.mat2d(tex[ti])); m.renderOrder = order;
      const p = L(pivot[0], pivot[1]); m.position.set(-p[0], -p[1], 0); g.add(m); g.visible = false; this.g2d.add(g);
      g.userData = { p, m }; return g;
    };
    const hp = D.hand.grip, mp = D.mag ? D.mag.seat : hp, op = D.obj ? D.obj.att : hp;
    const P = {
      body: part(0, 10, [O, O]),
      mag: D.mag ? part(1, front ? 11 : 9, D.mag.c) : null,       // the one that comes out
      mag2: D.mag ? part(1, front ? 11 : 9, D.mag.c) : null,      // the fresh one
      hand: part(2, D.hand.mag ? 11 : 12, hp),
      obj: D.obj ? part(3, 9, op) : null,
      fx: D.fx ? part(4, 13, D.fx.c) : null,
    };
    this.rl = { D, P, L, tex };
  },
  // stage times: the shared table from the packer, except the bio guns whose one-shot squelch (bio_reload, ~1.1 s)
  // hits at ~0.62 s and ~0.8 s whatever the reload length
  rlTimes(W, dur) {
    const T = Object.assign({}, this.rl.D.t);
    if (W.rsnd) { T.out = 0.05; T.inn = clamp(0.62 / dur, 0.3, 0.75); T.rack = clamp(0.8 / dur, T.inn + 0.08, 0.92); }
    return T;
  },
  // pose of every part at reload progress u (0..1): body {x,y screen px, r roll, sq squash, glow}, parts {x,y card px, r, v}
  rlPose(u, W, n) {
    const { D } = this.rl, T = this.rlTimes(W, Weap.reloadT || 1), K = D.kind;
    const ax = D.axis, dir = D.mag ? D.mag.dir : (D.magdir || [0, 1]);
    const out = { body: { x: 0, y: 0, r: 0, sq: 0, glow: 0 }, mag: null, mag2: null, hand: null, obj: null, fx: null };
    const B = out.body;
    const env = (a, b, c, d) => sm(seg(u, a, b)) * (1 - sm(seg(u, c, d)));
    let rot = 0;
    const S2L = (sx, sy) => { const c = Math.cos(rot), s = Math.sin(rot); return [sx * c - sy * s, sx * s + sy * c]; };
    const at = (x, y, r = 0, v = true) => ({ x, y, r, v });
    const lerp2 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
    const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
    const G = D.hand.grip, cutHand = D.hand.cut;
    // the hand's grip point at p (card px) -> the hand part's offset
    const handAt = (p, r = 0) => at(p[0] - G[0], p[1] - G[1], r);
    const offscreen = p => add(p, S2L(-40, 230));
    // a part that falls away under gravity from offset o0 starting at u0 (screen-space drop, spinning)
    const fall = (o0, u0, spin = 3, side = -12) => { const t = Math.max(0, u - u0), d = S2L(side * t * 4, 2600 * t * t); return at(o0[0] + d[0], o0[1] + d[1], spin * t, t < 0.4); };
    // hand travelling: rest/offscreen -> target over [a,b]
    const travel = (from, to, a, b) => lerp2(from, to, sm(seg(u, a, b)));

    if (K === 'mag' || K === 'cells') {
      const o = T.out, i = T.inn, k = T.rack;
      rot = D.roll * env(0, o + 0.04, k + 0.08, 1);
      B.x = -12 * env(0, o + 0.04, k + 0.08, 1); B.y = -30 * env(0, o + 0.04, k + 0.08, 1);
      rot += -0.07 * bump(u, i, i + 0.07);                                    // seat: the gun bucks
      if (K === 'cells') { B.glow = bump(u, k, Math.min(1, k + 0.22)); B.x += Math.sin(u * 260) * 1.2 * B.glow; }
      else { rot += 0.08 * bump(u, k, k + 0.08); B.x += ax[0] * 7 * bump(u, k, k + 0.08); B.y += ax[1] * 7 * bump(u, k, k + 0.08); }   // rack kick
      if (D.hand.mag) {
        // the art's off-hand holds the mag: it yanks it out, takes it away, brings a fresh one and slaps it home
        const pull = add([0, 0], dir, 30 * sm(seg(u, o, o + 0.1)));
        let h;
        if (u < o) h = [0, 0];
        else if (u < i - 0.22) { const t = seg(u, o + 0.08, i - 0.22); h = add(pull, S2L(-40 * t * t, 260 * t * t)); }
        else if (u < i - 0.06) h = lerp2(add(add([0, 0], dir, 30), S2L(-40, 260)), add([0, 0], dir, 30), sm(seg(u, i - 0.22, i - 0.06)));
        else h = lerp2(add([0, 0], dir, 30), [0, 0], sm(seg(u, i - 0.06, i)));
        h = add(h, dir, -3 * bump(u, k - 0.02, k + 0.06));   // palm slap on the rack
        out.hand = at(h[0], h[1], 0.25 * seg(u, o + 0.1, i - 0.22) * (u < i - 0.22 ? 1 : 0));
      } else {
        const S = D.mag.seat, below = add(S, dir, 34);
        // old mag: slides out of the well, then drops
        const slide = add([0, 0], dir, 16 * sm(seg(u, o, o + 0.05)));
        out.mag = u < o + 0.05 ? at(slide[0], slide[1]) : fall(slide, o + 0.05, 4);
        if (u < o) out.mag = at(0, 0);
        // hand: up from below with the fresh mag, under the well, push it home
        const a0 = o + 0.07, a1 = i - 0.1;
        let g;
        if (u < a1) g = travel(offscreen(below), below, a0, a1);
        else if (u < i) g = lerp2(below, S, sm(seg(u, a1, i)));
        else g = S;
        const R = D.rack;
        let hv = u > a0, gEnd = g;
        if (u >= i) {
          if (R && K === 'mag') {                                       // over the top to rack the slide
            const pull = add(R, ax, 13 * bump(u, k - 0.02, k + 0.07));
            gEnd = u < k - 0.02 ? travel(S, R, i + 0.04, k - 0.03) : u < k + 0.07 ? pull : travel(R, offscreen(R), k + 0.07, k + 0.2);
            hv = u < k + 0.2;
          } else if (cutHand) {
            gEnd = travel(S, G, i + 0.04, i + 0.22);                     // back to its grip on the gun
          } else { gEnd = travel(S, offscreen(S), i + 0.04, i + 0.2); hv = u < i + 0.2; }
        }
        if (cutHand && u < a0) {                                         // the art's off-hand lets go and drops away first
          gEnd = travel(G, offscreen(G), o, a0); hv = true;
        }
        if (cutHand && u >= a0 && u < a1) { gEnd = travel(offscreen(below), below, a0, a1); }
        out.hand = handAt(gEnd, -0.1 * env(a0, a1, i + 0.05, i + 0.2)); out.hand.v = hv || cutHand;
        if (cutHand && (u < o || u > i + 0.22)) out.hand = at(0, 0);
        // fresh mag rides in the hand until it seats
        const mo = [g[0] - S[0], g[1] - S[1]];
        out.mag2 = u >= i ? at(0, 0) : at(mo[0], mo[1], 0, u > a0);
      }
    } else if (K === 'revolver') {
      const s = T.s, cl = T.close;
      const sw = sm(seg(u, T.open, T.open + 0.08)) * (1 - sm(seg(u, cl - 0.06, cl)));
      rot = 0.12 * env(0, 0.06, 0.9, 1) - 0.42 * env(0.1, 0.18, 0.28, 0.36) + D.roll * env(0.3, 0.4, 0.84, 0.98);
      B.x = -12 * env(0, 0.08, 0.88, 1); B.y = -30 * env(0, 0.08, 0.88, 1) - 8 * bump(u, 0.17, 0.25);   // flick to dump the brass
      rot += -0.08 * bump(u, cl, cl + 0.06) + 0.05 * bump(u, 0.17, 0.22);
      const co = add([0, 0], dir, 15 * sw);
      out.mag = at(co[0], co[1], -0.6 * sw);
      out.fx = u < T.eject ? null : fall([co[0], co[1] - 2], T.eject, 6, -20);
      // speedloader to the cylinder face, three nudges as the rounds drop in, then the hand goes
      const C = add(D.mag.c, co), Lp = add(C, S2L(-6, 10));
      const ob = D.obj.top;
      let lp = travel(offscreen(Lp), Lp, 0.24, s[0] - 0.04);
      for (const t of s) lp = add(lp, S2L(4, -3), -bump(u, t - 0.03, t + 0.04));
      if (u > s[2] + 0.04) lp = travel(Lp, offscreen(Lp), s[2] + 0.04, s[2] + 0.18);
      const hasL = u < s[2] + 0.04;
      out.obj = at(lp[0] - ob[0], lp[1] - ob[1], 0, u > 0.24 && hasL);
      const ga = add(lp, [ob[0] - D.obj.att[0], ob[1] - D.obj.att[1]], -1);
      out.hand = handAt(ga, -0.2); out.hand.v = u > 0.24 && u < s[2] + 0.18;
    } else if (K === 'shells') {
      const pt = D.port, below = add(pt, S2L(-6, 26)), A = D.obj.att;
      rot = D.roll * env(0, 0.1, 0.9, 1); B.x = -12 * env(0, 0.1, 0.9, 1); B.y = -30 * env(0, 0.1, 0.9, 1);
      const per = 0.6 / n, t0 = 0.18 - per;
      let g = G, holding = false, push = 0;
      if (u < t0 + per * 0.5) g = travel(G, below, 0.05, t0 + per * 0.5);
      else if (u < 0.78) {
        const j = Math.min(n - 1, Math.floor((u - t0) / per)), ts = 0.18 + j * per, a = ts - per * 0.5;
        if (u < a) g = below;
        else if (u < ts) { const k = sm(seg(u, a, ts)); g = lerp2(below, pt, k); holding = true; push = k; }
        else { g = lerp2(pt, below, sm(seg(u, ts, ts + per * 0.5))); }
      } else g = travel(below, G, 0.78, 0.84);
      // pump: the support hand runs the fore-end back and forward
      const pm = bump(u, 0.84, 0.97);
      if (u >= 0.84) { g = add(G, ax, 15 * pm); rot += 0.06 * pm; }
      out.hand = handAt(g, 0.15 * env(0.05, 0.15, 0.75, 0.84));
      out.obj = at(g[0] - A[0], g[1] - A[1] - 2, 0, holding || (u > 0.12 && u < 0.78 && g !== G));
      if (!holding) { const j = Math.floor((u - t0) / per), ts = 0.18 + j * per; if (u >= ts && u < ts + per * 0.5) out.obj.v = false; }
      void push;
    } else if (K === 'heavy') {
      const o = T.out, i = T.inn, k = T.rack, pt = D.port, below = add(pt, S2L(-4, 40)), A = D.obj.att;
      rot = D.roll * env(0, o + 0.04, k + 0.06, 1) - 0.08 * bump(u, o, o + 0.08) + 0.12 * bump(u, k, k + 0.09);
      B.x = -12 * env(0, o + 0.04, k + 0.06, 1) + ax[0] * 8 * bump(u, k, k + 0.09); B.y = -30 * env(0, o + 0.04, k + 0.06, 1) + ax[1] * 8 * bump(u, k, k + 0.09);
      let g;
      if (u < o + 0.14) g = travel(G, offscreen(G), o, o + 0.14);
      else if (u < i - 0.06) g = travel(offscreen(below), below, o + 0.16, i - 0.06);
      else if (u < i) g = lerp2(below, pt, sm(seg(u, i - 0.06, i)));
      else g = travel(pt, G, i + 0.05, i + 0.25);
      out.hand = handAt(g, 0); out.hand.v = true;
      if (u < o || u > i + 0.25) out.hand = at(0, 0);
      out.obj = at(g[0] - A[0], g[1] - A[1] - 2, 0, u > o + 0.16 && u < i + 0.01);
    } else if (K === 'organic') {
      const o = T.out, i = T.inn, k = T.rack, pt = D.port, below = add(pt, S2L(-4, 34)), A = D.obj.att;
      rot = D.roll * env(0, o + 0.06, k + 0.06, 1);
      B.x = -12 * env(0, o + 0.06, k + 0.06, 1); B.y = -30 * env(0, o + 0.06, k + 0.06, 1);
      B.sq = 0.05 * bump(u, i - 0.02, i + 0.14) - 0.04 * bump(u, k, k + 0.1);   // gulp, then a swell as it takes
      B.glow = 0.4 * bump(u, k - 0.02, Math.min(1, k + 0.16));
      let g;
      if (cutHand && u < o + 0.12) g = travel(G, offscreen(G), o, o + 0.12);
      else if (u < i - 0.07) g = travel(offscreen(below), below, o + 0.13, i - 0.07);
      else if (u < i) g = lerp2(below, pt, sm(seg(u, i - 0.07, i)));
      else g = travel(pt, cutHand ? G : offscreen(pt), i + 0.04, i + 0.22);
      out.hand = handAt(g, 0); out.hand.v = cutHand || (u > o + 0.13 && u < i + 0.22);
      if (cutHand && (u < o || u > i + 0.22)) out.hand = at(0, 0);
      // the pod is squeezed flat into the port (it goes in behind the body), then goo drips off
      out.obj = at(g[0] - A[0], g[1] - A[1] - 2, 0, u > o + 0.13 && u < i + 0.015);
      const fo = add(pt, D.fx.c, -1);
      out.fx = u < i ? null : fall([fo[0] + 4, fo[1] + 8], i, 0, -4);
    }
    B.r = rot;
    return out;
  },
  // apply rlPose to the part cards; returns false when there is no procedural reload to show
  rlApply(m) {
    const R = this.rl;
    if (!R || !(Weap.reload > 0) || !m.visible) {
      if (R) { for (const k in R.P) if (R.P[k]) R.P[k].visible = false; R.P.body.userData.m.material.uniforms.uGlow.value.set(0, 0, 0); }
      m.material.visible = true; this.rlN = 0; return false;
    }
    const w = Weap.cur(), W = WEAPONS[w.id];
    if (!this.rlN) this.rlN = clamp(W.mag - (w.mag || 0), 1, 6);   // shells to load (Audio2.reload counts the same)
    const u = 1 - clamp(Weap.reload / (Weap.reloadT || 1), 0, 1);
    const S = this.rlPose(u, W, this.rlN), CW = R.D.cw;
    m.material.visible = false;
    for (const k in R.P) {
      const g = R.P[k]; if (!g) continue;
      let s = k === 'body' ? { x: 0, y: 0, r: 0, v: true } : S[k];
      // the borrowed hand's forearm leans in from the lower left whatever the gun's roll
      if (k === 'hand' && s && !R.D.hand.cut) s = Object.assign({}, s, { r: s.r + S.body.r + 0.35 });
      // the Spore Mortar's art has no off-hand and the borrowed glove looked pasted on: the pod rises in by itself
      if (k === 'hand' && w.id === 'sporemortar') s = null;
      g.visible = !!(s && s.v);
      if (!g.visible) continue;
      g.position.set(g.userData.p[0] + s.x / CW, g.userData.p[1] - s.y / CW, 0.001 * g.userData.m.renderOrder);
      g.rotation.z = -s.r;
    }
    const gl = R.D.glow || [0.5, 0.9, 1], b = S.body.glow || 0;
    R.P.body.userData.m.material.uniforms.uGlow.value.set(gl[0] * b * 0.45, gl[1] * b * 0.45, gl[2] * b * 0.45);
    return S.body;
  },
  pose2d(x, y, z, rx, ry, rz) {
    const m = this.g2d, P = this.P, on = this.use2d();
    if (m) m.visible = on;
    this.model.visible = !on;
    if (!on) { if (this.sl2) this.sl2.visible = false; return; }
    const [hx, hy, hz] = P.hold, brz = (P.rz ?? -0.16) + (P.melee ? 0.42 : 0), brx = (P.rx ?? 0.04) + (P.melee ? -0.3 : 0);
    const D = 0.5, halfH = D * Math.tan(this.cam.fov * Math.PI / 360), halfW = halfH * this.cam.aspect;
    // procedural 2D reload (rlApply): start from the pose without the 3D model's reload motion and let the parts move
    const rb = this.rlApply(m);
    if (rb && this.pre) [x, y, z, rx, ry, rz] = this.pre;
    // with drawn reload frames the art carries the motion, so the procedural reload tilt is damped to a light sway
    const rl = m.userData.reload, rk = rl.length && Weap.reload > 0 && !rb ? 0.25 : 1;
    x = hx + (x - hx) * rk; y = hy + (y - hy) * rk; rz = brz + (rz - brz) * rk; rx = brx + (rx - brx) * rk;
    const dx = (x - hx) * 1.6 + (ry - P.ry) * -0.12, dy = (y - hy) * 1.6 - Math.max(0, rx - brx) * 0.12 - (z - hz) * 0.9;
    // the art's cut corner sits just past the screen corner; the smeared arm covers bob, recoil and swing
    m.position.set(halfW + halfH * 0.03 + dx, -halfH - halfH * 0.03 + Math.min(0, dy) + Math.max(0, dy) * 0.5, -D);
    m.rotation.set(0, 0, (rz - brz) * 0.55);
    // melee: the swing is a turn about the wrist corner, which never leaves the screen corner (it may only drop further
    // off-screen), so the arm never shows its cut end; the lost travel goes into the turn
    if (P.melee) {
      m.position.x = halfW + halfH * 0.03 + Math.max(0, dx) * 0.6;
      m.position.y = -halfH - halfH * 0.03 + Math.min(0, dy) * 0.6;
      m.rotation.z = clamp((rz - brz) * 0.85 - Math.min(0, dx) * 1.2, -0.6, 0.75);
    }
    this.slash2d(m, P);
    if (rb) {   // roll around the wrist, nudge in card pixels (screen-aligned), squash for the organic gulp
      this._rb = rb; m.rotation.z += rb.r;
    } else this._rb = null;
    // sized from the screen height, as at 16:9 (1.87 x halfH), easing only gently with aspect: ultrawide no longer
    // balloons the gun over the crosshair, and 4:3 no longer shrinks it; tall windows cap it by width so the hand stays right of centre
    const k = clamp(Math.pow(this.cam.aspect / 1.78, 0.35), 0.75, 1.15), base = Math.min(halfH * 1.87 * k, halfW * 2.2);
    const s = 1 + (z - hz) * 1.2; m.scale.setScalar(base * (P.melee ? 1.1 : 1) * clamp(s, 0.85, 1.2));
    if (this._rb) {
      const rb = this._rb, k = m.scale.x / this.rl.D.cw;
      m.position.x += rb.x * k; m.position.y -= rb.y * k;
      m.scale.x *= 1 + rb.sq; m.scale.y *= 1 - rb.sq;
    }
    m.material.uniforms.map.value = this.frame2d(m.userData, P);
  },
  // 2D melee trail: a crescent swept by the weapon's head around the wrist corner over the last ~0.1 s, hot at the
  // leading edge, dithering out behind; drawn under the card. Colour and band per weapon.
  SLASH: { katana: [0x7fdcef, 0.7, 0.86], pipe: [0xb8a080, 0.68, 0.82], baton: [0x80c8ff, 0.64, 0.78], chitinclaw: [0xa8e050, 0.68, 0.86] },
  slash2d(m, P) {
    if (!this.sl2) {
      const geo = new THREE.PlaneGeometry(2, 2);
      this.sl2 = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: false, depthTest: false, depthWrite: false,
        uniforms: { uA: { value: new THREE.Vector2() }, uR: { value: new THREE.Vector2(0.5, 0.86) }, uCol: { value: new THREE.Color() }, uZap: { value: 0 }, uT: { value: 0 } },
        vertexShader: `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `precision highp float; uniform vec2 uA, uR; uniform vec3 uCol; uniform float uZap, uT; varying vec2 vP;
void main(){ float r=length(vP), a=atan(vP.y,vP.x); float lo=min(uA.x,uA.y), hi=max(uA.x,uA.y);
  a+= a<lo-3.1416?6.2832:0.; if(a<lo||a>hi) discard;
  float k=(uA.y>uA.x)?(a-lo)/(hi-lo):(hi-a)/(hi-lo);                       // 0 trailing end .. 1 at the weapon
  float wob=uZap*0.06*sin(a*60.+uT*80.);
  float r0=mix(uR.y-0.03,uR.x,k*k), r1=uR.y+wob; if(r<r0||r>r1) discard;
  vec2 px=floor(gl_FragCoord.xy/2.); float h=fract(sin(dot(px,vec2(12.9898,78.233)))*43758.5453);
  if(h>k*k*1.1) discard;                                                     // dithers out toward the tail
  float e=(r-r0)/max(r1-r0,1e-3); vec3 c=mix(uCol*0.4,uCol*0.8,step(.45,e)); c=mix(c,vec3(0.95),step(.86,e)*step(.7,k));
  gl_FragColor=vec4(c,(10.+.5)/32.); }` }));
      this.sl2.renderOrder = 9; this.root.add(this.sl2); this.slHist = [];
    }
    const S = this.sl2, id = (Weap.cur() || {}).id, cfg = this.SLASH[id];
    if (!P.melee || !cfg || !m.visible) { S.visible = false; this.slHist.length = 0; return; }
    const a = 2.29 + m.rotation.z, now = this.t, H = this.slHist;
    H.push([now, a]); while (H.length && now - H[0][0] > 0.07) H.shift();
    const tt = 1 - Weap.swing, span = Math.abs(a - H[0][1]);
    S.visible = Weap.swing > 0 && tt > 0.1 && tt < 0.62 && span > 0.06;
    if (!S.visible) return;
    S.position.copy(m.position); S.position.z += 0.001; S.scale.setScalar(m.scale.x);
    const u = S.material.uniforms; u.uA.value.set(H[0][1], a); u.uR.value.set(cfg[1], cfg[2]); u.uCol.value.setHex(cfg[0]);
    u.uZap.value = id === 'baton' ? 1 : 0; u.uT.value = this.t;
  },
  // which card to show: reload frames follow reload progress; fire frames play once per shot, fitted inside the
  // weapon's shot interval so rapid fire never skips back to idle mid-cycle; a 2-cell strip keeps the old flash swap
  frame2d(d, P) {
    const tex = d.tex, rl = d.reload;
    if (rl.length && Weap.reload > 0 && !this.rl) { const u = 1 - clamp(Weap.reload / (Weap.reloadT || 1), 0, 1); return rl[Math.min(rl.length - 1, Math.floor(u * rl.length))]; }
    if (P.melee || tex.length < 2) return tex[0];
    const n = tex.length - 1;
    if (n === 1) return tex[Weap.flash > 0 ? 1 : 0];
    const W = WEAPONS[(Weap.cur() || {}).id] || {}, step = Math.min(0.05, 0.9 / Math.max(1, W.rate || 1) / n), i = Math.floor((Weap.fireT ?? 9) / step);
    return i < n ? tex[1 + i] : tex[0];
  },

  shell(col) {
    const P = this.P; if (!P.eject || this.use2d()) return;
    const m = new THREE.Mesh(this.shellGeo, this.mat(col || 0xc8a040, MAT.METAL));
    const v = new THREE.Vector3(...P.eject); this.model.localToWorld(v);
    m.position.copy(v); this.scene.add(m);
    this.shells.push({ m, vx: rand(0.5, 0.9), vy: rand(0.6, 1.0), vz: rand(-0.1, 0.25), life: 0.7, sp: rand(10, 20) });
    if (this.shells.length > 14) { const s = this.shells.shift(); this.scene.remove(s.m); }
    // brass hitting the floor a beat later (throttled so SMG bursts don't machine-gun the tinkle)
    const now = performance.now();
    if (now - (this.shellSndT || 0) > 110) { this.shellSndT = now; setTimeout(() => Audio2.play('shell', null, 0.3 + Math.random() * 0.15), 260 + Math.random() * 160); }
  },
  onFire() { this.jit = rand(-1, 1); const P = this.P; if (P && P.eject && P.style !== 'pump') this.shell(P.shellCol); },

  // keyframe helper: frames [[t, dx,dy,dz, rx,ry,rz], ...]
  kf(frames, t) {
    let a = frames[0], b = frames[frames.length - 1];
    for (let i = 0; i < frames.length - 1; i++) if (t >= frames[i][0] && t <= frames[i + 1][0]) { a = frames[i]; b = frames[i + 1]; break; }
    const k = sm(b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 1);
    return a.map((v, i) => i === 0 ? t : lerp(v, b[i], k));
  },

  update(dt) {
    const st = Game.state, p = Game.player;
    const w = p && !Game.preview ? Weap.cur() : null;
    this.visible = !!(w && (st === 'play' || st === 'intro_card' || st === 'dialogue' && false) && !p.dead);
    if (!this.visible) return;
    if (w.id !== this.curId) this.build(w.id);
    const P = this.P, T = P.parts, W = WEAPONS[w.id];
    this.t += dt;
    // colored sector light on the weapon (DOOM 64 style)
    const tl = Game.level.T(p.x, p.y), Lp = Game.level.L(p.x, p.y);
    const lb = hexToArr(tl.lth || 0x909090);
    const amb = [0, 1, 2].map(i => clamp(lb[i] * 1.1 + Lp[i] * 0.45 + 0.42, 0.62, 1.4));
    this.uAmb.value.set(amb[0], amb[1], amb[2]);
    this.uFlash.value = Weap.flash > 0 && !P.melee && !P.noFlash ? 0.95 : (P.noFlash && Weap.flash > 0 ? 0.35 : 0);
    this.uPulse.value = 0.85 + 0.15 * Math.sin(this.t * 5) + (Weap.flash > 0 ? 0.5 : 0) + (Weap.reload > 0 ? Math.sin(this.t * 40) * 0.2 : 0);

    let [x, y, z] = P.hold, rx = P.rx ?? 0.04, ry = P.ry, rz = P.rz ?? -0.16;
    // walk bob + idle breathing + mouse sway lag
    const bob = p.bobAmt || 0, b = p.bob || 0;
    x += Math.sin(b) * 0.011 * bob; y -= Math.abs(Math.cos(b)) * 0.011 * bob; rz += Math.sin(b) * 0.015 * bob;
    y += Math.sin(this.t * 1.7) * 0.0025; rx += Math.sin(this.t * 1.3) * 0.006;
    const kS = Math.min(1, dt * 9);
    this.sx = lerp(this.sx, clamp(-Input.mouseDX * 0.0007, -0.04, 0.04), kS);
    this.sy = lerp(this.sy, clamp(Input.mouseDY * 0.0007, -0.03, 0.03), kS);
    x += this.sx; y += this.sy; ry += this.sx * 1.6; rx -= this.sy * 1.2;
    // movement poses: sprint (weapon swung low and across), slide (canted), dash shove, landing dip
    const fz = Game.level.floorAt(p.x, p.y), onGround = p.z <= fz + 0.03;
    const sprintW = p.sprinting && onGround && !(p.slideT > 0) && (Weap.fireT ?? 9) > 0.35 && !(Weap.reload > 0) && Weap.swing <= 0 ? 1 : 0;
    const kP = Math.min(1, dt * 10);
    this.sprK = lerp(this.sprK || 0, sprintW, kP); this.slK = lerp(this.slK || 0, p.slideT > 0 ? 1 : 0, Math.min(1, dt * 14)); this.dsK = lerp(this.dsK || 0, p.dashT > 0 ? 1 : 0, Math.min(1, dt * 20));
    const sk = sm(clamp(this.sprK, 0, 1)), sl = sm(clamp(this.slK, 0, 1));
    if (sk > 0.001) { x -= 0.035 * sk; y -= 0.05 * sk + Math.abs(Math.sin(b)) * 0.012 * sk * bob; rx -= 0.28 * sk; ry += 0.5 * sk; rz += 0.22 * sk + Math.sin(b) * 0.04 * sk * bob; }
    if (sl > 0.001) { rz += 0.42 * sl; x -= 0.02 * sl; y += 0.012 * sl; rx += 0.05 * sl; }
    z += 0.05 * this.dsK; rx -= 0.06 * this.dsK;
    y -= (p.landK || 0) * 0.035;
    // swap (lower out / raise in)
    const swT = Weap.swapT || 0.35;
    if (Weap.swap > 0) { const s = sm(clamp(Weap.swap / swT, 0, 1)); y -= s * 0.28; rx -= s * 0.7; rz += s * 0.3; }

    // ---------------- melee ----------------
    if (P.melee) {
      const s = Weap.swing, tt = 1 - s, d = Weap.swingDir || 1;
      rx += -0.3; rz += 0.42; ry += -0.1; // idle: weapon angled up and across
      let o = [0, 0, 0, 0, 0, 0, 0];
      if (s > 0) {
        if (P.style === 'club') o = this.kf([[0, 0, 0, 0, 0, 0, 0], [0.16, 0.04, 0.07, 0.03, 0.5, 0, -0.4], [0.5, -0.24, -0.13, -0.1, -1.2, 0.3, 1.1], [1, 0, 0, 0, 0, 0, 0]], tt);
        else if (P.style === 'blade') o = d > 0
          ? this.kf([[0, 0, 0, 0, 0, 0, 0], [0.14, 0.06, 0.05, 0.02, 0.2, -0.6, -0.9], [0.46, -0.3, -0.06, -0.12, -0.3, 0.9, 1.4], [1, 0, 0, 0, 0, 0, 0]], tt)
          : this.kf([[0, 0, 0, 0, 0, 0, 0], [0.14, -0.2, 0.06, 0, 0.2, 0.7, 1.2], [0.46, 0.08, -0.1, -0.1, -0.5, -0.6, -1.1], [1, 0, 0, 0, 0, 0, 0]], tt);
        else o = this.kf([[0, 0, 0, 0, 0, 0, 0], [0.12, 0.01, 0.02, 0.06, 0.2, 0, 0], [0.32, -0.07, 0.04, -0.2, -0.6, 0.15, 0.25], [1, 0, 0, 0, 0, 0, 0]], tt);
      }
      x += o[1]; y += o[2]; z += o[3]; rx += o[4]; ry += o[5]; rz += o[6];
      // slash trail
      const showSlash = s > 0 && P.style !== 'baton' && tt > 0.16 && tt < 0.52;
      this.slash.visible = showSlash && !this.use2d();   // the 2D card has its own trail (slash2d)
      if (showSlash) {
        const k = (tt - 0.16) / 0.36;
        this.slash.position.set(-0.02, -0.04, -0.52);
        this.slash.material = this.mat(P.style === 'blade' ? 0x80f0ff : 0xd0b090, MAT.FX, true);
        this.slash.rotation.set(0, 0, P.style === 'club' ? 0.9 - k * 0.6 : (d > 0 ? 2.4 - k * 0.8 : -0.4 + k * 0.8));
        if (P.style === 'club') this.slash.rotation.z = 1.9;
      }
      if (T.coil) { const on = s > 0 && tt > 0.2 && tt < 0.45; for (const c of T.coil) c.scale.setScalar(on ? 1.6 + Math.random() : 1); }
    } else {
      this.slash.visible = false;
      // ---------------- firing ----------------
      const rc = Math.pow(Weap.recoil, 0.7), k = P.kick * 1.35; // heavier kick, snappier recovery
      z += 0.034 * rc * k; rx += 0.1 * rc * k; y += 0.008 * rc * k; rz += 0.028 * rc * k * this.jit; x += 0.006 * rc * k * this.jit;
      if (T.slide) T.slide.position.z = T.slide.userData.rest.z + 0.032 * clamp(rc * 1.7, 0, 1);
      if (T.hammer) T.hammer.rotation.x = rc > 0.3 ? 0 : -0.5 * (1 - rc);
      if (T.cyl) { this.cylA = lerp(this.cylA, (Weap.shots || 0) * TAU / 6, Math.min(1, dt * 18)); T.cyl.rotation.z = this.cylA; }
      if (T.drum) { this.drumA = lerp(this.drumA, (Weap.shots || 0) * TAU / 4, Math.min(1, dt * 14)); T.drum.rotation.z = this.drumA; }
      if (T.coil) T.coil.forEach((c, i) => { const s = 1 + (Weap.flash > 0 ? 0.25 : 0) + 0.06 * Math.sin(this.t * 8 + i); c.scale.setScalar(s); });
      if (T.flash) {
        T.flash.visible = Weap.flash > 0 && !P.noFlash;
        if (T.flash.visible) { T.flash.rotation.z = Math.random() * TAU; T.flash.scale.setScalar(rand(1.05, 1.7) * (0.75 + Weap.flash / 0.07 * 0.4)); }
      }
      // pump-action cycle after each shot
      if (P.style === 'pump' && T.pump) {
        const tf = Weap.fireT ?? 9;
        const pu = bump(tf, 0.16, 0.5);
        T.pump.position.z = T.pump.userData.rest.z + 0.075 * pu;
        rz -= 0.08 * pu; rx -= 0.04 * pu;
        if (tf > 0.3 && !this.pumped) { this.pumped = true; this.shell(0xb02020); }
        if (tf < 0.3) this.pumped = false;
      }
      // ---------------- reload ----------------
      this.pre = [x, y, z, rx, ry, rz];   // the 2D parts do their own reload motion from this pose
      for (const kk of ['mag', 'lhand', 'cyl']) if (T[kk] && kk !== 'cyl') T[kk].position.copy(T[kk].userData.rest);
      if (T.cyl) T.cyl.position.copy(T.cyl.userData.rest);
      if (T.mag) T.mag.rotation.y = 0;
      if (Weap.reload > 0) {
        const u = 1 - clamp(Weap.reload / (Weap.reloadT || 1), 0, 1);
        const tilt = sm(seg(u, 0, 0.15)) * (1 - sm(seg(u, 0.85, 1)));
        if (P.style === 'revolver') {
          rz += 0.95 * tilt; rx += 0.15 * tilt; x -= 0.04 * tilt; y += 0.02 * tilt;
          const out = sm(seg(u, 0.12, 0.25)) * (1 - sm(seg(u, 0.78, 0.88)));
          T.cyl.position.x = T.cyl.userData.rest.x - 0.04 * out;
          T.cyl.rotation.z = this.cylA + u * TAU * 2;
          y -= 0.03 * bump(u, 0.3, 0.45); // flick to dump casings
          if (u > 0.32 && !this.dumped) { this.dumped = true; for (let i = 0; i < 4; i++) this.shell(0xc8a040); }
        } else if (P.style === 'pump') {
          rz += 0.55 * tilt; rx += 0.12 * tilt; y += 0.015 * tilt;
          // left hand leaves the pump and thumbs shells into the loading port, one per cycle
          const L = T.lhand; if (L) {
            const cyc = seg(u, 0.15, 0.8) * 4, ph = cyc % 1, on = u > 0.15 && u < 0.8 ? 1 : 0;
            const reach = on * sm(seg(u, 0.12, 0.2));
            L.position.set(L.userData.rest.x + 0.0, L.userData.rest.y - 0.045 * reach - 0.03 * Math.sin(ph * Math.PI) * on, L.userData.rest.z + 0.2 * reach - 0.02 * Math.sin(ph * Math.PI) * on);
          }
          const pu = bump(u, 0.84, 0.97); T.pump.position.z = T.pump.userData.rest.z + 0.075 * pu;
        } else if (P.style === 'drum') {
          rx += 0.3 * tilt; rz += 0.35 * tilt; y += 0.02 * tilt;
          T.drum.rotation.z = this.drumA + sm(seg(u, 0.15, 0.85)) * TAU;
          if (T.lhand) { const ph = (seg(u, 0.18, 0.82) * 4) % 1, on = u > 0.18 && u < 0.82 ? 1 : 0; T.lhand.position.set(T.lhand.userData.rest.x - 0.03 * on, T.lhand.userData.rest.y - 0.03 * on + 0.03 * Math.sin(ph * Math.PI) * on, T.lhand.userData.rest.z + 0.17 * on); }
        } else if (P.style === 'canister') {
          rz += 0.4 * tilt; rx -= 0.15 * tilt;
          const lift = sm(seg(u, 0.18, 0.4)) * (1 - sm(seg(u, 0.55, 0.78)));
          T.mag.position.y = T.mag.userData.rest.y + lift * 0.16; T.mag.position.x = T.mag.userData.rest.x + lift * 0.05;
          T.mag.rotation.y = seg(u, 0.15, 0.8) * TAU * 1.5;
          if (T.lhand) { const r = sm(seg(u, 0.12, 0.2)) * (1 - sm(seg(u, 0.78, 0.9))); T.lhand.position.set(T.lhand.userData.rest.x, T.lhand.userData.rest.y + (0.13 + lift * 0.14) * r, T.lhand.userData.rest.z + 0.1 * r); }
        } else {
          // magazine / power-cell swap: tilt, eject, insert, then rack
          rz += 0.55 * tilt; rx += 0.22 * tilt; y += 0.02 * tilt; x -= 0.03 * tilt;
          if (T.mag) {
            const outK = sm(seg(u, 0.15, 0.38)), inK = sm(seg(u, 0.5, 0.72));
            const off = outK * (1 - inK) * 0.26;
            const d = P.magDir;
            T.mag.position.set(T.mag.userData.rest.x + d[0] * off, T.mag.userData.rest.y + d[1] * off, T.mag.userData.rest.z + d[2] * off);
            // the support hand fetches the fresh mag and seats it
            const L = T.lhand;
            const grab = sm(seg(u, 0.3, 0.45)) * (1 - sm(seg(u, 0.74, 0.86)));
            if (L) {
              const tgt = T.mag.position.clone().add(new THREE.Vector3(0, d[1] > 0 ? 0.03 : -0.08, 0));
              const rest = L.userData.rest;
              L.position.set(lerp(rest.x, tgt.x, grab), lerp(rest.y, tgt.y, grab), lerp(rest.z, tgt.z, grab));
            }
          }
          if (T.slide) T.slide.position.z = T.slide.userData.rest.z + 0.035 * bump(u, 0.76, 0.9);
          if (P.oneHand && !T.lhand) { // one-handed guns: off hand rises from below to slap a mag in
            if (!this.offHand) { this.offHand = this.leftHand(this.model, 0, -0.3, 0.05); this.offHand.userData.rest = this.offHand.position.clone(); }
          }
        }
      } else { this.dumped = false; }
      if (this.offHand && this.offHand.parent === this.model) {
        const u = Weap.reload > 0 ? 1 - clamp(Weap.reload / (Weap.reloadT || 1), 0, 1) : 1;
        const r = Weap.reload > 0 ? sm(seg(u, 0.25, 0.45)) * (1 - sm(seg(u, 0.72, 0.85))) : 0;
        this.offHand.visible = r > 0.01;
        const mp = T.mag ? T.mag.position : new THREE.Vector3(0, -0.05, 0.03);
        this.offHand.position.set(lerp(-0.02, mp.x, r), lerp(-0.35, mp.y - 0.08, r), lerp(0.05, mp.z, r));
      } else if (this.offHand) this.offHand = null;
    }
    this.model.position.set(x, y, z);
    this.model.rotation.set(rx, ry, rz, 'YXZ');
    this.pose2d(x, y, z, rx, ry, rz);
    // ejected casings
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i]; s.life -= dt;
      s.vy -= 3.2 * dt; s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt; s.m.position.z += s.vz * dt;
      s.m.rotation.x += s.sp * dt; s.m.rotation.y += s.sp * 0.7 * dt;
      if (s.life <= 0) { this.scene.remove(s.m); this.shells.splice(i, 1); }
    }
  }
};
