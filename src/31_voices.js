// ===================================================================
// NPC mumble-speak (see docs/npc-voices.md)
// One voice profile per speaker in the brief's schema, a shared emotion
// table, and Voice.plan(), which turns a line + emotion into syllables
// for the formant engine in 20_audio.js and a per-character reveal time
// for the dialogue typewriter, so the text appears as the voice speaks.
// Line emotion tags live in 65_voice_lines.js.
// ===================================================================

// Habits: one signature quirk per character (the brief's starting archetypes)
const VOICE_HABITS = {
  none: 'no quirk',
  lift_end: 'statements lift slightly at the end',
  rise: 'rises across each sentence',
  shy: 'short wait before speaking, last word fades',
  fall_last: 'falls gently on the last word',
  punch: 'punches the first syllable of each word',
  flat_q: 'questions barely rise',
  fall: 'falls across each sentence',
  sag: 'sags and slows toward the end of the line'
};

// Emotions: pitch offset (st), speed, volume, wobble scale, pitch contour across
// the sentence, and how the sentence-ending syllable moves. Optional extra
// breath, roughness and tremor. Contour shape carries more emotion than level.
const VOICE_EMOTIONS = {
  neutral: { st: 0, spd: 1, vol: 1, wob: 1, contour: 'fall', end: 'fall' },
  warm: { st: 0, spd: 0.95, vol: 1, wob: 1, contour: 'arch', end: 'fall' },
  cheerful: { st: 2, spd: 1.1, vol: 1.05, wob: 1.25, contour: 'rise', end: 'lift' },
  excited: { st: 3, spd: 1.2, vol: 1.15, wob: 1.5, contour: 'jumpy', end: 'rise' },
  amused: { st: 1, spd: 1.05, vol: 1, wob: 1.2, contour: 'arch', end: 'lift' },
  smug: { st: -1, spd: 0.95, vol: 1, wob: 0.8, contour: 'arch', end: 'fall' },
  sly: { st: -1, spd: 0.9, vol: 0.85, wob: 0.7, contour: 'dip', end: 'lift' },
  gossipy: { st: 1, spd: 1.15, vol: 0.85, wob: 1.2, contour: 'jumpy', end: 'lift' },
  stern: { st: -2, spd: 0.95, vol: 1.1, wob: 0.6, contour: 'fall', end: 'clip' },
  gruff: { st: -1, spd: 0.95, vol: 1.1, wob: 0.8, rough: 0.15, contour: 'fall', end: 'clip' },
  angry: { st: -1, spd: 1.1, vol: 1.25, wob: 1.3, rough: 0.25, contour: 'fall', end: 'clip', punch: true },
  cold: { st: -2, spd: 0.9, vol: 0.9, wob: 0.3, contour: 'flat', end: 'fall' },
  sad: { st: -2, spd: 0.82, vol: 0.8, wob: 0.6, breath: 0.15, contour: 'fall', end: 'trail' },
  worried: { st: 1, spd: 1.05, vol: 0.9, wob: 1.1, trem: 0.5, contour: 'jumpy', end: 'rise' },
  nervous: { st: 2, spd: 1.2, vol: 0.9, wob: 1.4, trem: 0.6, contour: 'jumpy', end: 'lift' },
  scared: { st: 3, spd: 1.2, vol: 0.85, wob: 1.5, trem: 1, breath: 0.2, contour: 'jumpy', end: 'rise' },
  pleading: { st: 2, spd: 0.9, vol: 0.9, wob: 1, trem: 0.5, contour: 'rise', end: 'rise' },
  hesitant: { st: 0, spd: 0.8, vol: 0.8, wob: 0.7, contour: 'dip', end: 'trail' },
  guarded: { st: -1, spd: 0.95, vol: 0.9, wob: 0.5, contour: 'flat', end: 'clip' },
  guilty: { st: -2, spd: 0.85, vol: 0.8, wob: 0.6, contour: 'fall', end: 'trail' },
  solemn: { st: -2, spd: 0.82, vol: 0.9, wob: 0.4, contour: 'fall', end: 'fall' },
  gentle: { st: 0, spd: 0.85, vol: 0.8, wob: 0.8, breath: 0.15, contour: 'arch', end: 'fall' },
  grateful: { st: 1, spd: 0.9, vol: 0.95, wob: 1, contour: 'arch', end: 'lift' },
  tender: { st: 0, spd: 0.8, vol: 0.8, wob: 0.8, breath: 0.2, contour: 'arch', end: 'trail' },
  wary: { st: 0, spd: 0.9, vol: 0.85, wob: 0.6, contour: 'flat', end: 'clip' },
  proud: { st: 1, spd: 1, vol: 1.1, wob: 1, contour: 'rise', end: 'fall' },
  firm: { st: -1, spd: 1, vol: 1.05, wob: 0.6, contour: 'fall', end: 'clip' },
  bored: { st: -1, spd: 0.85, vol: 0.85, wob: 0.4, contour: 'flat', end: 'fall' },
  sleepy: { st: -3, spd: 0.65, vol: 0.7, wob: 0.5, breath: 0.2, contour: 'fall', end: 'trail' },
  urgent: { st: 2, spd: 1.25, vol: 1.1, wob: 1.1, contour: 'fall', end: 'clip' },
  hopeful: { st: 2, spd: 1, vol: 1, wob: 1.1, contour: 'rise', end: 'rise' },
  polite: { st: 1, spd: 0.95, vol: 0.95, wob: 0.8, contour: 'arch', end: 'lift' },
  sorry: { st: -1, spd: 0.85, vol: 0.85, wob: 0.7, contour: 'fall', end: 'trail' },
  pained: { st: -1, spd: 0.75, vol: 0.8, wob: 0.9, trem: 0.6, breath: 0.3, contour: 'fall', end: 'trail' },
  rattled: { st: 2, spd: 1.1, vol: 1, wob: 1.2, trem: 0.4, contour: 'jumpy', end: 'rise' },
  gleeful: { st: 3, spd: 1.15, vol: 1.15, wob: 1.6, contour: 'jumpy', end: 'lift' },
  zealous: { st: 2, spd: 1.15, vol: 1.2, wob: 1.4, contour: 'rise', end: 'rise' },
  gracious: { st: 1, spd: 0.9, vol: 0.95, wob: 0.6, contour: 'arch', end: 'lift' },
  shaken: { st: 0, spd: 0.8, vol: 0.75, wob: 0.9, trem: 0.5, contour: 'dip', end: 'trail' },
  annoyed: { st: -1, spd: 1.1, vol: 1.05, wob: 0.9, contour: 'fall', end: 'clip' },
  dreaming: { st: 0, spd: 0.8, vol: 0.9, wob: 1.3, breath: 0.2, contour: 'arch', end: 'trail' },
  overwhelming: { st: -2, spd: 0.9, vol: 1.3, wob: 2, rough: 0.2, contour: 'jumpy', end: 'fall' },
  flat: { st: 0, spd: 1, vol: 1, wob: 0, contour: 'flat', end: 'clip' },
  alert: { st: 3, spd: 1.1, vol: 1.1, wob: 0.3, contour: 'flat', end: 'rise' },
  glitch: { st: 0, spd: 1.1, vol: 1, wob: 2.5, contour: 'jumpy', end: 'clip' }
};

