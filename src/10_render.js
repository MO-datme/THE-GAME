// ===================================================================
// Renderer: Three.js scene at character-grid resolution -> ASCII pass
// ===================================================================
const MAT = { SKY: 0, WALL: 1, FLOOR: 2, NEON: 3, WINDOW: 4, CREATURE: 5, HUMAN: 6, GORE: 7, METAL: 8, LIQUID: 9, FX: 10, PICKUP: 11, CEIL: 12, BRICK: 13, BLOOM: 14, ROBOT: 15, RAIN: 16, VEHICLE: 17 };
const RAMPS = [
  "   ..'`:+*",        // SKY
  " .:-=+*#%@",        // WALL
  " ..,,--==+#",       // FLOOR
  " :+*░▒▓██",         // NEON
  " .:[]#▒▓█",         // WINDOW
  " .:;oxO&%@",        // CREATURE
  " .:;+=*X$#",        // HUMAN
  " .,;*%&#@",         // GORE
  " .:|!lH#▓",         // METAL
  " .,-~~=+*",         // LIQUID
  " .+*oO@#█",         // FX
  " .:+*$&#",          // PICKUP
  " .`'^\"*",          // CEIL
  " .-=:#[]%",         // BRICK
  " .,;:*%&@",         // BLOOM
  " .:=+[]#▓",         // ROBOT
  "  .,'!|||",          // RAIN (streak glyphs)
   " .-=+#▀█"            // VEHICLE
];
let GLYPHS = ' ';
for (let c = 33; c < 127; c++) GLYPHS += String.fromCharCode(c);
GLYPHS += '░▒▓█▀▄▌▐■·•°═║╔╗╚╝─│┌┐└┘├┤┬┴┼▲▼◄►';
const GLYPH_INDEX = new Map();
[...GLYPHS].forEach((ch, i) => GLYPH_INDEX.set(ch, i));
const gi = ch => GLYPH_INDEX.has(ch) ? GLYPH_INDEX.get(ch) : GLYPH_INDEX.get('?');

