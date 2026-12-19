# NEON ROT soundtrack: style notes (M.O.O.N.-style darksynth remake)

The four reference tracks were used only for analysis. They are not shipped, sampled, embedded or decoded by the
game, and no melody or chord sequence was transcribed. Everything below comes from measurement (ffmpeg spectrograms,
python/numpy onset autocorrelation, band-energy folding, chroma), plus general knowledge of the genre.
Key estimates are rough: these mixes are heavily saturated, so pitch-class profiles come out flat and noisy.

## Per-track analysis

| | Paris | Crystals | Hydrogen | Release |
|---|---|---|---|---|
| Length | 4:18 | 4:50 | 4:50 | 6:02 |
| Tempo (onset ACF) | ~100 BPM | ~105 BPM | ~126 BPM (strong 84 BPM / 2:3 sub-peak, so it feels half-time in places) | ~108 BPM (72 sub-peak) |
| Key estimate (weak) | G minor-ish; bass sits on D/F#/G | E minor-ish; bass loops E-F-A (half-step phrygian rub) | C minor/major ambiguous; bass F#-G-A-C | C/G modal; bass D-C-A |
| Loudness | crest 15 dB, constant wall, hard-clipped peaks | crest 12 dB, darkest (spectral centroid ~660 Hz) | crest 11 dB, loudest/densest | crest 17 dB, most dynamic |
| Drums | dense 8th/16th low-end hits (kick plus bass on the grid), snares on 2 and 4 with flams, hat 16ths | steady four-on-the-floor once it drops (~64 s), hats on the 2 and 4 offbeats, sparse top | kick on the beats with a syncopated "and-of-4" push, busy 16th hats, offbeat snares | four-on-the-floor, hats layered in gradually over the first 2.5 min |
| Bass | gritty 16th pulse locked to the kick | warm low loop, slow notes, lots of sub | big detuned bass with deep pumping | rolling 8ths, sub-heavy intro before the kick enters |
| Pumping (mid-band dip per beat) | ~7 dB | ~4 dB (subtle) | ~19 dB (huge sidechain duck, the signature) | ~10 dB |
| Filter movement | broadband from 0:17; breakdown at ~1:40 is lowpassed/gated, then the full mix slams back | long dark intro, top end opens and closes in 8-bar blocks | 45 s lowpass-opening intro; a V-shaped filter sweep down/up at ~3:05 into the last drop | slow 30 s intro, then layers added; breakdown ~3:00-3:30, then a re-drop |
| Structure | intro / groove / breakdown / big drop / outro | long build / groove / mid-section dropouts / outro | filtered intro / drop / verse / sweep breakdown / drop / outro | ambient intro / build by layering / breakdown / long final groove |

## Shared traits to emulate
- Tempos of 100-126 BPM, driving four-on-the-floor or half-time grooves; aggressive boss tracks push to 150.
- Heavy sidechain-style pumping on pads, bass and arps (a gain dip on every kick, deepest in the "Hydrogen"-style tracks).
- Saturated, crushed drums and tape-like warmth: everything sits in a dense, slightly clipped wall (waveshaper on the music bus).
- Gated-reverb 80s snares, clap layers, open hats on the offbeats.
- Detuned saw/square leads with portamento and vibrato, brassy saw stabs, square arps with tempo-synced delay.
- Long lowpass filter builds: filtered intros, 8/16-bar sections that open up, breakdowns that drop the kick, then risers into a re-drop.
- Minor, phrygian and harmonic-minor moods with a half-step "horror" rub (b2) in the bass.
- Related styles drawn on: darksynth (Perturbator / Carpenter Brut-style brass stabs and overdriven kicks), outrun
  (gated snares, octave pulse bass), French electro/house (pumping filter-house grooves, hypnotic arps), 80s horror
  synth (Carpenter-style ostinatos, choir pads, sub drones).

