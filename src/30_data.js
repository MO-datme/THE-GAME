// ===================================================================
// Game data: stats, backgrounds, perks, weapons, armor, items, enemies
// ===================================================================
const STATS = ['STR', 'REF', 'TEC', 'VIT', 'NRV'];
const STAT_INFO = {
  STR: { name: 'Strength', desc: 'Melee damage, heavy weapon handling, intimidation checks.' },
  REF: { name: 'Reflex', desc: 'Accuracy, crit chance, reload speed, move speed.' },
  TEC: { name: 'Tech', desc: 'Energy weapon damage, hacking doors and terminals, tech dialogue.' },
  VIT: { name: 'Vitality', desc: 'Max health, toxin resistance, regeneration.' },
  NRV: { name: 'Nerve', desc: 'Persuasion, prices, enemy morale, ability cooldowns.' }
};
const BACKGROUNDS = [
  { id: 'cop', name: 'Ex-Ward Officer', stats: { REF: 2, NRV: 1 }, ability: 'flashbang', start: ['pistol', 'baton'], armor: 'kevlar', items: { medkit: 1 },
    desc: 'You wore the Ward badge until you saw what it protected. Trained shot, knows the uniforms and the codes.', tag: 'Ward contacts open some doors.' },
  { id: 'medic', name: 'Street Medic', stats: { VIT: 2, TEC: 1 }, ability: 'stim', start: ['pistol', 'pipe'], armor: 'jacket', items: { medkit: 3, antitox: 2 },
    desc: 'You patched up gang kids and Bloom victims in the same back room. Tough, steady, hard to kill.', tag: 'Medkits heal more. Okoro trusts you.' },
  { id: 'runner', name: 'Netrunner', stats: { TEC: 3 }, ability: 'overload', start: ['pistol', 'baton'], armor: 'jacket', items: { stim: 2 },
    desc: 'You crack locks with your skull jack and see the city as a lattice of open ports.', tag: 'Hacks doors and drones. Energy weapons hit harder.' },
  { id: 'fighter', name: 'Pit Fighter', stats: { STR: 2, VIT: 1 }, ability: 'berserk', start: ['pipe', 'shotgun'], armor: 'leathers', items: { stim: 1 },
    desc: 'Twelve years in the Rustline cage pits. You hit like a falling girder and you do not scare.', tag: 'Melee is brutal. Gangs respect you.' }
];
const ABILITIES = {
  flashbang: { name: 'Flashbang', cd: 14, desc: 'Stuns every enemy in front of you for 3s.' },
  stim: { name: 'Combat Stim', cd: 18, desc: 'Heals 40% of max HP over 4s and boosts speed.' },
  overload: { name: 'Overload', cd: 16, desc: 'Shock pulse: heavy energy damage to nearby enemies, fries drones and turrets.' },
  berserk: { name: 'Berserk', cd: 20, desc: '6s of double melee damage, 25% lifesteal and damage resistance.' },
  spore: { name: 'Spore Burst', cd: 12, desc: 'Bloom mutation. Toxic cloud that eats through flesh. Mutants may hesitate.' }
};
const PERKS = [
  { id: 'steady', name: 'Steady Hands', req: { REF: 4 }, desc: '-30% weapon spread.' },
  { id: 'deadeye', name: 'Deadeye', req: { REF: 6 }, desc: '+12% crit chance, crits deal x2.5.' },
  { id: 'fleet', name: 'Fleet Foot', req: { REF: 4 }, desc: '+12% move speed.' },
  { id: 'quick', name: 'Quick Hands', req: { REF: 5 }, desc: '40% faster reloads and swaps.' },
  { id: 'heavy', name: 'Heavy Hitter', req: { STR: 4 }, desc: '+30% melee damage and knockback.' },
  { id: 'bone', name: 'Bonebreaker', req: { STR: 6 }, desc: 'Melee hits stagger anything smaller than a Brute.' },
  { id: 'mule', name: 'Pack Mule', req: { STR: 5 }, desc: '+50% max ammo for every type.' },
  { id: 'thick', name: 'Thick Skin', req: { VIT: 4 }, desc: '+10% resistance to all damage.' },
  { id: 'second', name: 'Second Wind', req: { VIT: 6 }, desc: 'Once per district, survive a killing blow at 30% HP.' },
  { id: 'toxin', name: 'Toxin Eater', req: { VIT: 5 }, desc: '+40% toxic resistance. Sludge barely hurts.' },
  { id: 'fieldmed', name: 'Field Medic', req: { VIT: 3 }, desc: 'Medkits and stims heal 50% more.' },
  { id: 'circuit', name: 'Circuit Sense', req: { TEC: 4 }, desc: '+20% energy damage. Hack checks count as +1 TEC.' },
  { id: 'overcharge', name: 'Overcharge', req: { TEC: 6 }, desc: 'Energy kills explode and arc to nearby enemies.' },
  { id: 'scav', name: 'Scavenger', req: { TEC: 3 }, desc: '+50% ammo and credits from pickups.' },
  { id: 'silver', name: 'Silver Tongue', req: { NRV: 4 }, desc: 'Prices -15%. Persuasion checks count as +1 NRV.' },
  { id: 'presence', name: 'Dread Presence', req: { NRV: 6 }, desc: 'Wounded enemies may panic and flee.' },
  { id: 'bloodlust', name: 'Bloodlust', req: { STR: 3, VIT: 3 }, desc: 'Each kill heals 6 HP.' },
  { id: 'cool', name: 'Ice Cold', req: { NRV: 5 }, desc: 'Ability cooldowns -30%.' }
];
const DTYPES = ['phys', 'energy', 'toxic'];
const AMMO = {
  bullets: { name: 'Bullets', max: 240, color: 0xffd060 },
  shells: { name: 'Shells', max: 60, color: 0xff7040 },
  cells: { name: 'Cells', max: 300, color: 0x40e0ff },
  grenades: { name: 'Grenades', max: 30, color: 0xa0ff40 },
  gel: { name: 'Bio-gel', max: 150, color: 0xb8ff40 },
  acid: { name: 'Acid Sacs', max: 200, color: 0xd0ff30 },
  goo: { name: 'Gut Goo', max: 60, color: 0xe060c0 },
  spores: { name: 'Spore Pods', max: 24, color: 0xe8d070 }
};
// category -> hotbar key
const WCAT = { melee: 1, pistol: 2, shotgun: 3, auto: 4, rifle: 5, energy: 6, heavy: 7 };
const WEAPONS = {
  pipe: { name: 'Rebar Club', cat: 'melee', art: 'club', snd: 'swingHeavy', melee: true, dmg: 22, rate: 1.6, range: 1.35, dtype: 'phys', stat: 'STR', req: {}, price: 40, pal: { M: 0x8a6a50, A: 0xb08060 },
    desc: 'A length of rebar wrapped in tape. Honest work.' },
  katana: { name: 'Mono-Edge Blade', cat: 'melee', art: 'blade', snd: 'swing', melee: true, dmg: 34, rate: 2.3, range: 1.45, dtype: 'phys', stat: 'REF', req: { REF: 5 }, price: 420, pal: { M: 0xc8e0f0, A: 0x40e0ff },
    desc: 'Monomolecular edge. Slices mutant hide like wet paper.' },
  baton: { name: 'Shock Maul', cat: 'melee', art: 'baton', snd: 'zap', melee: true, dmg: 20, rate: 1.9, range: 1.3, dtype: 'energy', stat: 'TEC', stun: 0.35, req: {}, price: 160, pal: { M: 0x505a68, A: 0x40c0ff, G: 0x80f0ff },
    desc: 'Ward riot baton with the limiter cut out. Chance to stun.' },
  pistol: { name: 'Kestrel 9', cat: 'pistol', art: 'pistol', snd: 'pistol', dmg: 15, rate: 4.2, spread: 0.018, ammo: 'bullets', mag: 12, reload: 1.1, dtype: 'phys', stat: 'REF', req: {}, price: 80, pal: { M: 0x6a7480, A: 0x404850 },
    desc: 'Reliable sidearm. Every Rustline kid knows the sound.' },
  revolver: { name: 'Hammerhead .50', cat: 'pistol', art: 'revolver', snd: 'revolver', dmg: 48, rate: 1.5, spread: 0.006, ammo: 'bullets', perShot: 2, mag: 6, reload: 1.8, dtype: 'phys', stat: 'REF', pierce: 1, req: { REF: 5 }, price: 360, pal: { M: 0x9aa0a8, A: 0x6a4030 },
    desc: 'Hand cannon. Punches through one target into the next.' },
  smg: { name: 'Wasp SMG', cat: 'auto', art: 'smg', snd: 'smg', dmg: 9, rate: 12, spread: 0.05, ammo: 'bullets', mag: 40, reload: 1.4, dtype: 'phys', stat: 'REF', auto: true, req: {}, price: 260, pal: { M: 0x3a4048, A: 0xd0a020 },
    desc: 'Buzzing bullet hose favoured by Rotter gangs.' },
  nail: { name: 'Rivet Driver', cat: 'auto', art: 'nail', snd: 'nail', dmg: 13, rate: 7, spread: 0.02, ammo: 'bullets', mag: 50, reload: 1.6, dtype: 'phys', stat: 'TEC', auto: true, proj: { speed: 38, size: 0.05, col: 0xd0d8e0, pierce: true }, req: {}, price: 300, pal: { M: 0xc07020, A: 0x303030 },
    desc: 'Construction tool. Rivets pin through multiple targets.' },
  shotgun: { name: 'Breach Scattergun', cat: 'shotgun', art: 'shotgun', snd: 'shotgun', dmg: 9, pellets: 9, rate: 1.15, spread: 0.1, ammo: 'shells', mag: 6, reload: 2.0, dtype: 'phys', stat: 'STR', req: {}, price: 240, pal: { M: 0x505860, W: 0x6a4428 },
    desc: 'Door-breacher. The great equaliser at close range.' },
  autoshotgun: { name: 'Riot Drum AS-12', cat: 'shotgun', art: 'shotgun', snd: 'autoshotgun', rplan: 'auto', dmg: 7, pellets: 7, rate: 3.4, spread: 0.12, ammo: 'shells', mag: 12, reload: 2.4, dtype: 'phys', stat: 'STR', auto: true, req: { STR: 5 }, price: 620, pal: { M: 0x303438, W: 0xd02020 },
    desc: 'Drum-fed riot gun. Needs a strong frame to control.' },
  rail: { name: 'Vanta Rail Rifle', cat: 'rifle', art: 'rifle', snd: 'rail', dmg: 130, rate: 0.75, spread: 0.0, ammo: 'cells', perShot: 15, mag: 60, reload: 2.2, dtype: 'energy', stat: 'REF', pierce: 9, rail: true, req: { REF: 5, TEC: 4 }, price: 900, pal: { M: 0x283038, A: 0x40e0ff, G: 0xa0f8ff },
    desc: 'Magnetic accelerator. One slug through a whole hallway.' },
  plasma: { name: 'Helix Plasma Caster', cat: 'energy', art: 'energy', snd: 'plasma', dmg: 20, rate: 6, spread: 0.015, ammo: 'cells', perShot: 2, mag: 80, reload: 1.8, dtype: 'energy', stat: 'TEC', auto: true, proj: { speed: 22, size: 0.14, col: 0x40ffe0, splash: 0.6, light: 0x20a0c0 }, req: { TEC: 4 }, price: 700, pal: { M: 0xd0d8e0, A: 0x30a0c0, G: 0x60ffe8 },
    desc: 'Corporate security weapon. Scalding bolts of plasma.' },
  arc: { name: 'Arc Thrower', cat: 'energy', art: 'arc', snd: 'arc', dmg: 13, rate: 10, ammo: 'cells', perShot: 1, mag: 100, reload: 2.0, dtype: 'energy', stat: 'TEC', auto: true, arc: { range: 7, chains: 3 }, req: { TEC: 6 }, price: 850, pal: { M: 0x505060, A: 0xc060ff, G: 0xe0b0ff },
    desc: 'Chain lightning that leaps from body to body.' },
  launcher: { name: 'Thumper GL', cat: 'heavy', art: 'launcher', snd: 'launcher', dmg: 95, rate: 1.0, spread: 0.01, ammo: 'grenades', mag: 4, reload: 2.6, dtype: 'phys', stat: 'STR', proj: { speed: 15, size: 0.12, col: 0x80ff40, splash: 2.6, grav: 9, bounce: true, fuse: 1.6, light: 0x406010 }, req: { STR: 4 }, price: 800, pal: { M: 0x4a5a3a, A: 0x202020 },
    desc: 'Bouncing grenades. Mind the walls.' },
  bio: { name: 'Bloom Spitter', cat: 'heavy', art: 'bio', snd: 'bio', dmg: 16, rate: 4, spread: 0.03, ammo: 'gel', mag: 30, reload: 1.5, dtype: 'toxic', stat: 'VIT', auto: true, proj: { speed: 16, size: 0.13, col: 0xb8ff30, splash: 1.1, dot: 6, light: 0x406000 }, req: {}, price: 650, pal: { M: 0x5a3060, A: 0x3a6a20, G: 0xc0ff40 },
    desc: 'A living weapon grown in the Drain. It purrs when fed.' },
  // bio-mutant weapons: fx 'acid' = burn over time + corrode (target takes +25% damage), 'goo' = sticky slow,
  // 'spore' = the pod bursts into a lingering toxic cloud. Each has its own ammo and its own wet reload (rsnd).
  spitgland: { name: 'Spit Gland', cat: 'pistol', art: 'bio', snd: 'bio_spit', rsnd: 'bio_reload', dmg: 20, rate: 2.8, spread: 0.012, ammo: 'acid', mag: 10, reload: 1.3, dtype: 'toxic', stat: 'VIT', proj: { speed: 26, size: 0.08, col: 0xc8ff20, fx: 'acid', dot: 9, light: 0x406000 }, req: {}, price: 420, pal: { M: 0x5a3060, A: 0x3a6a20, G: 0xc8ff40 },
    desc: 'A spitting gland on a bone grip. Acid burns and eats armour: corroded targets take +25% damage.' },
  gutburst: { name: 'Gutburst', cat: 'shotgun', art: 'bio', snd: 'bio_glob', rsnd: 'bio_reload', dmg: 8, pellets: 6, rate: 1.1, spread: 0.09, ammo: 'goo', mag: 5, reload: 2.0, dtype: 'toxic', stat: 'STR', proj: { speed: 19, size: 0.1, col: 0xe060c0, fx: 'goo', grav: 4, life: 1.2, light: 0x501040 }, req: { STR: 3 }, price: 560, pal: { M: 0x6a3060, A: 0xd060c0, G: 0xff90e0 },
    desc: 'Retches a spray of sticky gut goo. Anything it coats is slowed to a crawl.' },
  hivelash: { name: 'Hivelash', cat: 'auto', art: 'bio', snd: 'bio_squirt', rsnd: 'bio_reload', dmg: 6, rate: 14, spread: 0.06, ammo: 'acid', mag: 60, reload: 1.7, dtype: 'toxic', stat: 'VIT', auto: true, proj: { speed: 17, size: 0.06, col: 0xd8ff40, fx: 'acid', dot: 5, life: 0.5 }, req: { VIT: 4 }, price: 720, pal: { M: 0xb07020, A: 0x60a020, G: 0xd8ff40 },
    desc: 'A hive-sac that hoses a short stream of acid. Melts through crowds up close.' },
  sporemortar: { name: 'Spore Mortar', cat: 'heavy', art: 'bio', snd: 'bio_pod', rsnd: 'bio_reload', dmg: 45, rate: 0.9, spread: 0.01, ammo: 'spores', mag: 4, reload: 2.4, dtype: 'toxic', stat: 'VIT', proj: { speed: 13, size: 0.14, col: 0xe8e070, splash: 1.6, grav: 9, fx: 'spore', light: 0x505010 }, req: { VIT: 5 }, price: 880, pal: { M: 0x6a4070, A: 0xe8e070, G: 0xfff0a0 },
    desc: 'Lobs a fungal pod that bursts into a toxic cloud. The cloud keeps eating whatever stands in it.' },
  chitinclaw: { name: 'Chitin Claw', cat: 'melee', art: 'blade', snd: 'bio_claw', melee: true, dmg: 26, rate: 2.1, range: 1.4, dtype: 'toxic', stat: 'VIT', fx: 'acid', dot: 8, req: {}, price: 380, pal: { M: 0x5a3070, A: 0x80ff40 },
    desc: 'A mutant\'s severed claw, still dripping. Cuts leave burning acid in the wound.' }
};
const QUALITY = [
  { name: 'Rusted', mul: 0.82, price: 0.6, col: 0x8a7a6a },
  { name: '', mul: 1.0, price: 1, col: 0xd8e0e8 },
  { name: 'Tuned', mul: 1.15, price: 1.5, col: 0x60ff90 },
  { name: 'Prime', mul: 1.32, price: 2.3, col: 0x40c8ff },
  { name: 'Mythic', mul: 1.55, price: 4, col: 0xffb030 }
];
const ARMOR = {
  // body
  jacket: { slot: 'body', name: 'Street Jacket', res: { phys: 0.06, energy: 0, toxic: 0.02 }, speed: 1.0, req: {}, price: 40, desc: 'Synthleather. Looks good, stops little.' },
  leathers: { slot: 'body', name: 'Padded Leathers', res: { phys: 0.13, energy: 0.02, toxic: 0.03 }, speed: 1.0, req: {}, price: 120, desc: 'Cage-fighter padding stitched from old tyres.' },
  kevlar: { slot: 'body', name: 'Kevlar Vest', res: { phys: 0.22, energy: 0.05, toxic: 0 }, speed: 0.98, req: {}, price: 260, desc: 'Ward surplus. Catches bullets, not bites.' },
  riot: { slot: 'body', name: 'Riot Plate', res: { phys: 0.34, energy: 0.1, toxic: 0.05 }, speed: 0.9, req: { STR: 5 }, price: 520, desc: 'Ceramic plates. Heavy, loud, nearly bulletproof.' },
  insulated: { slot: 'body', name: 'Insulated Rig', res: { phys: 0.1, energy: 0.36, toxic: 0.05 }, speed: 0.98, req: { TEC: 3 }, price: 480, desc: 'Lineworker gear. Laughs at plasma and arcs.' },
  bioweave: { slot: 'body', name: 'Bio-Weave Suit', res: { phys: 0.1, energy: 0.05, toxic: 0.45 }, speed: 1.0, req: { VIT: 3 }, price: 450, desc: 'Sealed hazmat weave. Essential for the Drain.' },
  stealth: { slot: 'body', name: 'Stealth Mesh', res: { phys: 0.08, energy: 0.08, toxic: 0.08 }, speed: 1.08, stealth: 0.55, req: { REF: 5 }, price: 700, desc: 'Light-bending mesh. Enemies notice you much later.' },
  exo: { slot: 'body', name: 'Exo-Frame', res: { phys: 0.44, energy: 0.18, toxic: 0.1 }, speed: 0.86, melee: 0.25, req: { STR: 6 }, price: 1100, desc: 'Powered frame. +25% melee damage. Slow.' },
  aegis: { slot: 'body', name: 'Helix Aegis Suit', res: { phys: 0.3, energy: 0.3, toxic: 0.3 }, speed: 1.0, req: { TEC: 5 }, price: 1400, desc: 'Helix executive protection. Balanced and superb.' },
  // head
  hardhat: { slot: 'head', name: 'Hardhat', res: { phys: 0.04, energy: 0, toxic: 0 }, req: {}, price: 25, desc: 'Construction helmet. Better than nothing.' },
  riothelm: { slot: 'head', name: 'Riot Helmet', res: { phys: 0.1, energy: 0.04, toxic: 0 }, req: {}, price: 200, desc: 'Visored Ward helmet.' },
  gasmask: { slot: 'head', name: 'Gas Mask', res: { phys: 0.02, energy: 0, toxic: 0.3 }, req: {}, price: 180, desc: 'Filters spores and sewer gas.' },
  visor: { slot: 'head', name: 'Neural Visor', res: { phys: 0.03, energy: 0.06, toxic: 0 }, crit: 0.08, req: { TEC: 4 }, price: 560, desc: 'Targeting overlay. +8% crit chance.' },
  crown: { slot: 'head', name: 'Bone Crown', res: { phys: 0.08, energy: 0.04, toxic: 0.2 }, regen: 1.2, req: {}, price: 600, desc: 'Grown, not made. Slowly knits your flesh.' }
};
const ITEMS = {
  medkit: { name: 'Medkit', type: 'use', price: 60, desc: 'Restores 45 HP.' },
  stim: { name: 'Stim Shot', type: 'use', price: 35, desc: 'Restores 20 HP instantly.' },
  antitox: { name: 'Antitox', type: 'use', price: 40, desc: 'Purges toxins and grants 10s of toxin immunity.' },
  battery: { name: 'Overclock Cell', type: 'use', price: 90, desc: 'Instantly resets your ability cooldown.' },
  crate_meds: { name: 'Sealed Med Crate', type: 'key', desc: 'Helix-stamped medical crate. It ticks faintly: a tracker.' },
  bip: { name: 'Bip (broken drone)', type: 'key', desc: 'A little toy drone with a cracked shell. Pixel misses it.' },
  key_depot: { name: 'Depot Keycard', type: 'key', desc: 'Opens the flood depot shutters.' },
  key_drain: { name: 'Drain Hatch Key', type: 'key', desc: 'A heavy iron key on a chain of teeth.' },
  card_helix: { name: 'Helix Black Card', type: 'key', desc: 'Executive clearance for Helix Tower.' },
  sample: { name: 'Mother Sample', type: 'key', desc: 'A vial of the Bloom Mother\'s primordial tissue. Warm.' },
  song: { name: 'Hush\'s Song-Stone', type: 'key', desc: 'A humming stone. The Bloomborn use it to calm the Mother.' },
  ledger: { name: 'Saint Rot\'s Ledger', type: 'key', desc: 'Records of payments from Helix to the Rotter gang.' },
  dataspike: { name: 'Marrow\'s Data Spike', type: 'key', desc: 'The override code for the Tower Core.' }
};

