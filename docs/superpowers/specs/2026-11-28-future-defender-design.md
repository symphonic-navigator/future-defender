# Future Defender — Design Spec

- **Date:** 2026-11-28
- **Status:** Draft, awaiting approval
- **Studio:** Tidesson Communications
- **Target:** Claude artifact (multi-file web page), three.js

Lines marked **[call]** are builder-side decisions made while writing this spec. They were not discussed and are open to correction.

---

## 1. Intent

An experiment: can a complete, good-feeling arcade game be specified in conversation and built as an artifact, leaning on well-understood prior art for the mechanics?

The game is a descendant of *Zaxxon* (1982). What must survive from the original is its **playability** and the way you **play with altitude**: height is a resource you constantly trade, never a place to hide. Everything else is free to change.

It is also a taste test. The look, the humour and the restraint matter as much as the mechanics.

## 2. The game in one paragraph

*Future Defender* is an endless rail shooter. The camera sits behind and slightly above the ship. The ship flies forward on its own; the player only strafes left/right and up/down, and the ship banks into the movement. The world scrolls through three alternating environments full of ground targets, walls with gaps and neon energy barriers, while enemy waves come through the air. Shots fly straight ahead at the ship's current height, so altitude is both aiming and dodging. Temporary pickups turn the screen into a ridiculous fireworks display. Three lives, no continues, no progression. Only the local high score remains.

## 3. Goals, non-goals, anti-goals

### Goals

- Tight, readable, immediately fun arcade handling.
- Altitude matters at every moment (see §5).
- Absurdly dense particles and effects during combat, at a stable frame rate.
- 80s sci-fi trash aesthetic, carried through from boot screen to game over.
- Gamepad support where the browser allows it; keyboard always works.

### Non-goals

- No roguelike systems, no meta-progression, no unlocks. Every run starts from zero.
- No fuel mechanic.
- No bosses, no story, no levels with an end.
- No online leaderboard, no accounts.
- No touch controls **[call]**. The game targets desktop with keyboard or gamepad.
- No external assets. Everything is procedural.

### Anti-goals (failure even if it technically works)

- **A safe altitude.** If parking at one height is a viable strategy, the design has failed.
- **Dying in your own fireworks.** If the player cannot see threats through the effects, the design has failed.
- **Unreadable height.** If the player cannot tell which band an obstacle or gap is in before reaching it, the design has failed.
- **A generic neon look.** It should feel like a specific, slightly cheap 80s TV-sci-fi fantasy, not like a synthwave wallpaper.

## 4. Constraints (artifact environment)

- Scripts may load only from an allow-list of CDNs (cdnjs, jsDelivr `/npm/`, unpkg). three.js and its addons come from there, version-pinned.
- No remote images, audio or data. No `fetch` to other hosts. All geometry, textures, shaders and sound are generated in code.
- Audio may only start from a click/key handler. The boot screen's "load" interaction unlocks it.
- Fullscreen may only be requested from a click handler and can be refused; the game must work without it.
- `localStorage` may be missing or throw. Wrap in try/catch; the game runs fine without a stored high score.
- No `alert`/`confirm`/`prompt`. All dialogs are in-page.
- The page runs in a sandboxed frame. **Whether the Gamepad API is available there is unverified.** Build it, feature-detect it, and never depend on it.

## 5. Core mechanics

### 5.1 Movement

- The ship advances automatically along +Z (forward). The player has no throttle.
- Player input moves the ship on X (lateral) and Y (altitude) only, within a fixed play corridor.
- Movement is analog and continuous, with short acceleration and deceleration so it feels weighty but precise. **[call]**
- **Banking is cosmetic:** the ship rolls into lateral movement (up to about 30°) and pitches into vertical movement (up to about 15°), easing back to level. The flight direction never changes. **[call on angles]**
- Camera: behind and slightly above, looking down by roughly 12°, following the ship with a little lag so strafing is visible against the frame. **[call]**

### 5.2 Altitude bands

The ship moves freely in height, but the world is built in **four altitude bands**. Each has its own reward and its own danger.

