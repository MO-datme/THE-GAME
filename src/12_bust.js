// ===================================================================
// Bust: HD illustrated head-and-shoulders portraits, painted procedurally from an NPC's sprite
// descriptor (skin, hair, eyes, head shape, coat, collar, hood, hat, helmet/visor, goggles, mask,
// beard, mohawk, spots...). Used by Portrait for dialogue and Comms ID cards. 240 x 300 canvas.
// ===================================================================
const Bust = {
  paint(spr, key) {
    const W = 240, H = 300, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), r = mulberry(strHash(String(key) + 'bust'));
    const hx = (c, k) => Sprites.hx(c, k), cx = W / 2;
    const skin = spr.skin || '#c09070', shape = spr.headShape || 'box';
    const hs = clamp(spr.head || 1, 0.85, 1.2);
    const hw = ({ box: 50, long: 41, skull: 47, wedge: 45, dome: 51 }[shape] || 48) * (0.95 + r() * 0.08) * hs;
    const hh = ({ box: 62, long: 72, skull: 63, wedge: 65, dome: 60 }[shape] || 63) * hs;
    const jw = ({ box: 0.78, long: 0.5, skull: 0.48, wedge: 0.26, dome: 0.62 }[shape] || 0.6) * hw;
    const hy = 122, chin = hy + hh, bulk = clamp(spr.bulk || 1, 0.78, 1.6), OUT = 'rgba(6,6,10,0.85)';
    const headPath = (grow = 0) => {
      const w = hw + grow, h = hh + grow;
      g.beginPath(); g.moveTo(cx - w, hy);
      g.ellipse(cx, hy, w, h * 0.95, 0, Math.PI, 0);
      g.bezierCurveTo(cx + w, hy + h * 0.55, cx + jw + grow, hy + h * 0.88, cx, hy + h);
      g.bezierCurveTo(cx - jw - grow, hy + h * 0.88, cx - w, hy + h * 0.55, cx - w, hy);
      g.closePath();
    };
    const vgrad = (y0, y1, c0, c1) => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, c0); gr.addColorStop(1, c1); return gr; };
    const lit = (c) => { const gr = g.createLinearGradient(cx - hw * 1.4, 0, cx + hw * 1.4, 0); gr.addColorStop(0, hx(c, 1.25)); gr.addColorStop(0.55, c); gr.addColorStop(1, hx(c, 0.55)); return gr; };
    // ---- hood (behind) ----
    if (spr.hood) { g.fillStyle = vgrad(hy - hh, H, hx(spr.hood, 1.1), hx(spr.hood, 0.6)); g.beginPath(); g.ellipse(cx, hy + 6, hw + 26, hh + 22, 0, 0, TAU); g.fill(); g.fillRect(cx - hw - 26, hy, (hw + 26) * 2, H - hy); }
    // ---- torso / shoulders ----
    const sw = 96 * bulk, sy = chin + 26, coat = spr.coat || spr.cloth || '#404850';
    g.beginPath(); g.moveTo(cx - sw - 30, H); g.bezierCurveTo(cx - sw - 24, sy + 18, cx - sw * 0.7, sy - 4, cx - 26, sy - 14);
    g.lineTo(cx + 26, sy - 14); g.bezierCurveTo(cx + sw * 0.7, sy - 4, cx + sw + 24, sy + 18, cx + sw + 30, H); g.closePath();
    g.fillStyle = lit(coat); g.fill(); g.strokeStyle = OUT; g.lineWidth = 2.5; g.stroke();
    if (spr.pads && !spr.collar) { for (const s of [-1, 1]) { g.fillStyle = lit(spr.pads); g.beginPath(); g.ellipse(cx + s * sw * 0.72, sy + 10, sw * 0.32, 22, s * 0.25, 0, TAU); g.fill(); g.stroke(); } }
    // shirt / collar / tie (suits read as executives)
    const shirt = spr.collar || spr.cloth2 || spr.cloth || '#303030';
    g.fillStyle = spr.collar ? '#e8eef2' : hx(shirt, 0.9);
    g.beginPath(); g.moveTo(cx - 28, sy - 14); g.lineTo(cx, sy + 46); g.lineTo(cx + 28, sy - 14); g.closePath(); g.fill();
    if (spr.collar && (spr.coat || spr.cloth2)) {
      g.fillStyle = hx(spr.cloth2 || '#202428', 0.8); g.beginPath(); g.moveTo(cx - 6, sy - 6); g.lineTo(cx + 6, sy - 6); g.lineTo(cx + 8, sy + 44); g.lineTo(cx, sy + 54); g.lineTo(cx - 8, sy + 44); g.closePath(); g.fill();
      g.fillStyle = hx(coat, 0.75);
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 28, sy - 14); g.lineTo(cx + s * 4, sy + 52); g.lineTo(cx + s * 40, sy + 30); g.closePath(); g.fill(); g.strokeStyle = OUT; g.lineWidth = 1.5; g.stroke(); }
    }
    if (spr.vest) { g.fillStyle = lit(spr.vest); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 30, sy - 8); g.lineTo(cx + s * sw * 0.62, sy + 8); g.lineTo(cx + s * sw * 0.7, H); g.lineTo(cx + s * 14, H); g.closePath(); g.fill(); g.strokeStyle = OUT; g.lineWidth = 2; g.stroke(); } }
    if (spr.apron) { g.fillStyle = lit(spr.apron); g.fillRect(cx - sw * 0.45, sy + 34, sw * 0.9, H - sy); g.strokeStyle = hx(spr.apron, 0.6); g.lineWidth = 3; g.beginPath(); g.moveTo(cx - sw * 0.35, sy + 34); g.lineTo(cx - 20, sy - 6); g.moveTo(cx + sw * 0.35, sy + 34); g.lineTo(cx + 20, sy - 6); g.stroke(); }
    // neck
    g.fillStyle = vgrad(chin - 20, sy, hx(skin, 0.7), hx(skin, 0.85)); g.fillRect(cx - hw * 0.42, chin - 22, hw * 0.84, sy - chin + 10);
    if (spr.scarf) { g.fillStyle = lit(spr.scarf); g.beginPath(); g.ellipse(cx, sy - 8, hw * 0.95, 17, 0, 0, TAU); g.fill(); g.strokeStyle = OUT; g.lineWidth = 2; g.stroke(); g.beginPath(); g.moveTo(cx + 12, sy); g.lineTo(cx + 24, sy + 56); g.lineTo(cx + 40, sy + 52); g.lineTo(cx + 30, sy); g.fill(); }
    // ears
    g.fillStyle = hx(skin, 0.85);
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(cx + s * (hw - 1), hy + hh * 0.18, 8, 14, 0, 0, TAU); g.fill(); }
    // ---- head ----
    headPath(); g.fillStyle = skin; g.fill();
    g.save(); headPath(); g.clip();
    g.fillStyle = lit(skin); g.fillRect(cx - hw - 4, hy - hh - 4, hw * 2 + 8, hh * 2 + 8);
    const sh = g.createRadialGradient(cx - hw * 0.35, hy - hh * 0.2, hw * 0.1, cx, hy + hh * 0.2, hh * 1.25);
    sh.addColorStop(0, 'rgba(255,240,220,0.18)'); sh.addColorStop(0.6, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.45)');
    g.fillStyle = sh; g.fillRect(cx - hw - 4, hy - hh - 4, hw * 2 + 8, hh * 2 + 8);
    // cheek bones
    g.fillStyle = 'rgba(0,0,0,0.07)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(cx + s * hw * 0.78, hy + hh * 0.48, hw * 0.16, hh * 0.22, s * 0.3, 0, TAU); g.fill(); }
    // spots / tumors
    if (spr.spots || spr.tumors) { const sc = spr.spots || spr.tumors; for (let i = 0; i < 7; i++) { g.fillStyle = sc; g.globalAlpha = 0.75; g.beginPath(); g.arc(cx + (r() - 0.5) * hw * 1.6, hy - hh * 0.5 + r() * hh * 1.2, 2 + r() * (spr.tumors ? 7 : 3.5), 0, TAU); g.fill(); } g.globalAlpha = 1; }
    g.restore();
    // eyes
    const ey = hy + hh * 0.1, ex = hw * 0.4, ec = spr.eyes || '#202020', glow = (() => { const c = new THREE.Color(ec); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.45; })();
    const ew = 12 * (spr.eyeW ? 1 + spr.eyeW : 1);
    for (const s of [-1, 1]) {
      const x = cx + s * ex;
      g.fillStyle = hx(skin, 0.6); g.beginPath(); g.ellipse(x, ey - 1, ew + 3, 8, 0, Math.PI, 0); g.fill();   // socket shadow
      g.fillStyle = glow ? '#0a0c10' : '#e8e4dc'; g.beginPath(); g.moveTo(x - ew, ey); g.quadraticCurveTo(x, ey - 8, x + ew, ey); g.quadraticCurveTo(x, ey + 6, x - ew, ey); g.fill();
      if (glow) { g.shadowColor = ec; g.shadowBlur = 12; }
      g.fillStyle = glow ? ec : hx(ec === '#202020' ? '#5a3a28' : ec, 1); g.beginPath(); g.arc(x + s * 1, ey - 0.5, glow ? 4.5 : 5, 0, TAU); g.fill();
      g.shadowBlur = 0;
      if (!glow) { g.fillStyle = '#101010'; g.beginPath(); g.arc(x + s, ey - 0.5, 2.4, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(x + s - 2, ey - 3, 1.6, 1.6); }
      g.strokeStyle = OUT; g.lineWidth = 2; g.beginPath(); g.moveTo(x - ew, ey); g.quadraticCurveTo(x, ey - 8.5, x + ew, ey); g.stroke();
      // brow
      g.strokeStyle = spr.hair ? hx(spr.hair, 0.75) : hx(skin, 0.45); g.lineWidth = 4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x - s * ew * 1.05, ey - 12 + (shape === 'wedge' ? 2 : 0)); g.lineTo(x + s * ew * 0.95, ey - 15 + (spr.collar ? 2 : 0)); g.stroke(); g.lineCap = 'butt';
    }
    if (spr.eye3) { g.shadowColor = ec; g.shadowBlur = 10; g.fillStyle = ec; g.beginPath(); g.ellipse(cx, hy - hh * 0.35, 5, 8, 0, 0, TAU); g.fill(); g.shadowBlur = 0; }
    // nose + mouth
    g.strokeStyle = hx(skin, 0.55); g.lineWidth = 2.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx + 2, ey + 6); g.quadraticCurveTo(cx + 9, ey + hh * 0.3, cx + 2, ey + hh * 0.34); g.lineTo(cx - 6, ey + hh * 0.33); g.stroke();
    const my = hy + hh * 0.6, mw = hw * (spr.mouth ? 0.5 : 0.34);
    if (spr.mouth) { g.fillStyle = '#300808'; g.beginPath(); g.ellipse(cx, my, mw, 7, 0, 0, TAU); g.fill(); }
    g.strokeStyle = hx(skin, 0.42); g.lineWidth = 2.6; g.beginPath(); g.moveTo(cx - mw, my); g.quadraticCurveTo(cx, my + (spr.collar ? 0 : 3), cx + mw, my - (spr.collar ? 1 : 0)); g.stroke();
    g.strokeStyle = hx(skin, 0.75); g.lineWidth = 2; g.beginPath(); g.moveTo(cx - mw * 0.6, my + 8); g.quadraticCurveTo(cx, my + 11, cx + mw * 0.6, my + 8); g.stroke();
    g.lineCap = 'butt';
    // beard / mask
    if (spr.beard) { g.save(); headPath(); g.clip(); g.fillStyle = lit(spr.beard); g.beginPath(); g.moveTo(cx - hw - 2, hy + hh * 0.25); g.quadraticCurveTo(cx - hw * 0.5, my - 4, cx - mw - 4, my - 6); g.quadraticCurveTo(cx, my - 12, cx + mw + 4, my - 6); g.quadraticCurveTo(cx + hw * 0.5, my - 4, cx + hw + 2, hy + hh * 0.25); g.lineTo(cx + hw + 2, chin + 10); g.lineTo(cx - hw - 2, chin + 10); g.closePath(); g.fill(); g.fillStyle = hx(skin, 0.4); g.beginPath(); g.ellipse(cx, my + 1, mw * 0.8, 3.5, 0, 0, TAU); g.fill(); g.restore(); }
    if (spr.mask) { g.save(); headPath(); g.clip(); g.fillStyle = lit(spr.mask); g.fillRect(cx - hw - 4, ey + hh * 0.22, hw * 2 + 8, hh); g.strokeStyle = hx(spr.mask, 0.6); g.lineWidth = 2; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(cx - hw * 0.5, my + i * 9 - 4); g.lineTo(cx + hw * 0.5, my + i * 9 - 4); g.stroke(); } g.restore(); }
    // head outline
    headPath(); g.strokeStyle = OUT; g.lineWidth = 3; g.stroke();
    // ---- hair & headwear ----
    if (spr.hair && !spr.helmet && !spr.hood) {
      g.fillStyle = lit(spr.hair); g.beginPath();
      if (shape === 'long' || spr.collar) { // slicked back, sharp parting
        g.moveTo(cx - hw - 3, hy - hh * 0.1); g.ellipse(cx, hy - 4, hw + 4, hh * 1.0, 0, Math.PI, 0); g.lineTo(cx + hw + 3, hy - hh * 0.1);
        g.quadraticCurveTo(cx + hw * 0.8, hy - hh * 0.7, cx + hw * 0.25, hy - hh * 0.8); g.quadraticCurveTo(cx - hw * 0.5, hy - hh * 0.74, cx - hw - 3, hy - hh * 0.1);
      } else { // cropped with a fringe
        g.moveTo(cx - hw - 4, hy + 2); g.ellipse(cx, hy - 4, hw + 5, hh * 1.0, 0, Math.PI, 0); g.lineTo(cx + hw + 4, hy + 2);
        for (let i = 6; i >= 0; i--) g.lineTo(cx - hw + (i / 6) * hw * 2, hy - hh * 0.5 + (i % 2) * 9);
      }
      g.closePath(); g.fill(); g.strokeStyle = OUT; g.lineWidth = 2.5; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2; g.beginPath(); g.ellipse(cx - 6, hy - hh * 0.55, hw * 0.6, hh * 0.35, -0.2, Math.PI * 1.1, Math.PI * 1.6); g.stroke();
    }
    if (spr.mohawk) { g.fillStyle = lit(spr.mohawk); g.beginPath(); for (let i = 0; i <= 6; i++) { const t = i / 6, x = cx - 10 + t * 20, y = hy - hh * 0.95 - 26 - Math.sin(t * Math.PI) * 10; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.lineTo(cx + 12, hy - hh * 0.5); g.lineTo(cx - 12, hy - hh * 0.5); g.closePath(); g.fill(); g.strokeStyle = OUT; g.lineWidth = 2; g.stroke(); }
    if (spr.hood) { g.fillStyle = vgrad(hy - hh, chin, hx(spr.hood, 1.15), hx(spr.hood, 0.7)); g.beginPath(); g.ellipse(cx, hy + 4, hw + 22, hh + 18, 0, 0, TAU); g.ellipse(cx, hy + 10, hw + 2, hh + 4, 0, 0, TAU, true); g.fill('evenodd'); g.strokeStyle = OUT; g.lineWidth = 2.5; g.beginPath(); g.ellipse(cx, hy + 10, hw + 2, hh + 4, 0, 0, TAU); g.stroke(); }
    if (spr.helmet) { g.fillStyle = lit(spr.helmet); g.beginPath(); g.moveTo(cx - hw - 7, ey - 4); g.ellipse(cx, hy, hw + 7, hh + 5, 0, Math.PI, 0); g.lineTo(cx + hw + 7, ey - 4); g.closePath(); g.fill(); g.strokeStyle = OUT; g.lineWidth = 2.5; g.stroke(); }
    if (spr.visor) { g.shadowColor = spr.visor; g.shadowBlur = 14; g.fillStyle = spr.visor; g.beginPath(); g.moveTo(cx - hw - 5, ey - 10); g.lineTo(cx + hw + 5, ey - 10); g.lineTo(cx + hw + 2, ey + 8); g.lineTo(cx - hw - 2, ey + 8); g.closePath(); g.fill(); g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(cx - hw, ey - 8, hw * 2, 3); g.strokeStyle = OUT; g.lineWidth = 2; g.stroke(); }
    if (spr.goggles) { g.fillStyle = '#202024'; g.fillRect(cx - hw - 4, ey - hh * 0.42 - 7, hw * 2 + 8, 12); for (const s of [-1, 1]) { g.shadowColor = spr.goggles; g.shadowBlur = 10; g.fillStyle = spr.goggles; g.beginPath(); g.arc(cx + s * ex, ey - hh * 0.42, 11, 0, TAU); g.fill(); g.shadowBlur = 0; g.strokeStyle = OUT; g.lineWidth = 3; g.stroke(); g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.arc(cx + s * ex - 3, ey - hh * 0.42 - 3, 3, 0, TAU); g.fill(); } }
    if (spr.hat) { g.fillStyle = lit(spr.hat); g.beginPath(); g.ellipse(cx, hy - hh * 0.62, hw + 26, 11, 0, 0, TAU); g.fill(); g.strokeStyle = OUT; g.lineWidth = 2.5; g.stroke(); g.beginPath(); g.moveTo(cx - hw * 0.85, hy - hh * 0.62); g.lineTo(cx - hw * 0.75, hy - hh * 1.25); g.quadraticCurveTo(cx, hy - hh * 1.38, cx + hw * 0.75, hy - hh * 1.25); g.lineTo(cx + hw * 0.85, hy - hh * 0.62); g.closePath(); g.fill(); g.stroke(); }
    if (spr.crown) { g.fillStyle = lit(spr.crown); g.beginPath(); g.moveTo(cx - hw * 0.8, hy - hh * 0.75); for (let i = 0; i <= 8; i++) g.lineTo(cx - hw * 0.8 + i / 8 * hw * 1.6, hy - hh * (i % 2 ? 1.25 : 0.95)); g.lineTo(cx + hw * 0.8, hy - hh * 0.75); g.closePath(); g.fill(); g.strokeStyle = OUT; g.lineWidth = 2; g.stroke(); }
    return cv;
  }
};