const R = {
  renderer: null, scene: null, camera: null, target: null, post: null, postScene: null, postCam: null,
  cols: 160, rows: 56, dpr: 1,
  lights: { pos: [], col: [] }, time: { value: 0 }, solid: 0, rain: 0, tint: [1, 0, 0], tintAmt: 0,
  fog: { color: { value: new THREE.Color(0, 0, 0) }, near: { value: 4 }, far: { value: 22 } }, exposure: { value: 2.6 },
  textures: {},
  // FX quality: 0 low (short bloom, no shafts), 1 default, 2 high (wide bloom, more shaft taps). Persisted as Game.settings.fx
  quality: 1, NL: 12, NVL: 18, hf: true, skyMat: null, volStatic: [], shafts: [], _lit: 0, _litA: 0, _prevFlash: 0,
  haze: { rustline: [0.3, 0.17, 0.08], market: [0.3, 0.07, 0.22], drain: [0.09, 0.2, 0.06], tower: [0.06, 0.22, 0.34], terrace: [0.4, 0.3, 0.12] },
  // world grime (shader, world space, so it never tiles): x amount, y wet streets, z rust, w soot. Set per level from LOOKS.
  grime: { value: new THREE.Vector4(0.6, 0, 0.5, 0.4) },
  // colour grade (cell pass): saturation of non-emissive surfaces, shadow and highlight tints; film grain in post
  look: { sat: { value: 1.3 }, sh: { value: new THREE.Vector3(0.6, 0.66, 1.0) }, hi: { value: new THREE.Vector3(1.04, 1.0, 0.94) }, grain: { value: 0 } },

  init() {
    const canvas = document.getElementById('c');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = true;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.05, 600);
    this.camera.rotation.order = 'YXZ';
    for (let i = 0; i < this.NL; i++) { this.lights.pos.push(new THREE.Vector4(0, -100, 0, 0.001)); this.lights.col.push(new THREE.Vector3(0, 0, 0)); }
    const gl = this.renderer.getContext();
    this.hf = !!(this.renderer.capabilities.isWebGL2 && (this.renderer.extensions.has('EXT_color_buffer_float') || this.renderer.extensions.has('EXT_color_buffer_half_float')));
    this.lightUniforms = { lPos: { value: this.lights.pos }, lCol: { value: this.lights.col } };
    this.buildAtlas();
    this.buildRamp();
    this.buildPost();
    this.buildTextures();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  },

  // FOV setting is horizontal degrees; three.js wants vertical
  applyFov() {
    const hf = ((typeof Game !== 'undefined' && Game.settings && Game.settings.fov) || 112) * Math.PI / 180;
    this.camera.fov = clamp(2 * Math.atan(Math.tan(hf / 2) / this.camera.aspect) * 180 / Math.PI, 50, 100);
    this.camera.updateProjectionMatrix();
    if (this.particleMat) this.particleMat.uniforms.uScale.value = this.rows * this.camera.projectionMatrix.elements[5];
  },
  resize() {
    const W = window.innerWidth, H = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(W, H, true);
    const det = (typeof Game !== 'undefined' && Game.settings && Game.settings.detail) ?? 1;
    // glyph columns across the screen per detail level: NORMAL, HIGH, ULTRA, EXTREME, MAX
    const pix = !!(typeof Game !== 'undefined' && Game.settings && Game.settings.pixel); this._pix = pix;
    let cols, rows;
    if (pix) { // PIXEL mode: square cells, one cell = one chunky pixel. Detail picks the horizontal resolution.
      cols = [256, 320, 400, 480, 640][det] || 400; rows = Math.round(cols * H / W);
    } else {
      const div = [200, 255, 320, 420, 540][det] || 255;
      const cellW = clamp(W / div, det >= 3 ? 2.6 : 3.8, 9);
      cols = clamp(Math.round(W / cellW), 120, det >= 3 ? 720 : 420); rows = clamp(Math.round(H / (cellW * 1.72)), 40, det >= 3 ? 280 : 160);
    }
    this._det = det;
    this.cols = cols; this.rows = rows;
    this.camera.aspect = W / H; this.applyFov();
    if (this.target) this.target.dispose();
    this.target = new THREE.WebGLRenderTarget(cols * 2, rows * 2, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, depthBuffer: true, format: THREE.RGBAFormat, type: THREE.UnsignedByteType });
    this.target.depthTexture = new THREE.DepthTexture(cols * 2, rows * 2, THREE.UnsignedIntType);
    this.target.depthTexture.magFilter = this.target.depthTexture.minFilter = THREE.NearestFilter;
    // cell-resolution targets (glyph, fg, bg per cell) + half-cell glow buffers
    const ty = this.hf ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const mk = (w, h, lin) => new THREE.WebGLRenderTarget(w, h, { magFilter: lin ? THREE.LinearFilter : THREE.NearestFilter, minFilter: lin ? THREE.LinearFilter : THREE.NearestFilter, depthBuffer: false, format: THREE.RGBAFormat, type: ty });
    for (const k of ['cellA', 'cellB', 'bright', 'blurT', 'bloom', 'shaft', 'streak']) if (this[k]) this[k].dispose();
    this.cellA = mk(cols, rows, false); this.cellB = mk(cols, rows, false);
    const bw = Math.ceil(cols / 2), bh = Math.ceil(rows / 2);
    this.bright = mk(bw, bh, true); this.blurT = mk(bw, bh, true); this.bloom = mk(bw, bh, true); this.shaft = mk(bw, bh, true); this.streak = mk(bw, bh, true);
    // UI layout grid (HD overlay): ~124 columns, used as the coordinate system of UI.* (drawn at full resolution)
    const ucw = clamp(W / 124, 9.5, 17);
    this.ucols = clamp(Math.round(W / ucw), 96, 200); this.urows = clamp(Math.round(H / (ucw * 1.8)), 34, 72);
    if (typeof HD !== 'undefined') HD.resize();
    const u = this.post.uniforms, cu = this.cellMat.uniforms;
    u.uCellA.value = this.cellA.texture; u.uCellB.value = this.cellB.texture;
    u.uGrid.value.set(cols, rows);
    cu.uScene.value = this.target.texture; cu.uDepth.value = this.target.depthTexture; cu.uNF.value.set(this.camera.near, this.camera.far);
    cu.uBloom.value = this.bloom.texture; cu.uShaft.value = this.shaft.texture; cu.uStreak.value = this.streak.texture;
    this.brightMat.uniforms.uScene.value = this.target.texture; this.brightMat.uniforms.uSrc.value.set(cols * 2, rows * 2);
    this.blurMat.uniforms.uRes.value.set(bw, bh); this.shaftMat.uniforms.uBright.value = this.bright.texture;
    if (this.particleMat) this.particleMat.uniforms.uScale.value = rows * this.camera.projectionMatrix.elements[5];
  },

  buildAtlas() {
    const GW = 24, GH = 40, AC = 16, AR = 8;
    const cv = document.createElement('canvas'); cv.width = GW * AC; cv.height = GH * AR;
    const g = cv.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const font = `bold ${GH * 0.78}px "IBM Plex Mono","DejaVu Sans Mono",Consolas,"Courier New",monospace`;
    g.font = font;
    const special = (ch, x, y) => {
      const W = GW, H = GH, hw = W / 2, hh = H / 2, t = Math.max(3, W * 0.16);
      const rect = (a, b, c, d) => g.fillRect(x + a, y + b, c, d);
      const shade = p => { for (let yy = 0; yy < H; yy += 2) for (let xx = 0; xx < W; xx += 2) { if (((xx / 2 + yy / 2) % (p === 1 ? 4 : p === 2 ? 2 : 4)) === 0 || (p === 3 && ((xx / 2 + yy / 2) % 4) !== 1)) rect(xx, yy, 2, 2); } };
      switch (ch) {
        // shade blocks as smooth partial-intensity fills (checker patterns read as a screen-door mesh)
        case '░': g.fillStyle = '#4a4a4a'; rect(1, 1, W - 2, H - 2); g.fillStyle = '#fff'; return true;
        case '▒': g.fillStyle = '#8a8a8a'; rect(1, 1, W - 2, H - 2); g.fillStyle = '#fff'; return true;
        case '▓': g.fillStyle = '#c8c8c8'; rect(0, 0, W, H); g.fillStyle = '#fff'; return true;
        case '█': rect(0, 0, W, H); return true;
        case '▀': rect(0, 0, W, hh); return true;
        case '▄': rect(0, hh, W, hh); return true;
        case '▌': rect(0, 0, hw, H); return true;
        case '▐': rect(hw, 0, hw, H); return true;
        case '■': rect(W * 0.18, H * 0.3, W * 0.64, H * 0.4); return true;
        case '─': rect(0, hh - t / 2, W, t); return true;
        case '│': rect(hw - t / 2, 0, t, H); return true;
        case '═': rect(0, hh - t * 1.5, W, t * 0.8); rect(0, hh + t * 0.7, W, t * 0.8); return true;
        case '║': rect(hw - t * 1.5, 0, t * 0.8, H); rect(hw + t * 0.7, 0, t * 0.8, H); return true;
        case '┌': rect(hw - t / 2, hh - t / 2, hw + t / 2, t); rect(hw - t / 2, hh - t / 2, t, hh + t / 2); return true;
        case '┐': rect(0, hh - t / 2, hw + t / 2, t); rect(hw - t / 2, hh - t / 2, t, hh + t / 2); return true;
        case '└': rect(hw - t / 2, hh - t / 2, hw + t / 2, t); rect(hw - t / 2, 0, t, hh + t / 2); return true;
        case '┘': rect(0, hh - t / 2, hw + t / 2, t); rect(hw - t / 2, 0, t, hh + t / 2); return true;
        case '├': rect(hw - t / 2, 0, t, H); rect(hw, hh - t / 2, hw, t); return true;
        case '┤': rect(hw - t / 2, 0, t, H); rect(0, hh - t / 2, hw, t); return true;
        case '┬': rect(0, hh - t / 2, W, t); rect(hw - t / 2, hh, t, hh); return true;
        case '┴': rect(0, hh - t / 2, W, t); rect(hw - t / 2, 0, t, hh); return true;
        case '┼': rect(0, hh - t / 2, W, t); rect(hw - t / 2, 0, t, H); return true;
        case '╔': rect(hw - t * 1.5, hh - t * 1.5, hw + t * 1.5, t * 0.8); rect(hw - t * 1.5, hh - t * 1.5, t * 0.8, hh + t * 1.5); rect(hw + t * 0.7, hh + t * 0.7, hw, t * 0.8); rect(hw + t * 0.7, hh + t * 0.7, t * 0.8, hh); return true;
        case '╗': rect(0, hh - t * 1.5, hw + t * 1.5, t * 0.8); rect(hw + t * 0.7, hh - t * 1.5, t * 0.8, hh + t * 1.5); rect(0, hh + t * 0.7, hw - t * 0.7, t * 0.8); rect(hw - t * 1.5, hh + t * 0.7, t * 0.8, hh); return true;
        case '╚': rect(hw - t * 1.5, 0, t * 0.8, hh + t * 1.5); rect(hw - t * 1.5, hh + t * 0.7, hw + t * 1.5, t * 0.8); rect(hw + t * 0.7, 0, t * 0.8, hh - t * 0.7); rect(hw + t * 0.7, hh - t * 1.5, hw, t * 0.8); return true;
        case '╝': rect(hw + t * 0.7, 0, t * 0.8, hh + t * 1.5); rect(0, hh + t * 0.7, hw + t * 1.5, t * 0.8); rect(hw - t * 1.5, 0, t * 0.8, hh - t * 0.7); rect(0, hh - t * 1.5, hw - t * 0.7, t * 0.8); return true;
      }
      return false;
    };
    [...GLYPHS].forEach((ch, i) => {
      const x = (i % AC) * GW, y = Math.floor(i / AC) * GH;
      if (special(ch, x, y)) return;
      const w = g.measureText(ch).width;
      g.save();
      g.translate(x + GW / 2, y + GH / 2 + 1);
      if (w > GW * 0.98) g.scale(GW * 0.98 / w, 1);
      g.fillText(ch, 0, 0);
      g.restore();
    });
    this.atlasCanvas = cv;
    const tex = new THREE.CanvasTexture(cv);
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    this.atlas = tex;
  },

  buildRamp() {
    const d = new Uint8Array(16 * 32 * 4);
    for (let m = 0; m < RAMPS.length; m++) {
      const s = [...RAMPS[m]];
      for (let l = 0; l < 16; l++) {
        const ch = s[Math.min(s.length - 1, Math.floor(l * s.length / 16))];
        d[(m * 16 + l) * 4] = gi(ch);
        d[(m * 16 + l) * 4 + 3] = 255;
      }
    }
    const t = new THREE.DataTexture(d, 16, 32, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true;
    this.ramp = t;
  },

  buildPost() {
    const VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
    const HF = this.hf ? '#define HF 1\n' : '';
    const NVL = this.NVL;
    const V2 = (x, y) => new THREE.Vector2(x, y), V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
    // ---------------- final pass: glyph atlas compositing at screen resolution ----------------
    this.post = new THREE.ShaderMaterial({
      uniforms: {
        uCellA: { value: null }, uCellB: { value: null }, uAtlas: { value: this.atlas },
        uGrid: { value: V2(160, 56) }, uTime: this.time,
        uTint: { value: V3(1, 0, 0) }, uTintAmt: { value: 0 }, uBright: { value: 1 }, uGlitch: { value: 0 }, uEdge: { value: 1 },
        uDesat: { value: 0 }, uFlash: { value: 0 }, uFlashCol: { value: V3(1, 1, 1) }, uChroma: { value: 0 }, uVig: { value: 0 }, uWarp: { value: 0 }, uPix: { value: 0 },
        uGrain: this.look.grain
      },
      vertexShader: VS,
      fragmentShader: HF + `
precision highp float;
uniform sampler2D uCellA, uCellB, uAtlas;
uniform vec2 uGrid; uniform float uTime, uTintAmt, uBright, uGlitch, uDesat, uFlash, uChroma, uVig, uWarp, uPix, uGrain; uniform vec3 uTint, uFlashCol;
varying vec2 vUv;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float ink(float idx, vec2 loc){
  vec2 a=vec2(mod(idx,16.), floor(idx/16.));
  vec2 uv=vec2((a.x+loc.x)/16., 1.-(a.y+loc.y)/8.);
  return texture2D(uAtlas, uv).r;
}
vec3 cellCol(vec2 g, out float kk){
  vec2 cell=floor(g); vec2 loc=fract(g); loc.y=1.-loc.y;
  vec2 uv=(cell+.5)/uGrid;
  vec4 A=texture2D(uCellA,uv), B=texture2D(uCellB,uv);
#ifdef HF
  float idx=floor(A.a+.5); vec3 fg=A.rgb; vec3 bg=B.rgb;
#else
  float idx=floor(A.a*255.+.5); vec3 fg=A.rgb*2.; vec3 bg=B.rgb*2.;
#endif
  if(uWarp>0.01){ float hh=h21(cell+floor(uTime*30.)*vec2(1.3,7.1)); if(hh<uWarp*0.16){ idx=33.+floor(h21(cell*1.7+floor(uTime*30.))*93.); fg=max(fg,vec3(0.25))*vec3(1.4,0.6,1.5); } }
  if(uPix>0.5){ // PIXEL mode: no letters, the cell is one flat pixel coloured by how much ink its glyph would have
    float cov=(ink(idx,vec2(.3,.25))+ink(idx,vec2(.7,.25))+ink(idx,vec2(.5,.5))+ink(idx,vec2(.3,.75))+ink(idx,vec2(.7,.75)))*0.2;
    kk=mix(0.5,clamp(cov*1.15,0.,1.),0.25)*B.a; return mix(bg,fg,kk)*0.88;
  }
  float k=ink(idx,loc)*B.a; kk=k;
  return mix(bg,fg,k);
}
float bayer4(vec2 p){ p=mod(floor(p),4.); float b=0.;
  b+= (p.x<1.?0.:p.x<2.?8.:p.x<3.?2.:10.); b+= (p.y<1.?0.:p.y<2.?12.:p.y<3.?3.:15.) ; return fract(b/16.)-0.5; }
void main(){
  vec2 uvp = vUv;
  float gw=max(uGlitch,uWarp);
  if(gw>0.){ float row=floor(vUv.y*uGrid.y); uvp.x += (h21(vec2(row,floor(uTime*20.)))-.5)*gw*0.06*step(0.7-uWarp*0.25,h21(vec2(row*3.1,floor(uTime*13.)))); }
  vec2 g=uvp*uGrid;
  float k0;
  vec3 col=cellCol(g,k0);
  if(uChroma>0.003){ float o=uChroma*0.9+0.15; float kr,kb; col.r=cellCol(g+vec2(o,0.),kr).r; col.b=cellCol(g-vec2(o,0.),kb).b; }
  if(uDesat>0.){ float l=dot(col,vec3(.3,.59,.11)); vec3 cold=vec3(l)*vec3(.80,.93,1.12)*1.08; col=mix(col,cold,uDesat); }
  col+=uFlashCol*uFlash*(0.55+0.45*k0);
  col*=uBright;
  vec2 q=vUv-.5; float v=dot(q,q);
  col*=1.-v*(0.5+uGrain*2.2+uVig*1.8);
  if(uGrain>0.){ float gr=h21(gl_FragCoord.xy*0.5+fract(uTime*7.)*vec2(91.,37.))-.5; col+=gr*uGrain*(0.35+dot(col,vec3(.3,.59,.11))*0.6); }   // film grain, heavier in the mids
  col=mix(col,uTint,clamp(uTintAmt*(0.35+v*2.6),0.,1.));
  if(uPix>0.5){ // retro palette: ordered dither into ~24 levels per channel, faint per-pixel grid
    float d=bayer4(floor(g)); col=floor(col*24.+0.5+d)/24.;
    vec2 f=fract(g); col*=0.93+0.07*step(0.12,f.y);
  }
  gl_FragColor=vec4(col,1.);
}`,
      depthTest: false, depthWrite: false
    });
    const pu = this.post.uniforms;
    // ---------------- bright pass: emissive / hot pixels -> half-cell glow source ----------------
    this.brightMat = new THREE.ShaderMaterial({
      uniforms: { uScene: { value: null }, uSrc: { value: V2(320, 112) } },
      vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: `
precision highp float; uniform sampler2D uScene; uniform vec2 uSrc; varying vec2 vUv;
vec3 br(vec2 uv){ vec4 s=texture2D(uScene,uv); float m=floor(s.a*32.+.01); float mx=max(s.r,max(s.g,s.b));
  float k=smoothstep(0.78,1.0,mx)*0.55;
  if(m==3.||m==10.) k=max(k,smoothstep(0.05,0.5,mx)*1.5);
  else if(m==4.||m==11.) k=max(k,smoothstep(0.2,0.8,mx)*0.55);
  else if(m==0.) k=smoothstep(0.42,0.95,mx)*0.9;
  else if(m==5.||m==6.||m==15.||m==7.) k*=0.4;
  return s.rgb*k; }
void main(){ vec2 px=1./uSrc; vec3 c=br(vUv+vec2(-px.x,-px.y))+br(vUv+vec2(px.x,-px.y))+br(vUv+vec2(-px.x,px.y))+br(vUv+vec2(px.x,px.y));
  gl_FragColor=vec4(c*0.25,1.); }`
    });
    // ---------------- separable gaussian blur (linear taps) ----------------
    this.blurMat = new THREE.ShaderMaterial({
      uniforms: { uSrc: { value: null }, uRes: { value: V2(80, 28) }, uDir: { value: V2(1, 0) }, uSpread: { value: 1.5 } },
      defines: { TAPS: 4 },
      vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: `
precision highp float; uniform sampler2D uSrc; uniform vec2 uRes, uDir; uniform float uSpread; varying vec2 vUv;
void main(){ vec2 st=uDir/uRes*uSpread; vec3 c=texture2D(uSrc,vUv).rgb; float w=1.;
  for(int i=1;i<=TAPS;i++){ float fi=float(i); float wi=exp(-fi*fi/(float(TAPS)*float(TAPS))*2.2); c+=(texture2D(uSrc,vUv+st*fi).rgb+texture2D(uSrc,vUv-st*fi).rgb)*wi; w+=2.*wi; }
  gl_FragColor=vec4(c/w,1.); }`
    });
    // ---------------- light shafts: radial march toward up to two screen-space sources ----------------
    this.shaftMat = new THREE.ShaderMaterial({
      uniforms: { uBright: { value: null }, uS0: { value: V3() }, uS1: { value: V3() }, uC0: { value: V3() }, uC1: { value: V3() }, uAsp: { value: 1.7 } },
      defines: { STEPS: 14 },
      vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: `
precision highp float; uniform sampler2D uBright; uniform vec3 uS0, uS1, uC0, uC1; uniform float uAsp; varying vec2 vUv;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 shaft(vec3 S, vec3 C){
  if(S.z<=0.001) return vec3(0.);
  vec2 d=S.xy-vUv; float len=length(d*vec2(uAsp,1.));
  vec2 st=d*(0.92/float(STEPS)); vec2 p=vUv+st*h21(gl_FragCoord.xy)*0.6; float w=1.; vec3 acc=vec3(0.);
  for(int i=0;i<STEPS;i++){ vec2 pc=clamp(p,0.,1.); float in1=step(abs(p.x-pc.x)+abs(p.y-pc.y),0.0001); acc+=texture2D(uBright,pc).rgb*w*in1; w*=0.93; p+=st; }
  return acc/float(STEPS)*S.z*C*(1.4/(1.+len*2.2));
}
void main(){ gl_FragColor=vec4(shaft(uS0,uC0)+shaft(uS1,uC1),1.); }`
    });
    // ---------------- cell pass: per glyph cell material, glyph index, fg / bg colours ----------------
    const vl = [], vc = []; for (let i = 0; i < NVL; i++) { vl.push(new THREE.Vector4(0, -999, 0, 0.001)); vc.push(V3()); }
    this.volL = vl; this.volC = vc;
    this.cellMat = new THREE.ShaderMaterial({
      uniforms: {
        uScene: { value: null }, uDepth: { value: null }, uRamp: { value: this.ramp }, uBloom: { value: null }, uShaft: { value: null }, uStreak: { value: null }, uStreakK: { value: 0 },
        uGrid: pu.uGrid, uTime: this.time, uNF: { value: V2(0.05, 600) }, uEdge: pu.uEdge, uSolid: { value: 0 }, uRain: { value: 0 },
        uFogFar: this.fog.far, uFogNear: this.fog.near, uFogCol: this.fog.color, uRead: { value: 1 }, uOut: { value: 0 },
        uBloomK: { value: 1 }, uShaftOn: { value: 0 }, uVolK: { value: 0.03 }, uHaze: { value: V3(0.2, 0.12, 0.08) }, uHazeK: { value: 1 }, uFloorY: { value: 0 },
        uCamPos: { value: V3() }, uCamF: { value: V3(0, 0, -1) }, uCamR: { value: V3(1, 0, 0) }, uCamU: { value: V3(0, 1, 0) },
        uVL: { value: vl }, uVC: { value: vc },
        uSat: this.look.sat, uShTint: this.look.sh, uHiTint: this.look.hi
      },
      defines: { NVL },
      vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: HF + `
precision highp float;
uniform sampler2D uScene, uRamp, uDepth, uBloom, uShaft, uStreak;
uniform vec2 uGrid, uNF; uniform float uStreakK, uTime, uSolid, uRain, uEdge, uFogFar, uFogNear, uRead, uOut, uBloomK, uShaftOn, uVolK, uHazeK, uFloorY;
uniform vec3 uFogCol, uHaze, uCamPos, uCamF, uCamR, uCamU, uShTint, uHiTint; uniform float uSat;
uniform vec4 uVL[NVL]; uniform vec3 uVC[NVL];
float lumAt(vec2 c){ vec3 t=texture2D(uScene,(c+.5)/uGrid).rgb; return max(t.r,max(t.g,t.b)); }
float iz(vec2 c){ float d=texture2D(uDepth,(c+.3)/uGrid).r; return (uNF.y-d*(uNF.y-uNF.x))/(uNF.x*uNF.y); }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){
  vec2 cell=floor(gl_FragCoord.xy);
  vec2 cuv=(cell+.5)/uGrid;
  // 2x2 supersampled scene: average colour (smooth, no shimmer), keep material of the brightest sample
  vec2 hs=0.25/uGrid;
  vec4 s0=texture2D(uScene,cuv+vec2(-hs.x,-hs.y)), s1=texture2D(uScene,cuv+vec2(hs.x,-hs.y)), s2=texture2D(uScene,cuv+vec2(-hs.x,hs.y)), s3=texture2D(uScene,cuv+vec2(hs.x,hs.y));
  float m0=max(s0.r,max(s0.g,s0.b)), m1=max(s1.r,max(s1.g,s1.b)), m2=max(s2.r,max(s2.g,s2.b)), m3=max(s3.r,max(s3.g,s3.b));
  vec4 s=s0; float best=m0; if(m1>best){best=m1;s=s1;} if(m2>best){best=m2;s=s2;} if(m3>best){best=m3;s=s3;}
  float mat=floor(s.a*32.+0.01);
  bool actor = (mat==5.||mat==6.||mat==7.||mat==11.||mat==15.);
  // half-weighting the brightest sample keeps thin neon lines alive, but on sprite art it lets every light speck
  // of grime win its cell and the figure breaks up into noise: actors get the plain 2x2 average
  s.rgb=actor?(s0.rgb+s1.rgb+s2.rgb+s3.rgb)*0.25:mix((s0.rgb+s1.rgb+s2.rgb+s3.rgb)*0.25,s.rgb,0.5);
  float mx=max(s.r,max(s.g,s.b));
  bool emis = (mat==3.||mat==10.||mat==4.);
  float z0=1./iz(cell);
  float far=uRead*smoothstep(uFogNear,uFogFar,z0)*(mat>0.5?1.:0.);
  // ---- atmosphere: view ray, volumetric light from point lights, coloured height haze ----
  vec2 ndc=cuv*2.-1.;
  vec3 rd=normalize(uCamF+ndc.x*uCamR+ndc.y*uCamU);
  float tHit=min(z0/max(dot(rd,uCamF),0.05), uFogFar*1.25);
  vec3 vol=vec3(0.);
  for(int i=0;i<NVL;i++){
    vec3 C=uVC[i]; if(C.r+C.g+C.b<0.004) continue;
    vec3 q=uVL[i].xyz-uCamPos; float b=dot(q,rd); float h=sqrt(max(dot(q,q)-b*b,0.))+0.16; float Rr=uVL[i].w;
    float I=(atan((tHit-b)/h)+atan(b/h))/h;
    vol+=C*(I*Rr*clamp(1.-h/(Rr*1.4),0.,1.));
  }
  vol*=uVolK;
  float py=uCamPos.y+rd.y*tHit-uFloorY;
  float hz=(1.-exp(-tHit*0.06))*exp(-max(py,0.)*0.28)*(mat>0.5?1.:0.6);
  vec3 haze=uHaze*uHazeK*hz;
  vec3 bl=texture2D(uBloom,cuv).rgb*uBloomK;
  vec3 sh=uShaftOn>0.5?texture2D(uShaft,cuv).rgb:vec3(0.);
  // anamorphic neon streaks: horizontal lens smear of the hottest emitters, pushed slightly toward blue
  vec3 sk=uStreakK>0.?texture2D(uStreak,cuv).rgb*uStreakK:vec3(0.);
  sk=mix(sk,vec3(dot(sk,vec3(.3,.59,.11)))*vec3(0.75,0.95,1.35),0.35);
  if(uRead>0.5){
    // local contrast: push the cell away from its 4-neighbour average so shapes read
    float nb=(lumAt(cell+vec2(1.,0.))+lumAt(cell-vec2(1.,0.))+lumAt(cell+vec2(0.,1.))+lumAt(cell-vec2(0.,1.)))*0.25;
    float lc=clamp(mx-nb,-0.35,0.35);
    float boost=1.+lc*(actor?0.:0.45)/max(mx,0.06);   // not on actors: their pixel-level detail is texture, and pushing it only amplifies grime speckle
    mx=clamp(mx*clamp(boost,0.7,1.5),0.,1.6);
    if(actor) mx=max(mx,min(mx*1.2+0.04,0.85));    // dim actors lift out of the shadows; bright ones untouched
    else if(!emis) mx*=1.-0.28*far;                 // distance falls back
    s.rgb=s.rgb/max(max(s.r,max(s.g,s.b)),0.0001)*mx;
  }
  // glow feeds glyph choice: neon / fire / muzzle light spills into neighbouring cells as glyph halos
  vec3 gl=bl*1.15+sh*0.9+vol*0.75+sk*0.5;
  gl/=1.+0.45*max(gl.r,max(gl.g,gl.b));          // soft knee: stacked glow saturates instead of whiting out
  if(actor) gl*=0.45;
  s.rgb+=gl;
  mx=max(s.r,max(s.g,s.b));
  float lvl=clamp(floor(pow(mx,0.62)*15.+.5),0.,15.);
  float idx=texture2D(uRamp,vec2((lvl+.5)/16.,(mat+.5)/32.)).r*255.;
  vec3 hue=s.rgb/max(mx,0.0001);
  float hl=dot(hue,vec3(.3,.59,.11)); hue=clamp(mix(vec3(hl),hue,actor||emis?1.3:uSat),0.,1.);   // per-district saturation; neon and actors keep their punch
  float bb=min(mx,1.4);
  float tb=pow(bb,1.12)*1.12;                                                   // deeper shadows, hotter highlights
  vec3 grade=mix(uShTint,uHiTint,smoothstep(0.04,0.55,bb)); // per-district split tone: shadow tint, light tint
  if(!actor && !emis){ float hl2=dot(hue,vec3(.3,.59,.11)); hue=mix(hue,mix(vec3(hl2),uFogCol*6.+vec3(hl2)*0.6,0.35),far*0.55); }   // aerial perspective
  vec3 fg=hue*grade*(0.13+1.0*tb)*(actor?1.08:(emis?1.:0.9));
  vec3 bg=hue*grade*pow(bb,0.85)*(uSolid*0.42+(actor?0.2:0.21));                 // actors: darker fill so their glyphs pop
  // smooth (glyph-free) atmosphere: bloom haze, shafts, lit fog, coloured ground mist
  vec3 ga=bl*0.55+sh*0.5+vol*0.6+sk*0.7; ga/=1.+0.6*max(ga.r,max(ga.g,ga.b));
  bg+=ga+haze;
  if(mat<0.5 && z0>uFogFar) bg=max(bg,s.rgb*0.62);   // open sky: smooth gradient fill under the sparse glyphs
  // ---- edge pass: depth-discontinuity silhouettes drawn as directional line glyphs ----
  if(uEdge>0.5 && mat>0.5 && mat!=3. && mat!=10. && mat!=16. && !actor){   // not on actors: the bright outline glyphs read as a pale halo of garbled pixels round every figure
    float c0=iz(cell), l=iz(cell-vec2(1.,0.)), r=iz(cell+vec2(1.,0.)), u=iz(cell+vec2(0.,1.)), dn=iz(cell-vec2(0.,1.));
    float lap=max(abs(l+r-2.*c0),abs(u+dn-2.*c0))/c0;
    float mn=min(min(l,r),min(u,dn));
    float thr=actor?0.1:0.22;
    if(lap>thr && c0>mn*1.12 && z0<uFogFar*1.1 && mx>0.035){
      float gx=r-l, gy=(u-dn)/1.72; float ax=abs(gx), ay=abs(gy);
      float e;
      if(ay<ax*0.414) e=92.; else if(ax<ay*0.414) e=(dn<u? 63.:13.); else e=(gx*gy>0.? 60.:15.);
      idx=e; fg=hue*(actor?clamp(0.6+1.3*bb,0.,1.7):clamp(0.32+1.0*bb,0.,1.3)*(1.-0.35*far));
    }
  }
  if(uRain>0.){
    float c=cell.x; float sp=h21(vec2(c,7.))*14.+26.;
    float y=(uGrid.y-cell.y)+uTime*sp+h21(vec2(c,3.))*200.;
    float seg=floor(y/9.); float on=step(0.86-uRain*0.1,h21(vec2(c,seg)));
    float f=fract(y/9.);
    if(on>0.5 && f<0.22 && mx<0.55){ idx= (h21(vec2(c,seg+1.))>.5)? 15. : 92.; fg=vec3(.45,.62,.75)*(0.5+uRain*.5); }
  }
  float inkK=actor?1.:(0.5+0.5*smoothstep(0.08,0.55,bb));  // dim surfaces read as soft colour, not a dot mesh
#ifdef HF
  gl_FragColor = uOut<0.5 ? vec4(fg,idx) : vec4(bg,inkK);
#else
  gl_FragColor = uOut<0.5 ? vec4(fg*0.5,idx/255.) : vec4(bg*0.5,inkK);
#endif
}`
    });
    this.postScene = new THREE.Scene();
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post);
    quad.frustumCulled = false;
    this.quad = quad;
    this.postScene.add(quad);
  },
  // run one full-screen pass of material m into target t (null = screen)
  pass(m, t) { this.quad.material = m; this.renderer.setRenderTarget(t); this.renderer.render(this.postScene, this.postCam); },

  // ---------- materials ----------
  worldMaterial(tex, mat, opts = {}) {
    return new THREE.ShaderMaterial({
      uniforms: Object.assign({
        map: { value: tex }, uMat: { value: mat }, uEmisMat: { value: opts.emisMat ?? MAT.NEON }, uScroll: { value: opts.scroll || 0 },
        time: this.time, fogColor: this.fog.color, fogNear: this.fog.near, fogFar: this.fog.far, uGlow: { value: opts.glow || 0 }, uExp: this.exposure, uEmisK: { value: opts.emisK ?? 1 },
        uGrime: this.grime, uGrimeK: { value: opts.grime ?? 1 }
      }, this.lightUniforms),
      vertexShader: `
attribute vec3 color; varying vec2 vUv; varying vec3 vCol; varying vec3 vW; varying vec3 vN;
void main(){ vUv=uv; vCol=color; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `
precision highp float;
uniform sampler2D map; uniform float uMat, uEmisMat, uScroll, time, fogNear, fogFar, uGlow, uExp, uEmisK, uGrimeK; uniform vec3 fogColor; uniform vec4 uGrime;
uniform vec4 lPos[12]; uniform vec3 lCol[12];
varying vec2 vUv; varying vec3 vCol; varying vec3 vW; varying vec3 vN;
float gh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float gn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gh(i),gh(i+vec2(1.,0.)),f.x),mix(gh(i+vec2(0.,1.)),gh(i+vec2(1.,1.)),f.x),f.y); }
float gf(vec2 p){ return gn(p)*.55+gn(p*2.13+7.1)*.3+gn(p*4.71+3.3)*.15; }
void main(){
  vec2 uv=vUv+vec2(sin(time*.7+vUv.y*3.)*uScroll*.15, time*uScroll);
  vec4 t=texture2D(map,uv);
  // ---- grime: world-space dirt so walls and floors stop tiling: wall-foot filth, rust drips, stains, soot, wet patches ----
  float wet=0., gk=uGrime.x*uGrimeK;
  if(t.a>=0.75 && gk>0.){
    vec3 dirt=vec3(.23,.18,.12), rust=vec3(.5,.25,.1);
    float g=0.; vec3 gc=dirt;
    if(abs(vN.y)<0.5){
      float s=vW.x*abs(vN.z)+vW.z*abs(vN.x);
      float foot=1.-smoothstep(0.,0.35+0.9*gf(vec2(s*1.1,2.)),vW.y-0.05);              // filth creeping up from the floor
      float col=gn(vec2(s*4.3,.5)), drip=smoothstep(0.66,0.9,col)*(0.45+0.55*gn(vec2(s*4.3,vW.y*1.6)));
      drip*=smoothstep(0.2,1.,gn(vec2(s*.9,vW.y*.35+3.)));                                  // streaks start and stop at random heights
      float blot=smoothstep(0.52,0.78,gf(vec2(s,vW.y*1.3)*1.1));
      g=max(foot*0.85,blot*0.55); gc=dirt;
      float r=drip*uGrime.z; gc=mix(gc,rust,clamp(r*1.6,0.,1.)); g=max(g,drip*(0.35+0.45*uGrime.z));
    } else if(vN.y>0.5){
      float blot=smoothstep(0.45,0.8,gf(vW.xz*0.8)), oil=smoothstep(0.62,0.7,gf(vW.xz*0.33+11.));
      g=blot*0.6+oil*0.35;
      wet=uGrime.y*smoothstep(0.5,0.62,gf(vW.xz*0.27+5.));
    } else {
      g=uGrime.w*(0.4+0.6*smoothstep(0.35,0.75,gf(vW.xz*0.6)));                            // soot on ceilings
      gc=vec3(.08,.07,.06);
    }
    float sp=step(0.93,gh(floor(vW.xz*16.+vW.y*16.)))*0.4;                                      // pixel speckle
    t.rgb=mix(t.rgb,t.rgb*gc*2.2,clamp(g*gk,0.,0.92));
    t.rgb*=1.-sp*gk*0.5;
    t.rgb=mix(t.rgb,vec3(dot(t.rgb,vec3(.3,.59,.11)))*vec3(.9,.92,1.),clamp(g*gk*0.5,0.,1.));   // grime is desaturated
  }
  vec3 L=vCol;
  vec3 Ld=vec3(0.);
  for(int i=0;i<12;i++){ vec3 d=lPos[i].xyz-vW; float dl=length(d); float a=clamp(1.-dl/lPos[i].w,0.,1.); a*=a; float nd=max(dot(vN,d/max(dl,.001)),0.)*.8+.2; Ld+=lCol[i]*a*nd; }
  L+=Ld*(1.35+wet*1.4);
  float cd=length(cameraPosition-vW);
  L+=vec3(.09,.10,.12)*clamp(1.-cd/4.5,0.,1.);
  vec3 c=t.rgb*(1.-wet*0.45)*L*uExp;
  c+=wet*fogColor*1.6+wet*vCol*vec3(.25,.3,.4)*uExp*(0.6+0.4*gn(vW.xz*3.+time*.4));      // puddle sheen picks up the sector light
  // fog thins with height: tall skyline silhouettes stay crisp above the street murk
  float fog=smoothstep(fogNear,fogFar,cd)*(1.-0.4*clamp((vW.y-2.5)/16.,0.,1.));
  c=mix(c,fogColor,fog);
  float m=uMat;
  if(t.a<0.75){ float fl=0.85+0.15*sin(time*9.+vW.x*3.1+vW.z*1.7); c=t.rgb*(1.25+uGlow)*uEmisK*fl*(1.-fog*0.35); m=uEmisMat; }
  gl_FragColor=vec4(c,(m+.5)/32.);
}`
    });
  },

  spriteMaterial(tex, mat) {
    return new THREE.ShaderMaterial({
      uniforms: Object.assign({
        map: { value: tex }, uMat: { value: mat }, uLight: { value: new THREE.Vector3(1, 1, 1) }, uFlash: { value: 0 }, uFull: { value: 0 },
        time: this.time, fogColor: this.fog.color, fogNear: this.fog.near, fogFar: this.fog.far, uFlip: { value: 0 }, uAlpha: { value: 1 }, uExp: this.exposure,
        uRim: { value: new THREE.Vector3(0.3, 1, 0.6) }, uRimOn: { value: 0 }, uTex: { value: new THREE.Vector2(1.6 / 96, 1.6 / 192) },
        uCollapse: { value: 0 }, uSide: { value: 1 }, uRimAmb: this.rimAmb || (this.rimAmb = { value: new THREE.Vector3(0.10, 0.07, 0.12) })
      }, this.lightUniforms),
      vertexShader: `
