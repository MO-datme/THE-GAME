// ===================================================================
// Emotion tag for every dialogue and terminal line, keyed by tree then node.
// Each emotion must be in the speaker's VOICE_PROFILES[...].emotions list
// (tools/test_voice.js checks this). Tag syntax:
//   'sad'          the emotion
//   'amused+sig'   also play the character's signature sound first
//   'sad@okoro'    another speaker voices this node (e.g. Okoro on the radio)
// A node can also carry its own `emo` (and `emph: ['Word']`), which wins.
// '_' is a tree default, used only for terminals and signs.
// ===================================================================
const LINE_EMOTIONS = {
  okoro: { intro: 'warm', barcode: 'amused', named: 'warm', place: 'sad', chip: 'worried', job: 'stern', haggle: 'amused+sig', yes: 'warm',
    remind: 'stern', crate: 'warm', tracker: 'stern+sig', thanks: 'worried', why_alone: 'stern', shun: 'stern', shun_lem: 'stern', after: 'amused+sig',
    heal: 'warm', lem: 'warm', photo: 'sad', pixel: 'sad' },
  okoro2: { a: 'worried', sing: 'warm', after: 'warm', grave: 'sad' },
  rook: { intro: 'neutral', why: 'guarded', where: 'hesitant', lantern: 'neutral', advice: 'neutral', again: 'neutral+sig', flinch: 'guarded' },
  rook2: { know: 'hesitant', confess: 'sad', why: 'sad', forgive: 'warm', ladder: 'warm', ladder2: 'warm', reject: 'sad', kill: 'sad', again: 'sad' },
  vance: { intro: 'stern', again: 'bored+sig', need: 'bored', took: 'bored', cop: 'guilty', twice: 'guilty', bridge: 'guilty', bribe: 'bored', talk: 'angry',
    fight: 'angry', open: 'bored' },
  hush: { scared: 'scared+sig', saved: 'grateful', woke: 'gentle', helix: 'wary', take: 'gentle', after: 'gentle+sig' },
  hush2: { a: 'wary', after: 'gentle', ada: 'sad', walk: 'gentle+sig' },
  bloomkin: { a: 'gentle' },
  pixel: { intro: 'excited', thx: 'excited', again: 'worried', found: 'excited+sig', cam: 'worried', after: 'cheerful+sig', cough: 'sad' },
  noodle: { a: 'cheerful', eat: 'cheerful', warn: 'wary', rumor: 'wary' },
  walker: { a: 'neutral', b: 'neutral' },
  citizenA: { a: 'neutral' },
  citizenB: { a: 'gossipy' },
  gardener: { a: 'neutral' },
  beggar: { a: 'nervous', b: 'cheerful', c: 'nervous', turning: 'scared' },
  lem2: { a: 'cheerful+sig' },
  grinder: { refuse_shop: 'gruff', a: 'proud+sig', b: 'gruff', box: 'solemn', bio: 'proud' },
  drunk: { a: 'sleepy', b: 'sleepy', c: 'gruff' },
  patch: { refuse_shop: 'nervous', a: 'cheerful+sig' },
  wen: { refuse_shop: 'firm', first: 'warm', a: 'sly+sig', who: 'sly', info: 'sly', tip: 'sly', name: 'warm', ledger: 'firm', cast: 'solemn' },
  tally: { intro: 'smug', how: 'smug', saint: 'sly', ping: 'amused', own: 'annoyed', again: 'smug+sig', who_shot: 'sly', shot: 'smug', sold: 'sly', unsold: 'annoyed' },
  saint: { intro: 'smug+sig', price: 'gleeful', paid: 'gleeful', lift: 'smug', bluff: 'scared', scared: 'scared', fan: 'gleeful', rematch: 'gleeful+sig',
    fan2: 'gleeful', fight: 'angry', done: 'smug', crown: 'solemn', blackmail: 'angry' },
  fenn_rust: { a: 'polite+sig', who: 'polite', doubt: 'cold', run: 'sorry' },
  fenn_market: { a: 'polite', doubt: 'sorry', fight: 'cold' },
  fenn_down: { a: 'pained', same: 'pained', spare: 'sorry', kill: 'sorry' },
  preacher: { a: 'zealous+sig', b: 'zealous', ask: 'warm', take: 'warm', stop: 'angry', after: 'sad' },
  marrow: { intro: 'urgent+sig', drug: 'guilty', note: 'urgent', core: 'urgent', cure: 'hopeful', log7: 'guilty', juno: 'guilty', spike: 'hopeful',
    nosample: 'sad', again: 'neutral', sample: 'hopeful' },
  elder: { intro: 'wary+sig', who: 'solemn', past: 'solemn', name: 'gentle', mother: 'solemn', stone: 'gentle', give: 'gentle', warn: 'wary', again: 'solemn' },
  mother: { nostone: 'overwhelming+sig', a: 'overwhelming', okoro: 'dreaming', juno_okoro: 'tender', sung: 'dreaming', gift: 'dreaming', mutate: 'dreaming', refuse: 'tender' },
  kade: { a: 'smug', why: 'cold', juno: 'cold', evergreen: 'smug', ledger: 'rattled', sell: 'smug', fight: 'angry' },
  aubade: { a: 'amused+sig', down: 'amused', board: 'gracious', b: 'gracious', ledger: 'amused', leverage: 'cold', eg: 'gracious', look: 'shaken' },
  pharmacist: { a: 'polite', b: 'wary' },
  resident1: { a: 'bored' },
  resident2: { a: 'bored' },
  resident3: { a: 'smug' },
  freight: { _: 'flat' },
  core: { locked: 'alert', a: 'flat', notune: 'flat', confirm: 'alert', sub: 'flat', nosig: 'alert' },
  // terminals and signs: machine voice by default, alarms marked alert
  'T.rust_term': { a: 'flat', b: 'alert' },
  'T.depot_term': { _: 'flat' },
  'T.okoro_cabinet': { _: 'flat' },
  'T.tally_term': { _: 'flat' },
  'T.pitboard': { p0: 'alert', p1: 'flat' },
  'T.marrow_term': { _: 'flat', c: 'glitch' },
  'T.safe_note': { _: 'flat' },
  'T.pump_plaque': { p0: 'flat', p1: 'glitch' },
  'T.pipe_scratch': { _: 'flat' },
  'T.lantern_radio': { a: 'flat', b: 'sad@okoro', c: 'worried@okoro' },
  'T.radio': { _: 'flat' },
  'T.kade_desk': { _: 'flat' },
  'T.lab_term': { a: 'flat', b: 'alert' },
  'T.fenn_locker': { _: 'flat' },
  'T.lobby_screen': { _: 'flat' },
  'T.railing_sign': { _: 'flat' },
  'T.pharmacy': { _: 'flat' },
  'T.complaints': { _: 'flat' },
  'T.invitation': { _: 'flat' },
  'T.bench': { _: 'flat' },
  'T.freight': { _: 'flat' }
};

