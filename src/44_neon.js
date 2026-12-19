// ===================================================================
// Neon: animated neon-tube shop signs and 3D terminal models.
// Shop / title signs used to be whole wall tiles (a 3-high cube with the
// word painted on every face). Neon.plan turns each one into a real wall
// (or open floor) and records a sign that hangs on that wall, sticks out
// of it on arms, or stands on two poles. Neon.build makes the meshes:
// a dark steel back-box bolted to its support, a conduit up the wall, and
// a tube face drawn into a canvas (R = word, G = border/icon/subline,
// B = unlit glass) that a shader lights with its own animation.
// Terminals (Prop 'terminal') become small 3D models with live screens.
// ===================================================================
const Neon = {
  // t: word, sub: small subline, a/b: tube colours, icon, anim (see shader), blade: prefers sticking out of the wall
  DEFS: {
    signClinic: { t: 'CLINIC', sub: 'MEDS  STIMS  NO NAMES', a: '#40ff9a', b: '#ff3050', icon: 'cross', anim: 3 },
    signBar: { t: 'BAR', sub: 'LANTERN', a: '#ff4fb0', b: '#40e0ff', icon: 'glass', anim: 0, blade: 1 },
    signNoodle: { t: 'NOODLE', sub: 'HOT  24/7', a: '#ffb340', b: '#ff4040', icon: 'bowl', anim: 2, blade: 1 },
    signGuns: { t: 'GUNS', sub: 'AMMO  REPAIR', a: '#ff5040', b: '#ffd040', icon: 'sight', anim: 1 },
    signArmor: { t: 'ARMOR', sub: 'PLATE  WEAVE', a: '#40c8ff', b: '#e8f4ff', icon: 'shield', anim: 1 },
    signHelix: { t: 'HELIX', sub: 'BIOSYSTEMS', a: '#30e8ff', b: '#e8fbff', icon: 'helix', anim: 4 },
    signWard: { t: 'WARD', sub: 'CHECKPOINT 7', a: '#ffd040', b: '#ff5030', icon: 'eye', anim: 3 },
    signOpen: { t: 'OPEN', sub: '24 HRS', a: '#ff4fb0', b: '#40e0ff', icon: null, anim: 2 },
    signFix: { t: 'FIXER', sub: 'JOBS  CASH', a: '#c070ff', b: '#40ffd0', icon: 'diamond', anim: 0 },
    signDanger: { t: 'DANGER', sub: 'KEEP OUT', a: '#ff3030', b: '#ffd040', icon: 'tri', anim: 5 },
    signRot: { t: 'ROT', sub: 'BLOOM', a: '#a8ff3c', b: '#ff4fb0', icon: 'drip', anim: 6, blade: 1 }
  },
  mats: [], screens: [], _tex: {},

  // ---------- turn the cube sign tiles into walls / floor, and record the signs ----------
  plan(L) {
    L.neons = []; L.neonFaces = new Set();
    const W = L.w, H = L.h, D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const sgn = t => t && t.solid && t.wall && t.wall.startsWith('sign');
    const bld = t => t && t !== L.OOB && t.solid && !t.low && !sgn(t);
    const open = t => t && t !== L.OOB && !t.solid;
    const floorTpl = t => open(t) && !t.doorRef && !t.exit && !t.door;
    const todo = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (sgn(L.tiles[y * W + x])) todo.push([x, y]);
    const at = (x, y) => L.tiles[y * W + x];
    for (const [x, y] of todo) {
      const t = at(x, y), key = t.wall, N = (dx, dy) => L.T(x + dx, y + dy);
      // facing: an open side that is not a doorway; best in a wall line, with the building (or its
      // interior) behind it and the street in front
      const wallish = n => n === L.OOB || n.solid || !!n.doorRef;
      const indoor = n => open(n) && n.c !== null && n.c !== undefined;
      let o = null, bs = -9;
      for (const [dx, dy] of D4) {
        const f = N(dx, dy); if (!open(f) || f.doorRef || f.exit) continue;
        const b = N(-dx, -dy), lat = (wallish(N(-dy, dx)) ? 2 : 0) + (wallish(N(dy, -dx)) ? 2 : 0);
        const s = lat + (bld(b) ? 3 : sgn(b) || b === L.OOB ? 1.5 : indoor(b) && !indoor(f) ? 2 : 0) + (indoor(f) ? 0 : 1) + (floorTpl(f) ? 0.2 : 0);
        if (s > bs) { bs = s; o = [dx, dy]; }
      }
      const tplB = [N(0, -1), N(0, 1), N(-1, 0), N(1, 0)].find(bld);
      if (!o) { L.tiles[y * W + x] = Object.assign({}, tplB || { solid: true, wall: 'bldA', h: t.h }, { ch: t.ch, sign: key }); continue; }
      const [ox, oy] = o, back = N(-ox, -oy), pa = N(-oy, ox), pb = N(oy, -ox);
      const fr = N(ox, oy);
      const tplF = [fr, pa, pb, back].find(floorTpl) || fr;
      if (wallish(pa) && wallish(pb)) {
        // sign tile sits in a wall line: it becomes that wall, the sign hangs on its open face
        const tpl = bld(back) ? back : bld(pa) ? pa : bld(pb) ? pb : tplB;
        const nt = L.tiles[y * W + x] = Object.assign({}, tpl || { solid: true, wall: 'bldA', h: t.h, hv: 0 }, { ch: t.ch, sign: key });
        if (!tpl) nt.h = t.h;
        const wide = (pa.solid || pa === L.OOB) && (pb.solid || pb === L.OOB);
        this._push(L, key, x + ox, y + oy, -ox, -oy, nt.h, wide, x, y);
      } else if (bld(back)) {
        // sign was a cube stuck in front of a wall: free the tile, hang the sign on the wall behind it
        L.tiles[y * W + x] = Object.assign({}, tplF, { ch: t.ch, sign: key, doorRef: undefined, door: undefined, exit: undefined });
        const wide = [L.T(x - ox - oy, y - oy + ox), L.T(x - ox + oy, y - oy - ox)].every(n => n.solid || n === L.OOB);
        this._push(L, key, x, y, -ox, -oy, back.h, wide, x, y);
      } else {
        // free-standing: open floor with a sign on two poles
        L.tiles[y * W + x] = Object.assign({}, tplF, { ch: t.ch, sign: key, doorRef: undefined, door: undefined, exit: undefined });
        const ft = L.tiles[y * W + x], f = ft.f || 0, top = ft.c === null || ft.c === undefined ? 9 : ft.c;
        L.neons.push({ key, kind: 'pole', x: x + 0.5, z: y + 0.5, nx: ox, nz: oy, f, top, wide: true, tx: x, ty: y });
      }
    }
    // when two signs share a wall run, keep them narrow so they don't overlap
    for (const a of L.neons) for (const b of L.neons) if (a !== b && a.nx === b.nx && a.nz === b.nz && Math.hypot(a.x - b.x, a.z - b.z) < 1.6) { a.wide = false; b.wide = false; }
  },
  // open tile (ox, oy) looks at the wall in direction (dx, dy)
  _push(L, key, ox, oy, dx, dy, wallH, wide, tx, ty) {
    const ft = L.T(ox, oy), f = ft.solid ? 0 : (ft.f || 0), c = ft.c === null || ft.c === undefined ? 99 : ft.c;
    const top = Math.min(c, wallH || 3);
    const def = this.DEFS[key] || {};
    // a blade sign needs an outdoor street, height, and a wall that carries on both sides
    const kind = def.blade && c > 50 && top - f > 3.2 ? 'blade' : 'wall';
    L.neons.push({ key, kind, x: ox + 0.5 + dx * 0.5, z: oy + 0.5 + dy * 0.5, nx: -dx, nz: -dy, f, top, wide, tx, ty, ox, oy });
    for (const s of [-1, 0, 1]) L.neonFaces.add((ox - dy * s) + ',' + (oy + dx * s) + ',' + dx + ',' + dy);
  },
  colOf(key) { return parseInt(((this.DEFS[key] || {}).a || '#ff4fb0').slice(1), 16); },
  // where the sign's light comes from: just in front of its face
  lightPos(n) { return [n.x + n.nx * 0.6, n.z + n.nz * 0.6, n.y || n.f + 1.9]; },

  // ---------- canvas: R word, G accents, B glass ----------
  face(key, vert) {
    const id = key + (vert ? '_v' : ''); if (this._tex[id]) return this._tex[id];
    const d = this.DEFS[key] || { t: key.replace(/^sign/, '').toUpperCase(), a: '#ff4fb0', b: '#40e0ff' };
    const W = vert ? 192 : 640, H = vert ? 640 : 240;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
    const FONT = '"DejaVu Sans","Arial Black","Helvetica Neue",Arial,sans-serif';
    // draw one tube pass set: glow halo, tube, glass channel
    const tube = (ch, lw, draw) => {
      const col = ch === 0 ? '255,0,0' : '0,255,0';
      g.save(); g.shadowColor = `rgba(${col},0.9)`; g.shadowBlur = lw * 4; g.strokeStyle = `rgba(${col},0.45)`; g.lineWidth = lw * 2.2; draw(); g.restore();
      g.save(); g.strokeStyle = `rgba(${col},1)`; g.lineWidth = lw; draw(); g.restore();
      g.save(); g.strokeStyle = 'rgba(0,0,255,1)'; g.lineWidth = lw * 0.9; draw(); g.restore();
    };
    const word = d.t, sub = d.sub || '';
    let x0 = 0, x1 = 1, n = word.length;
    if (!vert) {
      // border tube (rounded rect)
      tube(1, 5, () => { g.beginPath(); g.roundRect ? g.roundRect(14, 14, W - 28, H - 28, 26) : g.rect(14, 14, W - 28, H - 28); g.stroke(); });
      const iconW = d.icon ? 150 : 0, tx0 = 40 + iconW, tw = W - tx0 - 40;
      let fs = 120; g.font = `bold ${fs}px ${FONT}`;
      while (fs > 40 && g.measureText(word).width * 1.12 > tw) { fs -= 4; g.font = `bold ${fs}px ${FONT}`; }
      g.textAlign = 'left'; g.textBaseline = 'middle';
      const ww = g.measureText(word).width, cx = tx0 + (tw - ww) / 2, cy = sub ? H * 0.42 : H * 0.5;
      tube(0, Math.max(4, fs * 0.07), () => g.strokeText(word, cx, cy));
      x0 = cx / W; x1 = (cx + ww) / W;
      if (sub) { g.font = `bold 30px ${FONT}`; const sw = g.measureText(sub).width; tube(1, 2.5, () => g.strokeText(sub, tx0 + (tw - sw) / 2, H * 0.78)); }
      if (d.icon) this.icon(g, tube, d.icon, 40 + 70, H / 2, 58);
    } else {
      tube(1, 5, () => { g.beginPath(); g.roundRect ? g.roundRect(14, 14, W - 28, H - 28, 26) : g.rect(14, 14, W - 28, H - 28); g.stroke(); });
      const letters = [...word.replace(/ /g, '')]; n = letters.length;
      const top = d.icon ? 150 : 40, bot = H - 40, step = (bot - top) / n;
      const fs = Math.min(110, step * 0.92); g.font = `bold ${fs}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      letters.forEach((c, i) => tube(0, Math.max(4, fs * 0.075), () => g.strokeText(c, W / 2, top + step * (i + 0.5))));
      if (d.icon) this.icon(g, tube, d.icon, W / 2, 90, 50);
      x0 = top / H; x1 = bot / H;
    }
    const tex = new THREE.CanvasTexture(cv); tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    return (this._tex[id] = { tex, x0, x1, n, aspect: W / H, def: d });
  },
  icon(g, tube, k, cx, cy, r) {
    const P = () => g.beginPath();
    if (k === 'cross') tube(1, 6, () => { P(); const a = r * 0.3; g.moveTo(cx - a, cy - r); g.lineTo(cx + a, cy - r); g.lineTo(cx + a, cy - a); g.lineTo(cx + r, cy - a); g.lineTo(cx + r, cy + a); g.lineTo(cx + a, cy + a); g.lineTo(cx + a, cy + r); g.lineTo(cx - a, cy + r); g.lineTo(cx - a, cy + a); g.lineTo(cx - r, cy + a); g.lineTo(cx - r, cy - a); g.lineTo(cx - a, cy - a); g.closePath(); g.stroke(); });
    else if (k === 'glass') tube(1, 6, () => { P(); g.moveTo(cx - r, cy - r * 0.8); g.lineTo(cx + r, cy - r * 0.8); g.lineTo(cx, cy + r * 0.1); g.closePath(); g.moveTo(cx, cy + r * 0.1); g.lineTo(cx, cy + r * 0.85); g.moveTo(cx - r * 0.5, cy + r * 0.85); g.lineTo(cx + r * 0.5, cy + r * 0.85); g.moveTo(cx + r * 0.3, cy - r * 0.8); g.lineTo(cx + r * 0.75, cy - r * 1.15); g.stroke(); });
    else if (k === 'bowl') tube(1, 6, () => { P(); g.moveTo(cx - r, cy); g.lineTo(cx + r, cy); g.arc(cx, cy, r, 0, Math.PI); g.moveTo(cx - r * 0.4, cy - r * 0.25); g.bezierCurveTo(cx - r * 0.7, cy - r * 0.55, cx - r * 0.1, cy - r * 0.75, cx - r * 0.4, cy - r * 1.05); g.moveTo(cx + r * 0.25, cy - r * 0.25); g.bezierCurveTo(cx - r * 0.05, cy - r * 0.55, cx + r * 0.55, cy - r * 0.75, cx + r * 0.25, cy - r * 1.05); g.moveTo(cx + r * 0.55, cy - r * 0.3); g.lineTo(cx + r * 1.1, cy - r * 1.0); g.stroke(); });
    else if (k === 'sight') tube(1, 5, () => { P(); g.arc(cx, cy, r * 0.75, 0, Math.PI * 2); g.moveTo(cx, cy - r); g.lineTo(cx, cy - r * 0.3); g.moveTo(cx, cy + r); g.lineTo(cx, cy + r * 0.3); g.moveTo(cx - r, cy); g.lineTo(cx - r * 0.3, cy); g.moveTo(cx + r, cy); g.lineTo(cx + r * 0.3, cy); g.stroke(); });
    else if (k === 'shield') tube(1, 6, () => { P(); g.moveTo(cx, cy - r); g.lineTo(cx + r * 0.85, cy - r * 0.6); g.quadraticCurveTo(cx + r * 0.8, cy + r * 0.5, cx, cy + r); g.quadraticCurveTo(cx - r * 0.8, cy + r * 0.5, cx - r * 0.85, cy - r * 0.6); g.closePath(); g.moveTo(cx, cy - r * 0.55); g.lineTo(cx, cy + r * 0.55); g.stroke(); });
    else if (k === 'helix') tube(1, 5, () => { P(); for (const s of [1, -1]) { for (let i = 0; i <= 24; i++) { const v = i / 24, yy = cy - r + v * 2 * r, xx = cx + Math.sin(v * Math.PI * 2.5) * r * 0.55 * s; i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); } } for (let i = 1; i < 5; i++) { const v = i / 5, yy = cy - r + v * 2 * r, xx = Math.sin(v * Math.PI * 2.5) * r * 0.55; g.moveTo(cx - xx, yy); g.lineTo(cx + xx, yy); } g.stroke(); });
    else if (k === 'eye') tube(1, 6, () => { P(); g.moveTo(cx - r, cy); g.quadraticCurveTo(cx, cy - r * 1.1, cx + r, cy); g.quadraticCurveTo(cx, cy + r * 1.1, cx - r, cy); g.moveTo(cx + r * 0.3, cy); g.arc(cx, cy, r * 0.3, 0, Math.PI * 2); g.stroke(); });
    else if (k === 'diamond') tube(1, 6, () => { P(); g.moveTo(cx, cy - r); g.lineTo(cx + r * 0.75, cy); g.lineTo(cx, cy + r); g.lineTo(cx - r * 0.75, cy); g.closePath(); g.moveTo(cx - r * 0.75, cy); g.lineTo(cx + r * 0.75, cy); g.stroke(); });
    else if (k === 'tri') tube(1, 6, () => { P(); g.moveTo(cx, cy - r); g.lineTo(cx + r, cy + r * 0.8); g.lineTo(cx - r, cy + r * 0.8); g.closePath(); g.moveTo(cx, cy - r * 0.35); g.lineTo(cx, cy + r * 0.25); g.moveTo(cx, cy + r * 0.5); g.lineTo(cx, cy + r * 0.52); g.stroke(); });
    else if (k === 'drip') tube(1, 6, () => { P(); g.moveTo(cx, cy - r); g.quadraticCurveTo(cx + r * 0.9, cy + r * 0.2, cx, cy + r * 0.8); g.quadraticCurveTo(cx - r * 0.9, cy + r * 0.2, cx, cy - r); g.moveTo(cx - r * 0.2, cy + r * 0.3); g.arc(cx, cy + r * 0.3, r * 0.2, Math.PI, Math.PI * 1.5); g.stroke(); });
  },
  signMat(F, def, seed, vert) {
    const A = new THREE.Color(def.a || '#ff4fb0'), B = new THREE.Color(def.b || '#40e0ff');
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: F.tex }, uT: { value: 0 }, uA: { value: A }, uB: { value: B }, uMode: { value: def.anim || 0 }, uSeed: { value: seed }, uN: { value: F.n }, uX0: { value: F.x0 }, uX1: { value: F.x1 }, uVert: { value: vert ? 1 : 0 },
        fogColor: R.fog.color, fogNear: R.fog.near, fogFar: R.fog.far },
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `precision highp float;
uniform sampler2D map; uniform vec3 uA, uB, fogColor; uniform float uT, uMode, uSeed, uN, uX0, uX1, uVert, fogNear, fogFar; varying vec2 vUv; varying vec3 vW;
float hs(float x){ return fract(sin(x*91.7+3.1)*43758.5); }
void main(){
  vec2 uv=vUv;
  float k=floor(uT*9.+uSeed*13.);
  if(uMode>5.5){ float gl=step(.86,hs(floor(uT*7.)+uSeed)); uv.x+=gl*(hs(floor(uv.y*18.)+floor(uT*40.))-.5)*.05; }
  vec4 t=texture2D(map,uv);
  float along=uVert>.5?1.-uv.y:uv.x;
  float li=clamp((along-(uVert>.5?1.-uX1:uX0))/(uX1-uX0),0.,.999), idx=floor(li*uN);
  float mA=1., mB=1.;
  // every sign: one tired letter that stutters now and then
  float bad=floor(hs(uSeed*7.)*uN), stut=step(.82,hs(floor(uT*3.+uSeed)))*step(.4,hs(k+uSeed));
  if(abs(idx-bad)<.5) mA=1.-stut*.85;
  if(uMode<.5){ // flicker: the tired letter dies for good every few seconds
    if(abs(idx-bad)<.5) mA*=step(.25,fract(uT*.13+uSeed))<.5?step(.5,hs(k)) :1.;
    mB=.85+.15*sin(uT*3.+uSeed);
  } else if(uMode<1.5){ // chase lights round the border
    vec2 c=(uv-.5)*vec2(2.6,1.); float a=atan(c.y,c.x)/6.2832+.5; mB=.25+.75*step(.55,fract(a*18.-uT*1.4));
  } else if(uMode<2.5){ // letters light one by one, hold, blink, go dark
    float cyc=mod(uT*2.2+uSeed*5.,uN+6.);
    mA = cyc<uN ? step(idx,cyc-.01) : cyc<uN+3. ? 1. : cyc<uN+5. ? step(.5,fract(cyc*2.)) : 0.15;
    mB = cyc<uN+5. ? 1. : .3;
  } else if(uMode<3.5){ // slow breathing word, heartbeat icon
    mA=.72+.28*sin(uT*1.6+uSeed); float b=fract(uT*.9+uSeed); mB=.2+exp(-b*10.)+.8*exp(-abs(b-.2)*25.);
  } else if(uMode<4.5){ // a scan band sweeps the word
    float s=fract(uT*.3+uSeed)*1.8-.4; mA=.65+.9*exp(-pow((along-s)*7.,2.)); mB=.8+.2*sin(uT*2.);
  } else if(uMode<5.5){ // hazard strobe: border halves trade places
    float s=step(.5,fract(uT*1.3+uSeed)); mB=uv.x<.5?s:1.-s; mB=.15+.85*mB; mA=.85+.15*s;
  } else { mA=.75+.25*hs(k); mB=.6+.4*hs(k+5.); }
  float hum=.93+.07*sin(uT*47.+uSeed*9.);
  float cA=smoothstep(.72,.97,t.r)*mA, cB=smoothstep(.72,.97,t.g)*mB;
  vec3 c=uA*t.r*1.55*mA + uB*t.g*1.45*mB;
  c+=vec3(1.)*(cA*.6+cB*.45);
  c+=vec3(.09,.09,.11)*t.b*(1.-max(cA,cB));
  c=c*hum+vec3(.016,.016,.02);   // the steel back-box behind the tubes
  float d=length(cameraPosition-vW);
  c=mix(c,fogColor,smoothstep(fogNear,fogFar*1.2,d)*.45);
  gl_FragColor=vec4(c,3.5/32.);
}`,
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    this.mats.push(m); return m;
  },

  // ---------- merged flat-coloured parts (same material path as Decor) ----------
  kit(L) {
    const groups = {};
    const lightAt = (x, y) => { const t = L.T(Math.floor(x), Math.floor(y)); const b = hexToArr(t.lth || t.lf || 0x606060); const p = L.L(Math.floor(x), Math.floor(y)); return clamp((b[0] + b[1] + b[2]) / 3 * 1.4 + (p[0] + p[1] + p[2]) * 0.25, 0.35, 1.2); };
    const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
    const add = (geo, col, m, emis, x, y, z, ry, rx, rz, sx, sy, sz) => {
      const mtx = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, 'YXZ')), new THREE.Vector3(sx, sy, sz));
      const g = geo.clone().applyMatrix4(mtx).toNonIndexed();
      const c = emis ? col : mulCol(col, Math.round(lightAt(x, z) * 8) / 8), key = (emis ? 'e' : 'l') + m + '_' + c;
      (groups[key] = groups[key] || { c, m, emis, geos: [] }).geos.push(g);
    };
    return {
      box: (w, h, d, x, y, z, col, m = MAT.METAL, emis = false, ry = 0, rx = 0, rz = 0) => add(BOX, col, m, emis, x, y, z, ry, rx, rz, w, h, d),
      cyl: (r, h, x, y, z, col, m = MAT.METAL, emis = false, rx = 0, rz = 0, ry = 0) => add(CYL, col, m, emis, x, y, z, ry, rx, rz, r * 2, h, r * 2),
      finish(scene) {
        const out = [];
        for (const k in groups) {
          const gr = groups[k]; let n = 0; for (const g of gr.geos) n += g.attributes.position.count;
          const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
          for (const g of gr.geos) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; g.dispose(); }
          const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
          const mat = Weather.mat(gr.c, gr.m, gr.emis); mat.side = THREE.DoubleSide;
          const mesh = new THREE.Mesh(geo, mat); scene.add(mesh); out.push(mesh);
        }
        return out;
      }
    };
  },

  // a textured quad facing (fx, fz), centred at (cx, cy, cz)
  quad(w, h, cx, cy, cz, fx, fz, mat, scene) {
    const g = new THREE.PlaneGeometry(w, h), m = new THREE.Mesh(g, mat);
    m.position.set(cx, cy, cz); m.rotation.y = Math.atan2(fx, fz); scene.add(m); return m;
  },

  build(L, scene) {
    this.mats = []; this.screens = [];
    if (!L.neons) return;
    const K = this.kit(L), STEEL = 0x1a1c22, BOLT = 0x4a4e58, PIPE = 0x2e3238;
    let seed = 1;
    for (const n of L.neons) {
      const def = this.DEFS[n.key] || {}; const sd = 0.37 * seed++ + hash(n.tx, n.ty) * 3;
      const ax = -n.nz, az = n.nx;            // along the wall (viewer's right when facing the sign)
      const ry = Math.atan2(n.nx, n.nz);
      if (n.kind === 'wall') {
        const F = this.face(n.key, false);
        const maxW = n.wide ? 2.5 : 0.94, room = n.top - n.f;
        let h = Math.min(0.95, room - 0.9), w = h * F.aspect; if (w > maxW) { w = maxW; h = w / F.aspect; }
        const cy = n.f + clamp(2.1, 1.3 + h / 2, room - h / 2 - 0.25); n.y = cy;
        const off = 0.11, px = n.x + n.nx * off, pz = n.z + n.nz * off;
        K.box(w + 0.08, h + 0.08, 0.1, n.x + n.nx * 0.06, cy, n.z + n.nz * 0.06, STEEL, MAT.METAL, false, ry);     // back-box against the wall
        for (const s of [-1, 1]) for (const v of [-1, 1]) K.cyl(0.018, 0.06, n.x + n.nx * 0.03 + ax * s * (w / 2 - 0.06), cy + v * (h / 2 - 0.04), n.z + n.nz * 0.03 + az * s * (w / 2 - 0.06), BOLT, MAT.METAL, false, Math.PI / 2, 0, ry);
        K.box(0.22, 0.12, 0.08, n.x + n.nx * 0.04 + ax * (w / 2 - 0.2), cy - h / 2 - 0.1, n.z + n.nz * 0.04 + az * (w / 2 - 0.2), 0x30343c, MAT.METAL, false, ry);   // transformer
        const cTop = Math.min(n.top, n.f + 8), cx = n.x + n.nx * 0.03 + ax * (w / 2 - 0.12), cz = n.z + n.nz * 0.03 + az * (w / 2 - 0.12);
        if (cTop > cy + h / 2 + 0.1) K.cyl(0.02, cTop - (cy + h / 2), cx, (cTop + cy + h / 2) / 2, cz, PIPE);  // conduit up the wall
        this.quad(w, h, px, cy, pz, n.nx, n.nz, this.signMat(F, def, sd, false), scene);
      } else if (n.kind === 'blade') {
        const F = this.face(n.key, true), room = n.top - n.f;
        let h = Math.min(2.0, room - 2.4), w = h * F.aspect; if (w > 0.62) { w = 0.62; h = w / F.aspect; }
        const cy = n.f + 2.2 + h / 2; n.y = cy;
        const out = 0.16 + w / 2, bx = n.x + n.nx * out, bz = n.z + n.nz * out;
        // the blade is a slab perpendicular to the wall, both faces lit
        K.box(0.07, h + 0.08, w + 0.08, bx, cy, bz, STEEL, MAT.METAL, false, ry);
        const m = this.signMat(F, def, sd, true);
        this.quad(w, h, bx + ax * 0.04, cy, bz + az * 0.04, ax, az, m, scene);
        this.quad(w, h, bx - ax * 0.04, cy, bz - az * 0.04, -ax, -az, m, scene);
        for (const v of [1, -1]) {    // two arms from a wall plate
          K.box(0.035, 0.035, w + 0.2, n.x + n.nx * (out - 0.02), cy + v * (h / 2 + 0.06), n.z + n.nz * (out - 0.02), BOLT, MAT.METAL, false, ry);
          K.box(0.12, 0.12, 0.03, n.x + n.nx * 0.015, cy + v * (h / 2 + 0.06), n.z + n.nz * 0.015, STEEL, MAT.METAL, false, ry);
        }
        K.box(0.04, 0.05, w * 0.7, n.x + n.nx * (out - 0.02), cy + h / 2 + 0.11, n.z + n.nz * (out - 0.02), PIPE, MAT.METAL, false, ry);
        K.cyl(0.02, Math.min(n.top, n.f + 8) - (cy + h / 2 + 0.06), n.x + n.nx * 0.03 + ax * 0.1, (Math.min(n.top, n.f + 8) + cy + h / 2 + 0.06) / 2, n.z + n.nz * 0.03 + az * 0.1, PIPE);
      } else { // pole sign standing on the floor
        const F = this.face(n.key, false), room = n.top - n.f;
        let w = 1.5, h = w / F.aspect;
        const cy = n.f + Math.min(1.75, room - h / 2 - 0.15); n.y = cy;
        K.box(0.08, h + 0.08, w + 0.08, n.x, cy, n.z, STEEL, MAT.METAL, false, ry + Math.PI / 2);
        const m = this.signMat(F, def, sd, false);
        this.quad(w, h, n.x + n.nx * 0.045, cy, n.z + n.nz * 0.045, n.nx, n.nz, m, scene);
        this.quad(w, h, n.x - n.nx * 0.045, cy, n.z - n.nz * 0.045, -n.nx, -n.nz, m, scene);
        for (const s of [-1, 1]) {
          const qx = n.x + ax * s * (w / 2 - 0.12), qz = n.z + az * s * (w / 2 - 0.12), ph = cy - h / 2 - n.f;
          K.cyl(0.03, ph, qx, n.f + ph / 2, qz, BOLT);
          K.box(0.18, 0.03, 0.18, qx, n.f + 0.015, qz, PIPE);
        }
      }
      if (typeof Weather !== 'undefined' && Weather.neonSpots && Weather.neonSpots.length < 400) { const c = hexToArr(this.colOf(n.key)); Weather.neonSpots.push([n.x + n.nx * 0.2, n.z + n.nz * 0.2, n.y, c[0], c[1], c[2]]); }
    }
    K.finish(scene);
  },

  // ---------- terminals ----------
  KIND: { radio: 'radio', lantern_radio: 'radio', kade_desk: 'desk', okoro_cabinet: 'locker', fenn_locker: 'locker', core: 'server', lobby_screen: 'screen', pitboard: 'screen',
    pump_plaque: 'post', railing_sign: 'post', complaints: 'post', invitation: 'post', safe_note: 'post', pipe_scratch: 'post', bench: 'post' },
  textTex() {
    if (this._txt) return this._txt;
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512; const g = cv.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 512); g.fillStyle = '#fff'; g.font = 'bold 15px "DejaVu Sans Mono",monospace'; g.textBaseline = 'top';
    const rnd = mulberry(77), L = ['HELIX NET // NODE', '> AUTH ......... OK', '> SYNC LEDGER', 'ROT IDX  0.43  0.47', 'WARD 7  CURFEW 22:00', '>> PING 10.4.7.2', 'BLOOM CT 1188 +12', 'CREDIT  -40.00', '> DECRYPT ####', 'MSG [3] UNREAD', 'GRID LOAD  87%', '> RUN diag.rx', 'TEMP 31.6C  HUM 92', 'ERR 0x7F  RETRY', 'FREIGHT 0912 HOLD', '> LOGIN: ********', 'RAIN ACID  pH 4.1', 'OK', '> _'];
    for (let y = 0; y < 512; y += 19) {
      if (rnd() < 0.14) continue;
      const s = rnd() < 0.55 ? L[Math.floor(rnd() * L.length)] : Array.from({ length: 4 + Math.floor(rnd() * 14) }, () => '0123456789ABCDEF#=>-.'[Math.floor(rnd() * 21)]).join('');
      g.globalAlpha = rnd() < 0.2 ? 1 : 0.7; g.fillText(s, 6, y + 2);
      if (rnd() < 0.1) { g.globalAlpha = 0.6; g.fillRect(6, y + 4, 60 + rnd() * 150, 12); }
    }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
    return (this._txt = t);
  },
  screenMat(col, seed, mode) {
    const c = new THREE.Color(col);
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.textTex() }, uT: { value: 0 }, uC: { value: c }, uSeed: { value: seed }, uMode: { value: mode || 0 }, fogColor: R.fog.color, fogNear: R.fog.near, fogFar: R.fog.far },
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `precision highp float;
uniform sampler2D map; uniform vec3 uC, fogColor; uniform float uT, uSeed, uMode, fogNear, fogFar; varying vec2 vUv; varying vec3 vW;
float hs(float x){ return fract(sin(x*91.7+1.3)*43758.5); }
void main(){
  vec2 c=vUv*2.-1.; c*=1.+dot(c,c)*.08; vec2 uv=c*.5+.5;           // CRT bulge
  if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.){ gl_FragColor=vec4(vec3(.012),3.5/32.); return; }
  float lines=floor(uT*(uMode>.5?.8:2.6)+uSeed*40.);               // new line every so often, the page scrolls up
  vec2 tuv=vec2(uv.x*.95, (1.-uv.y)*.42 + lines*19./512. + uSeed);
  float txt=texture2D(map,tuv).r;
  if(uMode>1.5){ float b=floor(uv.x*6.); float hgt=.3+.6*hs(b+floor(uT*.7+uSeed*3.)); txt=max(txt*.35, step(1.-uv.y,hgt)*step(.15,fract(uv.x*6.))*step(fract(uv.x*6.),.85)*step(.12,1.-uv.y)); }
  float head=step(.88,uv.y); txt=mix(txt, 1.-txt*.9, head*.9);
  float cur=step(.5,fract(uT*1.8))*step(abs(uv.y-.1),.035)*step(abs(uv.x-.08-mod(lines*.13,.5)),.025);
  float scan=.72+.28*sin(uv.y*220.), fl=.9+.1*sin(uT*31.+uSeed*20.)*step(.85,hs(floor(uT*6.)+uSeed));
  float roll=.85+.15*smoothstep(.0,.06,abs(fract(uv.y-uT*.23)-.5));
  float v=1.-dot(c,c)*.35;
  vec3 col=uC*(.1+max(txt,cur)*1.05)*scan*fl*roll*v + uC*uC*max(txt,cur)*.25;
  float d=length(cameraPosition-vW); col=mix(col,fogColor,smoothstep(fogNear,fogFar*1.2,d)*.45);
  gl_FragColor=vec4(col,3.5/32.);
}`, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
    });
    this.screens.push(m); return m;
  },
  // builds the 3D model for a terminal prop, turns it to face open floor and moves it against the wall
  terminal(p) {
    const L = Game.level, x0 = Math.floor(p.x), y0 = Math.floor(p.y), id = p.data.id || '', kind = this.KIND[id] || 'kiosk';
    const D4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    // back to the nearest wall; else face the most open direction
    let wall = null;
    for (const [dx, dy] of D4) { const t = L.T(x0 + dx, y0 + dy); if (t.solid && !t.low && (t.h || 0) > L.floorAt(p.x, p.y) + 0.8) { wall = [dx, dy]; break; } }
    let fx, fz;
    if (wall) { fx = -wall[0]; fz = -wall[1]; } else {
      let best = -1; for (const [dx, dy] of D4) { let s = 0; for (let i = 1; i <= 4; i++) { const t = L.T(x0 + dx * i, y0 + dy * i); if (t.solid) break; s++; } if (s > best) { best = s; fx = dx; fz = dy; } }
    }
    const depth = { kiosk: 0.36, radio: 0.3, desk: 0.42, locker: 0.32, server: 0.42, screen: 0.12, post: 0.2 }[kind];
    if (wall) { const sh = 0.5 - depth / 2 - 0.03; p.x = x0 + 0.5 - fx * sh; p.y = y0 + 0.5 - fz * sh; }
    const f = L.floorAt(p.x, p.y), cx = p.x, cz = p.y; p.z = f;
    const K = this.kit(L), ry = Math.atan2(fx, fz), ax = -fz, az = fx;
    // local (along a, up y, out n) -> world
    const P = (a, n) => [cx + ax * a + fx * n, cz + az * a + fz * n];
    const B = (w, h, d, a, y, n, col, m = MAT.METAL, e = false, rx = 0) => { const [X, Z] = P(a, n); K.box(w, h, d, X, f + y, Z, col, m, e, ry, rx); };
    const C = (r, h, a, y, n, col, m = MAT.METAL) => { const [X, Z] = P(a, n); K.cyl(r, h, X, f + y, Z, col, m); };
    const col = p.data.light || { radio: 0xff9040, desk: 0xffc080, locker: 0x60a080, server: 0x40e0ff, screen: 0x30e8ff, post: 0xffd080 }[kind] || 0x40ff80;
    const seed = hash(x0, y0) * 7 + 0.1;
    const SCR = (w, h, a, y, n, tilt = 0, mode = 0) => { const [X, Z] = P(a, n); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.screenMat(col, seed, mode)); m.position.set(X, f + y, Z); m.rotation.set(-tilt, ry, 0, 'YXZ'); Game.scene.add(m); return m; };
    const LED = (a, y, n, c) => B(0.025, 0.02, 0.01, a, y, n, c, MAT.NEON, true);
    const H = 0x8a909a, D = 0x4e535e, T = 0x9a9080;
    if (kind === 'kiosk') {
      B(0.5, 0.06, 0.36, 0, 0.03, 0, D);                           // foot
      B(0.36, 0.42, 0.24, 0, 0.27, -0.03, H);                      // body
      B(0.38, 0.03, 0.2, 0, 0.47, 0.07, D, MAT.METAL, false, -0.35); // keyboard deck
      for (let i = 0; i < 3; i++) B(0.3, 0.008, 0.035, 0, 0.49, 0.03 + i * 0.045, 0x4a4e58, MAT.METAL, false, -0.35);
      B(0.44, 0.32, 0.12, 0, 0.66, -0.07, H, MAT.METAL, false, 0.12);  // monitor housing
      B(0.46, 0.05, 0.14, 0, 0.84, -0.08, D);                         // hood
      SCR(0.36, 0.24, 0, 0.665, -0.006, 0.12);
      B(0.4, 0.012, 0.012, 0, 0.805, -0.005, col, MAT.NEON, true);    // glow strip under the hood
      for (const s of [-1, 1]) B(0.012, 0.4, 0.012, s * 0.185, 0.27, 0.095, col, MAT.NEON, true);   // body edge lights
      for (let i = 0; i < 3; i++) LED(-0.12 + i * 0.05, 0.12, 0.095, [0x40ff60, 0xffb030, 0xff3040][i]);
      B(0.12, 0.09, 0.01, 0.1, 0.25, 0.095, 0x101216);                // card slot
      LED(0.1, 0.25, 0.1, col);
      C(0.018, 0.5, 0.2, 0.25, -0.12, 0x1a1a1e); C(0.014, 0.45, -0.2, 0.22, -0.13, 0x2a1a1a);    // cables down the back
      B(0.08, 0.06, 0.08, 0.22, 0.5, -0.12, T);                       // junction
    } else if (kind === 'radio') {
      B(0.5, 0.32, 0.34, 0, 0.16, 0, 0x5a4630, MAT.WALL);             // crate
      for (const s of [-1, 1]) B(0.52, 0.03, 0.36, 0, 0.16 + s * 0.1, 0, 0x4a3a28, MAT.WALL);
      B(0.4, 0.2, 0.2, 0, 0.42, -0.02, 0x3a3428);                     // radio box
      B(0.16, 0.14, 0.01, -0.1, 0.42, 0.085, 0x1a1814);               // speaker
      for (let i = 0; i < 4; i++) B(0.13, 0.01, 0.012, -0.1, 0.37 + i * 0.03, 0.09, 0x4a4438);
      SCR(0.14, 0.05, 0.1, 0.46, 0.081, 0, 1);                         // dial window
      for (const a of [0.06, 0.14]) C(0.02, 0.02, a, 0.38, 0.085, 0xc0b090);
      C(0.008, 0.5, 0.15, 0.77, -0.08, 0x8a8a90);                      // antenna
      LED(0.17, 1.02, -0.08, 0xff3020);
      B(0.4, 0.025, 0.025, 0, 0.535, -0.02, 0x2a2620);                // handle
    } else if (kind === 'desk') {
      B(0.8, 0.04, 0.42, 0, 0.42, 0, 0x4a3a2c, MAT.WALL);
      for (const s of [-1, 1]) B(0.04, 0.42, 0.38, s * 0.37, 0.21, 0, 0x3a2e22, MAT.WALL);
      B(0.32, 0.22, 0.03, 0.12, 0.6, -0.1, H, MAT.METAL, false, 0.1);
      B(0.05, 0.08, 0.05, 0.12, 0.47, -0.12, D);
      SCR(0.28, 0.18, 0.12, 0.6, -0.083, 0.1);
      B(0.26, 0.012, 0.1, 0.1, 0.446, 0.09, D);                       // keyboard
      B(0.2, 0.01, 0.26, -0.22, 0.445, 0.02, 0xd8d0b8, MAT.WALL, false); // papers
      C(0.03, 0.1, -0.3, 0.49, -0.1, 0x8a7a50); B(0.1, 0.03, 0.06, -0.3, 0.56, -0.08, 0xffd890, MAT.NEON, true); // lamp
    } else if (kind === 'locker') {
      B(0.42, 0.95, 0.32, 0, 0.475, 0, 0x4a5a50);
      B(0.38, 0.9, 0.01, 0, 0.475, 0.16, 0x3e4c44);
      for (let i = 0; i < 4; i++) B(0.2, 0.012, 0.01, -0.05, 0.75 + i * 0.03, 0.166, 0x2a322e);
      B(0.1, 0.12, 0.02, 0.12, 0.55, 0.165, D);
      SCR(0.08, 0.05, 0.12, 0.57, 0.177, 0, 1);
      LED(0.12, 0.51, 0.177, col);
      B(0.02, 0.12, 0.03, 0.14, 0.45, 0.17, 0x8a8a90);
    } else if (kind === 'server') {
      B(0.7, 1.3, 0.42, 0, 0.65, 0, 0x22262e);
      B(0.72, 0.05, 0.44, 0, 1.32, 0, 0x30343c);
      for (let r = 0; r < 9; r++) { B(0.62, 0.11, 0.01, 0, 0.12 + r * 0.13, 0.212, 0x2c3038); for (let k = 0; k < 6; k++) if (hash(r, k + x0) < 0.7) LED(-0.25 + k * 0.05, 0.12 + r * 0.13, 0.22, hash(k, r) < 0.25 ? 0xff4040 : col); }
      SCR(0.3, 0.18, 0.12, 0.95, 0.222, 0, 2);
      for (const s of [-1, 1]) C(0.03, 1.3, s * 0.3, 0.65, -0.24, 0x1a1c20);
    } else if (kind === 'screen') {
      B(0.95, 0.6, 0.06, 0, 1.25, -0.02, D);
      SCR(0.86, 0.5, 0, 1.25, 0.012, 0, id === 'pitboard' ? 2 : 0);
      if (!wall) for (const s of [-1, 1]) C(0.025, 1.0, s * 0.35, 0.5, -0.02, H);
      else for (const s of [-1, 1]) B(0.06, 0.06, 0.05, s * 0.35, 1.56, -0.03, H);
      B(0.95, 0.04, 0.08, 0, 0.93, 0, 0x30343c);
    } else { // post: a waist-high notice stand with a lit plate
      C(0.03, 0.55, 0, 0.275, -0.02, H);
      B(0.18, 0.03, 0.18, 0, 0.015, -0.02, D);
      B(0.34, 0.24, 0.04, 0, 0.62, 0, 0x3a3428, MAT.METAL, false, 0.5);
      SCR(0.3, 0.2, 0, 0.625, 0.022, 0.5, 1);
    }
    p.model = K.finish(Game.scene);
    p.h = { server: 1.35, locker: 0.95, screen: 1.55 }[kind] || 0.75;
    // the light the sprite used to cast comes from the screen now
    const [lx, lz] = P(0, 0.25);
    p.fx = fx; p.fz = fz;
    return { kind, light: [lx, lz] };
  },
  tick(T) {
    for (const m of this.mats) m.uniforms.uT.value = T;
    for (const m of this.screens) m.uniforms.uT.value = T;
  }
};