// ------------------------------------------------------------------
// Voice profiles: sequential grunt-speech per character
// ------------------------------------------------------------------
const VOICES = {
  player: { base: 110, wave: 'sawtooth', speed: 15, gruff: 0.2, formant: 1, range: 5, syl: 0.08, seed: 'p', vol: 0.5 },
  okoro: { base: 205, wave: 'triangle', speed: 13, gruff: 0, formant: 1.1, range: 6, syl: 0.085, seed: 'ok', vol: 0.55 },
  vance: { base: 92, wave: 'square', speed: 14, gruff: 0.35, formant: 0.9, range: 4, syl: 0.08, seed: 'va', vol: 0.45 },
  hush: { base: 300, wave: 'sine', speed: 9, gruff: 0, formant: 1.4, range: 11, syl: 0.12, seed: 'hu', vol: 0.6, droop: 0.8, rev: 0.5, breath: 0.7, vib: 0.03, vibRate: 3.5 },
  pixel: { base: 330, wave: 'square', speed: 19, gruff: 0, formant: 1.3, range: 8, syl: 0.06, seed: 'px', vol: 0.45, vib: 0.025, vibRate: 7 },
  rook: { base: 130, wave: 'sawtooth', speed: 13, gruff: 0.1, formant: 1, range: 5, syl: 0.09, seed: 'ro', vol: 0.5 },
  tally: { base: 240, wave: 'sawtooth', speed: 20, gruff: 0, formant: 1.2, range: 9, syl: 0.06, seed: 'ta', vol: 0.45 },
  grinder: { base: 80, wave: 'sawtooth', speed: 12, gruff: 0.6, formant: 0.85, range: 4, syl: 0.1, seed: 'gr', vol: 0.55, kind: 'mutant', vib: 0.01 },
  patch: { base: 180, wave: 'triangle', speed: 17, gruff: 0.1, formant: 1.15, range: 7, syl: 0.07, seed: 'pa', vol: 0.5 },
  wen: { base: 120, wave: 'triangle', speed: 10, gruff: 0.25, formant: 0.95, range: 5, syl: 0.1, seed: 'we', vol: 0.55, vib: 0.035, vibRate: 4.5, breath: 0.25 },
  saint: { base: 100, wave: 'square', speed: 13, gruff: 0.5, formant: 0.9, range: 8, syl: 0.085, seed: 'sa', vol: 0.5, vib: 0.03, vibRate: 6.5 },
  marrow: { base: 190, wave: 'sine', speed: 15, gruff: 0, formant: 1.15, range: 5, syl: 0.075, seed: 'ma', vol: 0.6, breath: 0.2 },
  kade: { base: 98, wave: 'sawtooth', speed: 12, gruff: 0.15, formant: 0.9, range: 3, syl: 0.09, seed: 'ka', vol: 0.55, rev: 0.4, kind: 'robot', ring: 38 },
  mother: { base: 55, wave: 'sawtooth', speed: 7, gruff: 0.8, formant: 0.7, range: 12, syl: 0.18, seed: 'mo', vol: 0.75, rev: 0.7, droop: 0.7, kind: 'giant', breath: 0.4 },
  citizen1: { base: 150, wave: 'triangle', speed: 15, gruff: 0.1, formant: 1, range: 6, syl: 0.08, seed: 'c1', vol: 0.45 },
  citizen2: { base: 220, wave: 'sawtooth', speed: 17, gruff: 0, formant: 1.2, range: 7, syl: 0.07, seed: 'c2', vol: 0.4 },
  terminal: { base: 440, wave: 'square', speed: 26, gruff: 0, formant: 1.6, range: 2, syl: 0.04, seed: 'tm', vol: 0.22, skip: 3, kind: 'robot', ring: 300 }
};
const VOICES_CROWD = [VOICES.citizen1, VOICES.citizen2, VOICES.tally, VOICES.patch, VOICES.wen, VOICES.rook];
const CROWD_LINES = ['noodles two creds hot hot', 'did you hear about the tower', 'keep moving keep moving', 'my cousin got bloomed last week', 'fresh batteries, cheap', 'ward patrol tonight', 'no no no not again', 'whatever you heard, it is worse', 'ha ha ha'];

