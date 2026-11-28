# Future Defender Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build *Future Defender*, an endless behind-the-ship rail shooter with four altitude bands, temporary pickups and absurdly dense effects, published as a multi-file Claude artifact.

**Architecture:** Plain ES modules, no build step. Game rules, track generation, collision, pickup state, input merging and quality control are pure modules without any three.js import, tested with `node --test`. Rendering modules consume them and are verified by a headless-browser smoke script. The artifact is published from files.

**Tech Stack:** three.js 0.170.0 (ES module, `EffectComposer`, `UnrealBloomPass`) via import map from jsDelivr; Web Audio; Gamepad API; Node built-in test runner; Playwright (dev only) for smoke tests.

**Spec:** `docs/superpowers/specs/2026-11-28-future-defender-design.md`

## Global Constraints

- Scripts load only from `cdn.jsdelivr.net/npm/` (or cdnjs / unpkg). Pinned: `three@0.170.0`.
- No remote images, audio or data; no `fetch` to other hosts. Everything procedural.
- Audio starts only inside a click/key handler. Fullscreen only from a click handler, refusal caught.
- `localStorage` always inside try/catch; game runs without it.
- No `alert` / `confirm` / `prompt`. No touch controls.
- Nothing is allocated during play: fixed pools for particles, shots, enemies, pickups.
- All tuning numbers live in `src/config.js`. No magic numbers elsewhere.
- UI text, code comments and README in English. Keep `README.md` current in every task that changes behaviour or structure.
- CRT treatment on the title screen only. During play: subtle scanlines only.
- Enemy shots and solid obstacles use the reserved signal colour and render above particles.
- Pure modules (`config`, `rules`, `trackgen`, `collide`, `pickupstate`, `inputmerge`, `quality`, `highscore`) must not import three.js or touch `window` / `document`.

## Review Focus

1. **Tab loses focus mid-run, then returns** — the game must not jump forward by seconds or kill the player; expect auto-pause and a clamped timestep. (Task 6)
2. **Key held while the window loses focus** — the ship must not keep drifting with a "stuck" key; expect all keys cleared on blur. (Task 5)
3. **Gamepad unplugged mid-run** — expect input to fall back to keyboard with neutral stick, no error. (Task 5)
4. **Corrupted or throwing `localStorage`** (non-numeric value, quota error, access denied) — expect high score 0 and a running game. (Task 11)
5. **Window resized or moved to a very wide / very tall frame** — expect renderer, composer and camera to follow, with the play corridor still fully visible. (Task 6)

## File Structure

```
future-defender/
  index.html            page shell, import map, HUD/overlay markup, styles
  README.md
  package.json          dev only: test + smoke scripts, three + playwright as devDependencies
  src/
    config.js           all tuning numbers
    rules.js            pure: difficulty, score, extra lives
    trackgen.js         pure: section generator
    collide.js          pure: bands, box tests
    pickupstate.js      pure: pickup timers and stacking
    inputmerge.js       pure: keyboard + gamepad → one input state
    quality.js          pure: frame-time governor
    highscore.js        pure: guarded storage access
    main.js             boot, state machine, fixed-timestep loop, resize
    input.js            DOM listeners, gamepad polling → inputmerge
    player.js           ship mesh, movement, banking, firing, lives
    world.js            renders sections, environments, obstacles, recycling
    enemies.js          enemy types, waves, enemy fire
    pickups.js          drops and their world objects
    fx.js               GPU particle pool, explosions, trails, shake, bloom
    audio.js            Web Audio synth, music, mute
    hud.js              score, lives, altimeter, pickup timer, overlays
    title.js            Kosmotron boot, CRT shader, logo transition
  tests/                node --test files, one per pure module
  tools/smoke.mjs       Playwright: serve, route CDN → node_modules, assert
```

---

### Task 1: Scaffold and loading spike

Settles the spec's first open risk before anything else is built.

**Files:**
- Create: `index.html`, `src/main.js`, `package.json`, `tools/smoke.mjs`, `README.md`, `.gitignore`

