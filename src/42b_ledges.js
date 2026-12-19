// ===================================================================
// Ledge dressing for the raised decks, roofs and pump housings (41b_expand):
// every edge that drops 0.5 or more gets a lip with a thin light strip, so
// a jump target reads in the dark, and the face under it gets struts or rungs
// standing on the lower floor. Everything here touches the deck it trims.
// ===================================================================
(Decor.extras = Decor.extras || []).push((L, K) => {
  const { box, R1, outdoor, lid } = K;
  const STRIP = { rustline: 0xffb040, market: 0xff4fb0, drain: 0x9adf50, tower: 0x40e0ff, terrace: 0xffd890 }[lid] || 0xffb040;
  const LIP = { rustline: 0x4a4238, market: 0x3a2a40, drain: 0x2e3624, tower: 0x2a3a44, terrace: 0x6a5a48 }[lid] || 0x404040;
  const STRUT = { rustline: 0x5a5048, market: 0x4a3a50, drain: 0x3a4430, tower: 0x34505a, terrace: 0x7a6a58 }[lid] || 0x505050;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    const t = L.T(x, y); if (t.solid || t.doorRef) continue;
    const f = t.f || 0; if (f < 0.6) continue;
    for (const [dx, dy] of dirs) {
      const B = L.T(x + dx, y + dy); if (B.solid || B === L.OOB) continue;
      const bf = B.f || 0, drop = f - bf; if (drop < 0.5) continue;
      const ex = x + 0.5 + dx * 0.5, ez = y + 0.5 + dy * 0.5, along = dx !== 0;   // edge centre; the edge runs along z when dx != 0
      const w = along ? 0.06 : 1, d = along ? 1 : 0.06;
      // lip: a kerb on the deck's edge, with a light strip on its outer face
      box(along ? 0.08 : 1, 0.06, along ? 1 : 0.08, ex - dx * 0.04, f + 0.03, ez - dy * 0.04, LIP, MAT.METAL);
      box(along ? 0.012 : 0.96, 0.018, along ? 0.96 : 0.012, ex + dx * 0.002, f + 0.035, ez + dy * 0.002, mulCol(STRIP, 0.5), MAT.NEON, true);
      // face: rungs on a jumpable rise (a hint that this is the way up), struts on taller drops
      const climb = drop <= 0.8;
      for (const o of climb ? [-0.18, 0.18] : [-0.4, 0, 0.4]) {
        const sx = ex + (along ? 0 : o) + dx * 0.03, sz = ez + (along ? o : 0) + dy * 0.03;
        box(0.045, drop, 0.045, sx, bf + drop / 2, sz, STRUT, MAT.METAL);
      }
      if (climb) for (let k = 1; k * 0.22 < drop - 0.05; k++) box(along ? 0.035 : 0.4, 0.03, along ? 0.4 : 0.035, ex + dx * 0.05, bf + k * 0.22, ez + dy * 0.05, STRUT, MAT.METAL);
      else if (drop > 1 && R1() < 0.5) box(along ? 0.03 : 0.8, 0.04, along ? 0.8 : 0.03, ex + dx * 0.035, bf + drop * 0.5, ez + dy * 0.035, STRUT, MAT.METAL);   // cross brace
      void w; void d; void outdoor;
    }
  }
});