// ------------------------------------------------------------------
// Enemies
// ------------------------------------------------------------------
const ENEMY_TYPES = {
  shambler: { name: 'Shambler', faction: 'mutant', hp: 48, speed: 1.15, r: 0.26, h: 0.82, w: 0.62, mat: MAT.CREATURE, xp: 14, creds: [0, 4],
    atk: { type: 'melee', dmg: 11, dtype: 'phys', range: 0.85, cd: 1.2, wind: 0.35 }, res: { phys: 0, energy: 0, toxic: 0.6 }, pain: 0.5, alert: 9,
    voice: { base: 70, wave: 'sawtooth', gruff: 0.7, formant: 0.8, range: 6, syl: 0.11, seed: 'sh', vol: 0.45, gvol: 0.9, kind: 'mutant', vibRate: 17 },
    spr: { kind: 'humanoid', skin: '#7a9a50', cloth: '#3a3a30', cloth2: '#2a2a24', bulk: 1.15, hunch: 0.25, tumors: '#b0d060', eyes: '#e0ff80', head: 0.9, headShape: 'skull', asym: true, ribs: '#1a2a10', eyeW: 0.24 },
    drops: [['bullets', 0.25], ['acid', 0.1], ['stim', 0.06]] },
  skitter: { name: 'Skitter', faction: 'mutant', hp: 18, speed: 3.4, r: 0.18, h: 0.38, w: 0.6, mat: MAT.CREATURE, xp: 7, creds: [0, 0],
    atk: { type: 'melee', dmg: 5, dtype: 'phys', range: 0.6, cd: 0.6, wind: 0.12, leap: true }, res: { phys: 0, energy: 0.1, toxic: 0.8 }, pain: 0.8, alert: 10,
    voice: { base: 260, wave: 'square', gruff: 0.5, formant: 1.5, range: 9, syl: 0.05, seed: 'sk', vol: 0.3, gvol: 0.7, kind: 'mutant', vibRate: 41, vib: 0.08 },
    spr: { kind: 'crawler', skin: '#9a7a6a', dark: '#4a2a2a', eyes: '#ff5040' }, drops: [['gel', 0.15], ['acid', 0.12]] },
  spitter: { name: 'Spitter', faction: 'mutant', hp: 38, speed: 1.4, r: 0.24, h: 0.8, w: 0.6, mat: MAT.CREATURE, xp: 20, creds: [0, 6],
    atk: { type: 'proj', dmg: 12, dtype: 'toxic', range: 12, cd: 2.2, wind: 0.5, proj: { speed: 9, size: 0.16, col: 0xa0ff30, grav: 3, splash: 0.8, light: 0x305000 } }, res: { phys: 0, energy: 0, toxic: 1 }, pain: 0.55, alert: 12, keep: 5,
    voice: { base: 150, wave: 'sawtooth', gruff: 0.6, formant: 1.2, range: 8, syl: 0.08, seed: 'sp', vol: 0.4, kind: 'mutant', breath: 0.6, vibRate: 9 },
    spr: { kind: 'humanoid', skin: '#8aa040', cloth: '#504020', cloth2: '#403018', bulk: 0.9, hunch: 0.15, sac: '#c8ff40', eyes: '#ffff60', head: 1.15, headShape: 'long', neck: 2.2, eye3: true, mouth: true }, drops: [['gel', 0.4], ['acid', 0.25], ['spores', 0.08], ['antitox', 0.1]] },
  brute: { name: 'Brute', faction: 'mutant', hp: 190, speed: 1.5, r: 0.38, h: 1.15, w: 0.95, mat: MAT.CREATURE, xp: 60, creds: [5, 20],
    atk: { type: 'charge', dmg: 26, dtype: 'phys', range: 1.0, cd: 1.6, wind: 0.5, chargeSpeed: 6.5 }, res: { phys: 0.25, energy: 0, toxic: 0.5 }, pain: 0.15, alert: 11,
    voice: { base: 48, wave: 'sawtooth', gruff: 0.9, formant: 0.65, range: 5, syl: 0.15, seed: 'br', vol: 0.6, gvol: 1.3, kind: 'giant' },
    spr: { kind: 'humanoid', skin: '#a07a60', cloth: '#402828', cloth2: '#301818', bulk: 1.7, hunch: 0.35, tumors: '#d09070', eyes: '#ff8040', head: 0.7, armBig: true, headShape: 'box', spikes: '#e8dcc0', neck: 0.3, eyeW: 0.5 }, drops: [['shells', 0.5], ['goo', 0.35], ['medkit', 0.2]] },
  stalker: { name: 'Stalker', faction: 'mutant', hp: 55, speed: 3.0, r: 0.22, h: 0.85, w: 0.55, mat: MAT.CREATURE, xp: 30, creds: [0, 8], cloak: true,
    atk: { type: 'melee', dmg: 15, dtype: 'phys', range: 0.85, cd: 0.9, wind: 0.2 }, res: { phys: 0, energy: 0.2, toxic: 0.6 }, pain: 0.4, alert: 9,
    voice: { base: 190, wave: 'sine', gruff: 0.4, formant: 1.3, range: 12, syl: 0.07, seed: 'st', vol: 0.3, kind: 'whisper', breath: 0.9 },
    spr: { kind: 'humanoid', skin: '#6a6a90', cloth: '#202030', cloth2: '#181822', bulk: 0.75, hunch: 0.3, eyes: '#80c0ff', head: 0.85, claws: true, headShape: 'wedge', crouch: true, longArms: true, eyeW: 0.3 }, drops: [['cells', 0.3], ['goo', 0.15]] },
  howler: { name: 'Howler', faction: 'mutant', hp: 70, speed: 1.6, r: 0.28, h: 0.95, w: 0.7, mat: MAT.CREATURE, xp: 35, creds: [0, 10],
    atk: { type: 'scream', dmg: 9, dtype: 'energy', range: 6, cd: 4.5, wind: 0.7 }, res: { phys: 0.1, energy: 0.3, toxic: 0.5 }, pain: 0.3, alert: 14, keep: 4,
    voice: { base: 400, wave: 'sawtooth', gruff: 0.8, formant: 1.6, range: 10, syl: 0.1, seed: 'ho', vol: 0.4, kind: 'mutant', vibRate: 31, vib: 0.1 },
    spr: { kind: 'humanoid', skin: '#b08090', cloth: '#503040', cloth2: '#3a2030', bulk: 1.0, hunch: 0.1, mouth: true, eyes: '#ff60c0', head: 1.25, headShape: 'dome', eye3: true, neck: 0.5 }, drops: [['cells', 0.3], ['spores', 0.15], ['battery', 0.08]] },
  // a bystander the player has attacked (Crime.hit converts the NPC): never fights, only runs (Enemy.civUpdate)
  civilian: { name: 'Bystander', faction: 'civ', civ: true, hp: 30, speed: 2.7, r: 0.22, h: 0.8, w: 0.6, mat: MAT.HUMAN, xp: 0, creds: [0, 8],
    atk: { type: 'melee', dmg: 0, dtype: 'phys', range: 0.5, cd: 9, wind: 0.3 }, res: { phys: 0, energy: 0, toxic: 0 }, pain: 0.9, alert: 0, keep: 0,
    voice: { base: 160, wave: 'triangle', gruff: 0.1, formant: 1.1, range: 9, syl: 0.07, seed: 'cv', vol: 0.45, kind: 'human' },
    spr: { kind: 'humanoid', skin: '#c89070', cloth: '#40506a', cloth2: '#202028', bulk: 0.95, hair: '#202020', eyes: '#202020', head: 1 }, drops: [] },
  punk: { name: 'Rotter Punk', faction: 'gang', hp: 40, speed: 1.9, r: 0.22, h: 0.78, w: 0.5, mat: MAT.HUMAN, xp: 16, creds: [4, 14],
    atk: { type: 'hitscan', dmg: 6, dtype: 'phys', range: 14, cd: 1.3, wind: 0.35, spread: 0.07, burst: 2, snd: 'enemyShot' }, res: { phys: 0, energy: 0, toxic: 0 }, pain: 0.6, alert: 12, keep: 6,
    voice: { base: 135, wave: 'sawtooth', gruff: 0.3, formant: 1, range: 7, syl: 0.075, seed: 'pu', vol: 0.45, kind: 'human', vib: 0.02 },
    spr: { kind: 'humanoid', skin: '#c89070', cloth: '#d02870', cloth2: '#202028', bulk: 0.85, hunch: 0, mohawk: '#40ff90', gun: 'pistol', eyes: '#ffffff', head: 0.9, headShape: 'wedge', spikes: '#c0c8d0', sleeves: '#202028' }, drops: [['bullets', 0.6], ['stim', 0.1]] },
  gunner: { name: 'Rotter Heavy', faction: 'gang', hp: 75, speed: 1.5, r: 0.26, h: 0.86, w: 0.62, mat: MAT.HUMAN, xp: 28, creds: [8, 24],
    atk: { type: 'hitscan', dmg: 4, pellets: 5, dtype: 'phys', range: 9, cd: 1.7, wind: 0.5, spread: 0.12, snd: 'shotgun' }, res: { phys: 0.1, energy: 0, toxic: 0 }, pain: 0.35, alert: 11, keep: 3,
    voice: { base: 90, wave: 'sawtooth', gruff: 0.5, formant: 0.9, range: 5, syl: 0.09, seed: 'gu', vol: 0.5, kind: 'human' },
    spr: { kind: 'humanoid', skin: '#a07050', cloth: '#402040', cloth2: '#1a1a20', bulk: 1.25, hunch: 0, gun: 'shotgun', eyes: '#ffffff', head: 0.85, vest: '#505050', headShape: 'box', mask: '#202020', hood: '#3a1a1a', belt: '#806030' }, drops: [['shells', 0.7], ['medkit', 0.12]] },
  drone: { name: 'Ward Drone', faction: 'ward', hp: 34, speed: 2.2, r: 0.22, h: 0.42, w: 0.55, mat: MAT.ROBOT, xp: 22, creds: [0, 10], fly: 0.75,
    atk: { type: 'proj', dmg: 9, dtype: 'energy', range: 13, cd: 1.6, wind: 0.3, proj: { speed: 14, size: 0.1, col: 0xffd040, light: 0x604010 } }, res: { phys: 0.1, energy: -0.3, toxic: 1 }, pain: 0.3, alert: 13, keep: 5, robot: true,
    voice: { base: 600, wave: 'square', gruff: 0, formant: 2, range: 3, syl: 0.04, seed: 'dr', vol: 0.2, kind: 'robot', ring: 140 },
    spr: { kind: 'drone', body: '#8090a0', light: '#ffd040' }, drops: [['cells', 0.6]] },
  turret: { name: 'Sentry Turret', faction: 'helix', hp: 90, speed: 0, r: 0.3, h: 0.6, w: 0.6, mat: MAT.ROBOT, xp: 30, creds: [0, 0], still: true,
    atk: { type: 'hitscan', dmg: 5, dtype: 'phys', range: 16, cd: 0.25, wind: 0.6, spread: 0.06, burst: 1, snd: 'smg' }, res: { phys: 0.3, energy: -0.4, toxic: 1 }, pain: 0, alert: 14, robot: true,
    voice: { base: 800, wave: 'square', gruff: 0, formant: 2, range: 2, syl: 0.03, seed: 'tu', vol: 0.18, kind: 'robot', ring: 220 },
    spr: { kind: 'turret', body: '#606870', light: '#ff3030' }, drops: [['bullets', 0.8]] },
  trooper: { name: 'Helix Trooper', faction: 'helix', hp: 95, speed: 1.8, r: 0.24, h: 0.84, w: 0.55, mat: MAT.HUMAN, xp: 42, creds: [10, 30],
    atk: { type: 'hitscan', dmg: 7, dtype: 'energy', range: 16, cd: 1.5, wind: 0.4, spread: 0.04, burst: 3, snd: 'plasma', tracer: 0x40e0ff }, res: { phys: 0.15, energy: 0.3, toxic: 0.4 }, pain: 0.3, alert: 13, keep: 7,
    voice: { base: 120, wave: 'square', gruff: 0.2, formant: 1.1, range: 3, syl: 0.06, seed: 'tr', vol: 0.35, kind: 'robot', ring: 55 },
    spr: { kind: 'humanoid', skin: '#c8d0d8', cloth: '#d8dce0', cloth2: '#404850', bulk: 1.05, hunch: 0, helmet: '#e8eef4', visor: '#40e0ff', gun: 'rifle', head: 0.9, headShape: 'box', pads: '#e8eef4', vest: '#9aa4b0', belt: '#404850' }, drops: [['cells', 0.7], ['medkit', 0.15]] },
  mother: { name: 'The Bloom Mother', faction: 'mutant', hp: 1100, speed: 0.4, r: 1.0, h: 2.4, w: 2.6, mat: MAT.BLOOM, xp: 600, creds: [0, 0], boss: true,
    atk: { type: 'boss_mother', dmg: 14, dtype: 'toxic', range: 18, cd: 2.0, wind: 0.6, proj: { speed: 10, size: 0.22, col: 0xc8ff30, grav: 2, splash: 1.2, light: 0x406000 } }, res: { phys: 0.1, energy: 0, toxic: 1 }, pain: 0.05, alert: 30,
    voice: VOICES.mother, spr: { kind: 'mother' }, drops: [] },
  warden: { name: 'Helix Warden (Director Kade)', faction: 'helix', hp: 1700, speed: 1.3, r: 0.75, h: 1.9, w: 1.8, mat: MAT.ROBOT, xp: 1000, creds: [0, 0], boss: true,
    atk: { type: 'boss_warden', dmg: 10, dtype: 'energy', range: 20, cd: 1.6, wind: 0.5, proj: { speed: 12, size: 0.2, col: 0xff6020, splash: 1.8, light: 0x803010 } }, res: { phys: 0.25, energy: 0.2, toxic: 0.8 }, pain: 0.03, alert: 30, robot: true,
    voice: VOICES.kade, spr: { kind: 'warden' }, drops: [] }
};

