// ===================================================================
// Bystanders, murder and the Ward's wanted system.
//   Panic   NPCs (and attacked bystanders) run from danger: hostile enemies close by, a player who is shooting,
//           a wanted player, the scene of a murder.
//   Crime   most NPCs can be shot. A hit turns the NPC into a fleeing 'civilian' enemy (it never fights back).
//           Story NPCs the plot can't lose are protected; Vance and Saint Rot draw on you (their story fights);
//           children can't be hurt. Killing a named NPC removes them from the story for good and drops any key
//           item they would have handed you, so nothing soft-locks.
//   Wanted  0-5 stars, kept in Game.flags.wanted. A named murder or a killing spree raises it; the Ward sends
//           drones, then officers, then breachers; at 2+ stars every Ward unit shoots on sight. Out of sight for
//           30 s, the heat drops a star.
// The endings read Game.flags.civ_kills, named_killed and karma (63_endings.js).
// ===================================================================
const Panic = {
  murders: [],   // {x, y, t}: everyone near a fresh body runs from the player
  // the nearest thing worth running from within r of (x, y), or null
  threat(x, y, r, wide) {
    let best = null, bd = r;
    for (const e of Game.enemies) {
      if (e.dead || e.ally || e.dormant || e.T.civ || !e.hostile) continue;
      const d = dist2(x, y, e.x, e.y), aware = e.state !== 'idle';
      if (d < (aware || wide ? bd : Math.min(bd, 3.2))) { bd = d; best = e; }
    }
    const p = Game.player;
    if (p && !p.dead) {
      const d = dist2(x, y, p.x, p.y), W = WEAPONS[(p.weapons[p.cur] || {}).id] || {};
      const shooting = typeof Weap !== 'undefined' && Weap.fireT < 5 && !W.melee;
      const murder = this.murders.some(m => Game.t - m.t < 20 && dist2(x, y, m.x, m.y) < 12);
      const wanted = typeof Wanted !== 'undefined' && Wanted.level > 0;
      if ((shooting && d < 10) || (murder && d < 12) || (wanted && d < 6)) { if (d < bd + 2) { bd = d; best = p; } }
    }
    return best;
  },
  // a heading away from the threat that isn't straight into a wall
  fleeDir(e, th) {
    const base = Math.atan2(e.y - th.y, e.x - th.x);
    if (e.fleeA !== undefined && Math.abs(angDiff(e.fleeA, base)) < 1.3 && Game.canStand(e.x + Math.cos(e.fleeA) * 0.6, e.y + Math.sin(e.fleeA) * 0.6, 0.2, e.z, e)) return e.fleeA;
    for (const o of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.5, -2.5]) {
      const a = base + o;
      if (Game.canStand(e.x + Math.cos(a) * 0.7, e.y + Math.sin(a) * 0.7, 0.2, e.z, e)) { e.fleeA = a; return a; }
    }
    return base;
  },
  murder(x, y) { this.murders = this.murders.filter(m => Game.t - m.t < 30); this.murders.push({ x, y, t: Game.t }); }
};