**Interfaces:**
- Produces: import map keys `three` → `https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js` and `three/addons/` → `https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/`. `npm test` runs `node --test tests/`. `npm run smoke` runs `tools/smoke.mjs`, which serves the project root, routes both CDN prefixes to `node_modules/three/`, loads the page, and exits non-zero on any console error or page error. `window.__fd` is the debug handle later tasks extend.

- [ ] **Step 1:** `git init`; write `package.json` with scripts `test` and `smoke`, devDependencies `three@0.170.0` and `playwright`; install.
- [ ] **Step 2:** Write `tools/smoke.mjs` as described above. It must also assert that the canvas is not uniformly one colour (read a centre region via screenshot) and that `window.__fd.ready === true` within 10 s.
- [ ] **Step 3:** Run `npm run smoke`. Expected: FAIL (no page).
- [ ] **Step 4:** Write `index.html` (import map, full-window canvas, `<script type="module" src="src/main.js">`) and `src/main.js` rendering one emissive spinning box through `EffectComposer` + `RenderPass` + `UnrealBloomPass` + `OutputPass`, setting `window.__fd = { ready: true }`.
- [ ] **Step 5:** Run `npm run smoke`. Expected: PASS.
- [ ] **Step 6:** Publish the folder as a private artifact titled "Future Defender" (files: `index.html`, `src/main.js`). Confirm with the user that the glowing box is visible. **If module loading is blocked:** stop, report, and switch the plan to a bundled single file (esbuild of the same modules, three inlined) before continuing. Record the outcome in `README.md`.
- [ ] **Step 7:** Commit.

---

### Task 2: Config and rules

**Files:**
- Create: `src/config.js`, `src/rules.js`, `tests/rules.test.js`

**Interfaces:**
- Produces:
  - `CONFIG` (frozen object) with at least: `bands: 4`, `bandHeight`, `corridorHalfWidth`, `baseSpeed`, `speedPerLevel: 0.06`, `speedCapFactor: 2.25`, `scorePerLevel: 0.10`, `startLives: 3`, `maxLives: 5`, `firstLifeAt: 20000`, `lifeGapFactor: 1.6`, `invulnSeconds: 2`, `sectionSeconds: 20`, `sectionsPerBiome: 3`, `dropChance: 0.08`, `dropMinGap: 12`, `pickupSeconds: 9`, `minReactionSeconds: 1.5`, `baseScore: { drone, weaver, diver, gunship, target, turret, flak, prize }` (ground values higher than air), `fixedDt: 1/120`, `maxFrameDt: 0.1`.
  - `speedForLevel(level: number): number`
  - `scoreForKill(type: string, level: number): number` (integer)
  - `lifeThresholds(count: number): number[]` — cumulative score thresholds
  - `livesEarned(prevScore: number, newScore: number): number`

- [ ] **Step 1: Write failing tests**