uniform float uFlip, uCollapse, uSide; varying vec2 vUv; varying vec3 vW;
void main(){ vUv=vec2(uFlip>0.5?1.-uv.x:uv.x,uv.y);
  vec3 p=position;
  if(uCollapse>0.){ float c=uCollapse*uCollapse*(3.-2.*uCollapse); p.x+=uSide*p.y*0.55*c; p.y*=1.-0.72*c; p.y-=0.04*c; }
  vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `
precision highp float;
uniform sampler2D map; uniform float uMat, uFlash, uFull, time, fogNear, fogFar, uAlpha, uExp, uRimOn, uCollapse; uniform vec3 uLight, fogColor, uRim, uRimAmb; uniform vec2 uTex;
uniform vec4 lPos[12]; uniform vec3 lCol[12];
varying vec2 vUv; varying vec3 vW;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec4 t=texture2D(map,vUv);
  if(t.a<0.5) discard;
  t.rgb/=t.a;   // sprite textures are premultiplied + mipmapped (Sprites.tex)
  if(uAlpha<1. && h(floor(vUv*40.)+floor(time*30.))>uAlpha) discard;
  vec2 st=uTex*1.6;
  float a1=texture2D(map,vUv+vec2(st.x,0.)).a, a2=texture2D(map,vUv-vec2(st.x,0.)).a, a3=texture2D(map,vUv+vec2(0.,st.y)).a, a4=texture2D(map,vUv-vec2(0.,st.y)).a;
  float edge=1.-step(0.5,min(min(a1,a2),min(a3,a4)));
  if(uRimOn>0.5 && edge>0.5){ gl_FragColor=vec4(uRim*(0.85+0.15*sin(time*3.)),(3.+.5)/32.); return; }
  vec3 L=max(uLight,vec3(0.4)); vec3 Lr=vec3(0.);
  for(int i=0;i<12;i++){ vec3 d=lPos[i].xyz-vW; float dl=length(d); float a=clamp(1.-dl/lPos[i].w,0.,1.); L+=lCol[i]*a*a*1.3; float ar=clamp(1.-dl/(lPos[i].w*1.6),0.,1.); Lr+=lCol[i]*ar; }
  float cd=length(cameraPosition-vW);
  L+=vec3(.12)*clamp(1.-cd/4.,0.,1.);
  vec3 c=t.rgb*L*uExp*0.85;
  if(uFull>0.5) c=t.rgb*1.3;
  // rim light: silhouette edges catch nearby coloured light + the district's ambient neon
  float topk=0.6+0.4*smoothstep(0.3,0.9,vUv.y);
  c+=edge*(Lr*0.9+uRimAmb*(0.8+0.6*smoothstep(fogNear,fogFar,cd)))*topk*(1.-uFull);
  // actors resist fog so they stay readable at range
  c=mix(c,fogColor,smoothstep(fogNear,fogFar,cd)*(1.-uFull*0.6)*0.72);
  c=mix(c,vec3(1.,.97,.92)*1.25,uFlash);
  float m=uMat; if(uFlash>0.42 && uCollapse<=0.) m=10.;
  if(uCollapse>0.) c*=1.-0.35*uCollapse;
  gl_FragColor=vec4(c,(m+.5)/32.);
}`
    });
  },

  // ---------- particle system ----------
  initParticles(cap = 900) {
    const geo = new THREE.BufferGeometry();
    this.pCap = cap;
    this.pPos = new Float32Array(cap * 3); this.pCol = new Float32Array(cap * 3); this.pSize = new Float32Array(cap); this.pMat = new Float32Array(cap);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    geo.setAttribute('pcol', new THREE.BufferAttribute(this.pCol, 3));
    geo.setAttribute('psize', new THREE.BufferAttribute(this.pSize, 1));
    geo.setAttribute('pmat', new THREE.BufferAttribute(this.pMat, 1));
    this.particleMat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 30 }, fogColor: this.fog.color, fogNear: this.fog.near, fogFar: this.fog.far },
      vertexShader: `
attribute vec3 pcol; attribute float psize; attribute float pmat; uniform float uScale; varying vec3 vC; varying float vM; varying float vD;
void main(){ vC=pcol; vM=pmat; vec4 mv=modelViewMatrix*vec4(position,1.); vD=-mv.z; float ps=psize*uScale/max(-mv.z,.01);
  if(pmat>9.5 && pmat<10.5) ps=min(ps,uScale*0.07);   // glowing shots / sparks: a shot leaving the muzzle is no longer a screen-sized block
  gl_PointSize=max(1.,ps); gl_Position=projectionMatrix*mv; if(psize<=0.) gl_Position=vec4(9.,9.,9.,1.); }`,
      fragmentShader: `
precision highp float; uniform vec3 fogColor; uniform float fogNear, fogFar; varying vec3 vC; varying float vM; varying float vD;
void main(){ vec3 c=vC; if(vM<9.5 || vM>10.5) c=mix(c,fogColor,smoothstep(fogNear,fogFar,vD));
  else { vec2 q=gl_PointCoord-.5; float r=dot(q,q)*4.; if(r>1.) discard; c=mix(c,vec3(1.),smoothstep(.35,0.,r)*.75); }   // round, white-hot core
  gl_FragColor=vec4(c,(vM+.5)/32.); }`
    });
    this.particles = new THREE.Points(geo, this.particleMat);
    this.particles.frustumCulled = false;
    this.resize();
  },

  // FX knobs decay here (R.render runs in every state). desat is owned by its setters and is not decayed.
  decayFx(dt) {
    FX.flash = Math.max(0, FX.flash - dt * 3.2);
    FX.chroma = Math.max(0, FX.chroma - dt * 2.2);
    FX.warp = Math.max(0, FX.warp - dt * 1.6);
    FX.vignette = Math.max(0, FX.vignette - dt * 0.8);
  },
  // FX quality 0 low / 1 default / 2 high. Source of truth is R.quality; Game.settings.quality (or legacy .fx) is adopted once at start.
  setQuality(q) { q = +q; this.quality = clamp(isFinite(q) ? Math.round(q) : 1, 0, 2); this._qInit = true; return this.quality; },
  getQuality() {
    if (!this._qInit && typeof Game !== 'undefined' && Game.settings) {
      const s = Game.settings, v = s.quality !== undefined ? s.quality : s.fx;
      this._qInit = true; if (v !== undefined) this.setQuality(v);
    }
    const q = this.quality | 0; return q < 0 ? 0 : q > 2 ? 2 : q;
  },
  // screen-space position of a world point (three coords) -> [u, v, inFront]
  _proj(x, y, z, out) {
    const v = this._pv || (this._pv = new THREE.Vector3());
    v.set(x, y, z).project(this.camera);
    out[0] = v.x * 0.5 + 0.5; out[1] = v.y * 0.5 + 0.5; out[2] = v.z < 1 ? 1 : 0;
    return out;
  },
  // pick light sources for the volumetric pass and the radial light shafts
  updateAtmos(q) {
    const cu = this.cellMat.uniforms, cam = this.camera, cp = cam.position;
    const e = cam.matrixWorld.elements;
    const tY = Math.tan(cam.fov * Math.PI / 360), tX = tY * cam.aspect;
    cu.uCamPos.value.copy(cp); cu.uCamF.value.set(-e[8], -e[9], -e[10]); cu.uCamR.value.set(e[0] * tX, e[1] * tX, e[2] * tX); cu.uCamU.value.set(e[4] * tY, e[5] * tY, e[6] * tY);
    const G = typeof Game !== 'undefined' ? Game : null;
    cu.uFloorY.value = G && G.player && !G.preview ? G.player.z : cp.y - 0.7;
    const lvl = G && G.level && G.level.def;
    const hz = (lvl && this.haze[lvl.id]) || null;
    if (hz) cu.uHaze.value.set(hz[0], hz[1], hz[2]);
    else if (lvl && lvl.sky) { const c = new THREE.Color(lvl.sky.glow || 0x401838); cu.uHaze.value.set(c.r * 0.8, c.g * 0.8, c.b * 0.8); }
    else { const c = this.fog.color.value; cu.uHaze.value.set(c.r * 5 + 0.04, c.g * 5 + 0.04, c.b * 5 + 0.05); }
    cu.uHazeK.value = 0.8 + (q === 2 ? 0.1 : 0);
    if (this.rimAmb) { const h = cu.uHaze.value; this.rimAmb.value.set(0.05 + h.x * 0.55, 0.05 + h.y * 0.55, 0.06 + h.z * 0.55); }
    // volumetric lights: all dynamic lights (12 slots) + nearest static lamps
    let n = 0;
    const VL = this.volL, VC = this.volC;
    for (let i = 0; i < this.NL && n < this.NVL; i++) {
      const c = this.lights.col[i]; if (c.x + c.y + c.z < 0.01) continue;
      // a light at the camera (your own muzzle flash, a shot just leaving the barrel) would fog the whole screen: fade it in from 1 to 3 m
      const lp = this.lights.pos[i], ld = Math.hypot(lp.x - cp.x, lp.y - cp.y, lp.z - cp.z), lk = 0.6 * clamp((ld - 1) / 2, 0, 1); if (lk <= 0) continue;
      VL[n].copy(lp); VL[n].w = Math.max(1.2, VL[n].w * 0.8); VC[n].set(c.x * lk, c.y * lk, c.z * lk); n++;
    }
    if (G && G.level && this._volLevel !== G.level) this.buildVolStatic(G.level);
    const st = this.volStatic;
    if (st.length) {
      for (const s of st) { const dx = s.x - cp.x, dz = s.z - cp.z; s.d = dx * dx + dz * dz; }
      st.sort((a, b) => a.d - b.d);
      const fl = this.fog.far.value;
      for (let i = 0; i < st.length && n < this.NVL; i++) {
        const s = st[i]; if (s.d > fl * fl) break;
        const fk = 0.75 + 0.25 * Math.sin(this.time.value * (s.fl || 0) + i);
        VL[n].set(s.x, s.y, s.z, s.r); VC[n].set(s.c[0] * s.k * fk, s.c[1] * s.k * fk, s.c[2] * s.k * fk); n++;
      }
    }
    for (; n < this.NVL; n++) { VL[n].set(0, -999, 0, 0.001); VC[n].set(0, 0, 0); }
    cu.uVolK.value = q === 0 ? 0.035 : 0.05;
    // radial shafts: sky source (moon / lightning) + the strongest nearby dynamic light
    const su = this.shaftMat.uniforms; su.uAsp.value = cam.aspect;
    su.uS0.value.set(0, 0, 0); su.uS1.value.set(0, 0, 0);
    if (q === 0) return false;
    const P = this._pp || (this._pp = [0, 0, 0]);
    let on = false;
    if (this.skyMesh && this.skyMesh.parent === this.scene && lvl && lvl.sky) {
      const m = this.skyMat.uniforms;
      const d = this._lit > 0.05 ? this._litDir : m.uMoonDir.value;
      this._proj(cp.x + d.x * 300, cp.y + d.y * 300, cp.z + d.z * 300, P);
      if (P[2]) {
        const off = Math.max(0, Math.max(Math.abs(P[0] - 0.5), Math.abs(P[1] - 0.5)) - 0.5);
        const k = Math.max(0, 1 - off * 2.2);
        if (k > 0) { su.uS0.value.set(P[0], P[1], (this._lit > 0.05 ? 1.1 + this._lit * 2.2 : 0.75) * k); if (this._lit > 0.05) su.uC0.value.set(0.8, 0.85, 1.2); else { const mc = m.uMoonCol.value; su.uC0.value.set(mc.r * 1.3, mc.g * 1.3, mc.b * 1.3); } on = true; }
      }
    }
    let best = -1, bk = 0;
    for (let i = 0; i < this.NL; i++) { const c = this.lights.col[i], lp = this.lights.pos[i], k = (c.x + c.y + c.z) * lp.w; if (k > bk && lp.w > 2.5 && Math.hypot(lp.x - cp.x, lp.y - cp.y, lp.z - cp.z) > 2) { bk = k; best = i; } }
    if (best >= 0 && bk > 6) {
      const L = this.lights.pos[best], c = this.lights.col[best];
      this._proj(L.x, L.y, L.z, P);
      if (P[2] && P[0] > -0.3 && P[0] < 1.3 && P[1] > -0.3 && P[1] < 1.3) { su.uS1.value.set(P[0], P[1], Math.min(1.6, bk / 18)); su.uC1.value.set(Math.min(1.5, c.x * 0.5), Math.min(1.5, c.y * 0.5), Math.min(1.5, c.z * 0.5)); on = true; }
    }
    return on;
  },
  render() {
    const now = performance.now(); const rdt = Math.min(0.1, (now - (this._last || now)) / 1000); this._last = now;
    this.decayFx(rdt);
    const q = this.getQuality();
    if (typeof Fx !== 'undefined' && Fx.frame) Fx.frame(rdt);
    // lightning: Game.flashSky (set by weather/thunder) lights the clouds and throws a shaft
    const fs = typeof Game !== 'undefined' ? (Game.flashSky || 0) : 0;
    if (fs > this._prevFlash + 0.3) { this._litA = Math.random() * TAU; this._litDir = new THREE.Vector3(Math.cos(this._litA), 0.28, Math.sin(this._litA)).normalize(); }
    this._prevFlash = fs;
    this._lit = Math.max(0, fs) * (0.6 + 0.4 * Math.sin(now * 0.05) * Math.sin(now * 0.031));
    if (this.skyMat) { this.skyMat.uniforms.uLit.value = this._lit; this.skyMat.uniforms.uLitA.value = this._litA; }
    const r = this.renderer;
    r.setRenderTarget(this.target);
    r.clear();
    r.render(this.scene, this.camera);
    if (typeof VM !== 'undefined' && VM.scene && VM.visible) { r.autoClear = false; VM.cam.aspect = this.camera.aspect; VM.cam.updateProjectionMatrix(); r.render(VM.scene, VM.cam); r.autoClear = true; }
    const shOn = this.updateAtmos(q);
    // glow: bright pass -> separable blur (taps / spread by quality)
    this.pass(this.brightMat, this.bright);
    const bu = this.blurMat.uniforms;
    this.blurMat.defines.TAPS !== [3, 4, 6][q] && (this.blurMat.defines.TAPS = [3, 4, 6][q], this.blurMat.needsUpdate = true);
    bu.uSpread.value = [1.3, 1.5, 1.6][q];
    bu.uSrc.value = this.bright.texture; bu.uDir.value.set(1, 0); this.pass(this.blurMat, this.blurT);
    bu.uSrc.value = this.blurT.texture; bu.uDir.value.set(0, 1); this.pass(this.blurMat, this.bloom);
    // streak: wide horizontal-only blur of the bright buffer (quality 1+)
    if (q > 0) { bu.uSpread.value = q === 2 ? 4.2 : 3.4; bu.uSrc.value = this.bright.texture; bu.uDir.value.set(1, 0); this.pass(this.blurMat, this.streak); }
    this.cellMat.uniforms.uStreakK.value = q > 0 ? 0.9 : 0;
    if (q === 2) { bu.uSpread.value = 2.6; bu.uSrc.value = this.bloom.texture; bu.uDir.value.set(1, 0); this.pass(this.blurMat, this.blurT); bu.uSrc.value = this.blurT.texture; bu.uDir.value.set(0, 1); this.pass(this.blurMat, this.bloom); }
    const cu = this.cellMat.uniforms;
    cu.uShaftOn.value = shOn ? 1 : 0;
    if (shOn) { const st = q === 2 ? 22 : 14; if (this.shaftMat.defines.STEPS !== st) { this.shaftMat.defines.STEPS = st; this.shaftMat.needsUpdate = true; } this.pass(this.shaftMat, this.shaft); }
    cu.uBloomK.value = q === 0 ? 0.8 : 1;
    cu.uSolid.value = this.solid; cu.uRain.value = this.rain;
    cu.uOut.value = 0; this.pass(this.cellMat, this.cellA);
    cu.uOut.value = 1; this.pass(this.cellMat, this.cellB);
    const u = this.post.uniforms;
    u.uTint.value.set(this.tint[0], this.tint[1], this.tint[2]); u.uTintAmt.value = this.tintAmt;
    u.uDesat.value = clamp(FX.desat || 0, 0, 1); u.uFlash.value = clamp(FX.flash || 0, 0, 1.2); const fc = FX.flashCol || [1, 1, 1]; u.uFlashCol.value.set(fc[0], fc[1], fc[2]);
    u.uChroma.value = clamp(FX.chroma || 0, 0, 1.5); u.uVig.value = clamp(FX.vignette || 0, 0, 1); u.uWarp.value = clamp(FX.warp || 0, 0, 1);
    this.pass(this.post, null);
  },

  // ---------- procedural textures ----------
  canvasTex(w, h, draw, opts = {}) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d', { willReadFrequently: true });   // markEmissive and applyArtTextures read these back
    draw(g, w, h);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    t.premultiplyAlpha = false;
    t._canvas = cv;
    return t;
  },

  buildTextures() {
    const T = this.textures;
    const noise = (g, w, h, base, amt, seed, sz = 2) => {
      const r = mulberry(seed);
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += sz) for (let x = 0; x < w; x += sz) {
        const v = (r() - 0.5) * amt; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(x, y, sz, sz);
      }
    };
    const emis = (g, x, y, w, h, col) => { g.fillStyle = col; g.globalAlpha = 1; g.fillRect(x, y, w, h); }; // caller sets alpha via imagedata
    // Apply emissive alpha (0.5) to pixels matching a predicate
    const markEmissive = (g, w, h, pred) => {
      const id = g.getImageData(0, 0, w, h), d = id.data;
      for (let i = 0; i < d.length; i += 4) if (pred(d[i], d[i + 1], d[i + 2])) d[i + 3] = 128;
      g.putImageData(id, 0, 0);
    };
    T.concrete = this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, '#77787a', 0.35, 11);
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 31, 64, 2); g.fillRect(31, 0, 2, 31); g.fillRect(12, 33, 2, 31);
      g.strokeStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.moveTo(40, 40); g.lineTo(46, 50); g.lineTo(44, 60); g.stroke();
      g.fillStyle = 'rgba(60,30,20,.35)'; g.fillRect(0, 54, 64, 10);
    });
    T.brick = this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, '#6b3a2c', 0.3, 12);
      g.fillStyle = 'rgba(20,10,8,.8)';
      for (let y = 0; y < 64; y += 8) { g.fillRect(0, y, 64, 2); for (let x = (y / 8) % 2 ? 0 : 8; x < 64; x += 16) g.fillRect(x, y, 2, 8); }
      g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, 48, 64, 16);
    });
    T.metal = this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, '#5d6670', 0.2, 13);
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, 64, 2); g.fillRect(0, 0, 2, 64); g.fillRect(0, 32, 64, 2);
      g.fillStyle = 'rgba(255,255,255,.35)'; for (const [x, y] of [[6, 6], [58, 6], [6, 38], [58, 38], [6, 26], [58, 26]]) g.fillRect(x, y, 3, 3);
      g.fillStyle = 'rgba(0,0,0,.3)'; for (let x = 10; x < 56; x += 6) g.fillRect(x, 44, 3, 14);
    });
    T.tech = this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, '#2d3540', 0.2, 14);
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, 64, 3); g.fillRect(0, 61, 64, 3);
      g.fillStyle = '#20e0ff'; g.fillRect(4, 20, 56, 3); g.fillStyle = '#ff3c8c'; g.fillRect(4, 44, 20, 2);
      g.fillStyle = '#40ff90'; for (let i = 0; i < 6; i++) g.fillRect(30 + i * 5, 42, 3, 6);
      markEmissive(g, w, h, (r, gg, b) => (b > 200 && gg > 180) || (r > 220 && b > 100) || (gg > 220 && r < 100));
    });
    T.helix = this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, '#9aa0a8', 0.16, 15);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, 64, 2); g.fillRect(0, 0, 2, 64);
      g.fillStyle = '#18d8ff'; g.fillRect(0, 50, 64, 3);
      markEmissive(g, w, h, (r, gg, b) => b > 230 && r < 60);
    });
    T.sewer = this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, '#3d4a38', 0.35, 16);
      g.fillStyle = 'rgba(10,15,8,.8)';
      for (let y = 0; y < 64; y += 10) { g.fillRect(0, y, 64, 2); for (let x = (y / 10) % 2 ? 4 : 14; x < 64; x += 20) g.fillRect(x, y, 2, 10); }
      g.fillStyle = 'rgba(80,140,40,.5)'; for (let i = 0; i < 9; i++) g.fillRect(i * 7 + 2, 50 + (i % 3) * 3, 3, 14);
    });
    T.bloom = this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, '#3a2440', 0.4, 17);
      const r = mulberry(99);
      for (let i = 0; i < 26; i++) { g.fillStyle = r() > .5 ? '#5a2f62' : '#2d4a2a'; g.beginPath(); g.arc(r() * 64, r() * 64, 3 + r() * 7, 0, TAU); g.fill(); }
      for (let i = 0; i < 10; i++) { g.fillStyle = '#a8ff3c'; g.fillRect(Math.floor(r() * 60), Math.floor(r() * 60), 3, 3); }
      markEmissive(g, w, h, (rr, gg, b) => gg > 240 && rr > 150 && b < 90);
    });
    const building = (seed, base, lit) => this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, base, 0.25, seed);
      const r = mulberry(seed * 7);
      g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 0, 64, 4);
      for (let y = 10; y < 60; y += 26) for (let x = 4; x < 64; x += 16) {
        const on = r() < 0.45;
        g.fillStyle = on ? pick(lit) : '#0c0e12';
        g.fillRect(x, y, 10, 16);
        g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x + 4, y, 2, 16);
      }
      markEmissive(g, w, h, (rr, gg, b) => rr + gg + b > 420);
    });
    T.bldA = building(21, '#596070', ['#ffc45a', '#ffb347', '#fff1b0']);
    T.bldB = building(22, '#465468', ['#5af0ff', '#9effff', '#ffc45a']);
    T.bldC = building(23, '#665258', ['#ff6fb5', '#ffc45a', '#ffd9a0']);
    const sign = (word, col, bg = '#120814') => this.canvasTex(128, 64, (g, w, h) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.strokeStyle = col; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10);
      g.fillStyle = col; g.font = 'bold 30px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(word, w / 2, h / 2 + 2);
      markEmissive(g, w, h, (r, gg, b) => r + gg + b > 260);
    });
    T.signClinic = sign('CLINIC', '#40ff9a'); T.signBar = sign('BAR', '#ff4fb0'); T.signNoodle = sign('NOODLE', '#ffb340');
    T.signGuns = sign('GUNS', '#ff5040'); T.signArmor = sign('ARMOR', '#40c8ff'); T.signHelix = sign('HELIX', '#30e8ff', '#0a1418');
    T.signWard = sign('WARD', '#ffd040'); T.signOpen = sign('OPEN 24', '#ff4fb0'); T.signFix = sign('FIXER', '#c070ff');
    T.signDanger = sign('DANGER', '#ff3030'); T.signRot = sign('ROT', '#a8ff3c');
    T.door = this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, '#4a5058', 0.2, 31);
      g.fillStyle = '#1a1c20'; g.fillRect(31, 0, 2, 64);
      for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#d8b020' : '#141414'; g.beginPath(); g.moveTo(i * 8, 64); g.lineTo(i * 8 + 8, 64); g.lineTo(i * 8 + 16, 54); g.lineTo(i * 8 + 8, 54); g.fill(); }
      g.fillStyle = '#30ff70'; g.fillRect(26, 12, 12, 4);
      markEmissive(g, w, h, (r, gg, b) => gg > 240 && r < 80);
    });
    T.doorLocked = this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, '#4a3a3a', 0.2, 32);
      g.fillStyle = '#1a1c20'; g.fillRect(31, 0, 2, 64);
      for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#d02020' : '#141414'; g.fillRect(i * 8, 54, 8, 10); }
      g.fillStyle = '#ff2020'; g.fillRect(26, 12, 12, 4);
      markEmissive(g, w, h, (r, gg, b) => r > 240 && gg < 60);
    });
    T.asphalt = this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, '#2e3033', 0.3, 41);
      g.fillStyle = 'rgba(220,200,90,.55)'; g.fillRect(30, 4, 4, 24);
      g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(12, 48, 7, 0, TAU); g.fill();
    });
    T.sidewalk = this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, '#55585c', 0.25, 42);
      g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 0, 64, 2); g.fillRect(0, 0, 2, 64); g.fillRect(32, 0, 2, 64); g.fillRect(0, 32, 64, 2);
    });
    T.tile = this.canvasTex(64, 64, (g, w, h) => {
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#8c9294' : '#5a5e62'; g.fillRect(x * 16, y * 16, 16, 16); }
      noise(g, 0, 0, 'transparent', 0, 1);
      g.fillStyle = 'rgba(60,20,20,.35)'; g.beginPath(); g.arc(40, 22, 9, 0, TAU); g.fill();
    });
    T.grate = this.canvasTex(64, 64, (g, w, h) => {
      g.fillStyle = '#111416'; g.fillRect(0, 0, 64, 64);
      g.fillStyle = '#6a7278'; for (let i = 0; i < 64; i += 8) { g.fillRect(i, 0, 3, 64); g.fillRect(0, i, 64, 3); }
    });
    T.wood = this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, '#5a4028', 0.3, 51);
      g.fillStyle = 'rgba(0,0,0,.5)'; for (let y = 0; y < 64; y += 16) g.fillRect(0, y, 64, 2);
    });
    T.crate = this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, '#6b5a2e', 0.25, 52);
      g.strokeStyle = '#2a2210'; g.lineWidth = 5; g.strokeRect(3, 3, 58, 58); g.beginPath(); g.moveTo(3, 3); g.lineTo(61, 61); g.stroke();
    });
    T.water = this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, '#1a3048', 0.25, 61, 4);
      g.strokeStyle = 'rgba(120,180,220,.5)'; g.lineWidth = 2;
      for (let y = 6; y < 64; y += 14) { g.beginPath(); for (let x = 0; x <= 64; x += 4) g.lineTo(x, y + Math.sin(x / 6 + y) * 2); g.stroke(); }
    });
    T.sludge = this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, '#2c5a10', 0.35, 62, 4);
      const r = mulberry(5);
      for (let i = 0; i < 4; i++) { g.fillStyle = '#b8ff40'; g.beginPath(); g.arc(r() * 64, r() * 64, 1.2 + r() * 1.8, 0, TAU); g.fill(); }
      markEmissive(g, w, h, (rr, gg, b) => gg > 240);
    });
    T.ceil = this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, '#3a3c40', 0.2, 71);
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, 64, 3); g.fillRect(0, 0, 3, 64);
      g.fillStyle = '#e8f0ff'; g.fillRect(26, 29, 12, 5);
      markEmissive(g, w, h, (r, gg, b) => r > 220 && b > 240);
    });
    T.ceilDark = this.canvasTex(64, 64, (g, w, h) => {
      noise(g, w, h, '#26282c', 0.25, 72);
      g.fillStyle = '#16181b'; g.fillRect(0, 20, 64, 10); g.fillRect(0, 44, 64, 6);
    });
    T.carpet = this.canvasTex(64, 64, (g, w, h) => { noise(g, w, h, '#4a2030', 0.25, 81); g.fillStyle = 'rgba(255,200,80,.25)'; g.fillRect(0, 0, 64, 3); g.fillRect(0, 32, 64, 3); });
    T.hazard = this.canvasTex(64, 64, (g, w, h) => {
      g.fillStyle = '#141414'; g.fillRect(0, 0, 64, 64);
      for (let i = -8; i < 16; i++) { g.fillStyle = '#c8a018'; g.beginPath(); g.moveTo(i * 8, 64); g.lineTo(i * 8 + 4, 64); g.lineTo(i * 8 + 68, 0); g.lineTo(i * 8 + 64, 0); g.fill(); }
    });
    T.screen = this.canvasTex(64, 64, (g, w, h) => {
      g.fillStyle = '#101418'; g.fillRect(0, 0, 64, 64);
      g.fillStyle = '#062a18'; g.fillRect(6, 6, 52, 36);
      g.fillStyle = '#40ff80'; for (let y = 10; y < 40; y += 5) g.fillRect(9, y, 10 + ((y * 7) % 34), 2);
      markEmissive(g, w, h, (r, gg, b) => gg > 240);
    });
    T.skyline = null;
    if (typeof Art !== 'undefined' && Art.loaded) this.applyArtTextures();
  },
  // Retro Diffusion surface tiles (tex_<name>) replace the procedural canvases; pixels the procedural texture marked
  // emissive (alpha < 255: lit windows, light strips, glowing slime) are copied back on top, so lights keep glowing
  applyArtTextures() {
    if (typeof Art === 'undefined' || !Art.on) return;
    for (const k in this.textures) {
      const t = this.textures[k], im = Art.img['tex_' + k];
      if (!t || !t._canvas || t._art || !Art.ok(im)) continue;
      const cv = t._canvas, g = cv.getContext('2d'), W = cv.width, H = cv.height;
      const old = g.getImageData(0, 0, W, H);
      g.imageSmoothingEnabled = false; g.clearRect(0, 0, W, H); g.drawImage(im, 0, 0, W, H);
      const nu = g.getImageData(0, 0, W, H), a = old.data, b = nu.data;
      for (let i = 0; i < a.length; i += 4) if (a[i + 3] < 255) { b[i] = a[i]; b[i + 1] = a[i + 1]; b[i + 2] = a[i + 2]; b[i + 3] = a[i + 3]; }
      g.putImageData(nu, 0, 0); t._art = true;
      // the generated tiles carry fine detail: mipmap them so distant floors don't sparkle (close up stays crisp pixels)
      t.generateMipmaps = true; t.minFilter = THREE.NearestMipmapLinearFilter; t.needsUpdate = true;
    }
  },

  // ---------- sky dome: storm clouds lit from below by the city, moon, lightning, procedural far skyline ----------
  makeSky(opts) {
    const geo = new THREE.SphereGeometry(400, 32, 16);
    const md = opts.moon || [-0.55, 0.3, -0.78];
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: {
        time: this.time, top: { value: new THREE.Color(opts.top) }, bot: { value: new THREE.Color(opts.bot) }, cityCol: { value: new THREE.Color(opts.city || 0x1a1e28) },
        winCol: { value: new THREE.Color(opts.win || 0xffb040) }, glow: { value: new THREE.Color(opts.glow || 0x401030) },
        uMoonDir: { value: new THREE.Vector3(md[0], md[1], md[2]).normalize() }, uMoonCol: { value: new THREE.Color(opts.moonCol || 0xffe2b0) },
        uLit: { value: 0 }, uLitA: { value: 0 }, uClouds: { value: opts.clouds ?? 1 }
      },
      vertexShader: `varying vec3 vD; void main(){ vD=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }`,
      fragmentShader: `
precision highp float; uniform float time, uLit, uLitA, uClouds; uniform vec3 top, bot, cityCol, winCol, glow, uMoonDir, uMoonCol; varying vec3 vD;
float h(float x){ return fract(sin(x*127.1)*43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y); }
float fbm(vec2 p){ float s=0., a=0.5; for(int i=0;i<4;i++){ s+=vn(p)*a; p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
void main(){
  float a=atan(vD.z,vD.x); float e=vD.y;
  // dramatic gradient: deep zenith -> bruised mid sky -> hot polluted horizon band (normalised so dim level palettes still read)
  vec3 gN=glow/max(max(glow.r,max(glow.g,glow.b)),0.02);
  vec3 c=mix(bot*1.3+gN*0.10,top+gN*0.035,smoothstep(-0.02,0.55,e));
  c+=gN*(0.42*exp(-max(e,0.)*6.)+0.12*exp(-max(e,0.)*1.8));
  c+=winCol*0.10*exp(-max(e,0.)*12.);
  float md=dot(vD,uMoonDir);
  float m=0.;
  // stars, hidden by clouds below
  vec2 sp=floor(vec2(a*80.,e*80.)); float star=(e>0.25 && h2(sp)>0.994)?(0.6+0.4*sin(time*2.+h2(sp)*50.)):0.;
  // moon: hard disk + halo
  float disk=smoothstep(0.9986,0.9991,md);
  c+=uMoonCol*(pow(max(md,0.),90.)*0.45+pow(max(md,0.),10.)*0.07);
  // two cloud decks projected on a plane; undersides glow with the city, edges catch the moon
  float cl=0.; vec3 ccol=vec3(0.);
  if(e>-0.04 && uClouds>0.){
    float pe=max(e,0.)+0.1; vec2 p=vD.xz/pe;
    float n1=fbm(p*0.55+vec2(time*0.010,time*0.004));
    float n2=fbm(p*1.6+vec2(-time*0.018,time*0.009)+7.3);
    float dens=n1*0.7+n2*0.3;
    cl=smoothstep(0.33,0.58,dens)*uClouds*smoothstep(-0.04,0.06,e);
    float lowk=1.-smoothstep(0.0,0.5,e);
    vec3 under=gN*(0.16+0.42*lowk)+winCol*0.12*lowk+vec3(0.03,0.03,0.045);
    float shade=smoothstep(0.35,0.75,n2);                          // billows: lit undersides vs dark tops
    ccol=top*0.6+under*(0.25+1.25*shade)+uMoonCol*0.22*pow(max(md,0.),5.)*(0.4+n2);
    // lightning lights the cloud deck around the strike, flickering through the layers
    float da=abs(mod(a-uLitA+3.14159,6.28318)-3.14159);
    float lf=uLit*(0.3+0.7*exp(-da*da*2.5));
    ccol+=vec3(0.72,0.78,1.0)*lf*(0.4+1.2*n2)*1.6;
    float thin=smoothstep(0.55,0.42,dens);   // thin edges glow brighter (silver lining)
    ccol+=uMoonCol*0.25*thin*pow(max(md,0.),3.);
  }
  c=mix(c+vec3(star)*0.8+uMoonCol*disk*1.3,ccol,cl*0.9);
  if(disk>0.5 && cl<0.35) m=0.;
  c+=vec3(0.55,0.62,1.)*uLit*0.12;
  // lightning bolt
  if(uLit>0.35){ float da=mod(a-uLitA+3.14159,6.28318)-3.14159; float j=(vn(vec2(e*22.,uLitA*9.))-.5)*0.06+(vn(vec2(e*70.,uLitA*3.))-.5)*0.02;
    if(abs(da-j)<0.0035+0.004*(1.-e) && e>0.0 && e<0.42){ c=vec3(0.9,0.92,1.)*1.2; m=10.; } }
  // far skyline: 3 layers
  for(int L=0;L<3;L++){
    float fl=float(L); float n=60.+fl*40.; float id=floor(a*n/6.2831); float bh=0.04+h(id+fl*31.)*(0.22-fl*0.05) ;
    if(h(id*1.7+fl)>0.85) bh+=0.12;
    if(e<bh && e>-0.3){
      vec3 bc=cityCol*(0.45+fl*0.25)+glow*0.25*(1.-fl*0.3);
      float wx=fract(a*n/6.2831*4.); float wy=fract(e*90.);
      if(wx>.35&&wx<.75&&wy>.4&&h2(vec2(floor(a*n/6.2831*4.),floor(e*90.))+fl)>0.78) { bc=winCol*(0.55+fl*0.2); m=4.; }
      else m=1.;
      // antenna lights
      if(e>bh-0.006 && h(id*3.3)>0.7 && fract(time*.5+h(id))>.5){ bc=vec3(1.,.2,.2); m=3.; }
      bc+=vec3(0.5,0.55,0.8)*uLit*0.25*(1.-fl*0.25);
      c=bc;
    }
  }
  gl_FragColor=vec4(c,(m+.5)/32.);
}`
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = -10;
    mesh.frustumCulled = false;
    this.skyMat = mat; this.skyMesh = mesh;
    return mesh;
  },
  // static light sources (lamps, fires, light pools, signs) for the volumetric fog pass
  buildVolStatic(L) {
    const out = [];
    if (!L || !L.def) { this.volStatic = out; return; }
    const def = L.def;
    const add = (x, y, h, col, r, k, fl) => {
      const t = L.T(Math.floor(x), Math.floor(y)); const f = L.floorAt(x, y);
      let z = f + h; if (t && t.c !== null && t.c !== undefined && !t.solid) z = Math.min(z, t.c - 0.15);
      const c = hexToArr(col), mx = Math.max(c[0], c[1], c[2], 0.01); out.push({ x, y: z, z: y, c: [c[0] / mx, c[1] / mx, c[2] / mx], r, k: k * (0.45 + 0.55 * mx), fl: fl || 0, d: 0 });
    };
    for (const p of def.pools || []) add(p[0] + 0.5, p[1] + 0.5, 2.3, p[3], Math.min(4, p[2] * 0.8), 0.9);
    for (const mk of L.marks) if (mk.m.light) add(mk.x + 0.5, mk.y + 0.5, mk.m.prop === 'fire' ? 0.5 : mk.m.prop === 'lamp' ? 1.5 : 1.2, mk.m.light, (mk.m.r || 3) * 0.7, mk.m.prop === 'fire' ? 1.5 : 1.1, mk.m.prop === 'fire' ? 13 : 0);
    if (typeof SIGN_COLS !== 'undefined') for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const t = L.T(x, y); if (!(t.solid && t.wall && t.wall.startsWith('sign'))) continue;
      // put the glow on the open side of the sign
      let ox = 0, oy = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = L.T(x + dx, y + dy); if (!n.solid) { ox = dx * 0.75; oy = dy * 0.75; break; } }
      if (!ox && !oy) continue;
      add(x + 0.5 + ox, y + 0.5 + oy, 1.9, SIGN_COLS[t.wall] || 0x402040, 2.2, 0.75);
    }
    this.volStatic = out; this._volLevel = L;
  },
};