| Band | What you can do there | What threatens you there |
|------|-----------------------|--------------------------|
| 1 — Deck (lowest) | Hit ground targets: tanks, turrets, silos, radar dishes, ship decks | Flak bursts, low barriers, structures |
| 2 — Low air | Hit low-flying enemies; pass under bridges and hanging gates | Rooftop turrets, tall structures |
| 3 — Mid air | Where most enemy waves fly | Enemy fire, mid-height energy grids |
| 4 — High air | Calmest band, good for a breather | Hanging barriers; nothing on the ground can be hit from here |

Rules that keep altitude honest:

- **Shots travel straight ahead at the height they were fired from.** To hit a target you must be in its band. Hit volumes are generous by about half a band so it feels fair rather than fiddly. **[call]**
- **Walls with gaps** appear regularly, with the gap in varying bands and lateral positions. They force band changes.
- **Ground targets are worth more** than air targets, pulling the player down into the dangerous deck band.
- No band is ever free of obstacles for a whole section. The generator enforces this (§7.3).

### 5.3 Reading altitude

This is the critical usability problem of a behind-the-ship camera.

- A **ground shadow** directly below the ship, always visible.
- An **altimeter** at the screen edge with four marked steps, in the spirit of the original.
- **Band colour coding:** obstacles and gap frames carry the colour of the band they occupy, and the altimeter uses the same colours. **[call]**
- Gaps are outlined with a bright frame visible from far away.
- Obstacles appear early enough to react to at maximum speed (§7.4).

### 5.4 Shooting

- One weapon: forward fire, held to fire continuously. **[call: hold-to-fire, no ammo, no overheating]**
- Pickups modify it temporarily (§5.6).

### 5.5 Lives and death

- Start with **3 lives**.
- A hit by enemy fire or a collision costs one life, triggers an oversized explosion, then the ship reappears in place with about 2 seconds of invulnerability (blinking). The world does not rewind.
- At zero lives: game over screen with score and high score, then back to the title.
- **Extra lives are hard to earn:**
  - At score thresholds with growing distance: first at 20,000, each next gap 1.6× the previous. **[call on numbers]**
  - Rarely, a special high-risk target (deep in the deck band behind a wall gap) drops an extra-life pickup.
  - Maximum of 5 lives held. **[call]**

### 5.6 Pickups

Destroyed enemies occasionally drop a pickup that drifts toward the player's lane and must be flown through.

| Pickup | Effect | Duration |
|--------|--------|----------|
| Spread | Five-shot fan that also covers the neighbouring altitude bands | 8–10 s |
| Rapid | Triple fire rate | 8–10 s |
| Shield | Absorbs one hit, then bursts in a shockwave that destroys nearby enemies | until hit |
| Bomb | Fires instantly, clears everything visible | instant, rare |
| 1-UP | Extra life | instant, only from special targets |

- A new weapon pickup replaces the active one. Shield stacks alongside a weapon pickup, not with itself. **[call]**
- Drops are random with a minimum pause between them, so pickups are highlights rather than a permanent state. Starting values: 8 % drop chance, at least 12 s between drops. **[call]**
- Each pickup has a distinct shape and colour and is readable at a glance.

### 5.7 Score and difficulty

- Difficulty is a single level number that rises with each completed section.
- With each level: **more enemies** and **more speed**. Forward speed has a cap so the game stays readable; beyond the cap only density grows. **[call: about +6 % speed per level up to roughly 2.25× the start speed]**
- **Score per kill = base value × level multiplier.** The multiplier rises gently (about +10 % per level). **[call]**
- Ground targets have higher base values than air targets.
- HUD shows score, high score, lives, level, altimeter and the active pickup with its remaining time.

## 6. Enemies and obstacles

Kept deliberately small. Each type exists to make altitude matter in a different way. **[call on the roster]**

**Air**

- **Drone** — flies straight at one band. Cannon fodder, comes in formations.
- **Weaver** — snakes laterally within one band.
- **Diver** — changes bands on its way in, forcing the player to follow or dodge.
- **Gunship** — slow, tough, fires aimed shots. Appears from mid levels on.

**Ground**