```js
test('speed rises 6% per level and caps at 2.25x', () => {
  assert.equal(speedForLevel(0), CONFIG.baseSpeed);
  assert.ok(Math.abs(speedForLevel(1) - CONFIG.baseSpeed * 1.06) < 1e-9);
  assert.equal(speedForLevel(500), CONFIG.baseSpeed * 2.25);
});
test('score multiplier is +10% per level, integer result', () => {
  assert.equal(scoreForKill('drone', 0), CONFIG.baseScore.drone);
  assert.equal(scoreForKill('drone', 10), Math.round(CONFIG.baseScore.drone * 2));
});
test('ground targets outscore air targets', () => {
  assert.ok(CONFIG.baseScore.target > CONFIG.baseScore.drone);
  assert.ok(CONFIG.baseScore.turret > CONFIG.baseScore.weaver);
});
test('life thresholds: 20000, then gaps x1.6', () => {
  assert.deepEqual(lifeThresholds(3), [20000, 52000, 103200]);
});
test('livesEarned counts thresholds crossed', () => {
  assert.equal(livesEarned(19999, 20000), 1);
  assert.equal(livesEarned(0, 60000), 2);
  assert.equal(livesEarned(20000, 20001), 0);
});
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement `src/config.js` and `src/rules.js`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit.

---

### Task 3: Track generator

**Files:**
- Create: `src/trackgen.js`, `tests/trackgen.test.js`

**Interfaces:**
- Consumes: `CONFIG`, `speedForLevel`.
- Produces:
  - `makeRng(seed: number): () => number` (deterministic, 0..1)
  - `generateSection(index: number, rng): Section`
  - `Section = { index, level, kind: 'open'|'fortress', biome: 'urban'|'desert'|'sea', length, rows: Row[], spawns: Spawn[], gate: boolean }` — `level === index`; `kind` alternates starting with `'open'`; `biome` advances every `CONFIG.sectionsPerBiome` sections; `gate` is true on the first section of a new biome.
  - `Row = { z, type: 'wall'|'grid'|'barrier', gaps: Gap[], blockedBands: number[] }`, `Gap = { band: 0..3, x, width }`
  - `Spawn = { z, type, band, x, pattern }` where `type` is one of the eight keys of `CONFIG.baseScore`. Ground types always have `band === 0`. `gunship` only when `level >= 4`. At most one `prize` per 6 sections, always in band 0 directly behind a `wall` row.

- [ ] **Step 1: Write failing tests** (run each over sections 0..59 with three seeds)

```js
test('kinds alternate and biomes rotate every 3 sections', ...);   // exact sequence for index 0..8
test('every row has at least one gap', ...);
test('each gap is reachable from the previous gap at section speed', () => {
  // |dx| and |dBand * bandHeight| between consecutive gaps must be coverable
  // at CONFIG player strafe speed within (dz / speedForLevel(level)) seconds
});
test('every band is blocked at least once per section', ...);      // union of blockedBands ⊇ {0,1,2,3}
test('no more than two consecutive gaps in the same band', ...);
test('rows are spaced at least minReactionSeconds apart at section speed', ...);
test('ground spawns sit in band 0; gunships only from level 4', ...);
test('spawn count grows with level', ...);                          // level 20 > level 0, same kind
test('same seed gives identical sections', ...);
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. Approach: place rows first, choosing each gap by constrained random walk from the previous gap; then verify band coverage and, if a band is never blocked, convert one row's block set to include it; then fill spawns between rows with density scaled by level. Add `strafeSpeedX` and `strafeSpeedY` to `CONFIG` for the reachability rule.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit.

---

### Task 4: Bands and collision

**Files:**
- Create: `src/collide.js`, `tests/collide.test.js`

**Interfaces:**
- Consumes: `CONFIG`.
- Produces:
  - `bandOf(y: number): 0|1|2|3`
  - `bandCenterY(band: number): number`
  - `shotHits(shot: {x,y,z}, target: {x,y,z,hw,hh,hd}): boolean` — target box is enlarged vertically by `CONFIG.bandHeight / 2` in total (a quarter band each side), per the spec's "generous by about half a band".
  - `shipHitsBox(ship: {x,y,z}, box: {x,y,z,hw,hh,hd}): boolean` — exact, using `CONFIG.shipHalfExtents`; no generosity.
  - `shipPassesRow(ship: {x,y}, row: Row): boolean` — true when the ship box lies fully inside one gap.

- [ ] **Step 1: Write failing tests**

