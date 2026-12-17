// ===================================================================
// NEON ROT : KESSLER SPRAWL  -- core utilities
// ===================================================================
'use strict';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const chance = p => Math.random() < p;
const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); };
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const strHash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rgb = (r, g, b) => ((r & 255) << 16) | ((g & 255) << 8) | (b & 255);
const hexToArr = h => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const mulCol = (h, m) => rgb(clamp(((h >> 16) & 255) * m, 0, 255), clamp(((h >> 8) & 255) * m, 0, 255), clamp((h & 255) * m, 0, 255));
const fmt = n => Math.round(n).toLocaleString('en-US');

// Seeded RNG for deterministic textures
function mulberry(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Word-wrap helper for the ASCII UI
function wrap(text, width) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      if (!line.length) line = word;
      else if ((line + ' ' + word).length <= width) line += ' ' + word;
      else { out.push(line); line = word; }
      while (line.length > width) { out.push(line.slice(0, width)); line = line.slice(width); }
    }
    out.push(line);
  }
  return out;
}

// ---------------- Input ----------------
const Input = {
  keys: {}, pressed: {}, mouseDX: 0, mouseDY: 0, mouseDown: [false, false, false],
  clicked: [false, false, false], wheel: 0, locked: false, mx: 0, my: 0, typed: [],
  init(canvas) {
    window.addEventListener('keydown', e => {
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backquote'].includes(e.code)) e.preventDefault();
      if (!this.keys[e.code]) this.pressed[e.code] = true;
      this.keys[e.code] = true;
      this.typed.push(e.key);
      Audio2.unlock();
    });
    window.addEventListener('keyup', e => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; this.mouseDown = [false, false, false]; });
    canvas.addEventListener('mousedown', e => {
      this.mouseDown[e.button] = true; this.clicked[e.button] = true;
      Audio2.unlock();
      if (Game.wantsPointerLock() && !this.locked) this.requestLock(canvas);
    });
    window.addEventListener('mouseup', e => { this.mouseDown[e.button] = false; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('mousemove', e => {
      if (this.locked) { this.mouseDX += e.movementX; this.mouseDY += e.movementY; }
      this.mx = e.clientX; this.my = e.clientY;
    });
    canvas.addEventListener('wheel', e => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked && Game.state === 'play') Game.openPause();
    });
    // touch: minimal support (tap = click)
    canvas.addEventListener('touchstart', e => { const t = e.touches[0]; this.mx = t.clientX; this.my = t.clientY; this.clicked[0] = true; Audio2.unlock(); }, { passive: true });
  },
  requestLock(canvas) {
    try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { }
  },
  releaseLock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { } },
  hit(code) { return !!this.pressed[code]; },
  endFrame() { this.pressed = {}; this.clicked = [false, false, false]; this.mouseDX = 0; this.mouseDY = 0; this.wheel = 0; this.typed = []; }
};

// ---------------- Save storage (safe) ----------------
const Store = {
  get(k) { try { const v = localStorage.getItem('neonrot_' + k); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem('neonrot_' + k, JSON.stringify(v)); } catch (e) { } },
  del(k) { try { localStorage.removeItem('neonrot_' + k); } catch (e) { } }
};

const VIEW_K = 1.6; // view-distance multiplier on every district's fog
