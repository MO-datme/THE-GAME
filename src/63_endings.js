// ===================================================================
// Endings (w1): the Core console (five endings) and the epilogue.
// Story.epilogue() -> { title, kind, slides:[{head,text,col}], lines:[...] }
// ===================================================================
Object.assign(Story, {
  cureOk() { const f = Game.flags; return Game.hasItem('sample') && (!f.marrow_dead || (this.bg('medic') && f.meds_okoro)); }
});
DIALOGS.core = () => ({ name: 'HELIX CORE // BROADCAST ENGINE', voice: 'terminal', start: () => Game.flags.kade_dead ? 'a' : 'locked', nodes: {
  locked: { text: 'CORE LOCKED. DIRECTOR AUTHORIZATION REQUIRED.', opts: [D.bye('Log off.')] },
  a: { text: () => `OVERRIDE SPIKE DETECTED. CORE READY. BROADCAST WINDOW: 03:14.\nPAYLOADS AVAILABLE: ${['PURGE', Story.cureOk() ? 'CURE' : null, (Game.flags.mutated || Game.flags.mother_calm) ? 'SONG' : null].filter(Boolean).join(' / ')}\nThis choice will reach every living cell in Kessler Sprawl.`, opts: [
    { t: 'Broadcast the Cure. Halt the Bloom, spare the minds.', show: () => Story.cureOk(), go: null, act: () => Story.ending('cure') },
    { t: 'Broadcast the Cure.', show: () => Game.hasItem('sample') && !Story.cureOk(), go: 'notune' },
    { t: 'Broadcast the Purge. Kill every Bloom cell in the city.', go: 'confirm' },
    { t: 'Open the channel to the Mother. Let the Bloom sing.', show: () => !!(Game.flags.mutated || Game.flags.mother_calm), go: null, act: () => Story.ending('bloom') },
    { t: 'Pull the Data Spike. Crush the override. Nobody decides.', go: 'nosig' },
    D.bye('Not yet.')] },
  notune: { text: 'CURE PAYLOAD: UNTUNED. SAMPLE GRAMMAR REQUIRES MANUAL CALIBRATION BY A QUALIFIED OPERATOR.\n(Marrow could have tuned it. Nobody here can.)', opts: [{ t: 'Back.', go: 'a' }] },
  confirm: { text: 'PROJECTED CASUALTIES (REGISTERED): 41,882.\nUNREGISTERED: NOT COUNTED.\nCONFIRM?', opts: [
    { t: 'Read the subpage.', check: ['TEC', 6], go: 'sub' },
    { t: 'Confirm.', go: null, act: () => Story.ending('purge') }, { t: 'Cancel.', go: 'a' }] },
  sub: { enter: () => Story.flag('evergreen_known'), text: 'SUBPAGE 2: WATERMARKED TISSUE (EVERGREEN) EXEMPT.\nTERRACE IMPACT: NONE.\nPOST-BROADCAST MARKET SHARE (BLOOM-DERIVED THERAPEUTICS): 100%.', opts: [{ t: 'Confirm.', go: null, act: () => Story.ending('purge') }, { t: 'Cancel.', go: 'a' }] },
  nosig: { text: 'WARNING: REMOVING THE OVERRIDE WILL DESTROY THE KEY.\nESTIMATED REBUILD: 18 MONTHS.\nNO PAYLOAD WILL BE SENT.', opts: [{ t: 'Pull it. Crush it.', go: null, act: () => Story.ending('nosignal') }, { t: 'Cancel.', go: 'a' }] }
} });

