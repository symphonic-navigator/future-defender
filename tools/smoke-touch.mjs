// Headless smoke test of the phone side: touch controls, menus without keys, small screens, FSR.
// Fingers are real touch events from the browser's debugging protocol, so several can be down at once.
import { check, finish, open, shot } from './smokekit.mjs';

const phone = (width, height, more = {}) => ({ viewport: { width, height }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, ...more });

/** Fingers on the page: down/move/up by name. */
async function hand(page) {
  const cdp = await page.context().newCDPSession(page);
  const down = new Map();
  const ids = new Map();
  const points = (names) => names.map((name) => ({ ...down.get(name), id: ids.get(name) }));
  const send = (type, names = [...down.keys()]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points(names) });
  return {
    async down(name, x, y) { if (!ids.has(name)) ids.set(name, ids.size + 1); down.set(name, { x, y }); await send('touchStart'); },
    async move(name, x, y) { down.set(name, { x, y }); await send('touchMove'); },
    async up(name) { await send('touchEnd', [name]); down.delete(name); },   // the points of a touchEnd are the fingers that lift
  };
}

try {
  let { page, errors } = await open(null, phone(844, 390));
  const fd = (fn, arg) => page.evaluate(fn, arg);
  const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 30000 }).then(() => true, () => false);
  const button = (name) => page.locator(`[data-ui="${name}"]:visible`).first().tap();
  const visible = (selector) => page.locator(selector).first().isVisible();
  /** Everything matched is inside the window and big enough for a finger. */
  const fits = (selector, min = 0) => fd(([sel, m]) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed')
    .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || r.width < m || r.height < m); })
    .map((e) => `${e.id || e.className}: ${e.textContent.slice(0, 30)}`), [selector, min]);
  let k;

  // ---------------------------------------------------------------- start
  check('a phone gets the touch prompts from the start', await fd(() => __fd.touching && __fd.title.touch));
  k = await fd(() => __fd.fx.info());
  check('a phone renders small and FSR fills the canvas', k.tier === 2 && k.upscaler === 'fsr' && k.canvas[0] === 1688 && k.canvas[1] === 780 && k.scene[0] === Math.round(1688 * 0.67) && k.samples === 4, JSON.stringify(k));
  await until(() => __fd.title.lines().join().includes('LOAD "FUTURE DEFENDER"'));
  await shot(page, 'touch-1-boot');
  await page.touchscreen.tap(400, 200);
  check('a tap loads the game', await until(() => __fd.title.phase !== 'boot'));
  check('a tap switches the sound on', await until(() => __fd.audio.state() === 'running'));
  await page.touchscreen.tap(400, 200);
  check('a second tap skips the loading sequence', await until(() => __fd.state === 'title'));
  await page.waitForTimeout(500);
  check('the title names no keys', !/WASD|SPACE|PRESS|C: COPY/.test(await page.locator('#title-ui').innerText()), await page.locator('#title-ui').innerText());
  for (const [w, h] of [[844, 390], [667, 331], [568, 320]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(150);
    k = [...await fits('#title-ui .pix, #title-ui .btn'), ...await fits('#title-ui .btn', 44)];
    check(`the title fits ${w}x${h}`, k.length === 0, k.join(' | '));
    await button('options');
    k = [...await fits('#options .pix'), ...await fits('#options .btn', 44)];
    check(`the options fit ${w}x${h}`, await visible('#options') && k.length === 0, k.join(' | '));
    if (w === 568) await shot(page, 'touch-3-options-small');
    await button('options-close');
  }
  await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(150);
  await shot(page, 'touch-2-title');

  // ---------------------------------------------------------------- options
  await button('options');
  check('buttons do not start the game', await fd(() => __fd.state) === 'title');
  await button('volume-down');
  check('volume by touch', await fd(() => __fd.audio.volume === 9 && /9 \/ 10/.test(document.getElementById('opt-volume').textContent)));
  await page.locator('[data-option="fps"]').tap();
  await page.locator('[data-option="graphics"]').tap();
  check('options are stored', await fd(() => { const o = JSON.parse(localStorage.getItem('future-defender.options')); return o.fps === true && o.graphics === 'HIGH'; }));
  check('graphics HIGH renders at full resolution, without FSR', await fd(() => { const i = __fd.fx.info(); return i.tier === 0 && i.upscaler === 'native' && i.scene[0] === i.canvas[0]; }));
  await page.locator('[data-option="graphics"]').tap(); await page.locator('[data-option="graphics"]').tap();
  check('graphics LOW renders at half resolution', await fd(() => { const i = __fd.fx.info(); return i.tier === 4 && i.scene[0] * 2 === i.canvas[0]; }));
  await page.locator('[data-option="graphics"]').tap();
  check('the frame rate shows', await until(() => /FPS/.test(document.getElementById('fps').textContent)));
  await page.locator('[data-option="fps"]').tap();
  await button('options-close');
  await page.waitForTimeout(400);
  check('closing the options stays on the title', await fd(() => __fd.state) === 'title');

  // ---------------------------------------------------------------- play
  // fewer pixels from here on: the software renderer would spend minutes on a real phone's resolution
  check('no console errors in the menus', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();
  ({ page, errors } = await open(null, phone(844, 390, { deviceScaleFactor: 1 })));
  await fd(() => __fd.toTitle());
  await until(() => __fd.G.stateT > 0.5);
  await page.touchscreen.tap(420, 100);
  check('a tap starts the game', await until(() => __fd.state === 'play'));
  await fd(() => { __fd.manual = true; __fd.startRun(1, { empty: true, invincible: true }); });
  const h = await hand(page);
  const at = await fd(() => __fd.touch.layout());
  check('autofire: the ship fires by itself', await fd(() => { __fd.step(1); return __fd.debug.shotsFired; }) >= 5);
  await h.down('left', 150, 250);
  await h.move('left', 240, 250);
  k = await fd(() => { const x = __fd.player.position.x; __fd.step(0.5); return { dx: __fd.player.position.x - x, inp: __fd.input.poll() }; });
  check('the stick appears under the thumb and steers right', k.dx > 5 && k.inp.x > 0.99 && Math.abs(k.inp.y) < 0.01, JSON.stringify(k));
  await h.move('left', 175, 190);
  k = await fd(() => __fd.input.poll());
  check('pushing the stick up climbs', k.y > 0.9, JSON.stringify(k));
  await h.down('right', at.buttons.brake.x, at.buttons.brake.y);
  k = await fd(() => __fd.input.poll());
  check('steering and braking at the same time', k.brake && !k.boost && k.y > 0.9, JSON.stringify(k));
  await fd(() => { __fd.step(0.3); __fd.frame(16); });
  await shot(page, 'touch-4-play');
  await h.move('right', at.buttons.boost.x, at.buttons.boost.y);
  k = await fd(() => __fd.input.poll());
  check('the thumb rolls from the brake to the afterburner', k.boost && !k.brake, JSON.stringify(k));
  await h.up('left');
  k = await fd(() => __fd.input.poll());
  check('lifting one thumb leaves the other alone', k.boost && k.x === 0 && k.y === 0, JSON.stringify(k));
  await h.up('right');
  check('lifting the thumb lets go', await fd(() => { const i = __fd.input.poll(); return !i.boost && !i.brake; }));
  k = await fits('#touch .pad, #touch .stick, #touch .btn');
  check('the controls are on the screen', k.length === 0, k.join(' | '));
  k = await fd(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect(), p = box('#touch-pause');
    return ['#hiscore', '#hud-right', '#hud-score'].filter((s) => { const r = box(s); return p.left < r.right && p.right > r.left && p.top < r.bottom && p.bottom > r.top; });
  });
  check('the pause button covers no display', k.length === 0, k.join(' '));

  // ---------------------------------------------------------------- pause
  await h.down('left', 150, 250); await h.move('left', 240, 250);
  await button('pause');
  check('the pause button pauses', await fd(() => __fd.state) === 'pause');
  await h.up('left');
  await fd(() => { __fd.manual = false; });
  await page.touchscreen.tap(420, 30);
  await page.waitForTimeout(400);
  check('a tap beside the buttons does not end the pause', await fd(() => __fd.state) === 'pause');
  k = [...await fits('#pause .big, #pause .pix'), ...await fits('#pause .btn', 44)];
  check('the pause menu fits', k.length === 0, k.join(' | '));
  await shot(page, 'touch-5-pause');
  await button('resume');
  check('resume flies on, with the thumb of before forgotten', await fd(() => __fd.state === 'play' && __fd.input.poll().x === 0));
  await button('pause');
  await button('quit');
  check('the main menu asks first', await visible('#quit-ask'));
  await button('resume');
  check('keep flying', await fd(() => __fd.state) === 'play');
  await fd(() => { __fd.score = 4321; });
  await button('pause'); await button('quit'); await button('quit-yes');
  check('ending the run leads to the title', await fd(() => __fd.state) === 'title');
  await fd(() => { __fd.G.lastRun = { score: 4321, level: 2, date: new Date() }; });
  await button('copy');
  check('the last score can be copied by touch', await until(() => /COPIED/.test(document.getElementById('toast').textContent)));

  // ---------------------------------------------------------------- without autofire, stick on the right
  await fd(() => { __fd.manual = true; __fd.options.autofire = false; __fd.options.swap = true; __fd.startRun(1, { empty: true }); __fd.touch.relayout(); });
  const swapped = await fd(() => __fd.touch.layout());
  check('without autofire the ship holds its fire', await fd(() => { __fd.step(1); return __fd.debug.shotsFired; }) === 0);
  await h.down('left', swapped.buttons.fire.x, swapped.buttons.fire.y);
  await h.down('right', 700, 250); await h.move('right', 610, 250);
  k = await fd(() => __fd.input.poll());
  check('fire button on the left, stick on the right', k.fire && k.x < -0.99 && swapped.buttons.fire.x < 422, JSON.stringify(k));
  await h.up('left'); await h.up('right');
  await fd(() => { __fd.options.autofire = true; __fd.options.swap = false; __fd.touch.relayout(); });

  // ---------------------------------------------------------------- game over
  await fd(() => { __fd.options.autofire = false; __fd.startRun(1, { empty: true }); __fd.player.lives = 1; __fd.pickupState.absorbHit(true); });
  await h.down('left', 150, 250);   // still steering when it ends
  await fd(() => { __fd.spawn('drone', 6, __fd.player.band, __fd.player.position.x); __fd.step(0.5); __fd.frame(16); __fd.manual = false; });
  check('the run ends', await fd(() => __fd.state) === 'gameover');
  await until(() => document.getElementById('go-continue').style.visibility === 'visible');
  await h.up('left');
  await page.waitForTimeout(400);
  check('letting go of the stick does not skip the score', await fd(() => __fd.state) === 'gameover');
  k = [...await fits('#gameover .big, #gameover .pix'), ...await fits('#gameover .btn', 44)];
  check('the game-over screen fits', k.length === 0, k.join(' | '));
  await shot(page, 'touch-6-gameover');
  await page.touchscreen.tap(420, 30);
  check('a tap continues to the title', await until(() => __fd.state === 'title'));

  // ---------------------------------------------------------------- turning the phone, changing the device
  await fd(() => __fd.startRun(1, { empty: true }));
  check('starting by tap went fullscreen', await fd(() => !!document.fullscreenElement));
  await fd(() => document.exitFullscreen());   // the browser refuses to resize a fullscreen window
  check('leaving fullscreen in flight pauses', await until(() => !document.fullscreenElement && __fd.state === 'pause'));
  await fd(() => __fd.setState('play'));
  await page.setViewportSize({ width: 390, height: 844 });
  check('held upright the game pauses and asks to turn the phone', await until(() => __fd.state === 'pause') && await visible('#rotate'));
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(200);
  check('turned back, the pause menu is there', !(await visible('#rotate')) && await visible('#pause .btn'));
  await page.keyboard.press('KeyW');
  check('a connected keyboard takes over: the on-screen controls go', await until(() => __fd.state === 'play' && !__fd.touching) && !(await visible('#touch')));
  await page.touchscreen.tap(200, 200);
  check('a finger brings them back', await fd(() => __fd.touching) && await visible('#touch'));

  // ---------------------------------------------------------------- FSR
  k = await fd(() => {
    __fd.manual = true; __fd.startRun(1, { invincible: true }); __fd.warp(1); __fd.step(4);
    const out = {};
    for (const [tier, up] of [[2, 'fsr'], [2, 'smooth'], [4, 'fsr'], [0, 'fsr'], [2, 'fsr']]) { __fd.fx.setUpscaler(up); __fd.fx.applyQuality(tier); __fd.frame(16); __fd.frame(16); out[`${tier}${up}`] = __fd.snapshotColors(); }
    return out;
  });
  check('every way to the screen shows a picture', Object.values(k).every((n) => n > 3), JSON.stringify(k));
  await shot(page, 'touch-7-fsr');
  check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();

  // ---------------------------------------------------------------- a tablet, and a desktop with a touch screen
  const tablet = await open(null, phone(1366, 1024, { deviceScaleFactor: 2 }));
  k = await tablet.page.evaluate(() => __fd.fx.info());
  check('a large tablet does not render more pixels than it can handle', k.canvas[0] * k.canvas[1] < 2.6e6 && k.canvas[0] >= 1366, JSON.stringify(k));
  await tablet.page.close();
  const desk = await open();
  k = await desk.page.evaluate(() => ({ touching: __fd.touching, tier: __fd.fx.info().tier, up: __fd.fx.info().upscaler }));
  check('a desktop starts without touch controls at full resolution', !k.touching && k.tier === 0 && k.up === 'native' && desk.errors.length === 0, JSON.stringify(k));
  await desk.page.close();
} catch (e) {
  check('smoke script ran to the end', false, String(e.stack || e));
}
await finish();