- **Target** (tank, silo, radar dish, container) — passive, high score value.
- **Turret** — fires aimed shots upward at the player.
- **Flak** — fires bursts that explode in the deck and low bands.
- **Prize target** — rare, heavily protected, drops the 1-UP.

**Obstacles**

- **Walls with gaps** — solid, full width, one or two gaps.
- **Energy grids and laser barriers** — neon, in the air, with gaps; some switch on and off in a rhythm.
- **Structures** — the environment's own architecture (towers, bridges, rock needles, platforms, ship superstructures).

## 7. World

### 7.1 Environments

Three environments alternate. Each provides its own ground architecture for the four bands.

- **Urban / semi-urban** — street canyons, towers, bridges to fly under, rooftop turrets.
- **Desert** — dunes, rock needles, bunkers, radar dishes, pipelines.
- **Sea** — drilling platforms, anchored ships with deck guns, buoy masts.

The **neon air layer** (energy grids, laser barriers, floating gates) is the same in all three and is the connecting sci-fi vocabulary.

### 7.2 Structure of a run

- The track is generated endlessly in **sections** of roughly 20 seconds. **[call]**
- **Open sections** (enemy waves, few obstacles) alternate with **fortress sections** (walls, gaps, ground targets), echoing the original's space/fortress rhythm.
- The environment changes every few sections through a visible transition (a large gate with a flash), never a hard cut. **[call]**
- Each completed section raises the level.

### 7.3 Generator rules

- Every obstacle row must have at least one passable gap reachable from the previous gap at the current speed.
- Within any section, every band must be blocked at least once.
- Consecutive gaps should not sit in the same band more than twice in a row.
- Enemy shots and spawn timing must leave a survivable path. No unavoidable deaths.

### 7.4 Readability budget

At maximum speed the player must see an obstacle at least about 1.5 seconds before reaching it. Draw distance and fog are tuned to that, not the other way round. **[call]**

## 8. Look and feel

### 8.1 Style

80s sci-fi trash, in the spirit of mid-80s TV sci-fi and its toy tie-ins: angular low-poly shapes, chrome and neon, a gradient sky with an oversized sun on the horizon, strong glow on everything that emits light, subtle scanlines during play. Earnest, slightly cheap, completely convinced of its own coolness. All designs are original.

### 8.2 "Überzogen" — the effects brief

When the shooting starts, the screen should be almost ridiculously full.

- Every shot leaves a trail.
- Every hit throws sparks.
- Every explosion throws debris, a ring shockwave and a flash, with screen shake.
- Pickups announce themselves with a burst; the bomb whites out the screen.
- With Rapid active in a dense wave, the ground should be barely visible.

**The safeguard:** enemy shots and solid obstacles use a **reserved signal colour** that appears nowhere in the player's effects, and they are drawn on top of the particle layer. Density is the joke; unreadable threats are not. **[call]**

### 8.3 Title screen

The game opens as a cheap 80s home computer booting. The machine is a fictional bargain-bin brand.

```
 ** KOSMOTRON 16 HOME COMPUTER **
 16K RAM OK
 READY
 > LOAD "FUTURE DEFENDER"
 SEARCHING... FOUND
 LOADING ▒▒▒▒▒▒░░░░
```

- Chunky pixel font, garish border colour, loading stripes, beeps.
- **CRT treatment here and only here:** tube curvature, colour fringing, flicker.
- The first key press or click starts the "load" and unlocks audio.
- Then the picture tears, the pixels fall apart and reassemble into the chrome **FUTURE DEFENDER** logo over the neon horizon.
- From the logo screen: start, controls overview, high score.

### 8.4 Sound

Fully synthesised with Web Audio. **[call]**

- Laser pews, noise-based explosions, pickup jingles, a warning tone for incoming walls.
- A driving synth bassline whose tempo rises with the level.
- Boot beeps and loading noise on the title screen.
- Mute toggle.

## 9. Controls

| Action | Keyboard | Gamepad |
|--------|----------|---------|
| Move | WASD or arrow keys | Left stick or D-pad |
| Fire | Space (hold) | A / right trigger (hold) |
| Pause | Esc or P | Start |
| Mute | M | — |

- Keyboard and gamepad are active at the same time; no mode switch.
- Stick input is analog with a dead zone.
- If no Gamepad API is available, the game says nothing and simply runs on keyboard.

