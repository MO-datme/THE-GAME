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
    const EXT = 64, H = 1, Wd = H * cw / ch, geo = new THREE.PlaneGeometry(Wd, H);
    geo.translate(Wd * (0.5 - (cw - EXT) / cw), H * (0.5 - EXT / ch), 0);
    const mat = new THREE.ShaderMaterial({ transparent: false, depthTest: false, depthWrite: false,
      uniforms: { map: { value: cv[0] }, uAmb: this.uAmb, uFlash: this.uFlash, uMat: { value: MAT.ROBOT } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `precision highp float; uniform sampler2D map; uniform vec3 uAmb; uniform float uFlash, uMat; varying vec2 vUv;
void main(){ vec4 t=texture2D(map,vUv); if(t.a<0.5) discard;
  float am=max(uAmb.r,max(uAmb.g,uAmb.b)); vec3 tint=mix(vec3(1.),uAmb/max(am,0.001),0.35);
  vec3 c=t.rgb*tint*clamp(am,0.9,1.15)+t.rgb*uFlash*0.25; gl_FragColor=vec4(c,(uMat+.5)/32.); }` });
    this.g2d = new THREE.Mesh(geo, mat); this.g2d.renderOrder = 10; this.g2d.userData.tex = cv; this.g2d.userData.reload = rl; this.g2d.userData.aspect = Wd;
    this.root.add(this.g2d);
  },
  pose2d(x, y, z, rx, ry, rz) {
    const m = this.g2d, P = this.P, on = this.use2d();
    if (m) m.visible = on;
    this.model.visible = !on;
    if (!on) return;
    const [hx, hy, hz] = P.hold, brz = (P.rz ?? -0.16) + (P.melee ? 0.42 : 0), brx = (P.rx ?? 0.04) + (P.melee ? -0.3 : 0);
    const D = 0.5, halfH = D * Math.tan(this.cam.fov * Math.PI / 360), halfW = halfH * this.cam.aspect;
    // with drawn reload frames the art carries the motion, so the procedural reload tilt is damped to a light sway
    const rl = m.userData.reload, rk = rl.length && Weap.reload > 0 ? 0.25 : 1;
    x = hx + (x - hx) * rk; y = hy + (y - hy) * rk; rz = brz + (rz - brz) * rk; rx = brx + (rx - brx) * rk;
    const dx = (x - hx) * 1.6 + (ry - P.ry) * -0.12, dy = (y - hy) * 1.6 - Math.max(0, rx - brx) * 0.12 - (z - hz) * 0.9;
    // the art's cut corner sits just past the screen corner; the smeared arm covers bob, recoil and swing
    m.position.set(halfW + halfH * 0.03 + dx, -halfH - halfH * 0.03 + Math.min(0, dy) + Math.max(0, dy) * 0.5, -D);
    m.rotation.set(0, 0, (rz - brz) * 0.55);
    // sized from the screen height, as at 16:9 (1.87 x halfH), easing only gently with aspect: ultrawide no longer
    // balloons the gun over the crosshair, and 4:3 no longer shrinks it; tall windows cap it by width so the hand stays right of centre
    const k = clamp(Math.pow(this.cam.aspect / 1.78, 0.35), 0.75, 1.15), base = Math.min(halfH * 1.87 * k, halfW * 2.2);
    const s = 1 + (z - hz) * 1.2; m.scale.setScalar(base * (P.melee ? 1.1 : 1) * clamp(s, 0.85, 1.2));
    m.material.uniforms.map.value = this.frame2d(m.userData, P);
  },
  // which card to show: reload frames follow reload progress; fire frames play once per shot, fitted inside the
  // weapon's shot interval so rapid fire never skips back to idle mid-cycle; a 2-cell strip keeps the old flash swap
  frame2d(d, P) {
    const tex = d.tex, rl = d.reload;
    if (rl.length && Weap.reload > 0) { const u = 1 - clamp(Weap.reload / (Weap.reloadT || 1), 0, 1); return rl[Math.min(rl.length - 1, Math.floor(u * rl.length))]; }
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
      this.slash.visible = showSlash;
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
