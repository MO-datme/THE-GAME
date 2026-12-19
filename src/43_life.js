// ============================================================================
// Life: ambient world motion (rats, birds, steam, drips, sparks, flicker neon,
// blowing paper, holo ads, searchlights, spores, data streaks)
// Coords: mesh.position = (x, height, tileY); particles = (x, tileY, height)
// ============================================================================
const Life = {
  L: null, scene: null, root: null, t: 0,
  rats: [], birds: [], vents: [], drips: [], wires: [], flick: [], papers: [], holos: [], lights: [], streaks: [],
  sporeAcc: 0, drones: [], walkers: [], fount: [], mistAcc: 0, logo: null, fireAcc: 0,

  setup(L, scene) {
    if (this.root && this.root.parent) this.root.parent.remove(this.root);
    this.L = L; this.scene = scene; this.t = 0;
    this.rats = []; this.birds = []; this.vents = []; this.drips = []; this.wires = []; this.flick = []; this.papers = []; this.holos = []; this.lights = []; this.streaks = [];
    this.drones = []; this.walkers = []; this.fount = []; this.logo = null;
    const clean = L.def.id === 'terrace';
    const root = this.root = new THREE.Group(); scene.add(root);
    const id = L.def.id, W = L.w, H = L.h, outdoor = !!L.def.sky;
    const start = (L.marks || []).find(m => m.m && m.m.player) || { x: -99, y: -99 };
    const marked = new Set((L.marks || []).map(m => m.x + ',' + m.y));
    const okT = (x, y) => { const t = L.T(x, y); return t && !t.solid && !t.doorRef && !t.exit && !t.liquid && !t.hurt; };
    const free = (x, y) => okT(x, y) && !marked.has(x + ',' + y) && Math.hypot(x + .5 - start.x, y + .5 - start.y) > 3;
    const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    // highest point a wall fixture can sit at on the face beside open tile (x, y): the wall's top or the ceiling
    const wallTop = (x, y, ws) => { const t = L.T(x, y), B = L.T(x + ws[0], y + ws[1]); const h = B === L.OOB ? 99 : (B.h || 0); return Math.min(h, t.c === null || t.c === undefined ? 99 : t.c); };
    const wallSide = (x, y) => { for (const [dx, dy] of D4) { const n = L.T(x + dx, y + dy); if (n.solid && !n.doorRef) return [dx, dy]; } return null; };
    // gather candidate tiles
    const opens = [], walls = [], outs = [], ins = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (!free(x, y)) continue; const t = L.T(x, y);
      opens.push([x, y]); const ws = wallSide(x, y); if (ws) walls.push([x, y, ws]);
      if (t.c === null || t.c === undefined) outs.push([x, y]); else ins.push([x, y]);
    }
    const pick = a => a[(Math.random() * a.length) | 0];
    const take = (a, n) => { const r = []; for (let i = 0; i < n && a.length; i++) r.push(pick(a)); return r; };
    const M = (hex, m, e, f) => Weather.mat(hex, m, e, f);
    const BOX = new THREE.BoxGeometry(1, 1, 1), SPH = new THREE.SphereGeometry(.5, 6, 4);
    const C = {
      rustline: { neon: [0xff5040, 0xffb340, 0x40e0ff], holo: [0xff4fb0, 0x40e0ff, 0xffb340] },
      market: { neon: [0xff4fb0, 0xffb340, 0xa8ff3c, 0xc070ff], holo: [0xff4fb0, 0xffb340, 0xa8ff3c, 0x40e0ff] },
      drain: { neon: [0xa8ff3c, 0x40ffb0], holo: [0xa8ff3c] },
      tower: { neon: [0x40e0ff, 0xffffff, 0x8fd8ff], holo: [0x40e0ff, 0x80a0ff, 0xffffff] },
      terrace: { neon: [0xffd080], holo: [0x60ffa0, 0xffd080, 0x50ffa0] },
    }[id] || { neon: [0x40e0ff], holo: [0x40e0ff] };

    // ---- rats ----
    const ratMat = M(0x6a5446, MAT.CREATURE, 0), eyeMat = M(0xff3030, MAT.FX, 1);
    const artRats = typeof Critters !== 'undefined' && Critters.setup(L, root, walls);   // RD pixel-art rats + roaches (src/44_critters.js)
    const nRat = artRats ? 0 : { rustline: 9, market: 7, drain: 16, tower: 3, terrace: 0 }[id] ?? 6;
    for (const [x, y] of take(walls.slice(), nRat)) {
      const g = new THREE.Group();
      const b = new THREE.Mesh(BOX, ratMat); b.scale.set(.26, .1, .11); b.position.y = .06; g.add(b);
      const h = new THREE.Mesh(BOX, ratMat); h.scale.set(.09, .08, .08); h.position.set(.16, .07, 0); g.add(h);
      const tl = new THREE.Mesh(BOX, ratMat); tl.scale.set(.24, .02, .02); tl.position.set(-.24, .03, 0); g.add(tl);
      const e = new THREE.Mesh(BOX, eyeMat); e.scale.set(.02, .02, .09); e.position.set(.2, .1, 0); g.add(e);
      root.add(g);
      this.rats.push({ g, tl, x: x + .5, y: y + .5, tx: x + .5, ty: y + .5, a: 0, wait: rand(0, 3), sp: rand(1.8, 2.6) });
    }
    this.ratTargets = walls;

    // ---- birds (outdoor) ----
    if (outdoor && outs.length) {
      const bm = M(id === 'market' ? 0x7a7a88 : clean ? 0xe8e8e0 : 0x2a2a30, MAT.CREATURE, 0), legM = M(0x8a6a40, MAT.CREATURE, 0);
      const n = { rustline: 10, market: 12, tower: 6, terrace: 8 }[id] || 6;
      for (const [x, y] of take(outs.slice(), n)) {
        const g = new THREE.Group();
        const b = new THREE.Mesh(SPH, bm); b.scale.set(.22, .14, .13); b.position.y = .1; g.add(b);
        for (const s of [-.03, .03]) { const lg = new THREE.Mesh(BOX, legM); lg.scale.set(.012, .04, .012); lg.position.set(0, .02, s); g.add(lg); }   // legs, so the body isn't hovering
        const hd = new THREE.Mesh(SPH, bm); hd.scale.set(.09, .09, .09); hd.position.set(.12, .17, 0); g.add(hd);
        const w1 = new THREE.Mesh(BOX, bm); w1.scale.set(.14, .015, .22); w1.position.set(0, .12, .12); g.add(w1);
        const w2 = w1.clone(); w2.position.z = -.12; g.add(w2);
        root.add(g);
        const bx = x + rand(.2, .8), by = y + rand(.2, .8);
        this.birds.push({ g, w1, w2, hd, x: bx, y: by, z: L.floorAt(bx, by), hx: bx, hy: by, st: 0, vx: 0, vy: 0, vz: 0, t: 0, a: rand(0, TAU), peck: rand(0, 2) });
      }
    }

    // ---- steam vents ----
    for (const [x, y] of take(opens.slice(), clean ? 0 : { drain: 12, tower: 6, market: 18, rustline: 18 }[id] || 12)) {
      const f = L.floorAt(x + .5, y + .5);
      const gr = new THREE.Mesh(BOX, M(0x30302c, MAT.METAL, 0)); gr.scale.set(.6, .03, .6); gr.position.set(x + .5, f + .015, y + .5); root.add(gr);
      this.vents.push({ x: x + .5, y: y + .5, z: f + .05, acc: 0, rate: rand(4, 9), puff: rand(2, 7), on: 0 });
    }

    // ---- drips (under ceilings) ----
    const nDrip = clean ? 0 : id === 'drain' ? 30 : 14;
    for (const [x, y] of take(ins.length ? ins.slice() : opens.slice(), nDrip)) {
      const t = L.T(x, y); if (t.c === null || t.c === undefined) continue;
      this.drips.push({ x: x + rand(.2, .8), y: y + rand(.2, .8), z: t.c - .05, f: L.floorAt(x + .5, y + .5), acc: rand(0, 2), per: rand(.6, 2.4) });
    }

    // ---- sparking wires ----
    const wireMat = M(0x151515, MAT.METAL, 0);
    for (const [x, y, ws] of take(walls.slice(), clean ? 0 : id === 'tower' ? 4 : 7)) {
      const f = L.floorAt(x + .5, y + .5), top = wallTop(x, y, ws) - .05; if (top < f + 1.7) continue;
      const hgt = Math.min(top, f + rand(1.6, 2.6));
      const px = x + .5 + ws[0] * .485, py = y + .5 + ws[1] * .485;   // flat on the wall face (was 5 cm off it)
      const w = new THREE.Mesh(BOX, wireMat); w.scale.set(.025, .9, .025); w.position.set(px, hgt - .45, py);
      if (ws[0]) w.rotation.x = rand(-.3, .3); else w.rotation.z = rand(-.3, .3);   // swing along the wall, not out of it
      root.add(w);
      this.wires.push({ x: px, y: py, z: hgt - .9, acc: rand(0, 3), m: w });
    }

    // ---- flickering neon tubes on walls ----
    const nFl = clean ? 0 : outdoor ? 20 : 8;
    for (const [x, y, ws] of take(walls.slice(), nFl)) {
      const f = L.floorAt(x + .5, y + .5), col = pick(C.neon);
      const mat = M(col, MAT.NEON, 1);
      const m = new THREE.Mesh(BOX, mat);
      const px = x + .5 + ws[0] * .46, py = y + .5 + ws[1] * .46;
      const vert = Math.random() < .35;
      if (ws[0]) m.scale.set(.05, vert ? 1.2 : .07, vert ? .07 : .9); else m.scale.set(vert ? .07 : .9, vert ? 1.2 : .07, .05);
      const hi = wallTop(x, y, ws) - (vert ? .65 : .1);   // keep the whole tube on the wall (it hung in the air over low walls)
      m.position.set(px, Math.min(f + rand(2.2, 3.4), hi), py);
      if (hi < f + .9) continue;
      root.add(m);
      this.flick.push({ mat, mode: Math.random() < .5 ? 0 : 1, ph: rand(0, 10), dead: 0 });
    }

    // ---- holo ad panels (outdoor walls, up high) ----
    if (outdoor) {
      const wo = walls.filter(([x, y]) => outs.some(o => o[0] === x && o[1] === y));
      for (const [x, y, ws] of take(wo.length ? wo : walls.slice(), { market: 7, rustline: 5, tower: 5, terrace: 2 }[id] || 3)) {
        const f = L.floorAt(x + .5, y + .5), cols = C.holo.map(h => new THREE.Color(h));
        const mat = M(C.holo[0], MAT.NEON, 1), bar = M(0xffffff, MAT.FX, 1);
        const g = new THREE.Group();
        const p = new THREE.Mesh(BOX, mat); p.scale.set(1.6, 1.0, .03); g.add(p);
        const fr = new THREE.Mesh(BOX, M(0x1a1a22, MAT.METAL, 0)); fr.scale.set(1.75, 1.12, .02); fr.position.z = -.02; g.add(fr);
        const b = new THREE.Mesh(BOX, bar); b.scale.set(1.6, .06, .05); g.add(b);
        const hi = wallTop(x, y, ws) - .6; if (hi < f + 2.2) continue;   // the whole panel on the wall, never above its top
        g.position.set(x + .5 + ws[0] * .47, Math.min(f + rand(2.8, 4.6), hi), y + .5 + ws[1] * .47);
        g.rotation.y = Math.atan2(-ws[0], -ws[1]); root.add(g);
        this.holos.push({ mat, b, cols, ph: rand(0, 10), i: 0 });
      }
    }

    // ---- searchlights sweeping the sky (outdoor) ----
    if (outdoor && !clean) {
      const cone = new THREE.CylinderGeometry(.6, 5, 90, 12, 1, true); cone.translate(0, 45, 0);
      for (let i = 0; i < 3; i++) {
        const sm = new THREE.ShaderMaterial({
          uniforms: { uCol: { value: new THREE.Color(i === 1 && id === 'market' ? 0xffb0e0 : 0xcfe8ff) } },
          vertexShader: `varying float vH; varying vec3 vN, vV; void main(){ vH=position.y/90.; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
          fragmentShader: `uniform vec3 uCol; varying float vH; varying vec3 vN, vV; void main(){ float e=abs(dot(normalize(vN),vV)); float a=(1.-vH)*(1.-vH)*.22*pow(e,1.5); gl_FragColor=vec4(uCol*a,0.); }`,
          side: THREE.DoubleSide, transparent: true, depthWrite: false,
          blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        });
        const m = new THREE.Mesh(cone, sm);
        const a = i / 3 * TAU + rand(-.4, .4), r = Math.max(W, H) * .5 + 14;
        m.position.set(W / 2 + Math.cos(a) * r, -2, H / 2 + Math.sin(a) * r); m.frustumCulled = false; m.renderOrder = 5;
        root.add(m); this.lights.push({ m, ph: rand(0, TAU), sp: rand(.18, .35), tilt: rand(.35, .6) });
      }
    }

    // ---- tower data streaks ----
    if (id === 'tower') {
      for (const [x, y, ws] of take(walls.slice(), 16)) {
        const f = L.floorAt(x + .5, y + .5), mat = M(pick([0x40e0ff, 0x80a0ff, 0xffffff]), MAT.NEON, 1);
        const m = new THREE.Mesh(BOX, mat); const hz = ws[0] !== 0;
        m.scale.set(hz ? .03 : .5, .03, hz ? .5 : .03);
        const px = x + .5 + ws[0] * .47, py = y + .5 + ws[1] * .47;
        const hi = Math.min(f + 2.8, wallTop(x, y, ws) - .05); if (hi < f + .4) continue;
        m.position.set(px, f + rand(.3, hi - f), py); root.add(m);
        this.streaks.push({ m, mat, ws, ax: hz ? 0 : 1, ay: hz ? 1 : 0, cx: px, cy: py, ph: rand(0, 4), sp: rand(1.5, 4), len: 3 });
      }
    }

    // ---- blowing paper (pooled near camera) ----
    const pm = M(0xd8d4c0, MAT.WALL, 0);
    const pgeo = new THREE.PlaneGeometry(.22, .3);
    this.papers = [];
    if ((outdoor && !clean) || id === 'drain') for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(pgeo, pm); m.material.side = THREE.DoubleSide; root.add(m); this.papers.push({ m, x: 0, y: 0, z: -9, vz: 0, life: 0, sp: rand(4, 9) }); }
    this.opens = opens; this.outs = outs;
    try { this.setupExtra(L, root, outs, opens, M, BOX, SPH); } catch (e) { console.warn('life extra', e); }
  },

  // ---- Ward drones with searchlight cones, walkway crowds, fountains, the Helix logo, bloom pulse ----
  coneMat(col, len) {
    return new THREE.ShaderMaterial({
      uniforms: { uCol: { value: new THREE.Color(col) }, uK: { value: 0.32 }, uLen: { value: len } },
      vertexShader: `uniform float uLen; varying float vH; varying vec3 vN, vV; void main(){ vH=clamp(-position.y/uLen,0.,1.); vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform vec3 uCol; uniform float uK; varying float vH; varying vec3 vN, vV; void main(){ float e=abs(dot(normalize(vN),vV)); float a=(1.-vH*0.75)*uK*pow(e,1.3); gl_FragColor=vec4(uCol*a,0.); }`,
      side: THREE.DoubleSide, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
  },
  setupExtra(L, root, outs, opens, M, BOX, SPH) {
    const id = L.def.id, outdoor = !!L.def.sky, clean = id === 'terrace';
    const pickA = a => a[(Math.random() * a.length) | 0];
    // Ward drones: patrol the open sky over the streets, cone of light sweeping the ground
    if (outdoor && !clean && outs.length) {
      const n = { rustline: 4, market: 3 }[id] || 2;
      const bodyM = M(0x30343c, MAT.ROBOT, 0), redM = M(0xff2020, MAT.NEON, 1), bluM = M(0x3060ff, MAT.NEON, 1), lensM = M(0xe8f4ff, MAT.NEON, 1);
      for (let i = 0; i < n; i++) {
        const g = new THREE.Group();
        const b = new THREE.Mesh(BOX, bodyM); b.scale.set(0.55, 0.16, 0.38); g.add(b);
        for (const s of [-1, 1]) { const r = new THREE.Mesh(BOX, bodyM); r.scale.set(0.5, 0.03, 0.08); r.position.set(0, 0.07, s * 0.26); g.add(r); }
        const l1 = new THREE.Mesh(BOX, redM); l1.scale.set(0.07, 0.05, 0.07); l1.position.set(-0.22, 0.1, 0.12); g.add(l1);
        const l2 = new THREE.Mesh(BOX, bluM); l2.scale.set(0.07, 0.05, 0.07); l2.position.set(-0.22, 0.1, -0.12); g.add(l2);
        const lens = new THREE.Mesh(BOX, lensM); lens.scale.set(0.12, 0.04, 0.12); lens.position.set(0.1, -0.09, 0); g.add(lens);
        const len = 9, cone = new THREE.CylinderGeometry(0.06, 1.5, len, 12, 1, true); cone.translate(0, -len / 2, 0);
        const cm = new THREE.Mesh(cone, this.coneMat(0xd8ecff, len)); cm.frustumCulled = false; cm.renderOrder = 5;
        const pivot = new THREE.Group(); pivot.position.set(0.1, -0.1, 0); pivot.add(cm); g.add(pivot);
        root.add(g);
        const [sx, sy] = pickA(outs);
        this.drones.push({ g, pivot, l1: redM, l2: bluM, x: sx + .5, y: sy + .5, z: rand(5.5, 7.5), tx: sx + .5, ty: sy + .5, ph: rand(0, TAU), sp: rand(1.2, 2), a: 0 });
      }
    }
    // walkways high across the canyon with silhouetted pedestrians backlit by a light strip
    if (outdoor && !clean) {
      const openOut = (x, y) => { const t = L.T(x, y); return t !== L.OOB && !t.solid && (t.c === null || t.c === undefined); };
      const spans = [];
      for (let y = 1; y < L.h - 1; y++) for (let x = 1; x < L.w - 1; x++) {
        if (!openOut(x, y)) continue;
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          if (openOut(x - dx, y - dy) || !L.T(x - dx, y - dy).solid) continue;
          let n = 1; while (n < 14 && openOut(x + dx * n, y + dy * n)) n++;
          const E = L.T(x + dx * n, y + dy * n), B = L.T(x - dx, y - dy);
          if (E.solid && n >= 4 && n <= 13 && Math.min(E.h, B.h) > 6) spans.push({ x, y, dx, dy, n, top: Math.min(E.h, B.h) });
        }
      }
      spans.sort((a, b) => b.n - a.n);
      const got = [];
      for (const s of spans) { if (got.length >= (id === 'market' ? 3 : 2)) break; if (got.some(g => Math.abs(g.x - s.x) + Math.abs(g.y - s.y) < 8)) continue; got.push(s); }
      const deckM = M(0x4a4e5a, MAT.METAL, 0), lampM = M(0xfff0d0, MAT.NEON, 1), stripM = M(id === 'market' ? 0xff4fb0 : 0xffb060, MAT.NEON, 1), railM = M(0x2a2c34, MAT.METAL, 0), personM = M(0x0c0c10, MAT.HUMAN, 0);
      for (const s of got) {
        const hy = Math.min(s.top - 1.0, rand(6.2, 7.6)), o = rand(0.35, 0.65);
        const cx = s.dx ? s.x + s.n / 2 : s.x + o, cz = s.dy ? s.y + s.n / 2 : s.y + o, len = s.n + 0.2;
        const mk = (mat, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(BOX, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); root.add(m); return m; };
        mk(deckM, s.dx ? len : 0.9, 0.08, s.dy ? len : 0.9, cx, hy, cz);
        for (let k = 0.5; k < len - 0.3; k += 1.5) mk(lampM, 0.16, 0.03, 0.16, cx + (s.dx ? k - len / 2 : 0), hy - 0.055, cz + (s.dy ? k - len / 2 : 0));
        // edge strips on the deck's sides and railings on posts (the strips hung 4 cm off the deck and the rails had no posts)
        for (const side of [-1, 1]) mk(stripM, s.dx ? len : 0.04, 0.04, s.dy ? len : 0.04, cx + (s.dy ? side * 0.47 : 0), hy - 0.02, cz + (s.dx ? side * 0.47 : 0));
        for (const side of [-1, 1]) {
          mk(railM, s.dx ? len : 0.03, 0.03, s.dy ? len : 0.03, cx + (s.dy ? side * 0.43 : 0), hy + 0.55, cz + (s.dx ? side * 0.43 : 0));
          for (let k = 0.25; k < len; k += 0.75) mk(railM, 0.025, 0.52, 0.025, cx + (s.dx ? k - len / 2 : side * 0.43), hy + 0.3, cz + (s.dy ? k - len / 2 : side * 0.43));
        }
        mk(stripM, s.dx ? len : 0.03, 0.025, s.dy ? len : 0.03, cx + (s.dy ? 0.43 : 0), hy + 0.58, cz + (s.dx ? 0.43 : 0));
        const nW = 3 + ((Math.random() * 4) | 0);
        for (let k = 0; k < nW; k++) {
          const g = new THREE.Group();
          const body = new THREE.Mesh(BOX, personM); body.scale.set(0.2, 0.62, 0.16); body.position.y = 0.31; g.add(body);
          const head = new THREE.Mesh(SPH, personM); head.scale.set(0.15, 0.17, 0.15); head.position.y = 0.7; g.add(head);
          if (Math.random() < 0.35) { const um = new THREE.Mesh(SPH, personM); um.scale.set(0.7, 0.15, 0.7); um.position.y = 0.95; g.add(um); const st = new THREE.Mesh(BOX, personM); st.scale.set(0.015, 0.36, 0.015); st.position.set(0.11, 0.72, 0); g.add(st); }   // umbrella on a handle // umbrella
          root.add(g);
          this.walkers.push({ g, s, hy, cx, cz, len, t: Math.random(), sp: rand(0.05, 0.11) / len * 4 * (Math.random() < 0.5 ? 1 : -1), lane: rand(-0.3, 0.3), bob: rand(0, TAU) });
        }
      }
    }
    // terrace fountains: points to emit from (Decor builds the stone)
    if (typeof Decor !== 'undefined' && Decor.fountains) this.fount = Decor.fountains.map(f => ({ f, acc: 0 }));
    // the Helix logo turning over the tower atrium
    if (id === 'tower') {
      let best = null, bh = 0;
      for (const [x, y] of opens) { const t = L.T(x, y); const h = (t.c ?? 0) - (t.f || 0); if (h > bh + 0.01) { bh = h; best = [[x, y]]; } else if (best && Math.abs(h - bh) < 0.01) best.push([x, y]); }
      if (best && bh > 2.4) {
        let sx = 0, sy = 0; for (const [x, y] of best) { sx += x; sy += y; } sx /= best.length; sy /= best.length;
        const kg = new THREE.TorusKnotGeometry(0.6, 0.06, 140, 5, 2, 5);
        const km = M(0x50ffa0, MAT.NEON, 1);
        const k = new THREE.Mesh(kg, km); const t = L.T(sx, sy); k.position.set(sx + 0.5, (t.f || 0) + bh * 0.62, sy + 0.5); root.add(k);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.02, 4, 40), M(0xe8fff8, MAT.NEON, 1)); ring.rotation.x = Math.PI / 2; ring.position.set(sx + 0.5, (t.f || 0) + 0.06, sy + 0.5); root.add(ring);
        this.logo = { k, km, base: k.position.y };
      }
    }
  },
  updateExtra(dt, T, cx, cy) {
    const L = this.L, G = Game;
    for (const d of this.drones) {
      const dx = d.tx - d.x, dy = d.ty - d.y, dd = Math.hypot(dx, dy);
      if (dd < 0.5) { const c = this.outs[(Math.random() * this.outs.length) | 0]; if (c) { d.tx = c[0] + .5; d.ty = c[1] + .5; } }
      else { const s = Math.min(dd, d.sp * dt); d.x += dx / dd * s; d.y += dy / dd * s; d.a += angDiff(d.a, Math.atan2(dy, dx)) * Math.min(1, dt * 2); }
      d.ph += dt;
      d.g.position.set(d.x, d.z + Math.sin(d.ph * 1.3) * 0.15, d.y); d.g.rotation.set(0, -d.a, Math.sin(d.ph * 0.9) * 0.05);
      d.pivot.rotation.set(Math.sin(d.ph * 0.7) * 0.35, 0, 0.25 + Math.sin(d.ph * 0.45) * 0.3);
      const blink = Math.sin(d.ph * 9) > 0;
      d.l1.uniforms.uBlink.value = blink ? 1.3 : 0.1; d.l2.uniforms.uBlink.value = blink ? 0.1 : 1.3;
    }
    for (const w of this.walkers) {
      w.t = (w.t + w.sp * dt + 1) % 1;
      const along = (w.t - 0.5) * (w.len - 0.4), s = w.s;
      w.g.position.set(w.cx + (s.dx ? along : w.lane), w.hy + 0.04, w.cz + (s.dy ? along : w.lane));
      w.g.rotation.y = s.dx ? (w.sp > 0 ? 0 : Math.PI) : (w.sp > 0 ? -Math.PI / 2 : Math.PI / 2);
    }
    for (const F of this.fount) {
      const ff = F.f, fx = ff[0], fz = ff[1], top = ff[2], bowl = ff[3];
      if (Math.abs(fx - cx) > 18 || Math.abs(fz - cy) > 18) continue;
      F.acc += dt * 38;
      while (F.acc > 1) {
        F.acc--;
        const a = rand(0, TAU), up = Math.random() < 0.55;
        if (up) G.particle(fx + Math.cos(a) * 0.05, fz + Math.sin(a) * 0.05, top + 0.08, Math.cos(a) * rand(0.35, 0.6), Math.sin(a) * rand(0.35, 0.6), rand(1.4, 2.0), [0.75, 0.88, 1], rand(0.022, 0.035), MAT.LIQUID, rand(0.55, 0.75), 6);
        else G.particle(fx + Math.cos(a) * 0.5, fz + Math.sin(a) * 0.5, bowl, Math.cos(a) * rand(0.3, 0.6), Math.sin(a) * rand(0.3, 0.6), rand(0, 0.3), [0.7, 0.85, 1], rand(0.02, 0.03), MAT.LIQUID, 0.55, 6);
      }
    }
    if (this.logo) { this.logo.k.rotation.y = T * 0.6; this.logo.k.position.y = this.logo.base + Math.sin(T * 1.1) * 0.06; this.logo.km.uniforms.uBlink.value = Math.random() < 0.02 ? 0.3 : 0.9 + 0.1 * Math.sin(T * 7); }
    if (typeof Decor !== 'undefined') {
      if (Decor.pulse) for (let i = 0; i < Decor.pulse.length; i++) Decor.pulse[i].uniforms.uBlink.value = 0.5 + 0.5 * Math.pow(0.5 + 0.5 * Math.sin(T * 1.7 + i * 1.3), 2);
      if (Decor.storyMat) Decor.storyMat.uniforms.uT.value = T;
    }
    const id = L.def.id;
    if (id === 'drain') { // low mist rolling along the tunnels
      this.mistAcc += dt * 5;
      while (this.mistAcc > 1) { this.mistAcc--; const a = rand(0, TAU), r = rand(1.5, 9), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; const t = L.T(x, y); if (t.solid) continue; const f = L.floorAt(x, y); const k = rand(0.1, 0.18); G.particle(x, y, f + rand(0.05, 0.3), rand(-0.12, 0.12), rand(-0.12, 0.12), 0.02, [k * 0.7, k * 1.1, k * 0.6], rand(0.18, 0.3), MAT.SKY, rand(3, 5), 0); }
    } else if (id === 'terrace') { // moths around the warm lamps, and pollen drifting in the gold light
      this.fireAcc += dt * 3;
      while (this.fireAcc > 1) { this.fireAcc--; const a = rand(0, TAU), r = rand(1, 8), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (L.T(x, y).solid) continue; G.particle(x, y, L.floorAt(x, y) + rand(0.3, 2.2), rand(-0.15, 0.15), rand(-0.15, 0.15), rand(-0.05, 0.08), [1, 0.85, 0.45], rand(0.012, 0.022), MAT.FX, rand(2.5, 4), -0.02); }
    }
  },
  update(dt) {
    const L = this.L; if (!L || !this.root) return;
    if (!(dt > 0)) return; dt = Math.min(dt, .1); this.t += dt; const T = this.t;
    const cam = R.camera.position, cx = cam.x, cy = cam.z;
    const P = (typeof Game !== 'undefined' && Game.player) || { x: cx, y: cy };
    const near = (x, y, r) => Math.abs(x - cx) < r && Math.abs(y - cy) < r;
    const G = Game;

    // rats
    if (typeof Critters !== 'undefined') Critters.update(dt, T, P, near);
    for (const r of this.rats) {
      const dp = Math.hypot(r.x - P.x, r.y - P.y);
      if (dp < 2.5 && r.wait > 0) { r.wait = 0; const a = Math.atan2(r.y - P.y, r.x - P.x); r.tx = r.x + Math.cos(a) * 3; r.ty = r.y + Math.sin(a) * 3; r.sp = 4; }
      if (r.wait > 0) { r.wait -= dt; r.tl.rotation.y = Math.sin(T * 6 + r.x) * .4; }
      else {
        const dx = r.tx - r.x, dy = r.ty - r.y, d = Math.hypot(dx, dy);
        if (d < .1) { r.wait = rand(.5, 4); r.sp = rand(1.8, 2.6); const c = pick2(this.ratTargets, r); r.tx = c[0] + .5 + rand(-.3, .3); r.ty = c[1] + .5 + rand(-.3, .3); }
        else {
          const s = Math.min(d, r.sp * dt), nx = r.x + dx / d * s, ny = r.y + dy / d * s;
          if (L.T(nx, ny).solid) { r.tx = r.x; r.ty = r.y; } else { r.x = nx; r.y = ny; }
          r.a = Math.atan2(dy, dx); r.tl.rotation.y = Math.sin(T * 20) * .3;
        }
      }
      r.g.position.set(r.x, L.floorAt(r.x, r.y) + (r.wait > 0 ? 0 : Math.abs(Math.sin(T * 22)) * .02), r.y);
      r.g.rotation.y = -r.a;
      r.g.visible = near(r.x, r.y, 30);
    }

    // birds
    for (const b of this.birds) {
      b.t += dt;
      if (b.st === 0) {
        b.peck -= dt; if (b.peck < 0) { b.peck = rand(.5, 2.5); b.a += rand(-1, 1); }
        b.hd.position.y = .17 - (b.peck < .25 ? .06 : 0);
        b.w1.rotation.x = b.w2.rotation.x = 0;
        if (Math.hypot(b.x - P.x, b.y - P.y) < 4) {
          b.st = 1; const a = Math.atan2(b.y - P.y, b.x - P.x) + rand(-.6, .6), s = rand(4, 6);
          b.vx = Math.cos(a) * s; b.vy = Math.sin(a) * s; b.vz = rand(2.5, 4); b.a = a; b.t = 0;
        }
      } else if (b.st === 1) {
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vz = Math.min(b.vz + dt * 1.5, 6);
        const f = Math.sin(T * 28 + b.hx) * .9; b.w1.rotation.x = f; b.w2.rotation.x = -f;
        if (b.t > 7) { b.st = 2; b.t = 0; b.g.visible = false; }
      } else if (b.t > rand(20, 30) && Math.hypot(b.hx - P.x, b.hy - P.y) > 8) {
        b.st = 0; b.x = b.hx; b.y = b.hy; b.z = L.floorAt(b.x, b.y); b.g.visible = true;
      }
      if (b.st !== 2) { b.g.position.set(b.x, b.z, b.y); b.g.rotation.y = -b.a; if (b.st === 0) b.g.visible = near(b.x, b.y, 35); }
    }

    // steam vents
    for (const v of this.vents) {
      if (!near(v.x, v.y, 16)) continue;
      v.puff -= dt; if (v.puff < 0) { v.on = rand(1, 2.5); v.puff = rand(3, 8); }
      const rate = v.on > 0 ? 14 : 3; v.on -= dt;
      v.acc += dt * rate;
      while (v.acc > 1) { v.acc--; const g = Weather.gust || 0, k = rand(.45, .7);
        G.fxp('steam', v.x + rand(-.2, .2), v.y + rand(-.2, .2), v.z, rand(-.15, .15) + Weather.wind[0] * .3 * (.5 + g), rand(-.15, .15) + Weather.wind[1] * .3, rand(.8, 1.6), [k, k, k * 1.05], rand(.08, .12), MAT.SKY, rand(1.2, 2), -.4, 3, .3); }
    }

    // drips
    for (const d of this.drips) {
      if (!near(d.x, d.y, 14)) continue;
      if (d.land > 0 && (d.land -= dt) <= 0) G.fxp('splash', d.x, d.y, d.f + .06, 0, 0, 0, [.5, .7, .85], .16, MAT.LIQUID, .35, 0, 1.3);   // the drop lands
      d.acc -= dt; if (d.acc < 0) { d.acc = d.per * rand(.7, 1.3);
        const ft = Math.sqrt(Math.max(.02, d.z - d.f) * 2 / 9);   // fall time under gravity 9
        G.fxp('drop', d.x, d.y, d.z, 0, 0, -.5, [.5, .7, .85], .05, MAT.LIQUID, ft, 9);
        d.land = ft;
      }
    }

    // sparking wires
    for (const w of this.wires) {
      w.m.rotation.z = Math.sin(T * 1.3 + w.x) * .12;
      if (!near(w.x, w.y, 18)) continue;
      w.acc -= dt; if (w.acc < 0) { w.acc = rand(.8, 4.5);
        const n = (Math.random() * 3 + 1) | 0; for (let i = 0; i < n; i++) G.sparks(w.x, w.y, w.z, [1, .85, .4]);
        if (G.addLight) G.addLight(w.x, w.y, w.z, 0xffd080, 4, .12);
        if (Math.random() < .3 && typeof Audio2 !== 'undefined' && Audio2.play) try { Audio2.play('wallHit', { x: w.x, y: w.y, z: w.z }, .15); } catch (e) {}
      }
    }

    // neon flicker
    for (const f of this.flick) {
      const u = f.mat.uniforms.uBlink; f.ph += dt;
      if (f.mode === 0) { // buzzing: mostly on, random stutter
        if (f.dead > 0) { f.dead -= dt; u.value = Math.random() < .4 ? .9 : .08; }
        else { u.value = .92 + Math.sin(f.ph * 50) * .06; if (Math.random() < dt * .35) f.dead = rand(.1, .6); }
      } else { // dying tube
        u.value = (Math.sin(f.ph * 3.1) + Math.sin(f.ph * 7.7) > .6) ? (Math.random() < .2 ? .1 : 1) : .12;
      }
    }

    // holo ads
    for (const h of this.holos) {
      h.ph += dt; const k = Math.floor(h.ph / 3) % h.cols.length, c = h.cols[k] || h.cols[0];
      const glitch = (h.ph % 3) < .12;
      h.mat.uniforms.uCol.value.set(c.r, c.g, c.b);
      h.mat.uniforms.uBlink.value = glitch ? (Math.random() < .5 ? .2 : 1.2) : .75 + .15 * Math.sin(h.ph * 9);
      h.b.position.y = ((h.ph * .7) % 1) - .5; h.b.position.z = .03;
    }

    // searchlights
    for (const s of this.lights) {
      s.ph += dt * s.sp;
      s.m.rotation.set(Math.sin(s.ph * .7) * s.tilt, 0, Math.cos(s.ph) * s.tilt, 'YXZ');
    }

    // data streaks
    for (const s of this.streaks) {
      s.ph += dt * s.sp; const o = (s.ph % s.len) - s.len / 2;
      s.m.position.x = s.cx + s.ax * o; s.m.position.z = s.cy + s.ay * o;
      const bk = L.T(s.m.position.x + s.ws[0] * 0.1, s.m.position.z + s.ws[1] * 0.1);
      s.m.visible = bk.solid && (bk.h || 0) >= s.m.position.y && !L.T(s.m.position.x - s.ws[0] * 0.1, s.m.position.z - s.ws[1] * 0.1).solid;   // off the wall's end it would run through the air
      s.mat.uniforms.uBlink.value = 1 - Math.abs(o) / (s.len / 2) * .8;
    }

    // drain spores / fireflies
    if (L.def.id === 'drain') {
      this.sporeAcc += dt * 4;
      while (this.sporeAcc > 1) { this.sporeAcc--; const a = rand(0, TAU), r = rand(2.5, 10), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        const t = L.T(x, y); if (t.solid) continue; const f = L.floorAt(x, y);
        const c = Math.random() < .7 ? [.55, 1, .25] : [.3, .9, 1];
        G.particle(x, y, f + rand(.2, 1.6), rand(-.2, .2), rand(-.2, .2), rand(-.05, .15), c, rand(.012, .026), MAT.FX, rand(2.5, 4), -.03); }
    } else if (L.def.id === 'market' || L.def.id === 'rustline') {
      // drifting embers / ash near camera
      this.sporeAcc += dt * 2;
      while (this.sporeAcc > 1) { this.sporeAcc--; const a = rand(0, TAU), r = rand(1, 8), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        if (L.T(x, y).solid) continue;
        G.fxp('ember', x, y, L.floorAt(x, y) + rand(.1, .6), Weather.wind[0] * .6, Weather.wind[1] * .6, rand(.3, .8), [1, .55, .2], .035, MAT.FX, rand(1.5, 3), -.05, .5); }
    }

    try { this.updateExtra(dt, T, cx, cy); } catch (e) { if (!this._ew) { this._ew = 1; console.warn('life extra', e); } }
    // blowing paper
    const g = Weather.gust || 0, wx = Weather.wind[0] * (.6 + g) * 1.6, wy = Weather.wind[1] * (.6 + g) * 1.6;
    for (const p of this.papers) {
      p.life -= dt;
      if (p.life <= 0) {
        const a = rand(0, TAU), r = rand(2, 10), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        const t = L.T(x, y); if (t.solid || (L.def.sky && t.c !== null && t.c !== undefined && L.def.id !== 'drain')) { p.m.visible = false; p.life = .5; continue; }
        p.x = x; p.y = y; p.z = L.floorAt(x, y) + .02; p.vz = 0; p.life = p.sp; p.m.visible = true;
      }
      const f = L.floorAt(p.x, p.y), gs = Math.max(0, g + .2);
      if (Math.random() < dt * (.3 + gs)) p.vz = rand(.5, 1.6) * (.4 + gs);
      p.vz -= dt * 2.2; p.z += p.vz * dt; if (p.z < f + .02) { p.z = f + .02; p.vz = 0; }
      const air = p.z > f + .05 ? 1 : .35;
      const nx = p.x + wx * air * dt, ny = p.y + wy * air * dt;
      if (!L.T(nx, ny).solid) { p.x = nx; p.y = ny; } else p.life = 0;
      p.m.position.set(p.x, p.z + .01, p.y);
      if (air > .5) p.m.rotation.set(T * 4 + p.sp, T * 3, T * 2.3); else p.m.rotation.set(-Math.PI / 2, 0, p.sp);
    }
  },
};
function pick2(a, r) { for (let i = 0; i < 16 && a.length; i++) { const c = a[(Math.random() * a.length) | 0]; if (Math.abs(c[0] + .5 - r.x) + Math.abs(c[1] + .5 - r.y) < 6) return c; } return [r.x - .5 + rand(-1, 1), r.y - .5 + rand(-1, 1)]; }
