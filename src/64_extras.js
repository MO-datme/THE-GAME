// ===================================================================
// Extras (w1): Hush as a Drain companion, The Burning (Ward Hunted),
// background payoffs in the lobby, Bip in the Fenn chase.
// ===================================================================

// ---------------- Hush, companion through the Drain ----------------
{
  const base = DIALOGS.hush2;
  DIALOGS.hush2 = () => {
    const t = base();
    const walk = { t: 'Walk with me to the Mother. Keep the loud ones off me.', show: () => !!Game.flags.hush_saved && !Game.flags.hush_companion && !Game.flags.mother_done, go: 'walk', act: () => Story.hushJoin() };
    for (const k of ['a', 'after']) if (t.nodes[k]) t.nodes[k].opts = [walk].concat(t.nodes[k].opts);
    t.nodes.walk = { text: 'Hhhh. Yes. The lost ones still remember a little. I will hum to them, and they will remember somewhere else to be. Stay close, soft one.', opts: [D.bye('Lead on.')] };
    return t;
  };
}
Object.assign(Story, {
  hushJoin() {
    const f = Game.flags; if (f.hush_companion) return;
    f.hush_companion = true; this.rep('bloom', 5);
    const n = npcById('hush2'); if (n) { n.walk = false; n.follow = true; }
    this.objective('Hush walks with you. Shamblers near her lose interest.');
  },
  hushTick(dt) {
    const f = Game.flags; if (!f.hush_companion || f.mother_done) return;
    const n = npcById('hush2'), p = Game.player; if (!n || !p) return;
    // trail the player's own path, so she never walks through walls
    const tr = this._trail || (this._trail = []);
    const last = tr[tr.length - 1];
    if (!last || dist2(last.x, last.y, p.x, p.y) > 0.09) { tr.push({ x: p.x, y: p.y }); if (tr.length > 14) tr.shift(); }
    if (dist2(n.x, n.y, p.x, p.y) > 196) { n.x = p.x; n.y = p.y; tr.length = 0; }
    const tgt = tr.length > 5 ? tr[tr.length - 6] : null;
    if (tgt) { const k = Math.min(1, dt * 3); n.x += (tgt.x - n.x) * k; n.y += (tgt.y - n.y) * k; n.home.x = n.x; n.home.y = n.y; }
    // herd shamblers away from her (and you)
    this._hushT = (this._hushT || 0) - dt; if (this._hushT > 0) return; this._hushT = 0.5;
    for (const e of Game.enemies) {
      if (e.dead || e.boss || e.ally || (e.type !== 'shambler' && e.type !== 'skitter')) continue;
      if (dist2(e.x, e.y, n.x, n.y) < 16) { e.state = 'flee'; e.timer = 3; if (!f.hush_hum) { f.hush_hum = true; Game.msg('HUSH (humming): "Hush now, the rain is only rain..." The shambler turns away.', 0xc0ff60); } }
    }
  },
  // ---------------- The Burning: the Ward torches the Drain ----------------
  burning() {
    const f = Game.flags; if (f.drain_burned || Game.level.def.id !== 'drain') return;
    f.drain_burned = 'yes';
    SX.sting('danger'); SX.title('THE BURNING', 'The Ward has come back with fire');
    FX.flash = 0.6; FX.flashCol = [1, 0.5, 0.1]; FX.vignette = Math.max(FX.vignette || 0, 0.7);
    Game.msg('WARD RADIO: "Section 9. Torch on sight. Do not engage in conversation."', 0xffd040);
    this.later(() => Game.msg('Far below, the Mother dreams in fire. Every pipe in the Undercroft starts to scream.', 0xff8040), 2);
    const p = Game.player;
    if (typeof Fx !== 'undefined' && Fx.burst) for (let i = 0; i < 6; i++) try { Fx.burst(p.x + rand(-5, 5), p.y + rand(-5, 5), 0.3, 'embers', {}); } catch (e) { }
    if (typeof Game.ambush === 'function') { try { Game.ambush(5, ['shambler', 'skitter', 'shambler'], { msg: false }); } catch (e) { console.error(e); } }
    else for (let i = 0; i < 3; i++) { const e = Game.spawnEnemy('shambler', 23.5 + i, 28.5); e.alert(); }
    for (let i = 0; i < 2; i++) { const e = Game.spawnEnemy('trooper', 6.5 + i, 4.5, { name: 'Ward Burner' }); e.faction = 'ward'; e.alert(); }
    for (const n of Game.npcs) if (n.npc === 'bloomkin') { n.destroy(); n.remove = true; }
    Game.npcs = Game.npcs.filter(n => !n.remove);
    this.objective('The camp is burning. Get to the Mother before the fire does.');
  },
  extrasTick(dt) {
    const f = Game.flags, id = Game.level && Game.level.def.id;
    if (id === 'drain') {
      this.hushTick(dt);
      if (f.burn_armed && !f.drain_burned && Game.state === 'play') { f.burn_armed -= dt; if (f.burn_armed <= 0) this.burning(); }
    }
  }
});
{
  const baseTick = Story.tick;
  Story.tick = function (dt) { baseTick.call(this, dt); this.extrasTick(dt); };
  const baseEnter = Story.onEnterExtra;
  Story.onEnterExtra = function (id) {
    if (baseEnter) baseEnter.call(this, id);
    const f = Game.flags;
    this._trail = null;
    if (id === 'drain' && repTier('ward') === 'hunted' && !f.drain_burned && !f.mother_done && !f.burn_armed) f.burn_armed = 35;
    if (id === 'drain' && f.hush_companion && !f.mother_done) {
      const n = npcById('hush2'), p = Game.player; if (n && p) { n.x = n.home.x = p.x; n.y = n.home.y = p.y + 0.8; n.walk = false; }
    }
    if (id === 'tower' && f.lobby_stand && !f.lobby_bg_done) {
      f.lobby_bg_done = true;
      this.later(() => Story.lobbyBackground(), 3.5);
    }
  };
}
Object.assign(Story, {
  // background payoffs at the Lobby Stand
  lobbyBackground() {
    const f = Game.flags, p = Game.player;
    if (this.bg('fighter') && (p.stats && p.stats.STR >= 6)) {
      let n = 0;
      for (const e of Game.enemies) if (!e.dead && e.name === 'Helix Security' && n < 3) { n++; e.destroy(); e.dead = true; e.remove = true; }
      Game.enemies = Game.enemies.filter(e => !e.remove);
      if (n) { f.lobby_fans = n; Game.msg(`HELIX GUARD: "...Is that the Glasswater champ?" ${n} of Kade's guards lower their rifles and ask for an autograph instead.`, 0xff4fb0); }
    }
    if (this.bg('cop') && !f.vance_dead && f.stand_squads && f.stand_squads.includes('ward')) {
      f.vance_arrested = true;
      Game.msg('You cuff Vance to the lobby rail. "Badge 4471 says you watched me get shot." He doesn\'t argue. He holds the rail with his free hand and fights from there.', 0xffd040);
    }
  }
});