```js
test('bandOf maps the corridor floor to 0 and ceiling to 3, clamped', ...);
test('shot a quarter band above a target still hits; a full band above misses', ...);
test('ship collision has no vertical generosity', ...);
test('ship inside a gap passes; ship straddling the gap edge does not', ...);
test('ship in the right x but wrong band does not pass', ...);
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit.

---

### Task 5: Input

**Files:**
- Create: `src/inputmerge.js`, `src/input.js`, `tests/inputmerge.test.js`

**Interfaces:**
- Produces:
  - `mergeInput(keys: Set<string>, pad: {axes:number[], buttons:{pressed:boolean, value:number}[]} | null): InputState`
  - `InputState = { x: -1..1, y: -1..1, fire: boolean, pause: boolean, mute: boolean }` — `y` positive is up. Keyboard: `KeyW/ArrowUp`, `KeyS/ArrowDown`, `KeyA/ArrowLeft`, `KeyD/ArrowRight`, `Space` fire, `Escape`/`KeyP` pause, `KeyM` mute. Pad (standard mapping): axes 0/1 with dead zone 0.18 and inverted Y, D-pad buttons 12–15, fire on button 0 or button 7 value > 0.3, pause on button 9. Keyboard and pad add, then clamp; diagonals are normalised to length ≤ 1.
  - `createInput(target: Window): { poll(): InputState, dispose(): void }` — owns listeners; clears the key set on `blur` and `visibilitychange`; reads `navigator.getGamepads?.()` inside try/catch each poll and passes `null` when unavailable or disconnected.

- [ ] **Step 1: Write failing tests**

```js
test('W+D gives a normalised up-right vector', ...);
test('stick inside dead zone is zero; outside is rescaled', ...);
test('stick up (axis 1 = -1) gives y = +1', ...);
test('keyboard and pad combine and clamp to 1', ...);
test('null pad behaves as keyboard only', ...);                      // Review Focus 3
test('pad with missing buttons/axes does not throw', ...);           // Review Focus 3
test('trigger value 0.2 does not fire, 0.5 fires', ...);
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement `inputmerge.js`, then `input.js`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Extend `tools/smoke.mjs`: press and hold `KeyD`, dispatch `blur` on the window, assert `window.__fd.input.poll().x === 0`. *(Review Focus 2.)* Expose `__fd.input` from `main.js`. Run smoke. Expected: PASS.
- [ ] **Step 6:** Commit.

---

### Task 6: Loop, player and camera

First playable: a ship that strafes, banks and casts a shadow over an endless placeholder floor.

**Files:**
- Create: `src/player.js`
- Modify: `src/main.js`, `index.html`, `tools/smoke.mjs`, `README.md`

**Interfaces:**
- Consumes: `CONFIG`, `createInput`, `bandOf`.
- Produces:
  - `main.js`: state machine with states `'boot'|'title'|'play'|'pause'|'gameover'`; `window.__fd.state`, `__fd.setState(s)`, `__fd.step(seconds)` (advance the simulation deterministically, for tests). Fixed timestep `CONFIG.fixedDt`, frame delta clamped to `CONFIG.maxFrameDt`, render interpolated. Auto-pause on `visibilitychange` to hidden. Resize handler updates renderer, composer and camera, and widens vertical FOV on narrow aspect ratios so the full corridor stays in view.
  - `createPlayer(scene): Player` with `update(dt, input)`, `position: {x,y,z}`, `band`, `lives`, `invulnerable: boolean`, `hit(): boolean` (returns true if a life was lost), `reset()`.
  - Banking: roll toward `-input.x * CONFIG.maxRoll` (30°), pitch toward `input.y * CONFIG.maxPitch` (15°), eased; flight direction unchanged.
  - Camera: behind and above, 12° down, lagging follow (`CONFIG.cameraLag`).
  - Shadow: flat dark quad at ground level under the ship, scaling slightly with altitude.

- [ ] **Step 1: Extend the smoke script** with assertions:
  - after `__fd.setState('play')` and holding `KeyD` for `__fd.step(1)`, `player.position.x` increased and stays ≤ `CONFIG.corridorHalfWidth`;
  - holding `KeyW` raises `player.band`;
  - `player.position.z` advanced by about `CONFIG.baseSpeed × 1` in that second;
  - *(Review Focus 1)* simulate a 5-second frame gap (`__fd.frame(5000)`): `player.position.z` advances by at most `CONFIG.maxFrameDt × speed`, and after a `visibilitychange` to hidden the state is `'pause'`;
  - *(Review Focus 5)* set viewport to 400×900, then 2400×600: no console error, and the projected corridor corners (`__fd.corridorOnScreen()`) are all inside the viewport.