// Profiles, in the brief's schema. `timbre` picks the engine's source model
// (human, robot, mutant, giant, whisper); `sylls` is the banjo-style syllable set.
const VOICE_PROFILES = {
  okoro: { style: 'animalese', archetype: 'Warm / steady', base_pitch: 4, wobble: 1.3, speed: 0.9, syllable_length: 0.85, size: 0.93, breathiness: 0.2, roughness: 0.05, melody: 0.6, habit: 'fall_last',
    emotions: ['warm', 'stern', 'amused', 'sad', 'worried'], signature_sound: { desc: 'tutting "tsk-hm"', sylls: ['tsk', 'hm'] }, seed: 1101 },
  rook: { style: 'animalese', archetype: 'Aloof', base_pitch: -1, wobble: 0.6, speed: 0.88, syllable_length: 0.75, size: 1.08, breathiness: 0.15, roughness: 0.15, melody: 0.25, habit: 'flat_q',
    emotions: ['neutral', 'guarded', 'hesitant', 'sad', 'warm'], signature_sound: { desc: 'low "hm."', sylls: ['hm'] }, seed: 1202 },
  vance: { style: 'animalese', archetype: 'Grumpy', base_pitch: -8, wobble: 1.2, speed: 0.85, syllable_length: 0.8, size: 1.2, breathiness: 0.1, roughness: 0.35, melody: 0.3, habit: 'fall',
    emotions: ['stern', 'bored', 'guilty', 'angry'], signature_sound: { desc: 'grumbling "hrmph"', sylls: ['hrm', 'pf'] }, seed: 1303 },
  hush: { style: 'banjo', archetype: 'Shy', base_pitch: 11, wobble: 0.8, speed: 0.72, syllable_length: 1, size: 0.82, breathiness: 0.7, roughness: 0, melody: 0.8, habit: 'shy', timbre: 'human',
    emotions: ['scared', 'gentle', 'grateful', 'wary', 'sad'], sylls: ['hu', 'mm', 'ah', 'shi', 'oo', 'ha', 'hm', 'nu'], signature_sound: { desc: 'long breathy "hhhh"', sylls: ['hhh', 'aah'] }, seed: 1404 },
  pixel: { style: 'animalese', archetype: 'Cute', base_pitch: 9, wobble: 3, speed: 1.35, syllable_length: 0.65, size: 0.78, breathiness: 0.1, roughness: 0, melody: 0.9, habit: 'lift_end',
    emotions: ['excited', 'cheerful', 'worried', 'sad'], signature_sound: { desc: 'squeaky "beep-boop"', sylls: ['bip', 'bup'] }, seed: 1505 },
  tally: { style: 'animalese', archetype: 'Jock (fast talker)', base_pitch: 5, wobble: 2.2, speed: 1.3, syllable_length: 0.6, size: 0.96, breathiness: 0.05, roughness: 0.05, melody: 0.7, habit: 'punch',
    emotions: ['smug', 'amused', 'sly', 'annoyed'], signature_sound: { desc: 'clicky "tch-tch"', sylls: ['tch', 'ti'] }, seed: 1606 },
  grinder: { style: 'banjo', archetype: 'Grumpy', base_pitch: -11, wobble: 1.5, speed: 0.85, syllable_length: 0.9, size: 1.3, breathiness: 0.2, roughness: 0.7, melody: 0.3, habit: 'fall', timbre: 'mutant',
    emotions: ['gruff', 'proud', 'solemn', 'sleepy'], sylls: ['gra', 'hru', 'guh', 'bah', 'dug', 'mur', 'kah'], signature_sound: { desc: 'chesty "hrrm-hah"', sylls: ['hrr', 'hah'] }, seed: 1707 },
  patch: { style: 'animalese', archetype: 'Cheerful', base_pitch: 3, wobble: 2.4, speed: 1.2, syllable_length: 0.7, size: 0.9, breathiness: 0.1, roughness: 0.1, melody: 0.75, habit: 'rise',
    emotions: ['cheerful', 'nervous', 'firm'], signature_sound: { desc: 'chirpy "hup!"', sylls: ['hup'] }, seed: 1808 },
  wen: { style: 'animalese', archetype: 'Warm / steady (old)', base_pitch: -3, wobble: 1.2, speed: 0.75, syllable_length: 0.9, size: 1.0, breathiness: 0.3, roughness: 0.25, melody: 0.5, habit: 'none',
    emotions: ['warm', 'sly', 'firm', 'solemn'], signature_sound: { desc: 'dry "mm-hm"', sylls: ['mm', 'hm'] }, seed: 1909 },
  saint: { style: 'animalese', archetype: 'Jock (showman)', base_pitch: -6, wobble: 2.8, speed: 1.15, syllable_length: 0.75, size: 1.15, breathiness: 0.1, roughness: 0.45, melody: 0.9, habit: 'punch',
    emotions: ['smug', 'angry', 'scared', 'gleeful', 'solemn'], signature_sound: { desc: 'preacher "ha-LAY"', sylls: ['ha', 'lay'] }, seed: 2010 },
  marrow: { style: 'animalese', archetype: 'Neutral (anxious)', base_pitch: 3, wobble: 0.9, speed: 1.2, syllable_length: 0.7, size: 0.92, breathiness: 0.2, roughness: 0, melody: 0.4, habit: 'none',
    emotions: ['urgent', 'guilty', 'neutral', 'hopeful', 'sad'], signature_sound: { desc: 'quick intake "hah-"', sylls: ['ha'] }, seed: 2111 },
  kade: { style: 'animalese', archetype: 'Aloof', base_pitch: -7, wobble: 0.3, speed: 0.9, syllable_length: 0.85, size: 1.1, breathiness: 0.05, roughness: 0.1, melody: 0.15, habit: 'flat_q', timbre: 'robot',
    emotions: ['smug', 'cold', 'rattled', 'angry'], signature_sound: { desc: 'clipped "mm."', sylls: ['mm'] }, seed: 2212 },
  mother: { style: 'banjo', archetype: 'Giant', base_pitch: -17, wobble: 3, speed: 0.55, syllable_length: 1, size: 1.6, breathiness: 0.4, roughness: 0.8, melody: 0.9, habit: 'sag', timbre: 'giant',
    emotions: ['overwhelming', 'dreaming', 'tender'], sylls: ['hhm', 'mmm', 'oom', 'haa', 'uu', 'rr'], signature_sound: { desc: 'chorus "hmmmm"', sylls: ['hhm', 'mmm'] }, seed: 2313 },
  elder: { style: 'animalese', archetype: 'Sleepy', base_pitch: -10, wobble: 0.7, speed: 0.62, syllable_length: 1, size: 1.2, breathiness: 0.6, roughness: 0.25, melody: 0.5, habit: 'sag',
    emotions: ['solemn', 'wary', 'gentle', 'sad'], signature_sound: { desc: 'slow "hhhh"', sylls: ['hhh'] }, seed: 2414 },
  fenn: { style: 'animalese', archetype: 'Warm / steady (polite)', base_pitch: -2, wobble: 1, speed: 1.0, syllable_length: 0.8, size: 1.02, breathiness: 0.1, roughness: 0.05, melody: 0.45, habit: 'lift_end',
    emotions: ['polite', 'sorry', 'cold', 'pained'], signature_sound: { desc: 'apologetic "ah-hm"', sylls: ['ah', 'hm'] }, seed: 2515 },
  aubade: { style: 'animalese', archetype: 'Aloof', base_pitch: 5, wobble: 0.4, speed: 0.88, syllable_length: 0.9, size: 0.9, breathiness: 0.25, roughness: 0, melody: 0.6, habit: 'flat_q',
    emotions: ['amused', 'gracious', 'cold', 'shaken'], signature_sound: { desc: 'tinkly "oh-ho"', sylls: ['oh', 'ho'] }, seed: 2616 },
  lumen: { style: 'animalese', archetype: 'Cheerful (preacher)', base_pitch: 0, wobble: 3, speed: 1.2, syllable_length: 0.8, size: 1.05, breathiness: 0.1, roughness: 0.25, melody: 1, habit: 'rise',
    emotions: ['zealous', 'warm', 'angry', 'sad'], signature_sound: { desc: 'sung "aaa-men"', sylls: ['aa', 'men'] }, seed: 2717 },
  juno: { style: 'animalese', archetype: 'Cute (scared)', base_pitch: 8, wobble: 2, speed: 0.85, syllable_length: 0.9, size: 0.85, breathiness: 0.4, roughness: 0, melody: 0.7, habit: 'shy',
    emotions: ['scared', 'tender', 'sleepy'], signature_sound: { desc: 'small "mm?"', sylls: ['mm'] }, seed: 2818 },
  lem: { style: 'animalese', archetype: 'Cheerful (twitchy)', base_pitch: 2, wobble: 3.2, speed: 1.35, syllable_length: 0.6, size: 0.95, breathiness: 0.15, roughness: 0.15, melody: 0.8, habit: 'punch',
    emotions: ['nervous', 'cheerful', 'scared', 'pleading'], signature_sound: { desc: 'giggly "heh-heh"', sylls: ['he', 'he'] }, seed: 2919 },
  resident: { style: 'animalese', archetype: 'Aloof', base_pitch: 9, wobble: 0.5, speed: 0.9, syllable_length: 0.85, size: 0.88, breathiness: 0.15, roughness: 0, melody: 0.4, habit: 'flat_q',
    emotions: ['bored', 'polite', 'smug', 'wary'], signature_sound: { desc: 'airy "mm"', sylls: ['mm'] }, seed: 3020 },
  citizen1: { style: 'animalese', archetype: 'Neutral', base_pitch: 1, wobble: 1.5, speed: 1.0, syllable_length: 0.8, size: 1.0, breathiness: 0.1, roughness: 0.1, melody: 0.5, habit: 'none',
    emotions: ['neutral', 'cheerful', 'wary', 'sleepy'], signature_sound: { desc: 'plain "huh"', sylls: ['huh'] }, seed: 3121 },
  citizen2: { style: 'animalese', archetype: 'Neutral (gossip)', base_pitch: 5, wobble: 1.8, speed: 1.15, syllable_length: 0.7, size: 0.92, breathiness: 0.05, roughness: 0, melody: 0.6, habit: 'lift_end',
    emotions: ['neutral', 'gossipy', 'wary'], signature_sound: { desc: 'gasp "ooh"', sylls: ['oo'] }, seed: 3222 },
  terminal: { style: 'animalese', archetype: 'Machine', base_pitch: 18, wobble: 0, speed: 1.7, syllable_length: 0.5, size: 0.62, breathiness: 0, roughness: 0, melody: 0, habit: 'none', timbre: 'robot',
    emotions: ['flat', 'alert', 'glitch'], signature_sound: { desc: 'two-tone chirp', sylls: ['bi', 'di'] }, seed: 3323 }
};

