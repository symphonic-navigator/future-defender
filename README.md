# Future Defender

**[Play it on itch.io](https://symphonic-navigator.itch.io/future-defender)**

An endless behind-the-ship rail shooter in three.js, in the spirit of *Zaxxon* (1982) and dressed as
mid-80s TV sci-fi. A Tidesson Communications experiment: specified in conversation, built as a Claude artifact.

The ship flies forward on its own. You only strafe left/right and up/down, and the ship banks into the
movement. The world is built in **four altitude bands**; shots fly straight ahead at the height they were
fired from, so altitude is both aiming and dodging. No band is ever safe for long.

## Visual style

The look is settled: flat-shaded low-poly shapes, neon band colours, bloom, scanlines and the striped synthwave sun.
New content is built in this style; it is not to be made more elaborate.

## Controls

| Action | Keyboard | Gamepad |
|--------|----------|---------|
| Move | WASD or arrow keys | Left stick or D-pad |
| Fire | Space (hold) | A / right trigger (hold) |
| Afterburner | Tab (hold) | B or X (hold) |
| Brake | Left Shift (hold) | L2 (hold) |
| Pause | Esc or P | Start |
| Resume | any key | any button |
| Main menu | pause again, then confirm with pause | Start again, then confirm with Start |
| Start | Space or a mouse click | A / right trigger |
| Skip the loading sequence | any key | any button |
| Copy your score to brag | C (title or game over) | — |
| Mute / volume | M / - and + (both are remembered) | — |
| Debug menu (not in the release build) | F2 | — |

Keyboard and gamepad work at the same time. The game pauses when it loses the focus, for example after a click beside the embedded game.

### Phones and tablets

Hold the device sideways. One thumb flies: the stick appears wherever it touches the left half. The other thumb has
**BURN** (afterburner) and **BRAKE**, and can roll from one to the other. The ship fires by itself. The pause button is at
the top; every menu has buttons, so no key is ever needed.

**OPTIONS** (title and pause menu) sets volume, graphics, autofire (off adds a FIRE button), sensitivity, control size,
the side of the stick, fullscreen on start, and a frame-rate display. All of it is remembered.

The controls follow whatever is being used: a key press or a gamepad button hides them, a finger brings them back.

## Rules in short

- Three ships, each with a **regenerating shield** of three points. A hit from an enemy or its fire costs one point;
  crashing into a wall or a building drains the whole shield. After three seconds without a hit the shield recharges
  one point every 2.5 s. Only a hit with the shield down costs a ship, followed by two seconds of invulnerability.
  No continues, no progression.
- Enemies shoot back from the first level: drones fire once as they close in (more of them the higher the level),
  weavers fire steadily, gunships join from level 3.
- Each completed section (about 20 s) raises the level: more enemies, more speed (capped at 2.25x), and
  +10 % score per kill.
- Ground targets are worth more than air targets and can only be hit from the lowest band.
- Extra ships at 20,000 points, then at gaps growing by 1.6x, plus a rare 1-UP from a prize target hidden
  behind a wall. Five ships at most.
- After every round of Metro, Wasteland and Ocean comes a **deep-space interlude**: no walls, just waves. Destroy
  25 enemies within 30 seconds (30 in the second interlude, 35 from the third on) to call the **boss**; the HUD counts kills and time. Too few kills and no boss: the
  banner tells you how close you were. Beat the boss within 20 seconds and you keep **Spread** or **Rapid** until you
  lose a ship or reach the next interlude. Either way, a hyperjump takes you back to the sectors.
- **Brag links**: press C on the title or game-over screen to copy a link with your last run. Opening it shows the
  score with a checksum. That is a seal for fun among friends, not anti-cheat: the key is in the source. Embedded in
  another page (itch.io), or in a build with a project page address, C copies the score as text plus that address instead.
- **F2** opens a debug menu (development page only) to jump to any sector, deep space or the boss. Cheats switch off the high score for the run.
- **Afterburner** (hold): 2.2x forward speed within 0.1 s, and **no steering** at all until it has died down. The
  engines flare with shock diamonds and the camera falls back while it burns. Letting go takes about 0.3 s to slow down. Every unit flown on top of normal speed scores a point.
- **Brake capacitor** (hold): 0.4x forward speed, for pulling up in front of a wall. Empty after 1.2 s, 14 s to refill,
  and once empty it needs the button released first.
- **Escapes cost points**: every flying enemy that gets past you takes 20 % of its value off your score (never below
  zero), with a red flash on the horizon.
- **Weather** (from level 3 on, now and then, announced two seconds ahead): fog banks in the city, sandstorms in the
  wasteland, typhoons with lightning at sea. Enemies and ground targets fade into it; walls, energy grids, gap frames
  and enemy fire always shine through, so weather never makes a wall unfair.
- **Chains**: wipe out a whole formation and the chain grows; let one member slip past or lose a ship and it breaks.
  Every third formation in a row earns a power-up. The chain is shown under the score.
- **Bonus gates**: now and then the upper gap of a two-gap wall blinks white. Fly through it for a random power-up.
- **Head-up display around the ship**: brake capacitor as the left half arc, shield as the right one (both blink red
  when low), active weapons as stacked arcs on top (the kept boss weapon glows white), the chain at the bottom, and
  the altimeter as a bar beside the brake.
- **Spread and rapid stack**: both at once give a fast fan; each runs on its own timer.
- Pickups drop from kills now and then: **Spread**, **Rapid**, **Shield** (refills it at once), **Smart Bomb**.
- The track generator never parks a building or ground target behind a gap with no way past it, with extra reaction
  time behind walls, which hide what stands behind them. This holds across section seams too.
- Pulling the controller mid-flight pauses the game; the unplugged pad's last stick and trigger state is ignored.
- Three sectors alternate: Metro, Wasteland, Ocean.
- Everything that can kill you is drawn in one reserved hot-pink signal colour, on top of all effects.

## Resolution and FSR

The canvas always has the full resolution (up to 2 device pixels per CSS pixel; phones and tablets at most 2.5 million
pixels). When frames take too long, only the scene and its bloom are drawn smaller, and **FSR 1** (`src/fsr.js`, taken over
from [Seraphfall](https://github.com/symphonic-navigator/seraphfall)) brings the picture back up:

| Tier | Render scale | Bloom | Particles | |
|------|--------------|-------|-----------|-|
| 0 | 100 % | full | full | desktops start here; `GRAPHICS: HIGH` |
| 1 | 77 % | full | full | best tier phones and tablets climb to |
| 2 | 67 % | half size | full | phones and tablets start here; `GRAPHICS: MEDIUM` |
| 3 | 59 % | half size | half | |
| 4 | 50 % | off | half | `GRAPHICS: LOW` |

- FSR needs an antialiased source, so the scene is drawn with 4x MSAA below 100 %.
- The bloom's blur levels are weighted by its size, so the glow stays about as wide at every tier.
- If even tier 4 is no faster, something else is the limit (a battery saver at 30 Hz, for example), and the better picture
  comes back.
- `?up=smooth` replaces FSR by plain bilinear scaling, to compare. In one frozen frame the contrast between neighbouring
  pixels, relative to 100 %, was 0.96 with FSR and 0.83 without at tier 2.

## Project layout

```
index.html            page shell, import map, HUD and overlays
src/
  config.js           every tuning number
  rules.js            difficulty, score, extra lives          (pure)
  trackgen.js         endless section generator               (pure)
  collide.js          bands and box tests                     (pure)
  pickupstate.js      pickup timers, stacking, drop roll      (pure)
  inputmerge.js       keyboard + gamepad + touch -> one input (pure)
  touchmath.js        layout and stick geometry for touch     (pure)
  quality.js          frame-time governor                     (pure)
  highscore.js        guarded high-score storage              (pure)
  settings.js         guarded audio and options storage       (pure)
  timestep.js         display frame -> simulation steps       (pure)
  gfx.js              geometry and material helpers
  main.js             boot, state machine, fixed-step loop
  input.js            listeners and gamepad polling
  touch.js            on-screen stick and buttons
  player.js           ship, movement, banking, shots, lives
  world.js            sky, ground, sections, collision
  enemies.js          enemies, their shots, flak
  pickups.js          pickups as world objects
  fx.js               GPU particles, rings, shake, bloom
  fsr.js              FSR 1 upscaling, last pass of the picture
  audio.js            Web Audio synth and music
  hud.js              DOM HUD
  title.js            Kosmotron 16 boot, CRT shader, logo
tests/                node --test, one file per pure module
tools/build.mjs       release build: bundled game and ZIP for itch.io
tools/release.mjs     release page and version-tag check      (pure)
tools/smoke.mjs       headless-browser smoke test
tools/smoke-touch.mjs the same for phones: touch, menus, small screens, FSR
tools/smokekit.mjs    shared by both smoke tests
licenses/             licence of the FSR port
.github/workflows/    CI: tests, ZIP, GitHub release per version tag
docs/superpowers/     design spec and implementation plan
```

Pure modules import neither three.js nor the DOM. Positions are logical: `z` grows forward, and everything
is drawn relative to the ship (floating origin), so a long run does not lose float precision.

## Development

```bash
npm install
npx playwright install chromium-headless-shell   # once
npm test            # unit tests for the pure modules
npm run smoke       # drives the real page in headless Chromium; add `-- --shots` for screenshots
npm run build       # release build: dist/web and dist/future-defender-<version>.zip
npm run smoke:touch # phone side: real multi-touch events on emulated phones and a tablet
npm run smoke:dist  # the same smoke tests against the release build, also smoke:touch:dist
```

Development needs no build step. The development page loads three.js 0.170.0 from jsDelivr through an import map; the smoke
test maps that URL to `node_modules/three`. To play locally, serve the folder with any static file server.

`window.__fd` is the debug handle (`__fd.startRun(seed, opts)`, `__fd.warp(section)`, `__fd.collect(kind)`,
`__fd.step(seconds)` ...). It is what the smoke test drives.

## Release

The ZIP contains everything the game needs (three.js, the fonts, all licences) and makes no request to other servers.
A version tag releases it:

```bash
npm version 1.0.0            # sets the version, commits, tags v1.0.0
git push --follow-tags       # CI tests, builds and attaches the ZIP to the GitHub release
```

CI refuses a tag that does not match `package.json`. Every pull request and push to `master` also builds the ZIP and
keeps it as a workflow artifact. Copied scores carry the address of the itch.io page, which is `homepage` in
`package.json`.

On itch.io: kind of project *HTML*, upload the ZIP, tick *This file will be played in the browser*, viewport
960 x 540 with the fullscreen button on, *Mobile friendly* on with orientation *Landscape*.

## Verification

Checked automatically (unit tests for the pure modules, smoke checks against the sources and the release build):

- boots to the Kosmotron screen, loads, reaches the logo, starts on fire; CRT shader only before the logo
- audio silent before the first interaction, running after; mute works
- movement, corridor limits, banking; a held key is cleared on blur; a quick tap still registers
- embedded from another origin: losing the focus pauses, a score can still be copied
- the release build loads nothing from other servers
- a 5-second frame gap is clamped; a hidden tab pauses; the ship stays on screen from 400x900 to 2400x600
- **no safe altitude:** parking in any of the four bands through a fortress section crashes;
  flying through the gap centres never does
- shots only hit in their own band; ground targets only from the deck; score and extra-life rules
- all pickups; 200 simultaneous explosions stay inside the particle pool; lowest quality tier renders
- touch: steering with one thumb while the other brakes, autofire, swapped sides, every menu without keys; title, options,
  pause and game over fit down to 568x320; turning the phone upright pauses
- game over, high score, return to the logo; the game runs with `localStorage` or the Gamepad API blocked
- a 150-second unattended run across seven-plus levels stays healthy

Not verifiable in the headless environment, to be confirmed by playing:

- [ ] gamepad inside the artifact frame (the sandbox may block the Gamepad API; keyboard always works)
- [ ] frame rate and automatic quality steps on real hardware
- [ ] frame rate, heat and feel of the touch controls on real phones
- [ ] readability at full effect density, and overall balance
- [ ] how it sounds

## Known limits

- iPhones have no fullscreen for web pages, and their mute switch also silences the game.
- Phones have to be held sideways.
- The high score lives in the browser's local storage, per viewer; it can be lost.
- Audio unlocks on the first key press or click. A gamepad button alone does not count as a user
  gesture in most browsers.
- The simulation takes at most 1/120 s per step and always covers the whole display frame, so motion is even at any
  refresh rate; runs are therefore not bit-for-bit repeatable across displays.

## Licence

Apache License 2.0, see [LICENSE](LICENSE). `src/fsr.js` is ported from AMD FidelityFX Super Resolution 1.0
([MIT](licenses/FSR1-LICENSE.txt)).