Object.assign(Story, {
  epilogue() {
    const f = Game.flags, k = Game.endingKind || f.ending, p = Game.player || { name: 'courier', mutated: false };
    const titles = { cure: 'THE LONG DAWN', purge: 'CLEAN STREETS', bloom: 'THE CITY SINGS', sell: 'COMPANY MAN', nosignal: 'NO SIGNAL' };
    const rookAlive = f.rook_state !== 'killed', marrowAlive = !f.marrow_dead, sung = !!f.mother_calm, killedM = !!f.mother_killed;
    const gift = !!(p.mutated || f.mutated);
    const S = [];
    const add = (head, text, col) => { if (text) S.push({ head, text, col }); };
    // 0. the final scene
    add(titles[k] || 'THE END', ({
      cure: `03:14. ${marrowAlive ? 'Marrow talks you through the tuning, steady for once, her hand flat on the console beside yours.' : 'Okoro talks you through the tuning over Wen\'s radio, the way she once talked you through your first stitch.'} The Ward's own broadcast towers carry it into every lung in the Sprawl. On the confirm screen, 41,882 counts down to zero, relabelled AFFECTED. Mutation stops. The Bloomborn keep their minds. Helix stock collapses by noon. The greens don't die: they just start getting older, like everyone else.`,
      purge: `The kill signal goes out at 03:14. Every Bloom cell below the Wall stops at once. Shamblers fall in the streets. So do the Bloomborn, mid-sentence.${f.hush_saved ? ' Hush was halfway through a word.' : ''} Above the Wall, nothing happens at all. The watermark holds. Then the rain stops, for the first time in thirty-one years, because Helix no longer needs to rinse the city.`,
      bloom: `You open the Core and let the Mother's song through. The Bloom does not stop. It listens. Across the city every Bloom cell turns toward the Tower like flowers to a window. ${f.communion === 'helped' ? 'Lumen\'s Communion is already in the Terrace\'s medicine cabinets. The Lid starts humming by breakfast, and the Wall stops mattering.' : f.communion === 'stopped' ? 'The Terrace seals itself behind the Wall, and the chorus sings outside it, patiently, every night.' : 'Above the Wall, they turn up the string music. It doesn\'t help.'} Not everyone wanted this. A dock worker named Tomas stood in the canal for a whole day trying to drown the song out. It sang him back.`,
      sell: `You hand Kade the override and take the elevator up instead of down. The Purge goes out a week later on your signature. Kade hands you an Evergreen subscription and a corner office. ${f.ledger_use === 'aubade' ? 'Within the year, Councillor Aubade promotes you over him. You get his chair. ' : ''}Your new apartment has real windows. You keep the blinds shut.`,
      nosignal: `You pull the Data Spike and crush the override under your heel. Your chip goes dark, and somewhere ninety floors up, Kade's voice stops mid-word. Nobody gets to decide. Helix needs eighteen months to rebuild the key. ${rookAlive ? (f.rook_state === 'rejected' ? 'Rook holds the lift and walks out a few steps behind you, saying nothing.' : 'You walk out with Rook through the service lift, into the rain.') : 'There is no lift. You climb down the Wall alone.'}`
    })[k], 0xffd040);
    // 1. Okoro's clinic
    let ok;
    if (f.okoro_met_juno && k === 'bloom') ok = 'Okoro stays below with Juno. The whole city hums her lullaby now. "Hush now, the rain is only rain."';
    else if (f.okoro_met_juno && (k === 'purge' || k === 'sell')) ok = 'Okoro sits alone in the silent chamber below, humming to no one. She does not come back up.';
    else if (f.meds_vance) ok = 'Without her Stillwater, Okoro\'s clinic closes that winter. The street remembers who sold it out.';
    else if (k === 'cure') ok = 'Okoro\'s clinic hands out the cure from a folding table. The queue of "children" runs past Sun\'s stand and round the corner.' + (f.lem_held === 'stayed' ? ' Lem works the door. He glows a little. He still owes Sun eleven creds.' : '');
    else if (k === 'sell') ok = 'The Ward paints over Okoro\'s clinic first. Somebody chalks a lantern on the grey by morning.';
    else if (k === 'purge') ok = 'Okoro\'s clinic stays open, and very quiet. Half the beds were Bloomborn.' + (f.lem_held === 'stayed' ? ' Lem\'s was one of them.' : '');
    else if (k === 'nosignal') ok = f.okoro_met_juno ? 'Okoro keeps the clinic open on stolen Stillwater and stubbornness. Some nights she takes a lantern down to the Drain and sings.' : 'Okoro keeps the clinic open on stolen Stillwater and stubbornness, and sits with whoever is turning.';
    else ok = 'Okoro\'s clinic stays open, stocked from your crate. Nobody turns alone on her street.';
    add('OKORO\'S CLINIC', ok, 0x40ff9a);
    // 2. Pixel and Bip
    let px;
    if (k === 'purge' || k === 'sell') px = f.bip_returned ? 'Bip circles an empty workbench in the rain, beeping a name.' : 'A little yellow drone sits on a windowsill in the rain. Nobody comes to fix it.';
    else if (k === 'bloom') px = 'When Pixel turns, someone holds him. He wakes Bloomborn, and Bip learns to sing back.';
    else if (k === 'cure') px = (f.bip_returned ? 'Pixel rebuilds Bip with a lantern for a head. ' : '') + 'Pixel grows up.' + (f.pixel_infected_found ? ' The cough stops in a week. He tells everyone it was rain dust.' : '');
    else px = (f.bip_returned ? 'Pixel rebuilds Bip with a lantern for a head. It follows him everywhere, beeping your name. ' : '') + (f.pixel_infected_found ? 'Okoro keeps a bed ready. She never makes the face.' : 'He still coughs. He still says it\'s rain dust.');
    add('PIXEL AND BIP', px, 0xffd040);
    // 3. Hush
    let hu;
    if (!f.hush_saved) hu = k === 'purge' || k === 'sell' ? 'Nobody knows what happened to the Bloomborn in the alley. After the signal, nobody asks.' : 'Nobody knows what happened to the Bloomborn in the alley. The Rotters\' drums sound different that winter.';
    else if (k === 'cure') hu = 'Hush leads the Bloomborn up out of the Drain and into the light. She takes off her mask. Nobody screams.';
    else if (k === 'bloom') hu = 'Hush becomes the voice the soft ones can understand. She still speaks slowly. Now everyone listens.';
    else if (k === 'nosignal') hu = 'Hush keeps visiting the clinic in a hood. Okoro keeps pretending not to know her. Some things don\'t need a signal.';
    else hu = 'Hush was singing when the signal hit.';
    add('HUSH', hu, 0xc0ff60);
    // 4. Vance
    let va;
    if (f.vance_dead) va = 'Sgt. Vance was buried with his badge. No one from the Ward came.';
    else if (k === 'cure') va = 'Vance resigns the week after the cure and runs a canal ferry. He logs every passenger, and every one of them is a person.';
    else if (k === 'sell') va = 'Vance becomes your bodyguard. He never meets your eye.';
    else if (k === 'purge') va = 'Vance gets his transfer above the Wall' + (f.meds_vance ? ' for recovering Helix property' : '') + '. His knees still hurt. He drinks alone at Wen\'s when he visits.';
    else if (k === 'bloom') va = 'Vance takes the Gift on the second day, because his knees stop hurting. He tells nobody he likes the singing.';
    else va = 'Vance stays on the bridge post. These days he logs everything.';
    add('SGT. VANCE', va, 0xffd040);
    // 5. Saint Rot
    let sr;
    if (f.saint_dead) sr = 'With Saint Rot gone, the Rotter crowns split into a dozen warring crews.';
    else if (f.ledger_use === 'broadcast') sr = 'The Ledger broke him. Half his crowns walked when they learned who paid them. He preaches to an empty pit now, and he\'s better at it.';
    else if (f.saint_rot_state === 'rematch') sr = 'Saint Rot keeps the Market and a framed photo of the rematch. He\'s on the floor in it, laughing.';
    else sr = 'Saint Rot still rules the Market back alleys, and tells everyone you two go way back.' + (f.ledger_use === 'blackmail' ? ' After the lobby, it\'s almost true.' : '');
    add('SAINT ROT', sr, 0xff4fb0);
    // 6. The Mother
    let mo;
    if (killedM) mo = 'The Mother\'s chamber becomes a vigil site. The Bloomborn light candles there every year.' + (k === 'cure' ? ' The cure was built on a grave, and they never trust soft ones again. Elder Sough\'s slide is a funeral.' : ' Elder Sough died beside her, mid-sentence.');
    else if (k === 'bloom') mo = 'The Mother wakes. Juno Okoro, alone at last in her own head, says your name.';
    else if (k === 'purge' || k === 'sell') mo = 'Deep below, the Mother stops. Elder Sough dies mid-sentence beside her, in the past tense he always used.';
    else if (k === 'cure') mo = sung ? 'Juno sleeps, properly, for the first time in thirty-one years. Elder Sough sleeps beside her. Her chamber stays a quiet place.' : 'Deep below, the Mother sleeps, dreaming a slower dream.';
    else mo = 'The Mother sleeps on. Elder Sough goes on waiting.';
    add('THE MOTHER', mo, 0xc090ff);
    // 7. Rook
    let ro;
    if (!rookAlive) ro = 'Rook\'s lantern goes dark. The Lantern chalks his name on the bridge he would never stand on.';
    else if (k === 'cure') ro = 'Rook runs the cure towers' + (marrowAlive ? ', with Marrow beside him.' : ', alone, all night, every night.') + (f.rook_tender === 'close' ? ' He keeps a second cup of coffee warm for you.' : '');
    else if (k === 'purge') ro = 'Rook walks into the Drain the next morning and does not come back up.';
    else if (k === 'bloom') ro = 'Rook refuses the Gift. He keeps a lantern lit at the hatch for you.';
    else if (k === 'sell') ro = 'Rook is the first name on your security briefing. The screen fades on his file.';
    else ro = f.rook_state === 'forgiven' ? 'Rook doesn\'t stand between you and the door any more. He stands beside you.' + (f.rook_tender === 'close' ? ' Closer than that, some nights.' : '') : 'Rook keeps a lantern lit. He doesn\'t ask you to come by. You do, sometimes.';
    add('ROOK', ro, 0xffb040);
    // 8. Marrow
    let ma;
    if (!marrowAlive) ma = 'Marrow died in her safe room, apologising. Her mug is still on her desk in the Tower. Nobody wants to move it.';
    else if (k === 'cure') ma = 'Marrow tunes the cure at the Core, then works nights at Okoro\'s clinic. She apologises in data, and then, slowly, in person.';
    else if (k === 'purge') ma = 'Marrow is Kade\'s prisoner. They make her watch the count reach 41,882.';
    else if (k === 'bloom') ma = 'Marrow takes the Gift. Her first words afterwards: "Oh. Oh, it really is a language."';
    else if (k === 'sell') ma = 'Marrow ends up in the canal, a cruel echo of where you started.';
    else ma = 'Marrow goes back underground and starts work on a cure that needs nobody\'s permission.';
    add('DR. ILSE MARROW', ma, 0x80e0ff);
    // 9. Kade
    let ka;
    if (k === 'cure') ka = 'Evergreen stops working along with the rest of the Bloom. Kade ages a decade in a month, and the Terrace learns what a funeral costs.' + (f.ledger_use === 'aubade' ? ' Aubade takes his chair and finds it uncomfortable.' : '');
    else if (k === 'purge') ka = 'Helix stock rises eleven points. Kade renews his subscription.';
    else if (k === 'bloom') ka = 'The Terrace hears the song for the first time, Kade included. He stands at his window and, for once, opens the blinds.';
    else if (k === 'sell') ka = f.ledger_use === 'aubade' ? 'Kade shakes your hand. Six months later, Aubade gives you his chair and his blinds.' : 'Kade shakes your hand. His grip is very young.';
    else ka = 'Kade spends eighteen months in board meetings explaining the word "crushed". Aubade circles.';
    if (f.fenn_state === 'spared') ka += ' At the Core, Kade flipped one last switch: Calloway Fenn, Courier 009, died on a service lift, halfway to somewhere dry.';
    add('DIRECTOR KADE', ka, 0x30e8ff);
    // 10. The Ward
    let wa = ({ cure: 'The Ward splits. Half its officers hand in their flamers and join the Lantern.', purge: 'The Ward repaints the Wall and is told it was right.', bloom: 'The Ward is disbanded. Nobody can arrest a chorus.', sell: 'The Ward pulls down Wen\'s radio mast and is told it was right.', nosignal: 'The Ward keeps the checkpoints. Nobody tells it anything any more.' })[k] || '';
    if (repTier('ward') === 'hunted') wa += ' Your face stays on their drone screens for a year.';
    else if (repTier('ward') === 'sworn' && k !== 'bloom') wa += ' Some of them salute you in the street. You never get used to it.';
    add('THE WARD', wa, 0xffd040);
    // 11. The courier
    let co;
    if (k === 'sell') co = 'You keep the blinds shut.';
    else if (gift) co = 'The Bloom in your veins never stops humming. Some nights you can hear the whole city breathing.';
    else if (k === 'nosignal') co = 'The chip is dark. You are just a person in the rain.';
    else if (k === 'purge') co = 'The rain has stopped. You stand outside anyway, waiting for it to start.';
    else co = `Your chip's light goes out on its own a week later. Okoro asks your name again, just to hear you say it. "${p.name}."`;
    if (f.shard6_seen) co += ' You never betrayed anybody. You know that now.';
    add(p.name ? String(p.name).toUpperCase() : 'THE COURIER', co, 0xffffff);
    return { title: titles[k] || 'THE END', kind: k, slides: S, lines: S.map(s => s.text) };
  }
});
