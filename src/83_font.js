// ===================================================================
// BigText: a 5-row block-letter font drawn on the UI glyph grid.
// Used by act title cards, district cards, the epilogue and HUD banners.
// ===================================================================
const BIGFONT = (() => {
  const F = {
    A: [' ### ', '#   #', '#####', '#   #', '#   #'], B: ['#### ', '#   #', '#### ', '#   #', '#### '],
    C: [' ####', '#    ', '#    ', '#    ', ' ####'], D: ['#### ', '#   #', '#   #', '#   #', '#### '],
    E: ['#####', '#    ', '#### ', '#    ', '#####'], F: ['#####', '#    ', '#### ', '#    ', '#    '],
    G: [' ####', '#    ', '#  ##', '#   #', ' ####'], H: ['#   #', '#   #', '#####', '#   #', '#   #'],
    I: ['###', ' # ', ' # ', ' # ', '###'], J: ['  ###', '   # ', '   # ', '#  # ', ' ##  '],
    K: ['#   #', '#  # ', '###  ', '#  # ', '#   #'], L: ['#    ', '#    ', '#    ', '#    ', '#####'],
    M: ['#   #', '## ##', '# # #', '#   #', '#   #'], N: ['#   #', '##  #', '# # #', '#  ##', '#   #'],
    O: [' ### ', '#   #', '#   #', '#   #', ' ### '], P: ['#### ', '#   #', '#### ', '#    ', '#    '],
    Q: [' ### ', '#   #', '# # #', '#  # ', ' ## #'], R: ['#### ', '#   #', '#### ', '#  # ', '#   #'],
    S: [' ####', '#    ', ' ### ', '    #', '#### '], T: ['#####', '  #  ', '  #  ', '  #  ', '  #  '],
    U: ['#   #', '#   #', '#   #', '#   #', ' ### '], V: ['#   #', '#   #', '#   #', ' # # ', '  #  '],
    W: ['#   #', '#   #', '# # #', '## ##', '#   #'], X: ['#   #', ' # # ', '  #  ', ' # # ', '#   #'],
    Y: ['#   #', ' # # ', '  #  ', '  #  ', '  #  '], Z: ['#####', '   # ', '  #  ', ' #   ', '#####'],
    0: [' ### ', '#  ##', '# # #', '##  #', ' ### '], 1: [' # ', '## ', ' # ', ' # ', '###'],
    2: ['#### ', '    #', ' ### ', '#    ', '#####'], 3: ['#### ', '    #', ' ### ', '    #', '#### '],
    4: ['#   #', '#   #', '#####', '    #', '    #'], 5: ['#####', '#    ', '#### ', '    #', '#### '],
    6: [' ### ', '#    ', '#### ', '#   #', ' ### '], 7: ['#####', '    #', '   # ', '  #  ', '  #  '],
    8: [' ### ', '#   #', ' ### ', '#   #', ' ### '], 9: [' ### ', '#   #', ' ####', '    #', ' ### '],
    ' ': ['  ', '  ', '  ', '  ', '  '], '.': [' ', ' ', ' ', ' ', '#'], ',': [' ', ' ', ' ', '#', '#'],
    '-': ['   ', '   ', '###', '   ', '   '], '!': ['#', '#', '#', ' ', '#'], '?': ['### ', '   #', ' ## ', '    ', ' #  '],
    ':': [' ', '#', ' ', '#', ' '], "'": ['#', '#', ' ', ' ', ' '], '/': ['    #', '   # ', '  #  ', ' #   ', '#    ']
  };
  return F;
})();
// HD display type (the block-letter glyph font above is kept only as legacy data).
// Coordinates stay in layout-grid cells: a BigText line occupies 5 rows.
const BigText = {
  H: 5,
  glyph(ch) { return BIGFONT[ch] || BIGFONT[ch.toUpperCase()] || BIGFONT['?']; },
  size(sc = 1) { return HD.ch * 4.4 * sc; },
  sp(sc = 1) { return this.size(sc) * 0.05; },
  width(s, sc = 1) { return Math.ceil(HD.measure(String(s).toUpperCase(), this.size(sc), 800, 2, this.sp(sc)) / HD.cw); },
  fits(s, margin = 4) { return this.width(s) <= R.ucols - margin * 2; },
  // split into lines that fit on screen (word wrap on the display face)
  lines(s, margin = 4) {
    const words = String(s).toUpperCase().split(' '), out = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (this.width(t) <= R.ucols - margin * 2 || !cur) cur = t; else { out.push(cur); cur = w; } }
    if (cur) out.push(cur);
    return out;
  },
  // opts: col (number or fn(row 0..4, x) -> col: becomes a vertical gradient), shadow col, reveal 0..1, glitch 0..1, scale
  draw(x, y, s, opts = {}) {
    s = String(s).toUpperCase();
    const g = HD.g, sc = opts.scale || 1, size = this.size(sc), sp = this.sp(sc), reveal = clamp(opts.reveal ?? 1, 0, 1);
    const X = x * HD.cw, Yc = (y + 2.5) * HD.ch, wpx = HD.measure(s, size, 800, 2, sp);
    if (reveal <= 0.01) return Math.ceil(wpx / HD.cw);
    g.save();
    g.font = HD.font(size, 800, 2); g.textAlign = 'left'; g.textBaseline = 'middle'; HD.spacing(sp);
    // reveal: soft left-to-right wipe + fade
    if (reveal < 1) { g.beginPath(); g.rect(X - 20, Yc - size, (wpx + 40) * Math.min(1, reveal * 1.25), size * 2); g.clip(); g.globalAlpha = 0.3 + 0.7 * reveal; }
    let fill;
    if (typeof opts.col === 'function') { fill = g.createLinearGradient(0, Yc - size * 0.38, 0, Yc + size * 0.38); for (let j = 0; j < 5; j++) fill.addColorStop(j / 4, HD.css(opts.col(j, x), 1)); }
    else fill = HD.css(opts.col ?? 0xffffff, 1);
    if (opts.shadow !== undefined && opts.shadow !== null) { g.fillStyle = HD.css(opts.shadow, 0.9); g.fillText(s, X + size * 0.035, Yc + size * 0.05); }
    // soft neon bloom behind the face (used sparingly: one blurred pass)
    g.shadowColor = typeof opts.col === 'function' ? HD.css(opts.col(2, x), 0.45) : HD.css(opts.col ?? 0xffffff, 0.35); g.shadowBlur = size * 0.18;
    g.fillStyle = fill;
    if (opts.glitch && Math.random() < opts.glitch) {
      // sliced glitch: draw in three horizontal bands with small offsets
      g.shadowBlur = 0;
      for (let k = 0; k < 3; k++) { g.save(); g.beginPath(); g.rect(X - 40, Yc - size * 0.5 + k * size / 3, wpx + 80, size / 3); g.clip(); g.fillText(s, X + (Math.random() - 0.5) * size * 0.12, Yc); g.restore(); }
    } else g.fillText(s, X, Yc);
    g.shadowBlur = 0;
    HD.spacing(0);
    g.restore();
    return Math.ceil(wpx / HD.cw);
  },
  center(y, s, opts = {}) { const w = this.width(String(s).toUpperCase(), opts.scale || 1); return this.draw((R.ucols - w) / 2, y, s, opts); },
  // multi-line centred display text; returns rows used. Long single words shrink to fit.
  block(y, s, opts = {}) {
    const ls = this.lines(s, opts.margin ?? 3);
    const mw = Math.max(...ls.map(l => this.width(l)));
    const sc = mw > R.ucols - 4 ? (R.ucols - 4) / mw : 1;
    const o = Object.assign({}, opts, { scale: sc });
    ls.forEach((l, i) => this.center(y + i * 6 * sc, l, o));
    return Math.ceil(ls.length * 6 * sc - 1);
  }
};
