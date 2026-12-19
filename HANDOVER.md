# Handover: Neon Rot art pass and render modes

Notes for the next agent picking up this repo. Last updated 2026-12-18.

## Where things stand

- Branch `claude/project-thread-6uy7qb` is open as PR #2 against `neon-rot-v3`, and `neon-rot-v3` is open as PR #1. Neither is merged.
- `dist/index.html` is the built, self-contained game. Rebuild with `node tools/build.js` after any change in `src/` or `assets/art/`.
- The README covers play, build, controls and the source layout. This file covers what the README doesn't: the art pipeline, the render modes, recent fixes, and open items.

## What this branch added

1. **Generated art (Retro Diffusion).** Every named NPC, enemy and boss has:
   - a 5-view sprite strip (`assets/art/spr_*.png`);
   - a headshot (`head_*.png`);
   - and, for enemies, walk and attack frames (`anim_*.png`).

   Weapons have pickup and shop icons (`icon_*.png`) and first-person 2D gun cards with idle and fire frames (`gun_*.png`).
2. **CRT headshots.** `Art.crt()` in `src/34_art.js` bakes in chroma fringe, desaturation, an aperture grille and a vignette. `Portrait.card` in `src/11_hd.js` adds live scanlines, a rolling bar and flicker.
3. **2D sprite guns.** `src/36_viewmodel.js`, in `build2d` and `pose2d`. The Settings option "Weapon models" switches SPRITE or 3D (`settings.gunArt`).
4. **Render modes.** Settings > Render mode, or the G key, cycles between:
   - GLYPH, the original ASCII mode;
   - SOLID;
   - PIXEL, the new default: square cells with Bayer dither, set up in `src/10_render.js` `resize()` and the `uPix` uniform.

   "Glyph detail" (NORMAL to MAX) sets the cell density. In PIXEL mode the same row is labelled "Pixel resolution". Settings are versioned (`v: 4`), and the migration is in `src/70_game.js`.
5. **Clipping fixes (latest commit).**
   - Gun arms are smeared 64px past their cut edge (`GUN_EXT` in `tools/art_pack.py`). The card's origin sits on that cut corner, and `pose2d` parks it past the screen's bottom-right corner, so the wrist never shows.
   - Animation frames are picked to fit the static box. The box grows if a frame still spills over, so no frame is cropped.
   - The player's head bonks on low ceilings and door lintels (`PACE.headRoom`, `Level.ceilNear`).
   - The camera is clamped under the ceiling (`PACE.camClear`) and inside the body radius (`PACE.camR`). Before this, the camera clipped through ceilings when jumping and into walls under shake.

## Procedural 2D reloads