const Crime = {
  // the plot needs these alive (main quest, endings, key items), or they're children
  PROTECT: new Set(['okoro', 'okoro2', 'rook', 'rook2', 'tally', 'marrow', 'kade', 'hush', 'hush2', 'elder', 'pixel', 'mother', 'lem2', 'fenn_rust', 'fenn_market', 'fenn_down']),
  GENERIC: /^(walker_|citizen[AB]$|resident\d)/,
  // shooting these starts their story fight instead
  FIGHT: {
    vance: () => { Story.flag('ward_hostile'); Game.npcToEnemy('vance', 'trooper', { name: 'Sgt. Vance', hpMul: 1.3, npcKill: 'vance' }); },
    saint: () => { Game.flags.rotter_peace = false; Game.npcToEnemy('saint', 'gunner', { name: 'Saint Rot', hpMul: 3.5, npcKill: 'saint' }); for (const e of Game.enemies) if (e.tag === 'rotter') e.alert(); }
  },
  // key items a named NPC would have handed over: dropped on their body if you still need them
  DROPS: { aubade: () => !Game.flags.card_helix && !Game.hasItem('card_helix') ? 'card_helix' : null },
  recent: [],
  killable(n) {
    if (!n || n.remove || this.PROTECT.has(n.npc)) return false;
    if ((n.D.scale || 1) < 0.8 || /\bkid\b/i.test(n.name || '')) return false;
    return true;
  },
  named(id) { return !this.GENERIC.test(id); },
  // the player hit NPC n
  hit(n, amt, dtype, src, opts) {
    if (n.civEnemy) return n.civEnemy.dead ? 0 : n.civEnemy.damage(amt, dtype, src, opts);   // a second hit in the same frame
    if (src !== 'player' || !this.killable(n)) { n.panicT = Math.max(n.panicT || 0, 3); return 0; }
    if (Game.state === 'dialogue' && Dialog.speaker === n) Dialog.close();
    for (const o of Game.npcs) if (o !== n && dist2(o.x, o.y, n.x, n.y) < 10) o.panicT = Math.max(o.panicT || 0, 6);
    const before = Game.enemies.length;
    if (this.FIGHT[n.npc]) this.FIGHT[n.npc](); else this.convert(n);
    const e = Game.enemies.length > before ? Game.enemies[Game.enemies.length - 1] : null;
    n.dead = true; n.civEnemy = e;
    return e ? e.damage(amt, dtype, src, opts) : 0;
  },
  // NPC -> a fleeing civilian enemy with the same look
  convert(n) {
    Game.npcs = Game.npcs.filter(x => x !== n); n.destroy();
    const named = this.named(n.npc);
    const e = Game.spawnEnemy('civilian', n.x, n.y, { spr: n.D.spr, sprKey: 'npc_' + n.npc, name: n.name, hpMul: named ? 1.3 : 1, face: n.faceA });
    e.civId = n.npc; e.named = named; e.state = 'flee'; e.shop = n.D.shop;
    return e;
  },
  // Enemy.die: a bystander or a story NPC fell
  onDeath(e, byPlayer) {
    if (!byPlayer) return;
    const f = Game.flags;
    if (e.T.civ) {
      Panic.murder(e.x, e.y);
      f.civ_kills = (f.civ_kills || 0) + 1;
      if (e.named) {
        f.named_killed = (f.named_killed || []).concat(e.civId);
        f[e.civId + '_dead'] = true; f[e.civId + '_gone'] = true;
        f.karma = (f.karma || 0) - 10;
        const drop = this.DROPS[e.civId] && this.DROPS[e.civId]();
        if (drop) Game.spawnPickup(e.x, e.y, { item: drop });
        if (e.shop) Game.msg(e.name + '\'s shop is closed for good.', 0xff8060);
        if (f.job && f.job.to === e.civId) { f.job = null; if (typeof SJ !== 'undefined') SJ.board('run', 'done'); Game.msg('Nobody left to deliver to. The run is off.', 0xff8060); }
        Story.rep('lantern', -12);
        Wanted.add(2);
        this.react(e);
      } else {
        f.karma = (f.karma || 0) - 3;
        this.recent = this.recent.filter(t => Game.t - t < 90); this.recent.push(Game.t);
        if (this.recent.length >= 3 || Wanted.level > 0) Wanted.add(1);
        else Game.msg('A bystander is dead. The Ward will notice if it keeps happening.', 0xff8060);
      }
      if (f.civ_kills === 8) SX.call({ name: 'Mama Okoro', voice: 'okoro', portrait: 'okoro', lines: ['Eight people. Eight. They have stopped calling you the courier down here.', 'They call you the Rot now. Do not come to my clinic.'] });
    }
    if (e.npcKill === 'vance' && !f.vance_wanted) { f.vance_wanted = true; Wanted.add(3); }
  },
  // the first named murder gets a call from Okoro
  react(e) {
    const f = Game.flags;
    if (f.okoro_heard_murder) return;
    f.okoro_heard_murder = true;
    Story.later(() => SX.call({ name: 'Mama Okoro', voice: 'okoro', portrait: 'okoro', lines: [
      `Word travels fast in the rain. ${e.name}. Dead, and everybody saw who did it.`,
      'I pulled you out of that canal to stop a killing, not to start one.',
      'The Ward has your face now. Keep your head down, and keep your gun in its holster.'] }), 2.5);
  }
};