// side activities and night talks (64_sidejobs.js)
{
  const SIDE = {
    noodle: { run_offer: 'cheerful', run_go: 'cheerful', run_busy: 'wary', peace: 'cheerful' },
    wen: { run_offer: 'sly', run_go: 'firm', run_busy: 'firm', job_offer: 'firm', job_busy: 'firm', stash_tip: 'sly', story: 'solemn+sig' },
    pharmacist: { run_offer: 'polite', run_go: 'polite', run_busy: 'wary' },
    okoro: { deliv: 'warm', lullaby: 'warm', clinic: 'sad', juno_talk: 'sad' },
    rook: { deliv: 'neutral', job_offer: 'guarded', job_busy: 'neutral', talk1: 'guarded', talk1b: 'hesitant', talk2: 'sad', talk2b: 'sad' },
    vance: { deliv: 'bored+sig' }, pixel: { deliv: 'excited', bip_scan: 'excited+sig' }, lem2: { deliv: 'cheerful' }, beggar: { deliv: 'nervous' },
    grinder: { deliv: 'gruff' }, patch: { deliv: 'cheerful+sig' }, tally: { deliv: 'smug', pit_offer: 'smug', pit_go: 'amused', unsold: 'annoyed' },
    saint: { deliv: 'gleeful' }, preacher: { deliv: 'warm' }, citizenA: { deliv: 'neutral' },
    resident1: { deliv: 'smug' }, resident2: { deliv: 'bored' }, resident3: { deliv: 'polite' }, aubade: { deliv: 'amused' },
    elder: { job_offer: 'solemn', job_busy: 'gentle' },
    pit: { mid: 'sly', out: 'amused', champ: 'amused+sig' },
    bones_wen: { a: 'sly', win: 'warm', lose: 'sly', tie: 'firm', caught: 'firm', banned: 'firm' },
    bones_vance: { a: 'bored', win: 'guilty', lose: 'bored+sig', tie: 'stern', caught: 'angry', banned: 'stern' }
  };
  for (const k in SIDE) LINE_EMOTIONS[k] = Object.assign(LINE_EMOTIONS[k] || {}, SIDE[k]);
}

// Stamp each dialogue tree with its key so Dialog.go can look its lines up here.
for (const k in DIALOGS) { const f = DIALOGS[k]; DIALOGS[k] = (...a) => { const t = f(...a); if (t && !t.key) t.key = k; return t; }; }
for (const k in TERMINALS) { const f = TERMINALS[k]; TERMINALS[k] = (...a) => { const t = f(...a); if (t && !t.key) t.key = 'T.' + k; return t; }; }
