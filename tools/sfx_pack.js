// Regenerates assets/sfx/*.ogg from the Kenney CC0 audio packs.
// Usage: node tools/sfx_pack.js [/tmp/up/audio]
// Each output is mono Ogg/Opus, silence-trimmed, peak-normalised, short. tools/build.js embeds them as
// base64 into dist/index.html as SFX_DATA = { name: [b64, ...] }. Files are named <name>__<n>.ogg; every
// variant of a name is picked at random at play time (20_audio.js).
// Mapping: game sound name -> Kenney source files (+ trim / pitch / filter options).
//   opts: t = max seconds kept, ss = start offset, rate = pitch factor (asetrate), hp/lp = filter Hz,
//         br = opus kbps (default 32), fade = fade-out seconds, notrim = keep leading silence
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const SRC = process.argv[2] || '/tmp/up/audio';
const OUT = path.join(__dirname, '..', 'assets', 'sfx');
const I = 'kenney_impact-sounds/Audio/', F = 'kenney_interface-sounds/Audio/', R = 'kenney_rpg-audio/Audio/',
  S = 'kenney_sci-fi-sounds/Audio/', C = 'kenney_casino-audio/Audio/', U = 'kenney_ui-audio/Audio/';
const n3 = (pre, ids, o) => ids.map(i => [pre + String(i).padStart(3, '0') + '.ogg', o]);
const L = (pre, ids, o) => ids.map(i => [pre + i + '.ogg', o]);
const MAP = {
  // --- gun transients (layered under the procedural synth body in 20_audio.js) ---
  crack:     n3(S + 'explosionCrunch_', [0, 1, 2], { t: 0.2, fade: 0.08, hp: 300 }),       // pistol/smg/enemyShot crack
  blast:     n3(S + 'explosionCrunch_', [3, 4], { t: 0.45, fade: 0.2 }),                   // shotgun/revolver body
  thump:     n3(S + 'lowFrequency_explosion_', [0, 1], { t: 0.6, fade: 0.3 }),             // low end layer
  mech:      [...L(R + 'metalLatch', [''], { t: 0.2 }), ...L(R + 'metalClick', [''], { t: 0.25 })], // bolt/action clack
  shell:     n3(I + 'impactTin_medium_', [0, 1, 2, 3], { rate: 1.35, t: 0.18 }),
  laserbig:  n3(S + 'laserLarge_', [0, 2, 4], { t: 0.6, fade: 0.25 }),                     // rail, laser
  laserret:  n3(S + 'laserRetro_', [0, 1, 2, 3], { t: 0.24 }),                             // plasma
  lasersml:  n3(S + 'laserSmall_', [0, 1, 3], { t: 0.3 }),                                 // bolt, enemy energy
  glitch:    n3(F + 'glitch_', [1, 2, 3, 4], {}),                                          // arc, hack, zap
  field:     n3(S + 'forceField_', [0, 1, 2], { t: 0.7, fade: 0.3 }),                      // ability, teleport, dash
  slime:     [[S + 'slime_000.ogg', { t: 0.45 }], [S + 'slime_001.ogg', { ss: 0.3, t: 0.5, fade: 0.2 }], [S + 'slime_001.ogg', { ss: 2.0, t: 0.5, fade: 0.2 }]],
  launch:    n3(S + 'thrusterFire_', [0, 2], { t: 0.45, fade: 0.3 }),                      // launcher / rocket
  whoosh:    L(R + 'cloth', [1, 2, 3, 4], { t: 0.35, fade: 0.12, hp: 250 }),               // swing, jump
  slice:     L(R + 'knifeSlice', ['', 2], { t: 0.4, fade: 0.15 }),
  draw:      L(R + 'drawKnife', [1, 2, 3], { t: 0.4 }),
  // --- impacts ---
  punch:     n3(I + 'impactPunch_heavy_', [0, 1, 2, 3], { t: 0.4, fade: 0.15 }),
  punchm:    n3(I + 'impactPunch_medium_', [0, 1, 2, 3], { t: 0.35, fade: 0.15 }),
  soft:      n3(I + 'impactSoft_heavy_', [0, 1, 2], { t: 0.4, fade: 0.15 }),
  metal:     [...n3(I + 'impactMetal_light_', [0, 1, 2], { t: 0.3, fade: 0.1 }), ...n3(I + 'impactMetal_medium_', [0, 3], { t: 0.3 })],
  metalbig:  n3(S + 'impactMetal_', [0, 2, 4], { t: 0.5, fade: 0.2 }),
  ping:      n3(I + 'impactMetal_heavy_', [0, 2, 4], { t: 0.25 }),
  wall:      [...n3(I + 'impactGeneric_light_', [0, 1, 2, 3], { t: 0.14 }), ...n3(I + 'impactPlate_light_', [0], { t: 0.18, fade: 0.08 })],
  glass:     [...n3(I + 'impactGlass_heavy_', [0, 1, 4], { t: 0.45 }), ...n3(I + 'impactGlass_medium_', [0], { t: 0.45 })],
  boom:      n3(S + 'explosionCrunch_', [1, 2, 3, 4], { t: 1.3, fade: 0.6 }),
  bell:      n3(I + 'impactBell_heavy_', [2, 3, 4], { t: 0.6, fade: 0.3 }),
  // --- footsteps (surface aware) ---
  step_concrete: n3(I + 'footstep_concrete_', [0, 1, 2, 3, 4], {}),
  step_metal:    n3(I + 'impactPlate_light_', [1, 2, 3], { t: 0.14, fade: 0.08, lp: 3500 }),
  step_grass:    n3(I + 'footstep_grass_', [0, 1, 2, 3], { t: 0.3, fade: 0.15 }),
  step_dirt:     L(R + 'footstep0', [0, 2, 4, 6, 8], { t: 0.22, fade: 0.08 }),
  step_water:    n3(I + 'impactSoft_medium_', [0, 2, 4], { t: 0.18, fade: 0.08, lp: 2200 }), // + procedural splash layer
  step_wood:     n3(I + 'footstep_wood_', [0, 1, 2, 3], { t: 0.25, fade: 0.1 }),
  plate:     n3(I + 'impactPlate_heavy_', [0, 2], { t: 0.35, fade: 0.15 }),                 // heavy landing on metal
  softm:     n3(I + 'impactSoft_medium_', [1, 3], { t: 0.3, fade: 0.12 }),                  // flesh
  crunch:    n3(I + 'impactMining_', [0, 2, 4], { t: 0.3, fade: 0.12 }),                    // headshot / bone
  pot:       L(R + 'metalPot', [1, 2], { t: 0.4, fade: 0.2 }),                              // metal clang
  // --- world / interaction ---
  door:      n3(S + 'doorOpen_', [0, 1, 2], {}),
  doorclose: n3(S + 'doorClose_', [0, 1], {}),
  creak:     L(R + 'creak', [1, 3], { t: 0.6, fade: 0.2 }),
  latch:     L(R + 'metalLatch', [''], {}),
  beltgrab:  L(R + 'beltHandle', [1, 2], { t: 0.3 }),
  cloth:     L(R + 'clothBelt', ['', 2], { t: 0.45, fade: 0.2 }),
  coins:     [...L(C + 'chips-stack-', [1, 2, 3, 5], {}), ...L(C + 'chips-collide-', [1, 3], {}), ...L(R + 'handleCoins', [2], {})],
  coinbag:   [...L(C + 'chips-handle-', [1, 6], { t: 0.6, fade: 0.2 }), ...L(R + 'handleCoins', [''], { t: 0.6, fade: 0.25 })],
  computer:  [[S + 'computerNoise_000.ogg', { t: 0.45, fade: 0.15 }], [S + 'computerNoise_001.ogg', { ss: 1, t: 0.45, fade: 0.15 }], [S + 'computerNoise_002.ogg', { ss: 2, t: 0.45, fade: 0.15 }]],
  // --- UI ---
  ui_click:   L(U + 'click', [1, 2, 3], {}),
  ui_hover:   L(U + 'rollover', [2, 3, 4], {}),
  ui_select:  n3(F + 'select_', [1, 2, 7, 8], {}),
  ui_back:    n3(F + 'back_', [1, 2, 3, 4], {}),
  ui_open:    n3(F + 'maximize_', [2, 7, 8], {}),
  ui_close:   n3(F + 'minimize_', [2, 7, 8], {}),
  ui_error:   n3(F + 'error_', [1, 2, 4, 8], {}),
  ui_type:    n3(F + 'tick_', [1, 2], {}),
  ui_toggle:  n3(F + 'toggle_', [1, 2, 4], {}),
  confirm:    n3(F + 'confirmation_', [1, 3], {}),
  confirmbig: n3(F + 'confirmation_', [2, 4], {}),
  question:   n3(F + 'question_', [2, 3], {}),
  bong:       n3(F + 'bong_', [1], {}),
  pluck:      n3(F + 'pluck_', [1, 2], {}),
  drop:       n3(F + 'drop_', [1, 2, 3], {}),
  chime:      n3(F + 'glass_', [1, 2, 3, 5], { t: 0.3, fade: 0.1 }),
  ui_switch:  n3(F + 'switch_', [1, 3, 5], {}),                                                // terminal keys
  ui_scroll:  n3(F + 'scroll_', [1, 2, 3], {}),
  static:     n3(F + 'scratch_', [1, 2, 3, 4], { t: 0.35, fade: 0.1 }),                          // comm static bursts
  book:       [...L(R + 'bookFlip', [1, 2, 3], { t: 0.4, fade: 0.15 })],                          // journal pages
  bookopen:   [...L(R + 'bookOpen', [''], { t: 0.5, fade: 0.2 }), ...L(R + 'bookClose', [''], { t: 0.5, fade: 0.2 })],
  // --- ambience loops (crossfaded into seamless loops at decode time) ---
  amb_hum:      [[S + 'spaceEngineLow_001.ogg', { notrim: 1, t: 4, br: 20 }]],
  amb_engine:   [[S + 'spaceEngineSmall_002.ogg', { notrim: 1, t: 3.2, br: 20 }]],
  amb_computer: [[S + 'computerNoise_003.ogg', { notrim: 1, t: 3.5, br: 20 }]],
  amb_field:    [[S + 'forceField_003.ogg', { notrim: 1, t: 0.95, br: 24 }]],
  amb_circ:     [[S + 'engineCircular_001.ogg', { notrim: 1, t: 3, br: 20 }]],
};