// ------------------------------------------------------------------
// Story data (w1): items, voices, reputation tiers and factions
// ------------------------------------------------------------------
Object.assign(ITEMS, {
  shard1: { name: 'Memory Shard 1: The Canal', type: 'key', desc: 'A splinter of your route log. Cold water, a swinging lantern.' },
  shard2: { name: 'Memory Shard 2: The Office', type: 'key', desc: 'Route log fragment. A corner office. A quiet job.' },
  shard3: { name: 'Memory Shard 3: The Lab', type: 'key', desc: 'Route log fragment. Coffee that tasted wrong.' },
  shard4: { name: 'Memory Shard 4: The Gate', type: 'key', desc: 'Route log fragment. A bridge post. A face that knew yours.' },
  shard5: { name: 'Memory Shard 5: The Bridge', type: 'key', desc: 'Route log fragment. A rain cape. "I\'m sorry."' },
  shard6: { name: 'Memory Shard 6: The Log', type: 'key', desc: 'Kade\'s own record. You never called anyone.' },
  casebook: { name: 'Okoro\'s Case Book', type: 'key', desc: '"Lem, day 40. Held his hand through the fever again. Still him. Do not write down why."' },
  culture: { name: 'Communion Vial', type: 'key', desc: 'Brother Lumen\'s Bloom culture, sealed in wax. It is warm and it hums.' },
  evergreen: { name: 'Evergreen Ampoule', type: 'key', desc: 'Batch 3301. "Purge-safe." Under the label, something green moves.' },
  exec_code: { name: 'Kade\'s Executive Code', type: 'key', desc: 'Fenn\'s parting gift. Opens what the Black Card opens, and leaves no swipe log.' },
  badge: { name: 'Bent Ward Badge', type: 'key', desc: 'Ward issue. Someone patient has scratched the number off.' }
});
Object.assign(VOICES, {
  elder: { base: 70, wave: 'sine', speed: 8, gruff: 0.3, formant: 0.8, range: 7, syl: 0.14, seed: 'el', vol: 0.6, rev: 0.6, droop: 0.6, breath: 0.6, vib: 0.03, vibRate: 2.5 },
  fenn: { base: 118, wave: 'triangle', speed: 13, gruff: 0.05, formant: 1.0, range: 3, syl: 0.085, seed: 'fe', vol: 0.5 },
  aubade: { base: 235, wave: 'sine', speed: 12, gruff: 0, formant: 1.2, range: 8, syl: 0.085, seed: 'au', vol: 0.5, vib: 0.02, vibRate: 5 },
  lumen: { base: 140, wave: 'sawtooth', speed: 16, gruff: 0.2, formant: 1.05, range: 10, syl: 0.075, seed: 'lu', vol: 0.5, vib: 0.04, vibRate: 6 },
  juno: { base: 260, wave: 'sine', speed: 10, gruff: 0.1, formant: 1.3, range: 9, syl: 0.1, seed: 'ju', vol: 0.65, rev: 0.7, breath: 0.4, vib: 0.03, vibRate: 4 },
  lem: { base: 175, wave: 'sawtooth', speed: 18, gruff: 0.15, formant: 1.1, range: 8, syl: 0.065, seed: 'le', vol: 0.45, vib: 0.05, vibRate: 9 },
  resident: { base: 210, wave: 'sine', speed: 11, gruff: 0, formant: 1.25, range: 5, syl: 0.09, seed: 're', vol: 0.4 }
});

