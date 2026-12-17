# NEON ROT: story and lore design-doc prompt

> **How to use this.** This is a prompt for Claude Opus 5.5. Everything under "Current canon" is what is actually in the build today. Edit any of it, and fill in the "Your direction" section at the bottom. Then paste the whole file to Opus 5.5 (or back into this project) and ask for the design doc. Delete anything you want changed, and write what you want instead.

---

## Prompt

You are the lead narrative designer on **NEON ROT**, a first-person retro shooter RPG. It plays like a late-90s 3D shooter, but every frame is rendered as coloured ASCII glyphs. It has stats, perks, dialogue checks, multiple quest solutions and four endings. The tone is grimy cyberpunk body horror with streaks of warmth and dark humour. Think rain, neon, corporate rot, mutants who might be people, and a street that looks after its own.

Your job is to write a **story and lore design doc** that the dev team can build from. Treat the "Current canon" below as the starting point. Keep what works, flag what is thin, and expand it into a world with depth. Respect the creator's notes in "Your direction". Where they conflict with canon, the creator wins.

The design doc should contain:

1. **Logline and pitch.** One sentence, then one paragraph.
2. **World bible.** Kessler Sprawl's history (the 31 years since the Bloom), geography, tech level, economy, daily life above and below the Wall, slang, and recurring motifs.
3. **The Bloom.** What it is, how it spreads, why most hosts become shamblers and some become Bloomborn, and what the Mother really is. Include the hidden truth the player can uncover.
4. **Factions.** For each one, cover its goals, leadership, look, how it treats the player, how the player's reputation with it changes, and what it wants at the end.
5. **Characters.** For every named NPC, give their want, need, secret, voice/manner, their arc, and how each ending changes them. Suggest 3 to 6 new characters only where there's a real gap.
6. **The player character.** The amnesiac Helix courier: who they were, why they were shot, what the chip holds, and how each of the four backgrounds reframes that past.
7. **Act structure.** Walk through each district: its purpose in the story, key beats, set pieces, the main quest, side quests, and the choices with their consequences. Use the existing districts and quests, and propose additions.
8. **Endings.** All four (plus any you'd add). For each, give the requirements, the final scene, and the epilogue slides with the variables that change them.
9. **Choice and consequence map.** A table of every flag and choice, and where it pays off later.
10. **Environmental storytelling.** Terminal logs, graffiti, posters, overheard crowd lines and item descriptions, with 10+ sample lines per district.
11. **Open questions and risks.** Plot holes, tonal risks, and what to cut if scope is tight.

Write in clear, practical prose with tables where they help. Keep each character entry tight. Invent freely, but mark every new invention with **[NEW]** so the creator can see what is canon and what is proposed.

---

## Current canon (as built)

### Premise (opening crawl)

Kessler Sprawl, year 31 after the Bloom. Helix BioDyne promised a cure for death, but what leaked from their labs was the **Bloom**. This mutagen turns most hosts into shambling, hungry flesh and a few into something new. The rich sealed themselves **above the Wall**. **The Ward**, Helix's private police, keeps everyone else below it.

The player was a **Helix courier**. Three nights ago someone shot them and threw them in the Rustline canal, and they don't remember why. The chip behind their ear is still blinking. **Rook** pulled them out of the water and **Mama Okoro** patched them up.

**The secret:** Dr. Ilse Marrow, a Helix scientist, hid the **override key for the Tower Core** inside the courier's head implant the night she defected. Director Kade wants it back.

### The Bloom

- Marrow's research log calls the Bloom "a language" rather than a disease. The cells talk to each other.
- Most minds are eaten, and those hosts become **shamblers**. Some it "sings to instead", and they become **Bloomborn**: aware, gentle, and strange.
- **The Bloom Mother** (the Dreamer) is Patient Zero, the first host. She sleeps in a chamber deep in the Drain. Her dreams *are* the Bloom. When the Ward burns the Drain, she dreams in fire and the shamblers rise above.
- Her tissue is the key to a true **cure**: it stops mutation and keeps the mind.
- **The Purge** is Helix's plan to broadcast a signal from the **Tower Core** that stops every Bloom cell in the city at once. It would kill every shambler, every Bloomborn and every infected child. The Core's confirm screen puts the casualties at 41,882.
- Kade's motive: "a city that sings cannot be owned." The Bloomborn became a people, people organise, and the Purge fixes that. "It is not personal; it is quarterly."

### Factions

| Faction | Who | Stance |
|---|---|---|
| **Helix BioDyne** | The megacorp that caused the Bloom. Led by Director Kade, with troopers, sentry turrets and the Warden war-frame | Wants the override back so it can broadcast the Purge |
| **The Ward** | Helix's private police. Sgt. Vance, drones | Guards the Wall checkpoints and treats Rustline "like the spill" |
| **The Lantern** | Scavengers, smugglers and believers led by Rook. Okoro and Pixel orbit it | Wants to save the Sprawl and stop the Purge |
| **The Rotters** | Street gang led by Saint Rot (mohawked punks, masked heavies) | Steals Helix med shipments. **Secretly paid by Helix** (Saint Rot's ledger) |
| **The Bloomborn** | Awakened mutants who live in the Drain. Hush, Elder Sough | Revere the Mother. Fear the Ward's fire and Helix's "quiet-gun" |
| **Bloom Preacher cult** | Street zealots | Call the Bloom "a second birth" and say the Wall will fall when the Mother wakes |

The build tracks reputation for the Lantern, the Ward and the Bloomborn. It changes, but it doesn't feed into much yet.

### Districts and main path

1. **Rustline** (District 1, the slums below the Wall). Rain, a flooded depot, Okoro's clinic, a noodle stand, an alley and a Ward checkpoint.
2. **Neon Market** (District 2, Glasswater Bazaar). Stalls, Wen's bar *The Last Lantern*, shops, and the Rotter hideout in the east alleys.
3. **The Drain** (District 3, Undercroft Sewers). Sludge, Marrow's safe room, the Bloomborn camp and the Mother's chamber.
4. **Helix Tower** (District 4, the Spire). Lobby, research labs, the executive door, and the Core.

### Quests

- **Medicine Run.** The Rotters took Okoro's medical crate into the flooded depot. Get the Depot Keycard, then the crate, which turns out to have a Helix tracker. Give it to **Okoro** (stat point, medkits, Lantern rep) or sell it to **Vance** (creds, Ward rep, and Okoro shuns you).
- **Through the Wall.** Get past Sgt. Vance's gate. There are six solutions:
  - hand him the crate
  - Ex-Ward badge line (Ex-Ward background)
  - bribe of 220 creds
  - NRV 6 persuasion
  - hack the junction terminal (TEC 5)
  - kill him and the drones
- **The Quiet One.** A Rotter gang has cornered the Bloomborn Hush in an alley. Kill them and Hush gives you the **Song-Stone**.
- **Lost Bip.** Pixel's toy drone is in the depot. Return it for a battery, creds and an epilogue line.
- **Into the Drain.** Tally Sixx sends you to Saint Rot for the hatch key. Tally can "ping" the Rotters for a peaceful entry. Saint Rot can be:
  - paid 300 creds
  - bluffed (NRV 6)
  - intimidated (STR 6)
  - recognised as a fan (Pit Fighter background)
  - killed, which drops the key plus the **Ledger** proving Helix funds the Rotters
- **The Defector.** Marrow reveals the truth and gives you the **Data Spike**. She asks for a Mother tissue sample.
- **The Dreamer Below.** Face the Mother:
  - With a Song-Stone (from Hush, or from Elder Sough via NRV 6 or STR 7), you can **sing** to her. She offers the sample and **the Gift**, an optional mutation that grants toxin resistance, regeneration and the Spore Burst ability.
  - Without a stone, or if you choose to, you **kill** her as a boss.
- **The Spire.** Rook is waiting in the lobby. Get the Black Card from the labs. At the Core, Kade offers you a corner office. The Ledger lets you expose him, and his guards back off. Refuse and you fight the **Helix Warden** war-frame he pilots.

### Characters

- **Mama Okoro.** Rustline's clinic doctor. Warm, fierce, calls everyone "child". Keeps Bloom victims like Twitchy Lem from turning.
- **Rook.** Leads the Lantern. Pulled you from the canal. Waits at the Tower lift so you both have a way out.
- **Sgt. Vance.** Ward checkpoint sergeant. Corruptible, and was at the academy with the player if they're Ex-Ward ("Badge 4471").
- **Pixel.** A kid whose yellow toy drone Bip is scared of rain.
- **Hush.** A Bloomborn with a gentle voice who calls humans "soft ones". If saved, gives you the Song-Stone and later the Bloom Spitter, a living gun.
- **Elder Sough.** Leads the Bloomborn camp. Explains the Mother and warns that the Gift can't be undone.
- **Tally Sixx.** A smug fixer: "knowing things is the business."
- **Saint Rot.** Rotter boss and a preacher-showman with a crown he's touchy about. Lost money betting on the Pit Fighter.
- **Old Wen.** Runs the Last Lantern bar and sells tips.
- **Grinder** (weapons, a mutant voice) and **Patch** (armour) are Market traders.
- **Noodle Vendor Sun, Twitchy Lem, the Snoring Patron and the Bloom Preacher** add street colour.
- **Dr. Ilse Marrow.** Helix defector and scientist. Put the override in your head. Hopes you choose the cure.
- **Director Kade.** Helix executive and the final boss inside the Warden frame. A cold, quarterly-minded villain.
- **Walkers.** Procedurally generated locals (Dock Hand, Off-Shift Nurse, Wire Tapper and so on) who share rumours.

### Player backgrounds

These are Ex-Ward Officer, Street Medic, Netrunner and Pit Fighter. Each changes some dialogue: Okoro trusts the Medic, Vance knows the Ex-Ward officer, and Saint Rot is a fan of the Pit Fighter. Stats are STR, REF, TEC, VIT and NRV.

### Endings

| Ending | Requirement | Outcome |
|---|---|---|
| **THE LONG DAWN** (Cure) | Mother sample | The cure rides the Ward's own towers. Mutation stops, Bloomborn keep their minds, Helix stock collapses |
| **CLEAN STREETS** (Purge) | Always available | Kill signal at 03:14. Shamblers *and* Bloomborn die mid-sentence. The Ward repaints the Wall |
| **THE CITY SINGS** (Bloom) | Sang to the Mother or took the Gift | The Bloom listens and the mutants turn toward the Tower. A new hive-city chorus begins, with you in it |
| **COMPANY MAN** (Sell out) | Accept Kade's deal | You take the elevator up. The Purge goes out on your signature. Your new apartment has real windows, and you keep the blinds shut |

The epilogue slides change with these variables:

- Okoro's clinic thrives, or closes if you sold the crate.
- Pixel rebuilds Bip, if you returned him.
- Hush leads the Bloomborn into the light, or was singing when the Purge hit.
- Vance is buried with his badge, or gets promoted.
- Saint Rot's death splits the gangs, or he keeps ruling the Market and claims you're old friends.
- The Mother sleeps, or her chamber becomes a vigil site.
- If mutated, you can hear the city breathing.

### Known gaps (honest list)

- Why the courier was shot, and by whom, is never answered.
- The Ward, Lantern and Bloomborn reputations barely change anything.
- The Wall and the world above it are never seen.
- Kade has one scene and no history with the player.
- Rook and Marrow have no relationship, even though both oppose Helix.
- The Bloom Preacher cult has no quest.
- There's no companion, romance or betrayal beat.
- The Ledger only shortens the Kade confrontation.

---

## Your direction (fill this in)

- **Tone I want:**
- **What I love and must keep:**
- **What I want changed or cut:**
- **New factions, characters or places I want:**
- **Who shot the courier, if I already know:**
- **Endings I want to add or change:**
- **How long the game should be (districts, hours):**
- **Anything else:**