const Wanted = {
  calm: 0, spawnT: 3,
  get level() { return (Game.flags && Game.flags.wanted) | 0; },
  set level(v) { Game.flags.wanted = clamp(v | 0, 0, 5); },
  stars(n = this.level) { return '\u2605'.repeat(n) + '\u2606'.repeat(5 - n); },
  add(n) {
    const was = this.level; this.level = was + n; this.calm = 0; this.spawnT = Math.min(this.spawnT, 2);
    if (this.level > was) {
      Game.msg('WANTED ' + this.stars(), 0xff4040);
      try { if (typeof Ambience !== 'undefined' && Ambience.siren) Ambience.siren(); } catch (e) { }
      Story.rep('ward', -6 * (this.level - was));
      Game.flags.wanted_peak = Math.max(Game.flags.wanted_peak || 0, this.level);
      if (this.level >= 2) for (const e of Game.enemies) if (!e.dead && e.faction === 'ward' && dist2(e.x, e.y, Game.player.x, Game.player.y) < 18) e.alert();
    }
  },
  update(dt) {
    const pl = Game.player; if (!pl) return;
    let seen = false, alive = 0;
    for (const e of Game.enemies) {
      if (e.tag !== 'wanted' || e.dead) continue;
      if (e.leaving) { if (!e.hasLos || dist2(e.x, e.y, pl.x, pl.y) > 14) e.destroy(); continue; }
      alive++; if (e.hasLos && dist2(e.x, e.y, pl.x, pl.y) < 16) seen = true;
    }
    if (!this.level || pl.dead) return;
    this.calm = seen ? 0 : this.calm + dt;
    if (this.calm > 30) {
      this.calm = 0; this.level = this.level - 1;
      Game.msg(this.level ? 'Heat dropping: WANTED ' + this.stars() : 'The Ward lost your trail.', 0xffd040);
      if (!this.level) for (const e of Game.enemies) if (e.tag === 'wanted' && !e.dead) e.leaving = true;
      return;
    }
    this.spawnT -= dt;
    if (this.spawnT <= 0 && alive < 1 + this.level) { this.spawnT = Math.max(5, 15 - this.level * 2); this.spawn(); }
  },
  // a Ward responder somewhere 7-16 tiles away, out of sight if possible
  spawn() {
    const L = Game.level, pl = Game.player;
    let pick = null;
    for (let k = 0; k < 60 && !pick; k++) {
      const a = rand(0, TAU), d = rand(7, 16), x = Math.floor(pl.x + Math.cos(a) * d) + 0.5, y = Math.floor(pl.y + Math.sin(a) * d) + 0.5;
      const t = L.T(x, y); if (t.solid || t.hurt || t.liquid || t.exit || t.doorRef) continue;
      if (Math.abs(L.floorAt(x, y) - pl.z) > 1.2 || !Game.canStand(x, y, 0.25, L.floorAt(x, y))) continue;
      if (k < 40 && L.los(pl.x, pl.y, pl.z + 0.6, x, y, L.floorAt(x, y) + 0.5)) continue;
      pick = [x, y];
    }
    if (!pick) return;
    const lv = this.level, r = Math.random();
    const type = lv >= 4 && r < 0.3 ? 'gunner' : lv >= 2 && r < 0.65 ? 'trooper' : 'drone';
    const name = { drone: 'Ward Drone', trooper: 'Ward Officer', gunner: 'Ward Breacher' }[type];
    const e = Game.spawnEnemy(type, pick[0], pick[1], { name, tag: 'wanted', xpMul: 0.5 });
    e.faction = 'ward'; e.tag = 'wanted'; e.alert(); e.hunt = 30;
  }
};

