# NPC voices (mumble-speak)

NPCs talk in procedural gibberish, Animal Crossing / Banjo-Kazooie style, built on the formant voice engine in `src/20_audio.js`. Nothing is recorded: every syllable is synthesised.

## Files

- `src/31_voices.js` holds the voice profiles (`VOICE_PROFILES`), the emotion table (`VOICE_EMOTIONS`), the habits (`VOICE_HABITS`) and the planner (`Voice.plan`).
- `src/65_voice_lines.js` holds the emotion tag for every dialogue and terminal line (`LINE_EMOTIONS`).
- `tools/test_voice.js` checks the tags, profiles and planner rules, then renders sample lines to WAV.

## Profiles

One per speaker, in the brief's schema: `style` (`animalese` or `banjo`), `base_pitch` (semitones from 150 Hz), `wobble`, `speed`, `syllable_length`, `size` (formant shift), `breathiness`, `roughness`, `melody`, `habit`, `emotions` (3 to 5), `signature_sound` and `seed`. `timbre` picks the engine's source model (`robot`, `mutant`, `giant`). Banjo voices also list `sylls`, their signature syllables.

`Voice.compile()` turns each profile into the engine fields on `VOICES[id]`, in place, so enemy types that hold a reference keep working. Other engine extras on `VOICES` (wave, reverb, ring mod, vibrato) are kept.

Styles in use:

- **animalese** (most humans and terminals): each letter becomes a syllable, so names sound the same every time.
- **banjo** (Hush, Grinder, the Mother): a seeded random sequence of the character's own syllables while the text prints, never the same one twice in a row.

## Tagging lines

```js
okoro: { intro: 'warm', haggle: 'amused+sig', photo: 'sad' },
'T.lantern_radio': { b: 'sad@okoro' },
```

- The emotion must be in that speaker's `emotions` list; the test fails otherwise.
- `+sig` plays the character's signature sound before the line.
- `@voice` lets another speaker voice the node.
- A node can carry its own `emo` and `emph: ['Word']`, which win over the table.
- Code that calls `Audio2.speak(text, VOICES.x, pos, 'emotion')` directly passes the emotion as the 4th argument. Comms calls take `emo`.

## What the planner does

- Pitch moves per word, gliding about 0.1 s, never per letter.
- Each sentence has declination (drifts down, resets at the next sentence) and an emotion contour: rise, fall, arch, dip, jumpy or flat.
- Punctuation: `.` falls and pauses, `?` rises on the last word, `!` starts higher and louder, `, ; :` give a short pause and a lift, `...` trails off slower and quieter, `?!` reads as shock.
- A word in ALL CAPS is shouted, unless the whole line is caps (terminals).
- Each sentence ends on a longer ending syllable whose pitch moves with the emotion. That is what makes babble read as a finished thought.
- Habits: `lift_end`, `rise`, `shy`, `fall_last`, `punch`, `flat_q`, `fall`, `sag`.
- Randomness is seeded from NPC id + line text + profile seed, so a line sounds the same on replay but different NPCs don't share patterns.
- Each syllable gets a small formant jitter (a different "take"), and a mouth filter muffles the voice between words.
- Text in `(parentheses)` and `*asterisks*` is narration and isn't voiced.
- After about 220 characters the voice stops at the next sentence end and the rest of the text types silently, so long boxes don't turn into a wall of babble.
- The plan also gives each character a reveal time, and the dialogue box types in step with the voice.

## Adding an NPC

1. Add a profile to `VOICE_PROFILES`. Start from an archetype in the brief and keep it clearly different from anyone it shares a scene with: about 3 semitones, 15% speed, 0.1 size, or a different habit. The test checks every pair.
2. Point the dialogue tree's `voice` at it.
3. Tag every node in `LINE_EMOTIONS`.
4. Run `node tools/build.js && NODE_PATH=$(npm root -g) node tools/test_voice.js` and listen to `/tmp/voice_demo/`.