- [ ] **Step 2:** Run `npm run smoke`. Expected: FAIL.
- [ ] **Step 3:** Implement the loop, state machine, resize handling, `player.js`, camera, shadow, placeholder scrolling grid floor.
- [ ] **Step 4:** Run `npm run smoke` and `npm test`. Expected: PASS.
- [ ] **Step 5:** Republish the artifact (patch: changed and new files). Ask the user to fly it: does strafing and banking feel right? Adjust `CONFIG` movement values from their answer.
- [ ] **Step 6:** Commit.

---

### Task 7: World

**Files:**
- Create: `src/world.js`
- Modify: `src/main.js`, `src/config.js`, `tools/smoke.mjs`

**Interfaces:**
- Consumes: `generateSection`, `makeRng`, `shipHitsBox`, `shipPassesRow`, `Player`.
- Produces:
  - `createWorld(scene, rng): World` with `update(dt, playerZ)`, `level: number`, `biome`, `collidesWith(player): boolean`, `activeRows(): Row[]`, `pendingSpawns(playerZ): Spawn[]` (returns and consumes spawns entering view), `reset()`.
  - Keeps three sections alive (current, next, one behind) and recycles instanced meshes. Draw distance and fog are derived from `CONFIG.minReactionSeconds × speedForLevel(level)` with margin.
  - Per biome: ground material and colour set, sky gradient, and a set of instanced structure archetypes (urban: towers, bridges, blocks; desert: dunes, rock needles, bunkers, pipelines; sea: animated water plane, platforms, anchored ships, buoy masts). Structures occupy bands and are registered as collision boxes.
  - Rows: `wall` solid in signal colour with bright gap frames; `grid`/`barrier` as neon line meshes. Gap frames carry `CONFIG.bandColors[gap.band]`.
  - Biome change through a large gate mesh on sections with `gate: true`, triggering a flash callback `onGate`.
  - `CONFIG` gains `signalColor`, `bandColors[4]`, per-biome palettes.

