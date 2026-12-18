# NEON ROT

An ASCII-rendered retro FPS RPG set in a mutant-infested cyber city. Three.js renders the 3D scene, and a post shader turns it into coloured glyphs. All audio (SFX, voices, music) is procedural.

## Play

Open `dist/index.html` in a modern browser. It is a single self-contained file.

## Build

```
node tools/build.js
```

This concatenates `src/*.js` in filename order with `three.min.js` into `dist/index.html`.

## Controls

WASD to move, mouse to aim, click to fire, R to reload, E to talk or use, and Space to jump. Hold Space while strafing to bunny hop. Shift sprints, double-tap Shift or F dashes, C or Ctrl while running slides. K opens the character sheet, J the journal, M the map.

## Credits

Sound effects: Kenney (kenney.nl), CC0. See `assets/CREDITS.txt`. Music is procedural and original; see `MUSIC_NOTES.md`.

## Layout

- `src/00_core.js` holds core utils and constants
- `src/10_render.js` is the renderer and ASCII post shader
- `src/20_audio.js` contains procedural SFX, music and the formant voice engine
- `src/30_data.js` has the weapons, armor, enemies and items
- `src/31_voices.js` has the NPC voice profiles and the mumble-speak planner; `src/65_voice_lines.js` tags every line with an emotion. See `docs/npc-voices.md`
- `src/34_art.js` loads the Retro Diffusion sprites and headshots from `assets/art/` (embedded at build time) and derives each view's animation frames. Add `?art=0` to the page URL to see the old procedural art
- `src/35_sprites.js` draws the procedural 8-angle sprites, used for anything without generated art (random walkers, props)
- `tools/art_pack.py` turns the raw Retro Diffusion sheets in `assets/art/raw/` into the view strips the build embeds
- `src/36_viewmodel.js` has the 3D weapon view model
- `src/40_*`, `42_decor.js`, `43_life.js` and `45_weather.js` cover the world, litter, ambient life and weather
- `src/50_entities.js` has the enemies and NPCs
- `src/60_story.js` contains the dialogue and quests
- `src/70_game.js` is the game loop and player
- `src/80_ui.js` is the HUD and menus
- `HANDOVER.md` has notes for the next agent: the art pipeline, render modes and open items
- `tools/rd/` holds the Retro Diffusion generation scripts (key from `RETRO_DIFFUSION_API_KEY`)
- `tools/test*.js` are headless puppeteer smoke tests. They expect a local puppeteer-core install and Chrome; adjust the paths there.