const Voice = {
  // Turn a brief-style profile into the engine fields 20_audio.js reads. Mutates
  // VOICES[id] in place, because enemy types hold references to those objects.
  compile() {
    for (const id in VOICE_PROFILES) {
      const P = VOICE_PROFILES[id], v = VOICES[id] || (VOICES[id] = { wave: 'sawtooth', vol: 0.5 });
      const cps = 15 * P.speed;
      Object.assign(v, {
        npc_id: id, base: Math.round(150 * Math.pow(2, P.base_pitch / 12)), speed: cps,
        syl: (1 / cps) * 1.3 * P.syllable_length, formant: 1 / P.size,
        breath: P.breathiness, gruff: P.roughness * 0.8, seed: String(P.seed)
      });
      if (P.timbre && P.timbre !== 'human') v.kind = P.timbre; else if (P.timbre === 'human') delete v.kind;
    }
  },
  // Parse a line tag: 'emotion', 'emotion+sig', 'emotion@voice' (another speaker on this node)
  parseTag(tag) {
    if (!tag) return {};
    const m = /^([a-z_]+)(\+sig)?(?:@([a-z0-9_]+))?$/.exec(tag);
    return m ? { emo: m[1], sig: !!m[2], voice: m[3] || null } : {};
  },
  tagFor(treeKey, nodeId) {
    if (typeof LINE_EMOTIONS === 'undefined' || !treeKey) return null;
    const t = LINE_EMOTIONS[treeKey];
    return t ? (t[nodeId] || t._ || null) : null;
  },
  // Map a banjo syllable ('hru', 'shi', 'mm') to an engine vowel + consonant
  _syl(s) {
    const v = (/[aeiouy]/.exec(s) || [])[0] || (/m|n/.test(s) ? 'm' : (/r/.test(s) ? 'r' : 'a'));
    const c0 = s[0];
    return { v: 'mn'.includes(v) ? 'm' : v, cons: 'aeiouy'.includes(c0) ? null : (c0 === 's' ? 's' : c0 === 't' ? 't' : c0 === 'k' ? 'k' : c0 === 'h' ? 'h' : null) };
  },
  // The core: text + profile id + emotion -> { sylls, charT, dur, prof, emo }.
  // Times are seconds from the start of the line. Deterministic per (npc, line).
  plan(text, id, emo, opt = {}) {
    const P = VOICE_PROFILES[id];
    const s = String(text || '');
    const charT = new Array(s.length).fill(0);
    if (!P) return { sylls: [], charT, dur: 0, prof: {}, emo: null };
    if (!emo || !VOICE_EMOTIONS[emo]) emo = P.emotions[0];
    const E = VOICE_EMOTIONS[emo];
    const rnd = mulberry(strHash(id + '|' + s + '|' + P.seed));
    const habit = P.habit || 'none', mel = P.melody, wob = P.wobble * (E.wob ?? 1);
    let step = 1 / (15 * P.speed * E.spd);
    const base = 150 * Math.pow(2, (P.base_pitch + E.st) / 12);
    const VMAP = Audio2.vk ? (lc) => Audio2.vk(lc, P.seed) : () => 'a';
    // ---- tokenise: words, punctuation, spaces; (stage directions) and *actions* are not voiced ----
    const toks = [];
    let depth = 0, star = false;
    for (let i = 0; i < s.length;) {
      const ch = s[i];
      if (ch === '(') depth++;
      if (depth > 0 || ch === '*' || star) {
        if (ch === '*') star = !star;
        toks.push({ k: 'skip', i0: i, i1: i + 1 }); if (ch === ')') depth = Math.max(0, depth - 1); i++; continue;
      }
      if (/[A-Za-z0-9']/.test(ch)) { let j = i; while (j < s.length && /[A-Za-z0-9']/.test(s[j])) j++; toks.push({ k: 'w', s: s.slice(i, j), i0: i, i1: j }); i = j; continue; }
      if (ch === ' ' || ch === '\n') { toks.push({ k: 'sp', i0: i, i1: i + 1 }); i++; continue; }
      let j = i; while (j < s.length && /[.!?,;:…\-"/]/.test(s[j])) j++;
      if (j === i) j = i + 1;
      toks.push({ k: 'p', s: s.slice(i, j), i0: i, i1: j }); i = j;
    }
    // ---- group words into sentences, each with its ending ----
    const sentences = []; let cur = { words: [], end: 'stop' };
    const endOf = p => /\?!|!\?/.test(p) ? 'shock' : /\.\.\.|…/.test(p) ? 'trail' : p.includes('?') ? 'q' : p.includes('!') ? 'excl' : p.includes('.') ? 'stop' : null;
    for (const t of toks) {
      if (t.k === 'w') { t.sent = cur; cur.words.push(t); }
      else if (t.k === 'p') { const e = endOf(t.s); if (e) { if (cur.words.length) { cur.end = e; sentences.push(cur); cur = { words: [], end: 'stop' }; } else if (sentences.length && e === 'trail') sentences[sentences.length - 1].end = 'trail'; } else if (/[,;:\-]/.test(t.s) && cur.words.length) cur.words[cur.words.length - 1].comma = true; }
    }
    if (cur.words.length) sentences.push(cur);
    const letters = s.replace(/[^A-Za-z]/g, ''), mostlyCaps = letters.length > 4 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.6;
    const emph = new Set((opt.emphasis || []).map(w => w.toLowerCase()));
    for (const se of sentences) {
      const n = se.words.length;
      se.words.forEach((w, k) => {
        w.p = n > 1 ? k / (n - 1) : 1; w.k = k; w.last = k === n - 1;
        w.caps = !mostlyCaps && w.s.length >= 2 && /^[A-Z0-9']+$/.test(w.s) && /[A-Z]/.test(w.s) && w.s !== 'I';
        w.emph = w.caps || emph.has(w.s.toLowerCase()) || (se.end === 'excl' && k === 0);
      });
    }
    // ---- pitch per word (glided in the engine), never per letter ----
    const contour = (p, w) => {
      switch (E.contour) {
        case 'rise': return 2.5 * p;
        case 'fall': return 1 - 2.5 * p;
        case 'arch': return 2.5 * Math.sin(Math.PI * p) - 0.5;
        case 'dip': return -2 * Math.sin(Math.PI * p) + 0.5;
        case 'jumpy': return (w.k % 2 ? 1.6 : -1.2) + (rnd() - 0.5) * 1.5;
        default: return 0;
      }
    };
    const totalWords = sentences.reduce((a, se) => a + se.words.length, 0);
    let wi = 0, prevComma = false;
    for (const se of sentences) for (const w of se.words) {
      let st = contour(w.p, w) * mel * 1.4;
      st += -1.6 * w.p;                                   // declination, resets each sentence
      st += (rnd() * 2 - 1) * wob;                        // wobble
      if (prevComma) st += 0.8;                           // slight lift after , ; :
      let amp = 1, glide = null;
      if (habit === 'rise') st += 2.5 * w.p;
      if (habit === 'fall') st -= 2.5 * w.p;
      if (habit === 'sag') st -= 2.5 * (wi / Math.max(1, totalWords - 1));
      if (se.end === 'excl' && w.p < 0.5) { st += 2; amp *= 1.15; }
      if (se.end === 'shock') { st += 2 + 2 * w.p; amp *= 1.15; }
      if (se.end === 'trail') { amp *= 1 - 0.35 * w.p; st -= 1.5 * w.p; }
      if (w.caps) { st += 3; amp *= 1.35; }
      else if (w.emph) { st += 1.5; amp *= 1.15; }
      if (w.last) {
        const end = se.end === 'q' ? (habit === 'flat_q' ? 'lift' : 'rise') : se.end === 'shock' ? 'shock' : se.end === 'trail' ? 'trail' : se.end === 'excl' ? (E.end === 'clip' ? 'clip' : 'lift') : (habit === 'lift_end' ? 'lift' : E.end);
        glide = { fall: 0.86, rise: 1.22, lift: 1.07, trail: 0.8, clip: 0.97, shock: 1.3 }[end];
        if (end === 'rise' || end === 'shock') st += 3;
        if (end === 'trail') amp *= 0.8;
        if (habit === 'fall_last') { st -= 1.5; glide = Math.min(glide, 0.9); }
        if (habit === 'shy' && wi === totalWords - 1) amp *= 0.55;
        w.endKind = end;
      }
      w.st = st; w.amp = amp * E.vol; w.glide = glide; w.wi = wi++;
      prevComma = !!w.comma;
    }
    // ---- lay syllables out in time ----
    const sylls = []; let t = 0;
    const sigSylls = (P.signature_sound && P.signature_sound.sylls) || [];
    if (habit === 'shy') t += 0.25;
    if (opt.sig && sigSylls.length) {
      sigSylls.forEach((sy, k) => { const m = this._syl(sy); sylls.push({ t, dur: step * 2.2, v: m.v, cons: m.cons, f0: base * Math.pow(2, (k ? 2.5 : 0.5) / 12), amp: 0.95 * E.vol, join: k < sigSylls.length - 1, glide: k === sigSylls.length - 1 ? 0.9 : null }); t += step * 2.4; });
      t += step * 3;
    }
    const VOICE_CAP = opt.cap || 220;                      // stop babbling after ~3 sentences; the rest types silently
    let voiced = true, prevKey = '', prevBanjo = -1, lastSent = null;
    const sTime = (i) => { charT[i] = t; };
    for (let ti = 0; ti < toks.length; ti++) {
      const tk = toks[ti];
      if (tk.k === 'skip') { for (let i = tk.i0; i < tk.i1; i++) { sTime(i); t += 0.006; } continue; }
      if (tk.k === 'sp') { sTime(tk.i0); t += voiced ? step * 0.9 : step * 0.35; continue; }
      if (tk.k === 'p') {
        for (let i = tk.i0; i < tk.i1; i++) sTime(i);
        const e = endOf(tk.s);
        if (!voiced) { t += step * 0.6; continue; }
        if (sylls.length) sylls[sylls.length - 1].join = false;
        t += step * (e === 'trail' ? 7 : e ? 4 : /[,;:]/.test(tk.s) ? 2.5 : 0.5);
        if (e && tk.i1 > VOICE_CAP) voiced = false;
        continue;
      }
      // word
      const w = tk, f0w = base * Math.pow(2, w.st / 12);
      if (!voiced) { for (let i = w.i0; i < w.i1; i++) { sTime(i); t += step * 0.35; } continue; }
      let wstep = step;
      if (habit === 'sag') wstep *= 1 + 0.6 * (w.wi / Math.max(1, totalWords - 1));
      if (w.sent.end === 'trail' && w.p > 0.6) wstep *= 1.25;
      const startSyl = sylls.length;
      if (P.style === 'banjo') {
        const nsy = Math.max(1, Math.round(w.s.length / 3)), per = (w.i1 - w.i0) / nsy;
        for (let q = 0; q < nsy; q++) {
          let idx = Math.floor(rnd() * P.sylls.length);
          if (idx === prevBanjo) idx = (idx + 1 + Math.floor(rnd() * (P.sylls.length - 1))) % P.sylls.length;   // never the same syllable twice in a row
          prevBanjo = idx;
          const m = this._syl(P.sylls[idx]);
          const i0 = Math.round(w.i0 + q * per), i1 = Math.round(w.i0 + (q + 1) * per);
          for (let i = i0; i < i1; i++) charT[i] = t + (i - i0) * wstep;
          const dur = wstep * per * 1.1 * P.syllable_length;
          sylls.push({ t, dur, v: m.v, cons: m.cons, f0: f0w * Math.pow(2, (rnd() - 0.5) * 0.6 / 12), amp: w.amp, join: q < nsy - 1, fj: 0.95 + rnd() * 0.1 });
          t += wstep * per;
        }
      } else {
        let n = 0;
        for (let i = w.i0; i < w.i1; i++) {
          sTime(i);
          const ch = s[i];
          if (ch === "'") continue;
          n++;
          if (n % 2 === 0 && i > w.i0) { t += wstep; continue; }
          const lc = ch.toLowerCase();
          let v = VMAP(lc);
          let key = lc + v;
          if (key === prevKey) { v = 'aeiou'[(('aeiou'.indexOf(v) + 1 + Math.floor(rnd() * 4)) % 5)]; key = lc + v; }   // no identical syllable twice in a row
          prevKey = key;
          const first = i === w.i0;
          let amp = w.amp * (first ? 1 : 0.85);
          if (first && (habit === 'punch' || E.punch)) amp *= 1.3;
          sylls.push({ t, dur: (1 / (15 * P.speed)) * 1.3 * P.syllable_length * (first ? 1.3 : 1) * (wstep / step), v, f0: f0w * Math.pow(2, ((rnd() - 0.5) * 0.5 + (first && habit === 'punch' ? 1 : 0)) / 12), amp, join: true, cons: 'sztfhckxqpj'.includes(lc) ? lc : null, fj: 0.95 + rnd() * 0.1 });
          t += wstep;
        }
      }
      if (sylls.length > startSyl) {
        const last = sylls[sylls.length - 1];
        last.join = false;
        if (w.glide) { last.glide = w.glide; last.dur *= w.endKind === 'clip' ? 0.9 : 1.55; t += step * 0.6; }   // the sentence-ending syllable
      }
      lastSent = w.sent;
    }
    // characters after the last voiced token (closing quotes etc.)
    for (let i = 0; i < s.length; i++) if (i > 0 && charT[i] < charT[i - 1]) charT[i] = charT[i - 1];
    const dur = sylls.length ? Math.max(t, sylls[sylls.length - 1].t + sylls[sylls.length - 1].dur) : t;
    const prof = {};
    if (E.breath) prof.breath = Math.min(1, P.breathiness + E.breath);
    if (E.rough) prof.gruff = Math.min(1, P.roughness * 0.8 + E.rough);
    if (E.trem) { prof.vib = 0.014 + 0.02 * E.trem; prof.vibRate = 7; }
    return { sylls, charT, dur, prof, emo, voiced: sylls.length > 0 };
  },
  // Play a line for a profile id. Returns seconds of speech.
  say(text, id, emo, pos = null, opt = {}) {
    const prof = VOICES[id]; if (!prof) return 0;
    const plan = this.plan(text, id, emo, opt);
    return Audio2.speak(text, prof, pos, emo, plan);
  }
};
Voice.compile();