## 10. Approaches

Common to all options: particles are simulated on the GPU (each particle gets position, velocity and start time at spawn; the shader computes the rest) from a fixed pool, enemies, shots and scenery are instanced, and track sections are recycled. Nothing is allocated during play.

1. **Single file, no post-processing.** One HTML file, three.js core only, glow faked with additive sprites. Most robust, one dependency. Flatter look; one very large file is slow to refine.
2. **Multiple modules, real bloom with fallback.** The artifact consists of several files; three.js as a module with the bloom pass. Real bloom is what makes neon and chrome read as such. Costs fill rate, so the game measures frame rate and reduces resolution and bloom by itself. More moving parts at load time.
3. **Like 2, plus a CRT post-process over the whole game.** Maximum trash, but a filter over an already full picture hurts band readability.

**Chosen: option 2**, with the CRT treatment from option 3 on the title screen only. During play, subtle scanlines only.

## 11. Technical design

### 11.1 Stack

- three.js as ES module with `EffectComposer` and `UnrealBloomPass`, loaded through an import map from an allowed CDN, version-pinned.
- Plain JavaScript modules, no build step. The artifact is published from files.
- No other libraries.

### 11.2 Modules (suggested split)

| File | Responsibility |
|------|----------------|
| `index.html` | Page shell, import map, HUD and overlay markup, styles |
| `main.js` | Boot, state machine (boot → title → play → pause → game over), main loop |
| `input.js` | Keyboard and gamepad, merged into one input state |
| `player.js` | Ship model, movement, banking, firing, lives, invulnerability |
| `world.js` | Section generator, environments, obstacles, recycling |
| `enemies.js` | Enemy types, wave patterns, enemy fire |
| `pickups.js` | Drops, effects, timers |
| `fx.js` | GPU particle pool, explosions, trails, shake, bloom and quality control |
| `audio.js` | Web Audio synth, music, mute |
| `hud.js` | Score, lives, altimeter, pickup timer |
| `title.js` | Kosmotron boot sequence, CRT shader, logo transition |
| `config.js` | All tuning numbers in one place |

Each module should be understandable and changeable on its own. All balancing values live in `config.js`.

### 11.3 Performance

- Target 60 fps on a mid-range desktop GPU.
- **Automatic quality control:** measure frame time; if it stays poor, step down through render resolution, bloom resolution, particle budget, and finally bloom off. Step back up cautiously if there is headroom.
- Fixed pools for particles, shots, enemies and pickups.
- Simple collision: band-aware axis-aligned boxes, tested only against objects near the ship's Z position.
- Logic runs on a fixed timestep, rendering interpolates. **[call]**

### 11.4 Persistence

High score only, in `localStorage`, guarded by try/catch.

## 12. Left to the builder

- Exact tuning of speeds, corridor size, band heights, spawn rates and score values. Start from the numbers here and adjust by playing.
- Concrete models and silhouettes for ship, enemies and scenery, within §8.1.
- Exact palette, including the reserved signal colour and the four band colours.
- The specific wave patterns and wall layouts, within §7.3.
- Composition of the bassline and sound design.
- The pinned three.js version and CDN.

## 13. Verification

- Loads in the artifact viewer with no console errors.
- A full run is playable start to game over on keyboard alone.
- Gamepad: test in the artifact viewer; record whether the sandbox allows it.
- Hold one altitude for a full section in each environment: the run must not survive. Repeat for all four bands.
- Fire with Rapid in the densest wave: enemy shots and obstacles remain clearly visible.
- Frame rate holds through the heaviest effects, or quality steps down visibly and recovers.
- Audio is silent until the first interaction, then plays; mute works.
- With `localStorage` blocked, the game still runs.

## 14. Open risks

- **Gamepad in the sandboxed frame** may be blocked. Mitigation: keyboard is complete on its own.
- **Module and addon loading through the import map** under the artifact's content policy must be confirmed first, before anything else is built. If it fails, fall back to a bundled single-file build of the same modules.
- **Readability versus density** is a tuning problem that can only be settled by playing. Expect at least one dedicated pass.