// ---------------- epilogue: the street remembers who you killed ----------------
{
  const base = Story.epilogue;
  Story.epilogue = function () {
    const r = base.call(this), f = Game.flags, k = r.kind;
    const civ = f.civ_kills || 0, named = (f.named_killed || []).filter((v, i, a) => a.indexOf(v) === i);
    const nm = id => (NPC_DEFS[id] && NPC_DEFS[id].name) || id;
    const list = named.map(nm), names = list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1] : list[0];
    const butcher = civ >= 8 || named.length >= 3;
    let text;
    if (!civ) text = 'Nobody below the Wall died by your hand who wasn\'t trying to kill you first. Old Wen says it at the bar like it\'s rare. It is.';
    else if (butcher) text = `${civ} people who never drew on you. ${names ? names + ' among them. ' : ''}Down here they don't say "the courier" any more. They say "the Rot", and they cross the street.`;
    else if (named.length) text = `The Lantern chalks ${names} on the bridge with the other dead. Under ${named.length > 1 ? 'each name' : 'the name'}, someone has scratched a courier's number.`;
    else text = `${civ === 1 ? 'One bystander' : civ + ' bystanders'} died in the crossfire of your war. Nobody put up a chalk mark. Down here that is worse.`;
    if ((f.wanted_peak || 0) >= 4) text += ' The Ward kept your face on the drone screens long after the sirens stopped.';
    const at = Math.max(1, r.slides.length - 1);
    r.slides.splice(at, 0, { head: butcher ? 'THE ROT' : 'THE DEAD', text, col: butcher ? 0xff4040 : 0xc0c0c0 });
    // the clinic and the courier remember a butcher
    if (butcher) {
      const ok = r.slides.find(x => x.head === 'OKORO\'S CLINIC');
      if (ok) ok.text += ' Her door has a new bolt on it. It is for you.';
      const last = r.slides[r.slides.length - 1];
      if (last && k !== 'sell') last.text = 'The rain comes down on you like it does on everyone. It doesn\'t wash anything off.' + (f.shard6_seen ? ' You never betrayed anybody. You only killed them.' : '');
    }
    if (named.includes('noodle')) { const ok = r.slides.find(x => x.head === 'OKORO\'S CLINIC'); if (ok) ok.text = ok.text.replace('Sun\'s stand', 'Sun\'s boarded-up stand'); }
    if (named.includes('noodle')) { const st = r.slides.find(x => x.head === 'THE STREET'); if (st) st.text = st.text.replace(/Sun keeps a stool[^.]*\.[^.]*\./, 'Sun\'s stand is boarded up. Somebody leaves a bowl on the counter every night.'); }
    r.lines = r.slides.map(x => x.text);
    return r;
  };
}

// ---------------- bystanders who know what you did ----------------
{
  const SCARED = ['Please. I didn\'t see anything. I swear I didn\'t see anything.', 'Stay back! Somebody call the Ward!', 'You\'re the one from the screens. Don\'t hurt me. Please.', '(They won\'t look at you. Their hands are shaking.)'];
  for (const k of ['walker', 'citizenA', 'citizenB', 'resident1', 'resident2', 'resident3', 'gardener', 'drunk']) {
    const base = DIALOGS[k]; if (!base) continue;
    DIALOGS[k] = function () {
      const t = base.apply(this, arguments), f = Game.flags;
      if (!(Wanted.level > 0 || (f.civ_kills || 0) >= 8)) return t;
      t.nodes = Object.assign({}, t.nodes, { scared: { text: () => pick(SCARED), emo: 'wary', opts: [D.bye('...')] } });
      t.start = 'scared';
      return t;
    };
    if (base.key) DIALOGS[k].key = base.key;
  }
}