The Retro Diffusion reload clips (`gunr_*`) only wobbled or morphed the guns, so they are no longer packed or embedded.
`tools/reload_pack.py` (no API calls) cuts each gun's idle card into parts: the body with the magazine / cylinder /
off-hand removed, the mag, the off-hand (cut from the art, or the SMG's gloved hand borrowed for one-handed guns), and
hand-pixelled props (shells, speedloader, grenade, power cell, bio pods, brass, goo drops). It writes `assets/art/gunrp_<id>.png`
and `src/37_rl2d_data.js` (anchors and stage timings). `VM.rlPose` / `VM.rlApply` in `src/36_viewmodel.js` animate the
parts on the beats of `Audio2.reload`'s staged sounds: roll and lift, mag out and falling, hand brings the new one in and
seats it, then a rack kick or charge glow. `art_pack.py` reruns the packer; edit the per-weapon cut polygons in its `CFG`.
The 3D model mode keeps its own reload animation.

## Art pipeline

```
tools/rd/*.py  --(Retro Diffusion API)-->  /tmp/rdout/{base,rot,head,anim,wpn}
   copy the PNGs you keep into  assets/art/raw/{base,rot,head,anim,icon,wpn}
python3 tools/art_pack.py      -> assets/art/{spr,head,anim,icon,gun}_*.png
node tools/build.js            -> embeds them as ART_DATA in dist/index.html
```

- **API.** The endpoint is `POST https://api.retrodiffusion.ai/v2/inferences`, with the key in the `X-RD-Token` header and an `Idempotency-Key` header on every call. Poll `/v2/inferences/tasks/{id}`. Sending `check_cost: true` gives a free dry run.
- **Key.** The key comes from the env var `RETRO_DIFFUSION_API_KEY`. **Never print or commit it.** `tools/rd/rd.py` reads the variable and never logs it. The host `api.retrodiffusion.ai` must be in the environment's network allowlist.
- **Scripts in `tools/rd/`.**
  - `rd.py` is the client. It journals every paid call to `/tmp/rdout/journal.jsonl`.
  - `manifest.py` holds the character prompts.
  - `run.py` generates base sprites, rotations and headshots.
  - `anim.py` generates the walk and attack animations.
  - `wmanifest.py`, `wicons.py`, `wfps.py` and `wfire.py` generate the weapons.
  - `sheet.py` makes contact sheets.
  - `shot.js`, `gshot.js` and `frames.js` take headless screenshots.
  - `jtest.js` checks the jump against the ceiling.

  The scripts write to `/tmp/rdout` and assume the tools sit in the same folder, so run them from `tools/rd/`.
- **Styles used and their cost (USD per call).**

  | Style | Cost | Notes |
  |---|---|---|
  | `rd_core__scifi` | 0.10 | |
  | `rd_core__horror` | 0.10 | |
  | `rd_advanced_animation__rotate` | 0.10 | Returns a 3×3 sheet; every view faces the centre |
  | `rd_advanced_animation__walking` | 0.14 | Use `return_spritesheet`; 8 frames, 4×2 |
  | `rd_advanced_animation__attack` | 0.14 | Use `return_spritesheet`; 6 frames, 3×2 |
  | `rd_core__fps_weapon` | not recorded | Weapon art |
  | `rd_core__default` | not recorded | Weapon art |
- **Spend so far.** About $24.36 of the $30 budget, roughly $5.60 left. That breaks down as:

  | Batch | Cost |
  |---|---|
  | Base art | $11.60 |
  | Polish pass | $1.70 |
  | Animations | $6.72 |
  | Weapon icons | $1.40 |
  | First-person guns | $1.30 |
  | Fire frames | $1.54 |
  | Small tests | the rest |
- **Sprite views.** Sprites use Doom-style views 0 to 4. Views 5 to 7 are mirrors, via `uFlip`. `Art.frames()` derives six frames: idle, walk A, walk B, attack, pain and corpse. It uses the real `anim_*` cells for the front and side views when they exist.
- **Fallback.** Add `?art=0` to the URL to fall back to the procedural sprites.
- **Reference images.** The reference pack (Deus Ex, Cruelty Squad) was used for mood only. Keep the art original.

## Testing

- **Tool locations.** Headless Chromium and Playwright are preinstalled in the cloud container. The older `tools/test*.js` expect puppeteer-core and need their paths adjusted.
- **Screenshot flags.** For screenshots, launch Chromium with `--use-angle=swiftshader --enable-unsafe-swiftshader`. Then call `Game.startNew({...})`, `Game.setState('play')`, and clear `Overlay`/`Comms` (see `tools/rd/gshot.js`).
- **Frame rate.** Swiftshader runs at only a few frames per second, so physics tests sample a handful of frames.
- **Floating objects.** `tools/test_float.js` (Playwright) loads every district and fails if anything hangs in the air: billboards whose lowest opaque texel is above the floor, sprite frames with air under the feet, and decor / Life meshes that a support graph can't tie to the floor, a wall face, a ceiling or something already held. Billboards are grounded by the art, not by hand: `Art.frames` drops each cell by its transparent rows under the feet and `settle()` slides every finished frame onto the bottom edge.
- **Paper on walls.** `test_float.js` also checks every poster, graffiti tag and story text: it needs wall behind the whole sheet (never on a crate or rail, never above a short wall's top, never below the floor). Rendered wall height is the room's ceiling indoors and the wall's own `h` outdoors; low solids stop at their own top.
- **Layout and platforming.** `tools/test_layout.js` walks every district: story NPCs, key items, terminals and exits must be reachable on foot (steps up to 0.42); pickups and enemies may need jumps (up to 0.95, or over 1-2 lower tiles onto at most 0.75 higher); and no reachable tile may be a trap you can't climb out of.

## Map expansion (`src/41b_expand.js`)

- Grids grow only east and south (`Layout.grow`), so existing coordinates, quests and markers stay put. New zones are ASCII stamps (`Layout.stamp`); `a b` are walkable stairs (0.35, 0.7), `1 2 3` are decks at 1.05, 1.75, 2.4, one jump apart. Keep the top deck under 2.5 (fall damage starts there).
- A marker takes the terrain of its first open neighbour (left first), so put pickups on a deck with deck to their left.
- `src/42b_ledges.js` dresses every edge that drops 0.5+ (lip, dim light strip, struts, rungs on jumpable rises) through the `Decor.extras` hook.

## Open items and ideas

Done on branch `neon-rot-polish` (2026-12-18):
- **Camera clipping.** Tested with `tools/rd/cliptest.js`. Walls were fine, but the ceiling clearance (0.07) was smaller than the near plane at wide FOV plus the dash kick (up to ~0.15), so looking up under low ceilings clipped. Clearance and wall radius now follow the live near-plane size in `updateCamera`.
- **Gun size.** `pose2d` now sizes from screen height (the 16:9 look, 1.87 x halfH) with a gentle aspect ease, capped by width on tall windows. Ultrawide no longer covers the crosshair.
- **HUD overlap.** The weapon panel background drops to 0.4 alpha while 2D guns are on, so the arm reads through.
- **Trooper flash.** `Art.MUZZLE` draws the procedural flash on generated attack frames that lack one.

Still open:
- **Tally.** Its rotation cell touches the top of its source by 2px, which is negligible.
- **Remaining budget.** About $5.60 could go to idle or death animations for bosses, or to more NPC headshot variety.
- **Merging.** `neon-rot-polish` (PR #3) merges into PR #2's branch, which merges into `neon-rot-v3` (PR #1), which merges into `main`.