- [ ] **Step 1: Extend the smoke script:** with a fixed seed, park the ship at each band centre in turn at x = 0 and `__fd.step` through one full fortress section; assert `world.collidesWith(player)` became true at least once per band (the spec's "no safe altitude" check). Then steer through a scripted path of gap centres from `activeRows()` and assert no collision.
- [ ] **Step 2:** Run smoke. Expected: FAIL.
- [ ] **Step 3:** Implement `world.js`; wire collisions to `player.hit()`; on zero lives set state `'gameover'`.
- [ ] **Step 4:** Run smoke and `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit.

---

### Task 8: Shooting, enemies, score

**Files:**
- Create: `src/enemies.js`
- Modify: `src/player.js`, `src/main.js`, `tools/smoke.mjs`

**Interfaces:**
- Consumes: `shotHits`, `shipHitsBox`, `scoreForKill`, `livesEarned`, `World.pendingSpawns`.
- Produces:
  - `player.fireRate`, `player.shotPattern: 'single'|'spread'` (set by pickups later); shots from a fixed pool, travelling +Z at the height they were fired from; `player.shots(): {x,y,z,active}[]`.
  - `createEnemies(scene): Enemies` with `spawn(spawn: Spawn)`, `update(dt, player, level)`, `resolveShots(shots): Kill[]`, `hitsPlayer(player): boolean`, `clearVisible(): Kill[]` (for bomb and shield burst), `reset()`.
  - `Kill = { type, x, y, z, score }`.
  - Behaviours: `drone` straight; `weaver` lateral sine in one band; `diver` changes band once on approach; `gunship` slow, 4 hit points, aimed shots; `target` passive; `turret` aimed shots upward; `flak` bursts exploding in bands 0–1 with a visible telegraph; `prize` 6 hit points.
  - Enemy shots: pooled, signal colour, `renderOrder` above particles.
  - `main.js` owns `score`; adds `kill.score`, applies `livesEarned` capped at `CONFIG.maxLives`.

- [ ] **Step 1: Extend the smoke script:** spawn a `drone` in band 2 ahead of the ship; fire from band 2 → one `Kill` with `score === scoreForKill('drone', level)`; fire from band 0 at the same drone → no kill. Spawn a `target`; fire from band 3 → no kill; from band 0 → kill. Set score to 19,990, kill once → lives +1.
- [ ] **Step 2:** Run smoke. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run smoke and `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit.

---

### Task 9: Effects and quality control

**Files:**
- Create: `src/quality.js`, `src/fx.js`, `tests/quality.test.js`
- Modify: `src/main.js`, `src/player.js`, `src/enemies.js`, `src/world.js`, `index.html`

**Interfaces:**
- Produces:
  - `createQuality(): { level: 0..4, sample(frameMs: number): 0..4 }` — tiers: 0 full; 1 render scale 0.8; 2 bloom at half resolution; 3 particle budget halved; 4 bloom off. Steps down after 90 consecutive samples above 20 ms; steps up after 600 consecutive samples below 14 ms; never moves more than one tier at a time.
  - `createFx(scene, renderer, camera): Fx` with `burst(kind, x, y, z)` where `kind ∈ 'spark'|'explosion'|'bigExplosion'|'pickup'|'shieldBurst'|'bomb'|'gate'`, `trail(x, y, z)`, `shake(amount)`, `flash(amount)`, `applyQuality(level)`, `render(dt)`.
  - Particles: one `THREE.Points` with a 40,000-slot ring buffer; attributes `spawnPos`, `velocity`, `spawnTime`, `life`, `size`, `colorIndex`; motion, drag, gravity and fade computed in the vertex shader from a `uTime` uniform. Additive blending, no depth write. Never uses `CONFIG.signalColor`.
  - `explosion` = debris + sparks + expanding ring mesh (pooled) + flash + shake. `bomb` whites out the screen for a moment.
  - Scanline overlay as a CSS layer in `index.html`.

- [ ] **Step 1: Write failing tests** for `quality.js`

```js
test('stays at 0 on good frames', ...);
test('90 slow frames step down exactly one tier', ...);
test('a single slow frame does not step down', ...);
test('600 fast frames step back up one tier', ...);
test('never goes below 0 or above 4', ...);
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement `quality.js`. Run `npm test`. Expected: PASS.
- [ ] **Step 4:** Implement `fx.js`; call `burst`/`trail`/`shake` from shots, hits, kills, player death and gates; feed frame times into the governor.
- [ ] **Step 5:** Extend the smoke script: trigger 200 `explosion` bursts in one frame → no console error, `__fd.fx.liveParticles() <= 40000`; force `applyQuality(4)` → renders without bloom, no error. Run smoke. Expected: PASS.
- [ ] **Step 6:** Republish. Ask the user: is it dense enough, and can they still see enemy shots and walls?
- [ ] **Step 7:** Commit.

---

### Task 10: Pickups

**Files:**
- Create: `src/pickupstate.js`, `src/pickups.js`, `tests/pickupstate.test.js`
- Modify: `src/main.js`, `src/player.js`, `tools/smoke.mjs`

**Interfaces:**
- Consumes: `CONFIG`, `Enemies.clearVisible`, `Fx.burst`.
- Produces:
  - `createPickupState(): PickupState` with `collect(kind: 'spread'|'rapid'|'shield'|'bomb'|'life'): Effect[]`, `tick(dt)`, `absorbHit(): boolean` (true if the shield took it), `weapon: 'none'|'spread'|'rapid'`, `weaponRemaining: number`, `shield: boolean`.
  - `Effect ∈ 'bomb'|'life'|'shieldBurst'`.
  - `rollDrop(rng, secondsSinceLastDrop: number): 'spread'|'rapid'|'shield'|'bomb'|null` — null unless at least `CONFIG.dropMinGap` s have passed, then `CONFIG.dropChance`; weights spread 4, rapid 4, shield 3, bomb 1.
  - `createPickups(scene): Pickups` with `drop(kind, x, y, z)`, `update(dt, player): string[]` (kinds collected this step; pickups drift toward the player's lane), `reset()`.
  - Spread: five shots, fanning laterally and across the neighbouring bands. Rapid: fire rate ×3. `prize` kills always drop `life`.

- [ ] **Step 1: Write failing tests**

```js
test('weapon pickup lasts CONFIG.pickupSeconds then reverts to none', ...);
test('a new weapon pickup replaces the active one and resets the timer', ...);
test('shield coexists with a weapon pickup', ...);
test('second shield does not stack', ...);
test('absorbHit consumes the shield once', ...);
test('bomb and life return an instant effect and change no timers', ...);
test('rollDrop is always null before dropMinGap', ...);
test('rollDrop rate after the gap is about dropChance over 10000 rolls', ...);
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement `pickupstate.js`. Run `npm test`. Expected: PASS.
- [ ] **Step 4:** Implement `pickups.js` and wire: kills → `rollDrop` → `drop`; collected → `collect` → player fire settings, `clearVisible`, life +1 (capped); `player.hit()` asks `absorbHit()` first and on shield loss calls `clearVisible` near the ship with a `shieldBurst`.
- [ ] **Step 5:** Extend the smoke script: collect `spread`, fire from band 1 at a drone in band 2 → kill. Collect `shield`, collide → lives unchanged, shield gone. Collect `bomb` with five enemies visible → five kills. Run smoke. Expected: PASS.
- [ ] **Step 6:** Commit.

---

### Task 11: HUD, game over, high score

**Files:**
- Create: `src/highscore.js`, `src/hud.js`, `tests/highscore.test.js`
- Modify: `index.html`, `src/main.js`, `tools/smoke.mjs`

**Interfaces:**
- Produces:
  - `loadHighScore(storage): number`, `saveHighScore(storage, score: number): boolean` — key `future-defender.highscore`; `storage` is injected.
  - `createHud(root: HTMLElement): Hud` with `update({score, highScore, lives, level, band, weapon, weaponRemaining, shield})`, `showPause(on)`, `showGameOver({score, highScore, isNew})`, `hide()`.
  - HUD is DOM over the canvas: score and high score top, lives as ship icons, level, altimeter at the left edge with four steps in `CONFIG.bandColors` and a marker for the ship, active pickup with a draining bar.
  - Game over: score, high score, "NEW HIGH SCORE" when applicable, any key/button returns to the title after a 1 s lockout.

- [ ] **Step 1: Write failing tests** *(Review Focus 4)*

```js
test('missing key gives 0', ...);
test('non-numeric, negative, NaN and Infinity values give 0', ...);
test('storage whose getItem throws gives 0', ...);
test('storage that is null or undefined gives 0', ...);
test('saveHighScore returns false and does not throw when setItem throws', ...);
test('round trip stores and loads an integer', ...);
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement `highscore.js`. Run `npm test`. Expected: PASS.
- [ ] **Step 4:** Implement `hud.js`, pause overlay and game over flow.
- [ ] **Step 5:** Extend the smoke script: run with `localStorage` replaced by a throwing proxy (`addInitScript`) → game reaches `'play'` and `'gameover'` without console errors; altimeter marker moves when the band changes. Run smoke. Expected: PASS.
- [ ] **Step 6:** Commit.

---

### Task 12: Audio

**Files:**
- Create: `src/audio.js`
- Modify: `src/main.js`, `src/input.js` (mute edge), `tools/smoke.mjs`

**Interfaces:**
- Produces: `createAudio(): Audio` with `unlock(): Promise<boolean>` (creates/resumes the `AudioContext`; resolves false on refusal, never throws), `sfx(name)` where `name ∈ 'shot'|'hit'|'explosion'|'bigExplosion'|'pickup'|'shield'|'bomb'|'life'|'playerDeath'|'wallWarning'|'beep'|'loadNoise'`, `music.start()`, `music.stop()`, `music.setLevel(level)` (tempo rises with level, capped), `setMuted(on)`, `muted`.
- All sound synthesised: oscillators, noise buffers, envelopes; a step-sequenced bassline with a simple arpeggio. `shot` is rate-limited so Rapid does not clip. Every method is a no-op before `unlock()` succeeds.

- [ ] **Step 1: Extend the smoke script:** before any interaction `__fd.audio.state()` is not `'running'`; calling every `sfx` name before unlock throws nothing; after a key press it is `'running'`; `M` toggles `muted`.
- [ ] **Step 2:** Run smoke. Expected: FAIL.
- [ ] **Step 3:** Implement and wire to game events; `wallWarning` fires when a `wall` row is `CONFIG.minReactionSeconds` away.
- [ ] **Step 4:** Run smoke. Expected: PASS.
- [ ] **Step 5:** Commit.

---

### Task 13: Title screen

**Files:**
- Create: `src/title.js`
- Modify: `src/main.js`, `index.html`, `tools/smoke.mjs`

**Interfaces:**
- Consumes: `Audio.unlock`, `Audio.sfx`, `Fx`, `loadHighScore`.
- Produces: `createTitle(renderer, audio): Title` with `start()`, `update(dt)`, `render()`, `onStart: () => void`, `dispose()`.
- Sequence:
  1. **Boot** — rendered into a low-resolution canvas texture (256×192) with a chunky bitmap font defined in code and a garish border. Exact copy, typed out line by line:
     ```
      ** KOSMOTRON 16 HOME COMPUTER **
      16K RAM OK
      READY
      > LOAD "FUTURE DEFENDER"
     ```
     The last line waits with a blinking cursor and the hint `PRESS ANY KEY`. Below it, small: `KEYBOARD OR GAMEPAD REQUIRED`.
  2. **Load** — first key, click or pad button calls `audio.unlock()`, then shows `SEARCHING... FOUND` and `LOADING` with a filling `▒░` bar, border loading stripes, `beep` and `loadNoise`.
  3. **Transform** — the picture tears horizontally, pixels scatter as particles and reassemble into the chrome **FUTURE DEFENDER** logo over the neon horizon and oversized sun.
  4. **Logo** — `PRESS FIRE TO START`, controls table from the spec, high score. Fire calls `onStart`.
- The boot texture is shown through a full-screen CRT shader (barrel curvature, chromatic fringing, scanlines, flicker, vignette). The shader is removed at the end of step 3 and never used in play.
- Returning from game over enters at step 4, not step 1.

- [ ] **Step 1: Extend the smoke script:** on load the state is `'boot'`; a key press leads to `'title'` within 12 s and then fire leads to `'play'`; `__fd.crtActive()` is true during boot and false in play; the page text contains `KOSMOTRON 16` via `__fd.title.lines()`.
- [ ] **Step 2:** Run smoke. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run smoke and `npm test`. Expected: PASS.
- [ ] **Step 5:** Republish. Ask the user to watch the boot sequence.
- [ ] **Step 6:** Commit.

---

### Task 14: Tuning, verification, release

**Files:**
- Modify: `src/config.js`, `README.md`, anything the pass turns up

- [ ] **Step 1:** Run `npm test` and `npm run smoke`. Expected: all PASS.
- [ ] **Step 2:** Walk through the spec's §13 checklist item by item and record each result in `README.md` under "Verification", including whether the gamepad works inside the artifact frame (needs the user's report).
- [ ] **Step 3:** Readability pass: with Rapid active in the densest wave at level 15, capture a screenshot via the smoke script and confirm enemy shots and walls are visible. Adjust particle alpha, signal colour or render order in `CONFIG` if not.
- [ ] **Step 4:** Balance pass on `CONFIG` from the user's play reports: movement, spawn density, drop rate, life thresholds.
- [ ] **Step 5:** Finalise `README.md`: what it is, controls, how to run tests and smoke, file overview, known limits (no touch, local high score, gamepad status), licence line per the user's choice.
- [ ] **Step 6:** Republish the complete artifact (replace mode, shipping `index.html` and `src/` only). Commit.
