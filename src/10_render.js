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
  cols: 160, rows: 56, ovA: null, ovB: null, ovDataA: null, ovDataB: null, dpr: 1,
  lights: { pos: [], col: [] }, time: { value: 0 }, solid: 0, rain: 0, tint: [1, 0, 0], tintAmt: 0,
  fog: { color: { value: new THREE.Color(0, 0, 0) }, near: { value: 4 }, far: { value: 22 } }, exposure: { value: 2.6 },
  textures: {},

  init() {
    const canvas = document.getElementById('c');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = true;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.05, 600);
    this.camera.rotation.order = 'YXZ';
    for (let i = 0; i < 8; i++) { this.lights.pos.push(new THREE.Vector4(0, -100, 0, 0.001)); this.lights.col.push(new THREE.Vector3(0, 0, 0)); }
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
    const div = [200, 255, 320][det] || 255; this._det = det;
    let cellW = clamp(W / div, 3.8, 9);
    let cols = Math.round(W / cellW);
    let rows = Math.round(H / (cellW * 1.72));
    cols = clamp(cols, 120, 420); rows = clamp(rows, 40, 160);
    this.cols = cols; this.rows = rows;
    this.camera.aspect = W / H; this.applyFov();
    if (this.target) this.target.dispose();
    this.target = new THREE.WebGLRenderTarget(cols * 2, rows * 2, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, depthBuffer: true, format: THREE.RGBAFormat, type: THREE.UnsignedByteType });
    this.target.depthTexture = new THREE.DepthTexture(cols * 2, rows * 2, THREE.UnsignedIntType);
    this.target.depthTexture.magFilter = this.target.depthTexture.minFilter = THREE.NearestFilter;
    // UI grid: target ~150 columns, never smaller than 8px cells (readable), capped at 14px
    const ucw = clamp(W / 124, 9.5, 17);
    const ucols = clamp(Math.round(W / ucw), 96, 200), urows = clamp(Math.round(H / (ucw * 1.8)), 34, 72);
    this.ucols = ucols; this.urows = urows;
    this.ovDataA = new Uint8Array(ucols * urows * 4);
    this.ovDataB = new Uint8Array(ucols * urows * 4);
    if (this.ovA) { this.ovA.dispose(); this.ovB.dispose(); }
    this.ovA = new THREE.DataTexture(this.ovDataA, ucols, urows, THREE.RGBAFormat);
    this.ovB = new THREE.DataTexture(this.ovDataB, ucols, urows, THREE.RGBAFormat);
    this.post.uniforms.uUGrid.value.set(ucols, urows);
    for (const t of [this.ovA, this.ovB]) { t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; }
    const u = this.post.uniforms;
    u.uScene.value = this.target.texture; u.uDepth.value = this.target.depthTexture; u.uNF.value.set(this.camera.near, this.camera.far); u.uOvA.value = this.ovA; u.uOvB.value = this.ovB;
    u.uGrid.value.set(cols, rows);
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
    this.post = new THREE.ShaderMaterial({
      uniforms: {
        uScene: { value: null }, uOvA: { value: null }, uOvB: { value: null }, uAtlas: { value: this.atlas }, uRamp: { value: this.ramp },
        uGrid: { value: new THREE.Vector2(160, 56) }, uTime: this.time, uSolid: { value: 0 }, uRain: { value: 0 },
        uTint: { value: new THREE.Vector3(1, 0, 0) }, uTintAmt: { value: 0 }, uBright: { value: 1 }, uGlitch: { value: 0 },
        uDepth: { value: null }, uNF: { value: new THREE.Vector2(0.05, 600) }, uUGrid: { value: new THREE.Vector2(150, 48) }, uEdge: { value: 1 }, uFogFar: this.fog.far, uFogNear: this.fog.near, uFogCol: this.fog.color, uRead: { value: 1 }
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `
precision highp float;
uniform sampler2D uScene, uOvA, uOvB, uAtlas, uRamp, uDepth;
uniform vec2 uGrid, uNF, uUGrid; uniform float uTime, uSolid, uRain, uTintAmt, uBright, uGlitch, uEdge, uFogFar, uFogNear, uRead; uniform vec3 uTint, uFogCol;
float lumAt(vec2 c){ vec3 t=texture2D(uScene,(c+.5)/uGrid).rgb; return max(t.r,max(t.g,t.b)); }
float iz(vec2 c){ float d=texture2D(uDepth,(c+.3)/uGrid).r; return (uNF.y-d*(uNF.y-uNF.x))/(uNF.x*uNF.y); }
varying vec2 vUv;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float ink(float idx, vec2 loc){
  vec2 a=vec2(mod(idx,16.), floor(idx/16.));
  vec2 uv=vec2((a.x+loc.x)/16., 1.-(a.y+loc.y)/8.);
  return texture2D(uAtlas, uv).r;
}
void main(){
  vec2 uvp = vUv;
  if(uGlitch>0.){ float row=floor(vUv.y*uGrid.y); uvp.x += (h21(vec2(row,floor(uTime*20.)))-.5)*uGlitch*0.06*step(0.7,h21(vec2(row*3.1,floor(uTime*13.)))); }
  vec2 g=uvp*uGrid; vec2 cell=floor(g); vec2 loc=fract(g); loc.y=1.-loc.y;
  vec2 cuv=(cell+.5)/uGrid;
  // 2x2 supersampled scene: average colour (smooth, no shimmer), keep material of the brightest sample
  vec2 hs=0.25/uGrid;
  vec4 s0=texture2D(uScene,cuv+vec2(-hs.x,-hs.y)), s1=texture2D(uScene,cuv+vec2(hs.x,-hs.y)), s2=texture2D(uScene,cuv+vec2(-hs.x,hs.y)), s3=texture2D(uScene,cuv+vec2(hs.x,hs.y));
  float m0=max(s0.r,max(s0.g,s0.b)), m1=max(s1.r,max(s1.g,s1.b)), m2=max(s2.r,max(s2.g,s2.b)), m3=max(s3.r,max(s3.g,s3.b));
  vec4 s=s0; float best=m0; if(m1>best){best=m1;s=s1;} if(m2>best){best=m2;s=s2;} if(m3>best){best=m3;s=s3;}
  s.rgb=mix((s0.rgb+s1.rgb+s2.rgb+s3.rgb)*0.25,s.rgb,0.5);
  // UI layer lives on its own, coarser grid: bigger, crisper text over the dense world grid
  vec2 ug=uvp*uUGrid; vec2 ucell=floor(ug); vec2 uloc=fract(ug); uloc.y=1.-uloc.y;
  vec2 ucuv=(ucell+.5)/uUGrid;
  vec4 oa=texture2D(uOvA,ucuv); vec4 ob=texture2D(uOvB,ucuv);
  float mat=floor(s.a*32.+0.01);
  float mx=max(s.r,max(s.g,s.b));
  bool actor = (mat==5.||mat==6.||mat==7.||mat==11.||mat==15.);
  bool emis = (mat==3.||mat==10.||mat==4.);
  float z0=1./iz(cell);
  float far=uRead*smoothstep(uFogNear,uFogFar,z0)*(mat>0.5?1.:0.);
  if(uRead>0.5){
    // local contrast: push the cell away from its 4-neighbour average so shapes read
    float nb=(lumAt(cell+vec2(1.,0.))+lumAt(cell-vec2(1.,0.))+lumAt(cell+vec2(0.,1.))+lumAt(cell-vec2(0.,1.)))*0.25;
    float lc=clamp(mx-nb,-0.35,0.35);
    float boost=1.+lc*(actor?0.3:0.45)/max(mx,0.06);
    mx=clamp(mx*clamp(boost,0.7,1.5),0.,1.6);
    if(actor) mx=max(mx,min(mx*1.4+0.07,0.85));    // dim actors lift out of the shadows; bright ones untouched
    else if(!emis) mx*=1.-0.28*far;                 // distance falls back
    s.rgb=s.rgb/max(max(s.r,max(s.g,s.b)),0.0001)*mx;
  }
  float lvl=clamp(floor(pow(mx,0.62)*15.+.5),0.,15.);
  float idx=texture2D(uRamp,vec2((lvl+.5)/16.,(mat+.5)/32.)).r*255.;
  vec3 hue=s.rgb/max(mx,0.0001);
  float hl=dot(hue,vec3(.3,.59,.11)); hue=clamp(mix(vec3(hl),hue,1.3),0.,1.);   // richer saturation
  float bb=min(mx,1.4);
  float tb=pow(bb,1.12)*1.12;                                                   // deeper shadows, hotter highlights
  vec3 grade=mix(vec3(0.6,0.66,1.0),vec3(1.04,1.0,0.94),smoothstep(0.04,0.55,bb)); // cool shadows, warm lights
  if(!actor && !emis){ float hl2=dot(hue,vec3(.3,.59,.11)); hue=mix(hue,mix(vec3(hl2),uFogCol*6.+vec3(hl2)*0.6,0.35),far*0.55); }   // aerial perspective
  vec3 fg=hue*grade*(0.13+1.0*tb)*(actor?1.08:(emis?1.:0.9));
  vec3 bg=hue*grade*pow(bb,0.85)*(uSolid*0.42+(actor?0.2:0.21));                 // actors: darker fill so their glyphs pop
  // soft bloom: emissive neighbours tint this cell's background
  if(uRead>0.5){
    vec3 gl=vec3(0.);
    for(int i=0;i<8;i++){
      float a=float(i)*0.7854; vec2 o=vec2(cos(a),sin(a))*(i<4?1.5:2.5);
      vec4 n=texture2D(uScene,(cell+.5+floor(o+.5))/uGrid);
      float nm=floor(n.a*32.+0.01);
      if(nm==3.||nm==10.) gl+=n.rgb*(i<4?0.6:0.3);
    }
    bg+=gl*0.09;
  }
  // ---- edge pass: depth-discontinuity silhouettes drawn as directional line glyphs ----
  if(uEdge>0.5 && mat>0.5 && mat!=3. && mat!=10. && mat!=16.){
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
  float og=floor(oa.r*255.+.5);
  float k=ink(idx,loc)*(actor?1.:(0.5+0.5*smoothstep(0.08,0.55,bb)));  // dim surfaces read as soft colour, not a dot mesh
  vec3 col=mix(bg,fg,k)*uBright;
  // ---- CRT monitor UI: panel tint, phosphor glyphs with glow halo, scanlines and RGB mask ----
  if(ob.a>0.){ col=mix(col,ob.rgb,ob.a); }
  if(og>0.5){
    float uk=ink(og,uloc);
    vec2 o=vec2(0.09,0.06);
    float halo=(ink(og,uloc+vec2(o.x,0.))+ink(og,uloc-vec2(o.x,0.))+ink(og,uloc+vec2(0.,o.y))+ink(og,uloc-vec2(0.,o.y)))*0.25;
    vec3 ph=oa.gba;
    col*=1.-0.75*max(uk,halo*0.8);
    col+=ph*uk*1.08+ph*halo*0.42;
  }
  if(og>0.5 || ob.a>0.){
    float sl=0.80+0.20*sin(gl_FragCoord.y*2.0944);
    float m3=mod(gl_FragCoord.x,3.); vec3 mask=m3<1.?vec3(1.06,.96,.96):m3<2.?vec3(.96,1.06,.96):vec3(.96,.96,1.06);
    col*=sl*mask*1.08;
  }
  vec2 q=vUv-.5; float v=dot(q,q);
  col*=1.-v*0.55;
  col=mix(col,uTint,clamp(uTintAmt*(0.35+v*2.6),0.,1.));
  gl_FragColor=vec4(col,1.);
}`,
      depthTest: false, depthWrite: false
    });
    this.postScene = new THREE.Scene();
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post);
    quad.frustumCulled = false;
    this.postScene.add(quad);
  },

  // ---------- materials ----------
  worldMaterial(tex, mat, opts = {}) {
    return new THREE.ShaderMaterial({
      uniforms: Object.assign({
        map: { value: tex }, uMat: { value: mat }, uEmisMat: { value: opts.emisMat ?? MAT.NEON }, uScroll: { value: opts.scroll || 0 },
        time: this.time, fogColor: this.fog.color, fogNear: this.fog.near, fogFar: this.fog.far, uGlow: { value: opts.glow || 0 }, uExp: this.exposure, uEmisK: { value: opts.emisK ?? 1 }
      }, this.lightUniforms),
      vertexShader: `
attribute vec3 color; varying vec2 vUv; varying vec3 vCol; varying vec3 vW; varying vec3 vN;
void main(){ vUv=uv; vCol=color; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `
precision highp float;
uniform sampler2D map; uniform float uMat, uEmisMat, uScroll, time, fogNear, fogFar, uGlow, uExp, uEmisK; uniform vec3 fogColor;
uniform vec4 lPos[8]; uniform vec3 lCol[8];
varying vec2 vUv; varying vec3 vCol; varying vec3 vW; varying vec3 vN;
void main(){
  vec2 uv=vUv+vec2(sin(time*.7+vUv.y*3.)*uScroll*.15, time*uScroll);
  vec4 t=texture2D(map,uv);
  vec3 L=vCol;
  for(int i=0;i<8;i++){ vec3 d=lPos[i].xyz-vW; float dl=length(d); float a=clamp(1.-dl/lPos[i].w,0.,1.); a*=a; float nd=max(dot(vN,d/max(dl,.001)),0.)*.75+.25; L+=lCol[i]*a*nd; }
  float cd=length(cameraPosition-vW);
  L+=vec3(.09,.10,.12)*clamp(1.-cd/4.5,0.,1.);
  vec3 c=t.rgb*L*uExp;
  float fog=smoothstep(fogNear,fogFar,cd);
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
        uRim: { value: new THREE.Vector3(0.3, 1, 0.6) }, uRimOn: { value: 0 }, uTex: { value: new THREE.Vector2(1.6 / 96, 1.6 / 192) }
      }, this.lightUniforms),
      vertexShader: `
uniform float uFlip; varying vec2 vUv; varying vec3 vW;
void main(){ vUv=vec2(uFlip>0.5?1.-uv.x:uv.x,uv.y); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `
precision highp float;
uniform sampler2D map; uniform float uMat, uFlash, uFull, time, fogNear, fogFar, uAlpha, uExp, uRimOn; uniform vec3 uLight, fogColor, uRim; uniform vec2 uTex;
uniform vec4 lPos[8]; uniform vec3 lCol[8];
varying vec2 vUv; varying vec3 vW;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec4 t=texture2D(map,vUv);
  if(t.a<0.5) discard;
  if(uAlpha<1. && h(floor(vUv*40.)+floor(time*30.))>uAlpha) discard;
  if(uRimOn>0.5){ float a1=texture2D(map,vUv+vec2(uTex.x,0.)).a, a2=texture2D(map,vUv-vec2(uTex.x,0.)).a, a3=texture2D(map,vUv+vec2(0.,uTex.y)).a, a4=texture2D(map,vUv-vec2(0.,uTex.y)).a;
    if(min(min(a1,a2),min(a3,a4))<0.5 || vUv.x<uTex.x || vUv.x>1.-uTex.x || vUv.y>1.-uTex.y){ gl_FragColor=vec4(uRim*(0.85+0.15*sin(time*3.)),(3.+.5)/32.); return; } }
  vec3 L=max(uLight,vec3(0.4));
  for(int i=0;i<8;i++){ vec3 d=lPos[i].xyz-vW; float dl=length(d); float a=clamp(1.-dl/lPos[i].w,0.,1.); L+=lCol[i]*a*a; }
  float cd=length(cameraPosition-vW);
  L+=vec3(.12)*clamp(1.-cd/4.,0.,1.);
  vec3 c=t.rgb*L*uExp*0.85;
  if(uFull>0.5) c=t.rgb*1.3;
  c=mix(c,fogColor,smoothstep(fogNear,fogFar,cd)*(1.-uFull*0.6));
  c=mix(c,vec3(1.,.95,.9),uFlash);
  gl_FragColor=vec4(c,(uMat+.5)/32.);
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
void main(){ vC=pcol; vM=pmat; vec4 mv=modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_PointSize=max(1.,psize*uScale/max(-mv.z,.01)); gl_Position=projectionMatrix*mv; if(psize<=0.) gl_Position=vec4(9.,9.,9.,1.); }`,
      fragmentShader: `
precision highp float; uniform vec3 fogColor; uniform float fogNear, fogFar; varying vec3 vC; varying float vM; varying float vD;
void main(){ vec3 c=vC; if(vM<9.5 || vM>10.5) c=mix(c,fogColor,smoothstep(fogNear,fogFar,vD)); gl_FragColor=vec4(c,(vM+.5)/32.); }`
    });
    this.particles = new THREE.Points(geo, this.particleMat);
    this.particles.frustumCulled = false;
    this.resize();
  },

  render() {
    const r = this.renderer;
    r.setRenderTarget(this.target);
    r.clear();
    r.render(this.scene, this.camera);
    if (typeof VM !== 'undefined' && VM.scene && VM.visible) { r.autoClear = false; VM.cam.aspect = this.camera.aspect; VM.cam.updateProjectionMatrix(); r.render(VM.scene, VM.cam); r.autoClear = true; }
    r.setRenderTarget(null);
    this.ovA.needsUpdate = true; this.ovB.needsUpdate = true;
    const u = this.post.uniforms;
    u.uSolid.value = this.solid; u.uRain.value = this.rain;
    u.uTint.value.set(this.tint[0], this.tint[1], this.tint[2]); u.uTintAmt.value = this.tintAmt;
    r.render(this.postScene, this.postCam);
  },

  // ---------- procedural textures ----------
  canvasTex(w, h, draw, opts = {}) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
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
  },

  // ---------- sky dome with procedural distant city ----------
  makeSky(opts) {
    const geo = new THREE.SphereGeometry(400, 32, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { time: this.time, top: { value: new THREE.Color(opts.top) }, bot: { value: new THREE.Color(opts.bot) }, cityCol: { value: new THREE.Color(opts.city || 0x1a1e28) }, winCol: { value: new THREE.Color(opts.win || 0xffb040) }, glow: { value: new THREE.Color(opts.glow || 0x401030) } },
      vertexShader: `varying vec3 vD; void main(){ vD=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }`,
      fragmentShader: `
precision highp float; uniform float time; uniform vec3 top, bot, cityCol, winCol, glow; varying vec3 vD;
float h(float x){ return fract(sin(x*127.1)*43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  float a=atan(vD.z,vD.x); float e=vD.y;
  vec3 c=mix(bot,top,clamp(e*1.6,0.,1.)) + glow*exp(-abs(e)*7.);
  float m=0.;
  // stars
  vec2 sp=floor(vec2(a*80.,e*80.)); if(e>0.2 && h2(sp)>0.993) { c=vec3(.75,.8,.9)*(0.6+0.4*sin(time*2.+h2(sp)*50.)); }
  // skyline: 3 layers
  for(int L=0;L<3;L++){
    float fl=float(L); float n=60.+fl*40.; float id=floor(a*n/6.2831); float bh=0.04+h(id+fl*31.)*(0.22-fl*0.05) ;
    if(h(id*1.7+fl)>0.85) bh+=0.12;
    if(e<bh && e>-0.3){
      vec3 bc=cityCol*(0.45+fl*0.25);
      float wx=fract(a*n/6.2831*4.); float wy=fract(e*90.);
      if(wx>.35&&wx<.75&&wy>.4&&h2(vec2(floor(a*n/6.2831*4.),floor(e*90.))+fl)>0.78) { bc=winCol*(0.55+fl*0.2); m=4.; }
      else m=1.;
      // antenna lights
      if(e>bh-0.006 && h(id*3.3)>0.7 && fract(time*.5+h(id))>.5){ bc=vec3(1.,.2,.2); m=3.; }
      c=bc;
    }
  }
  gl_FragColor=vec4(c,(m+.5)/32.);
}`
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = -10;
    mesh.frustumCulled = false;
    return mesh;
  }
};

// ===================================================================
// UI overlay: an immediate-mode character grid drawn over the scene
// ===================================================================
const UI = {
  hover: false,
  clear() { R.ovDataA.fill(0); R.ovDataB.fill(0); this.hover = false; },
  idx(x, y) { return ((R.urows - 1 - y) * R.ucols + x) * 4; },
  put(x, y, ch, fg = 0xffffff, bg = null, bga = 1) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= R.ucols || y >= R.urows) return;
    const i = this.idx(x, y), A = R.ovDataA, B = R.ovDataB;
    A[i] = ch === ' ' ? 0 : gi(ch); A[i + 1] = (fg >> 16) & 255; A[i + 2] = (fg >> 8) & 255; A[i + 3] = fg & 255;
    if (ch === ' ' && bg === null) { A[i] = gi(' '); }
    if (bg !== null) { B[i] = (bg >> 16) & 255; B[i + 1] = (bg >> 8) & 255; B[i + 2] = bg & 255; B[i + 3] = Math.round(bga * 255); }
  },
  // put a char that keeps transparent background where space
  text(x, y, s, fg = 0xffffff, bg = null, bga = 1) {
    s = String(s);
    let i = 0;
    for (const ch of s) { if (ch !== ' ' || bg !== null) this.put(x + i, y, ch, fg, bg, bga); i++; }
    return i;
  },
  center(y, s, fg, bg = null, bga = 1, cx = R.ucols / 2) { s = String(s); this.text(Math.floor(cx - [...s].length / 2), y, s, fg, bg, bga); },
  fill(x, y, w, h, bg, bga = 1) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      xx = Math.floor(xx);
      if (xx < 0 || yy < 0 || xx >= R.ucols || yy >= R.urows) continue;
      const i = this.idx(xx, Math.floor(yy)), A = R.ovDataA, B = R.ovDataB;
      A[i] = 0; B[i] = (bg >> 16) & 255; B[i + 1] = (bg >> 8) & 255; B[i + 2] = bg & 255; B[i + 3] = Math.round(bga * 255);
    }
  },
  box(x, y, w, h, fg = 0x40e0ff, bg = 0x05070c, bga = 0.92, title = null, dbl = true) {
    x = Math.floor(x); y = Math.floor(y);
    this.fill(x, y, w, h, bg, bga);
    const [tl, tr, bl, br, hz, vt] = dbl ? ['╔', '╗', '╚', '╝', '═', '║'] : ['┌', '┐', '└', '┘', '─', '│'];
    for (let i = 1; i < w - 1; i++) { this.put(x + i, y, hz, fg, bg, bga); this.put(x + i, y + h - 1, hz, fg, bg, bga); }
    for (let j = 1; j < h - 1; j++) { this.put(x, y + j, vt, fg, bg, bga); this.put(x + w - 1, y + j, vt, fg, bg, bga); }
    this.put(x, y, tl, fg, bg, bga); this.put(x + w - 1, y, tr, fg, bg, bga); this.put(x, y + h - 1, bl, fg, bg, bga); this.put(x + w - 1, y + h - 1, br, fg, bg, bga);
    if (title) { const t = ` ${title} `; this.text(x + 2, y, t, 0x05070c, fg, 1); }
  },
  hline(x, y, w, fg = 0x2a6a80, ch = '─') { for (let i = 0; i < w; i++) this.put(x + i, y, ch, fg); },
  bar(x, y, w, frac, fg, bgc = 0x202428, chOn = '█', chOff = '░') {
    const n = Math.round(clamp(frac, 0, 1) * w);
    for (let i = 0; i < w; i++) this.put(x + i, y, i < n ? chOn : chOff, i < n ? fg : bgc);
  },
  mouseCell() { return [Math.floor(Input.mx / window.innerWidth * R.ucols), Math.floor(Input.my / window.innerHeight * R.urows)]; },
  inRect(x, y, w, h) { const [mx, my] = this.mouseCell(); return !Input.locked && mx >= x && mx < x + w && my >= y && my < y + h; },
  // immediate mode button: returns true when clicked
  button(x, y, w, label, opts = {}) {
    const hov = this.inRect(x, y, w, 1) && !opts.disabled;
    const sel = opts.selected || hov;
    if (hov) this.hover = true;
    const fg = opts.disabled ? 0x505860 : sel ? 0x05070c : (opts.fg || 0xd8f6ff);
    const bg = sel ? (opts.hl || 0x40e0ff) : (opts.bg ?? 0x0b1018);
    this.fill(x, y, w, 1, bg, 1);
    this.text(x + 1, y, String(label).slice(0, w - 2), fg, bg, 1);
    if (opts.right) this.text(x + w - 1 - String(opts.right).length, y, opts.right, sel ? 0x05070c : (opts.rfg || 0x9aa8b0), bg, 1);
    if (hov && Input.clicked[0]) { Audio2.ui('click'); return true; }
    return false;
  }
};