function peakDb(file) {
  const r = require('child_process').spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /max_volume:\s*(-?[\d.]+) dB/.exec(r.stderr || ''); return m ? parseFloat(m[1]) : 0;
}
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (f.endsWith('.ogg')) fs.unlinkSync(path.join(OUT, f));
let total = 0, count = 0;
const tmp = path.join(require('os').tmpdir(), 'sfxpack_tmp.wav');
for (const [name, list] of Object.entries(MAP)) {
  list.forEach(([rel, o], idx) => {
    const src = path.join(SRC, rel);
    if (!fs.existsSync(src)) { console.warn('missing', rel); return; }
    const af = [];
    if (o.ss) af.push(`atrim=start=${o.ss}`, 'asetpts=PTS-STARTPTS');
    if (!o.notrim) af.push('silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.004', 'areverse', 'silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.02', 'areverse');
    if (o.rate) af.push(`asetrate=44100*${o.rate}`, 'aresample=44100');
    if (o.t) af.push(`atrim=end=${o.t}`);
    if (o.fade && o.t) af.push(`afade=t=out:st=${Math.max(0, o.t - o.fade)}:d=${o.fade}`);
    if (o.hp) af.push(`highpass=f=${o.hp}`);
    if (o.lp) af.push(`lowpass=f=${o.lp}`);
    execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', src, '-ac', '1', '-ar', '44100', ...(af.length ? ['-af', af.join(',')] : []), tmp]);
    const g = Math.min(24, -1 - peakDb(tmp)); // peak-normalise to -1 dBFS
    const dst = path.join(OUT, `${name}__${idx}.ogg`);
    execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', tmp, '-af', `volume=${g.toFixed(2)}dB`, '-c:a', 'libopus', '-b:a', (o.br || 32) + 'k', '-application', 'audio', '-ar', '48000', '-map_metadata', '-1', dst]);
    total += fs.statSync(dst).size; count++;
  });
}
try { fs.unlinkSync(tmp); } catch (e) { }
console.log(`packed ${count} samples, ${(total / 1024).toFixed(0)} KB raw, ~${(total * 4 / 3 / 1024).toFixed(0)} KB base64`);