## Which game song gets which treatment
| id | Treatment |
|---|---|
| `title` | ~100 BPM (Paris-style): iconic portamento hook in F minor, 16th pulse bass, gated snare, deep pump, filtered intro into the full groove |
| `rustline` | 96 BPM half-time noir: D minor, rain-soaked pumping pads, slow reese bass; combat flips the kick to four-on-the-floor and adds the 8th bass and the lead |
| `market` | 108 BPM (Release-style) French-electro groove: hypnotic 16th square arp plus glassy "crystal" bells, syncopated bass, claps, open hats |
| `drain` | 84 BPM (Hydrogen's half-time feel): C# phrygian sub pulses, choir pad, metal clanks, slow breathing filter, b2 bass rub |
| `tower` | 126 BPM (Hydrogen-style drive): F harmonic minor, cold 16th octave bass, huge pump, brass stabs, screaming saw lead |
| `combat` | "Rotblade Run": the Rotblade arrangement at 215 BPM, constant drive over a 96-bar (~1:47) loop: drop (F), final-drop groove (H) and a sweep section (G: Em - Fm - Dm - Bm, galloping riff, shred arpeggio sweeps). A second, punchy picked bass (`Music.punchBass`) runs 16ths doubling the lead line (folded into C2-B2); the rhythm guitar chugs unbroken 16ths in every section. Each lead line has a second version (`shredF2`/`H2`/`G2`) on alternate 4-bar phrases. The shred tone is rounded off (3.4 kHz low-pass, gentler fuzz) so the high notes are not harsh. A distorted shredding lead guitar (`Music.shred`, lines `shredF`/`shredH`) plays 16ths through the whole loop with the crystal hook tucked under it; extra drums: ghost snares, claps on the backbeat, 16th hats under the ride, china on the off-beats, tom pickups every other bar. One-bar lead-in (`I`: rising shred run, tom and snare build, riser) when a fight starts and one-bar lead-out (`O`: final hit, falling run, ringing chord) when it ends, after which the area music returns (`leadIn`/`leadOut`, `Music.outReq`) |
| `rotblade` | Boss-fight music (was the combat track). "Rotblade": 200 BPM cyber-metal / industrial hybrid in E minor (Em / Em / Cm / Bm pad, phrygian F in the stabs, no major chords). Relentless 16th double kick in the drops, snare on 2 and 4 nearly everywhere, a double-tracked palm-muted synth guitar chugging 16ths with open power-chord stabs, a bass that follows every chug in the drops with a short punchy sub octave under it, a low dark pad and a fast high crystal pluck hook (E5-B6). 48-bar (57.6 s) arc (`fightMetal` field, `Music.schedFight`): intro / swell / drop / dip / drum breakdown / bigger build / 16-bar final drop / settle |
| `dnb` | Pirate-radio station (former combat draft). "Fight": 174 BPM dark drum & bass / neurofunk in E minor (Em / Em / Am / Bm, a flat-second C over Bm, no major chords). Fast two-step break with the snare on 2 and 4 throughout, ghost snares, rolling 16th hats and shakers, chopped fills; a growling neuro mid-bass high-passed at 110 Hz over a short separate sine sub; a high fast crystal pluck hook in a 3-3-3-3-2-2 rhythm; low dark pad and choir. 44-bar (~61 s) arc (`fightDnb` field, `Music.schedDnb`): groove / swell / drop / dip / drum breakdown / bigger build / final drop / settle |
| `rave` | Pirate-radio station (former combat draft): "Rave", 168 BPM hard dark rave in E minor, kick on every beat, clap backbeat, galloping off-beat bass, fast crystal hook, 42-bar arc (`fightRave` field, `Music.schedRave`) |
| `grind` | Area music for the Neon Market (former combat draft). "Grind": 192 BPM grim industrial techno (tempo set by the user), C phrygian with a flat fifth (C Db Eb F Gb G Ab Bb: no major third, no bright major chords). Techno kick on every beat with a short tail, a distorted 16th rolling reese grinding in the low mids between the kicks (high-passed, only a faint unison sine, so it is gritty rather than boomy), a heavy snare + clap in its own big dark room (half-time on beat 3, on 2 and 4 in the first drop), industrial metal clangs, a low dark pad cycling Cm / Cm / Db / Cdim, a syncopated low riff on C - Db - G - Gb with the bass walking C - Db - G - Gb in the drops, and a fast cold detuned-square top line (G4-C6) built from minor-second trills and tritone leaps, legato. One 60 s (48-bar) arc (`arc` field, `Music.schedArc`): 8-bar groove / 4-bar swell (filter opens, riff fades in, snare roll + riser, half-bar gap) / 8-bar drop / 4-bar dip (filters close, riff out) / 4-bar drum breakdown (broken beat, clangs, big room) / 4-bar big swell (longer roll with toms) / 12-bar final drop (half-time snare + clap, open hats, line doubled an octave down) / 4-bar settle back into the groove |
| `industrial` | Area music for Helix Tower (former combat draft): 160 BPM dark industrial techno in C phrygian with a tritone; distorted four-on-the-floor kick, rolling off-beat rumble bass, metallic FM clanks, low dark pad, 40-bar arc (`ind` field, `Music.schedInd`) |
| `void` | Area music for The Drain (former combat draft): 160 BPM dark peak-time rave techno pedalling on F (phrygian/locrian colour), tuned kick, sub drone, cold bells and risers, 40-bar arc (`voidArc` field, `Music.schedVoid`) |
| (old) `market`, `drain`, `tower` | Kept in SONGS but no longer assigned to a level |
| `boss` | 150 BPM frantic: D phrygian/harmonic, double kicks, acid bass, gated snare rolls, stabs on every bar |
| `terrace` | still a 3/4 waltz (84 BPM), darker: harpsichord and strings over a pumping sub drone, a detuned music box, a tritone undertow |
| `ending` | 78 BPM bittersweet: vi-IV-I-V in Eb, wide pads, half-time gated snare, slow glide lead |

Pirate radios (terminal props with id `radio`, in Rustline by the noodle stall and in the Last Lantern bar in the Market) retune the area music to grind / industrial / void / dnb / rave; combat cuts in and then returns to the station.

Mix note: Music.sat (tanh tape saturation) is fed through a 0.5 pre-gain and its curve spans -2..2, so peaks above 1 saturate softly instead of hard-clipping at the WaveShaper edge. Keep song `vol` so the level into it stays under about 1.

## Audio-thread rules (dropout fix)

- Chrome never treats a node with two or more inputs, or a WaveShaper whose curve maps 0 to non-zero, as silent: it
  keeps rendering it (and everything after it) until GC. Unchecked, dead per-note chains piled up in fights until the
  audio thread overran and the whole mix cut out.
- Every one-shot runs inside `Audio2.group()` (Music steps from `Music.tick`, `Audio2.play/ui/sting/speak/grunt/...`,
  Ambience timers): its nodes are disconnected once all its sources have ended. Create persistent shared nodes lazily
  only inside `Audio2.outside()` (see `Music.room()`).
- Build WaveShaper curves with `Audio2.shapeCurve(n, f)` (n + 1 points, exact 0 in the middle).
- `Music.tick` keeps ~1.5x the worst recent main-thread stall queued (0.15-0.8 s), so slow frames don't starve it.