// Reputation: four tracks in -100..100, five tiers
const REP_TIERS = [
  { id: 'hunted', name: 'Hunted', min: -100, col: 0xff3030 },
  { id: 'wary', name: 'Wary', min: -50, col: 0xffa040 },
  { id: 'neutral', name: 'Neutral', min: -10, col: 0xb0b8c0 },
  { id: 'trusted', name: 'Trusted', min: 11, col: 0x60ff90 },
  { id: 'sworn', name: 'Sworn', min: 51, col: 0x40e0ff }
];
const FACTIONS = {
  lantern: { name: 'The Lantern', col: 0xffb040, short: 'LANTERN' },
  ward: { name: 'The Ward', col: 0xffd040, short: 'WARD' },
  bloom: { name: 'The Bloomborn', col: 0xa8ff3c, short: 'BLOOMBORN' },
  rotters: { name: 'The Rotters', col: 0xff4fb0, short: 'ROTTERS' }
};
function repVal(f) { const r = (typeof Game !== 'undefined' && Game.rep) || {}; return clamp(r[f] || 0, -100, 100); }
function repTierObj(f) { const v = repVal(f); let t = REP_TIERS[0]; for (const x of REP_TIERS) if (v >= x.min) t = x; return t; }
function repTier(f) { return repTierObj(f).id; }
function repAtLeast(f, tier) { return REP_TIERS.findIndex(t => t.id === repTier(f)) >= REP_TIERS.findIndex(t => t.id === tier); }
// price multiplier a vendor of `faction` applies on top of the Nerve multiplier. Hunted vendors refuse (Infinity).
function repPriceMul(faction) {
  if (!faction) return 1;
  return { hunted: Infinity, wary: 1.25, neutral: 1, trusted: 0.85, sworn: 0.75 }[repTier(faction)];
}
const SHOP_FACTION = { guns: 'rotters', armor: 'rotters', bar: 'lantern' };