// ---------------- Bip gives you away in the Fenn chase ----------------
{
  const base = Story.fennChase;
  Story.fennChase = function (early) {
    const had = Game.flags.fenn_rust_done;
    base.call(this, early);
    if (!had && Game.flags.fenn_rust_done && Game.hasItem('bip')) this.later(() => Game.msg('Bip\'s little yellow light blinks in your pocket. Fenn\'s team turns toward it like moths.', 0xffd040), 0.5);
  };
}

// ---------------- epilogue: The Burning costs the camp ----------------
{
  const base = Story.epilogue;
  Story.epilogue = function () {
    const r = base.call(this), f = Game.flags;
    if (f.drain_burned) {
      const s = r.slides.find(x => x.head === 'HUSH');
      const add = ' The Burning took a third of the camp. The Bloomborn are fewer, and they remember who sent the fire.';
      if (s) s.text += add; else r.slides.splice(3, 0, { head: 'THE CAMP', text: add.trim(), col: 0xc0ff60 });
    }
    if (f.vance_arrested) { const s = r.slides.find(x => x.head === 'SGT. VANCE'); if (s && !f.vance_dead) s.text += ' He did his time for the bridge first. Six months. He says it was the best sleep he ever had.'; }
    r.lines = r.slides.map(s => s.text);
    return r;
  };
}
