// Headless smoke test: serves the project, maps the CDN to node_modules, drives the game
// through its debug handle (window.__fd) and fails on any console or page error.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = process.argv.includes('--dist');   // test the release build instead of the sources
const ROOT = DIST ? path.join(PROJECT, 'dist/web') : PROJECT;
const SHOTS = process.argv.includes('--shots');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/';

const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]);
  if (rel === '/portal') {   // a page that embeds the game from another origin, the way itch.io does
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(`<body style="margin:0"><iframe src="${URL_}" width="960" height="540" style="border:0"></iframe><button id="outside">outside</button></body>`);
    return;
  }
  const file = path.join(ROOT, rel === '/' ? 'index.html' : rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL_ = `http://127.0.0.1:${server.address().port}/`;

const launchArgs = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=user-gesture-required'];
let browser;
try { browser = await chromium.launch({ args: launchArgs }); }
catch { browser = await chromium.launch({ channel: 'chrome', args: launchArgs }); }

let failed = 0;
const external = new Set();   // requests that left our own server
const results = [];
function check(name, ok, detail = '') {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  — ${detail}`}`);
  if (!ok) failed++;
}

async function open(init) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED|ERR_ABORTED|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.route(`${CDN}**`, (route) => {
    const file = path.join(PROJECT, 'node_modules/three', route.request().url().slice(CDN.length));
    if (!fs.existsSync(file)) return route.abort();
    route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(file) });
  });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  page.on('request', (req) => { if (!req.url().startsWith(URL_) && /^http/.test(req.url())) external.add(req.url()); });
  if (init) await page.addInitScript(init);
  await page.goto(URL_);
  await page.waitForFunction(() => window.__fd && window.__fd.ready === true, null, { timeout: 15000 }).catch(() => {});
  return { page, errors, context };
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(PROJECT, `smoke-${name}.png`) }); };
const fd = (page, fn, arg) => page.evaluate(fn, arg);

try {
  // ---------------------------------------------------------------- boot / title
  const { page, errors } = await open();
  check('page boots and exposes __fd', await fd(page, () => !!(window.__fd && window.__fd.ready)));
  check('initial state is boot', await fd(page, () => __fd.state) === 'boot');
  check('CRT is active during boot', await fd(page, () => __fd.crtActive()) === true);
  await page.waitForTimeout(2500);
  check('boot text names the Kosmotron 16', await fd(page, () => __fd.title.lines().join('\n').includes('KOSMOTRON 16')));
  check('audio is silent before interaction', await fd(page, () => __fd.audio.state()) !== 'running');
  check('sfx before unlock do not throw', await fd(page, () => { for (const n of ['shot', 'hit', 'explosion', 'bigExplosion', 'pickup', 'shield', 'bomb', 'life', 'playerDeath', 'wallWarning', 'beep', 'loadNoise']) __fd.audio.sfx(n); return true; }));
  await shot(page, '1-boot');
  await page.keyboard.press('Enter');
  const loading = await page.waitForFunction(() => __fd.title.lines().join('\n').includes('LOADING \u2592\u2592'), null, { timeout: 12000 }).then(() => true, () => false);
  await shot(page, '2-loading');
  check('boot text shows the load line', loading);
  const toTitle = await page.waitForFunction(() => __fd.state === 'title', null, { timeout: 12000 }).then(() => true, () => false);
  check('key press leads to title within 12 s', toTitle);
  check('audio runs after interaction', await fd(page, () => __fd.audio.state()) === 'running');
  check('CRT is off on the logo screen', await fd(page, () => __fd.crtActive()) === false);
  await page.waitForTimeout(600);
  await shot(page, '3-title');
  await page.keyboard.down('Space');
  const toPlay = await page.waitForFunction(() => __fd.state === 'play', null, { timeout: 4000 }).then(() => true, () => false);
  await page.keyboard.up('Space');
  check('fire starts the game', toPlay);
  check('canvas is not blank', await fd(page, () => __fd.snapshotColors()) > 3);

  // ---------------------------------------------------------------- movement
  await fd(page, () => { __fd.manual = true; __fd.startRun(1, { empty: true }); });
  let a = await fd(page, () => ({ ...__fd.player.position }));
  await page.keyboard.down('KeyD');
  await fd(page, () => __fd.step(1));
  let b = await fd(page, () => ({ ...__fd.player.position, W: __fd.CONFIG.corridorHalfWidth, v: __fd.CONFIG.baseSpeed }));
  check('holding D moves right inside the corridor', b.x > a.x + 5 && b.x <= b.W + 1e-6, JSON.stringify(b));
  check('ship advances at base speed', Math.abs(b.z - a.z - b.v) < b.v * 0.05, `${b.z - a.z}`);
  await fd(page, () => __fd.step(3));
  check('ship stops at the corridor edge', await fd(page, () => __fd.player.position.x <= __fd.CONFIG.corridorHalfWidth + 1e-6));
  check('ship banks into the strafe', await fd(page, () => Math.abs(__fd.player.roll) > 0.3));
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  check('blur clears held keys', await fd(page, () => __fd.input.poll().x) === 0);
  await page.keyboard.up('KeyD');
  check('losing the focus pauses the game', await fd(page, () => __fd.state) === 'pause');
  await fd(page, () => __fd.setState('play'));
  const band0 = await fd(page, () => __fd.player.band);
  await page.keyboard.down('KeyW');
  await fd(page, () => __fd.step(1.2));
  await page.keyboard.up('KeyW');
  check('holding W raises the band', await fd(page, () => __fd.player.band) > band0);

  // ---------------------------------------------------------------- loop robustness
  a = await fd(page, () => __fd.player.position.z);
  await fd(page, () => { __fd.manual = false; __fd.frame(5000); __fd.manual = true; });
  b = await fd(page, () => ({ z: __fd.player.position.z, max: __fd.CONFIG.maxFrameDt * __fd.CONFIG.baseSpeed * 2.3 }));
  check('a 5 s frame gap is clamped', b.z - a <= b.max, `${b.z - a}`);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  check('hidden tab pauses the game', await fd(page, () => __fd.state) === 'pause');
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); __fd.setState('play'); });
  for (const [w, h] of [[400, 900], [2400, 600], [1280, 720]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(150);
    check(`corridor stays on screen at ${w}x${h}`, await fd(page, () => __fd.corridorOnScreen()));
  }

  // ---------------------------------------------------------------- world: no safe altitude
  for (let band = 0; band < 4; band++) {
    const hits = await fd(page, (band) => {
      __fd.startRun(1, { noSpawns: true, invincible: true });
      __fd.warp(1);
      __fd.player.teleport(0, (band + 0.5) * __fd.CONFIG.bandHeight);
      __fd.step(21);
      return __fd.debug.rowHits + __fd.debug.structHits;
    }, band);
    check(`parking in band ${band} through a fortress section crashes`, hits > 0, `hits ${hits}`);
  }
  const path_ = await fd(page, () => {
    __fd.startRun(1, { noSpawns: true, invincible: true, noStructures: true });
    __fd.warp(1);
    const H = __fd.CONFIG.bandHeight;
    let rows = 0;
    for (let i = 0; i < 21 * 20; i++) {
      const next = __fd.world.activeRows().find((r) => r.z > __fd.player.position.z - 4);
      if (next) { __fd.player.teleport(next.gaps[0].x, (next.gaps[0].band + 0.5) * H); rows++; }
      __fd.step(0.05);
    }
    return { hits: __fd.debug.rowHits, rows };
  });
  check('flying through the gap centres never crashes', path_.hits === 0 && path_.rows > 0, JSON.stringify(path_));
  await fd(page, () => { __fd.startRun(1, { invincible: true }); __fd.warp(1); __fd.fx.applyQuality(0); __fd.player.teleport(0, 24); __fd.step(4); __fd.frame(16); });
  await shot(page, '4-fortress');

  // ---------------------------------------------------------------- shooting, score, lives
  const H = await fd(page, () => __fd.CONFIG.bandHeight);
  const fire = async (seconds) => { await page.keyboard.down('Space'); await fd(page, (s) => __fd.step(s), seconds); await page.keyboard.up('Space'); };
  await fd(page, (H) => { __fd.startRun(1, { empty: true }); __fd.player.teleport(0, 2.5 * H); __fd.spawn('drone', 70, 2, 0); }, H);
  await fire(0.8);
  let k = await fd(page, () => ({ kills: __fd.debug.kills.slice(), score: __fd.score, expect: __fd.rules.scoreForKill('drone', 0) }));
  check('a drone in the same band is killed for the rule score', k.kills.length === 1 && k.kills[0].type === 'drone' && k.score === k.expect, JSON.stringify(k));
  await fd(page, (H) => { __fd.startRun(1, { empty: true, invincible: true }); __fd.player.teleport(0, 0.5 * H); __fd.spawn('drone', 70, 2, 0); }, H);
  await fire(1.2);
  check('a drone two bands up cannot be hit', await fd(page, () => __fd.debug.kills.length) === 0);
  await fd(page, (H) => { __fd.startRun(1, { empty: true }); __fd.player.teleport(0, 3.5 * H); __fd.spawn('target', 90, 0, 0); }, H);
  await fire(1.6);
  check('a ground target cannot be hit from band 3', await fd(page, () => __fd.debug.kills.length) === 0);
  await fd(page, (H) => { __fd.startRun(1, { empty: true }); __fd.player.teleport(0, 0.5 * H); __fd.spawn('target', 90, 0, 0); }, H);
  await fire(1.0);
  check('a ground target is hit from the deck band', await fd(page, () => __fd.debug.kills.length === 1 && __fd.debug.kills[0].type === 'target'));
  await fd(page, (H) => { __fd.startRun(1, { empty: true }); __fd.score = 19990; __fd.player.teleport(0, 2.5 * H); __fd.spawn('drone', 70, 2, 0); }, H);
  await fire(0.8);
  check('crossing 20,000 points grants a life', await fd(page, () => __fd.player.lives) === 4);

  // ---------------------------------------------------------------- pickups
  await fd(page, (H) => { __fd.startRun(1, { empty: true }); __fd.collect('spread'); __fd.player.teleport(0, 1.5 * H); __fd.spawn('drone', 110, 2, 0); }, H);
  await fire(1.0);
  check('spread reaches the neighbouring band', await fd(page, () => __fd.debug.kills.length) === 1);
  await fd(page, (H) => { __fd.startRun(1, { empty: true }); __fd.collect('rapid'); }, H);
  await fire(1.0);
  const rapidShots = await fd(page, () => __fd.debug.shotsFired);
  await fd(page, () => __fd.startRun(1, { empty: true }));
  await fire(1.0);
  check('rapid triples the fire rate', Math.abs(rapidShots / (await fd(page, () => __fd.debug.shotsFired)) - 3) < 0.6);
  k = await fd(page, (H) => {
    __fd.startRun(1, { empty: true }); __fd.player.teleport(0, 2.5 * H); __fd.spawn('drone', 6, 2, 0); __fd.step(0.4);
    const afterHit = { lives: __fd.player.lives, hp: __fd.pickupState.shieldHp };
    __fd.collect('shield');
    return { ...afterHit, refilled: __fd.pickupState.shieldHp, max: __fd.CONFIG.shieldMax };
  }, H);
  check('the shield absorbs a hit without losing a ship, a pickup refills it', k.lives === 3 && k.hp === k.max - 1 && k.refilled === k.max, JSON.stringify(k));
  k = await fd(page, (H) => {
    __fd.startRun(1, { empty: true }); __fd.player.teleport(0, 2.5 * H); __fd.pickupState.absorbHit(true); __fd.spawn('drone', 6, 2, 0); __fd.step(0.4);
    return { lives: __fd.player.lives };
  }, H);
  check('with the shield down a hit costs a ship', k.lives === 2, JSON.stringify(k));
  k = await fd(page, (H) => {
    __fd.startRun(1, { empty: true }); __fd.player.teleport(0, 0.5 * H);
    for (let i = 0; i < 5; i++) __fd.spawn('drone', 150 + i * 10, 2, -20 + i * 10);
    __fd.step(0.1); __fd.collect('bomb'); __fd.step(0.1);
    return __fd.debug.kills.length;
  }, H);
  check('bomb clears every visible enemy', k === 5, `kills ${k}`);
  k = await fd(page, () => { __fd.startRun(1, { empty: true }); __fd.collect('life'); return __fd.player.lives; });
  check('1-UP adds a life', k === 4);
  k = await fd(page, (H) => {
    __fd.startRun(1, { empty: true }); __fd.player.teleport(0, 2.5 * H); __fd.dropPickup('rapid', 40, 0, 2.5 * H); __fd.step(1.5);
    return __fd.pickupState.weapon;
  }, H);
  check('flying through a dropped pickup collects it', k === 'rapid', k);

  // ---------------------------------------------------------------- effects
  k = await fd(page, () => {
    __fd.startRun(1, { empty: true });
    for (let i = 0; i < 200; i++) __fd.fx.burst('explosion', (i % 20) * 3 - 30, 5 + (i % 7) * 3, __fd.player.position.z + 40 + i);
    __fd.frame(16);
    const live = __fd.fx.liveParticles();
    __fd.fx.applyQuality(4); __fd.frame(16); __fd.frame(16);
    const noBloom = __fd.fx.bloomEnabled();
    __fd.fx.applyQuality(0); __fd.frame(16);
    return { live, noBloom, max: __fd.CONFIG.maxParticles };
  });
  check('200 explosions stay inside the particle pool', k.live > 1000 && k.live <= k.max, JSON.stringify(k));
  check('lowest quality tier renders without bloom', k.noBloom === false);
  await fd(page, (H) => {
    __fd.fx.applyQuality(0); __fd.startRun(5, { invincible: true }); __fd.warp(14); __fd.collect('rapid'); __fd.player.teleport(4, 2.5 * H);
  }, H);
  await page.keyboard.down('Space');
  for (let i = 0; i < 40; i++) await fd(page, () => { __fd.step(0.1); __fd.frame(16); });
  await shot(page, '5-dense');
  await page.keyboard.up('Space');

  // ---------------------------------------------------------------- soak: a long unattended run
  k = await fd(page, () => {
    __fd.startRun(77, { invincible: true });
    const keysets = [['KeyD'], ['KeyW'], ['KeyA', 'KeyS'], [], ['KeyS'], ['KeyD', 'KeyW'], ['KeyA']];
    let maxEnemies = 0;
    for (let i = 0; i < 300; i++) {
      for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) window.dispatchEvent(new KeyboardEvent('keyup', { code: c }));
      for (const c of keysets[i % keysets.length]) window.dispatchEvent(new KeyboardEvent('keydown', { code: c }));
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
      if (i % 40 === 0) __fd.collect(['spread', 'rapid', 'shield', 'bomb'][(i / 40) % 4]);
      __fd.step(0.5);
      if (i % 10 === 0) __fd.frame(16);
      maxEnemies = Math.max(maxEnemies, __fd.enemies.activeCount());
    }
    for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space']) window.dispatchEvent(new KeyboardEvent('keyup', { code: c }));
    return { level: __fd.world.level, kills: __fd.debug.kills.length, score: __fd.score, maxEnemies, speed: __fd.player.speed, cap: __fd.CONFIG.baseSpeed * __fd.CONFIG.speedCapFactor, state: __fd.state };
  });
  check('150 s soak run stays healthy', k.state === 'play' && k.level >= 6 && k.kills > 20 && k.maxEnemies < 250 && k.speed <= k.cap + 1e-6, JSON.stringify(k));

  // ---------------------------------------------------------------- HUD, mute, game over
  k = await fd(page, (H) => {
    __fd.startRun(1, { empty: true }); __fd.player.teleport(0, 0.5 * H); __fd.frame(16);
    const low = document.getElementById('alt-marker').style.bottom;
    __fd.player.teleport(0, 3.5 * H); __fd.frame(16);
    return [low, document.getElementById('alt-marker').style.bottom, document.getElementById('score').textContent];
  }, H);
  check('altimeter marker follows the ship', k[0] !== k[1] && parseFloat(k[1]) > parseFloat(k[0]), JSON.stringify(k));
  await fd(page, () => { __fd.manual = false; });
  // the software renderer is slow, so wait on state instead of on the clock
  const until = (fn) => page.waitForFunction(fn, null, { timeout: 40000 }).then(() => true, () => false);
  const settle = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
  await page.keyboard.press('KeyM');
  check('M toggles mute', await until(() => __fd.audio.muted === true));
  await settle();
  await page.keyboard.press('KeyM');
  await until(() => __fd.audio.muted === false);
  await settle();
  await page.keyboard.press('Escape');
  check('Esc pauses', await until(() => __fd.state === 'pause'));
  await settle();
  await page.keyboard.press('KeyW');
  check('any other key resumes from pause', await until(() => __fd.state === 'play'));
  await settle();
  await page.keyboard.press('Escape');
  await until(() => __fd.state === 'pause');
  await settle();
  await page.keyboard.press('Escape');
  check('pause pressed again asks before it ends the run', await until(() => __fd.state === 'pause' && document.getElementById('quit-ask').classList.contains('show')));
  await page.keyboard.press('KeyW');
  check('any other key at the question flies on', await until(() => __fd.state === 'play' && !document.getElementById('quit-ask').classList.contains('show')));
  await settle();
  for (let i = 0; i < 3; i++) {
    if (i === 1) await until(() => __fd.state === 'pause');
    if (i === 2) await until(() => document.getElementById('quit-ask').classList.contains('show'));
    await settle();
    await page.waitForTimeout(450);
    await page.keyboard.press('Escape');
  }
  check('confirming goes to the main menu, with the title theme', await until(() => __fd.state === 'title' && __fd.audio.music.mood === 'title'));
  await fd(page, () => __fd.startRun(1, { empty: true }));
  await fd(page, (H) => { __fd.manual = true; __fd.startRun(1, { empty: true }); __fd.player.lives = 1; __fd.pickupState.absorbHit(true); __fd.player.teleport(0, 2.5 * H); __fd.spawn('drone', 6, 2, 0); __fd.step(0.5); __fd.frame(16); }, H);
  check('losing the last life ends the game', await fd(page, () => __fd.state) === 'gameover');
  await shot(page, '6-gameover');
  await fd(page, () => { __fd.manual = false; });
  await until(() => document.getElementById('go-continue').style.visibility === 'visible');
  await settle();
  await page.keyboard.press('Space');
  check('game over returns to the logo screen, not the boot', await until(() => __fd.state === 'title' && __fd.crtActive() === false));
  // ---------------------------------------------------------------- afterburner, chains, bonus gates
  k = await fd(page, () => {
    __fd.manual = true; __fd.startRun(3, { empty: true }); __fd.step(1.5);
    const cruise = __fd.player.speed, score0 = __fd.score;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab' }));
    __fd.step(0.1); const lit = __fd.player.speed;
    __fd.step(1.0); const score1 = __fd.score;
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Tab' }));
    __fd.step(0.15); const half = __fd.player.speed;
    __fd.step(0.2); const after = __fd.player.speed;
    return { ratio: lit / cruise, gained: score1 - score0, halfway: half > cruise * 1.2, back: Math.abs(after / cruise - 1) < 0.01, x: __fd.player.position.x };
  }).catch((e) => String(e));
  check('afterburner: full burn in 0.1 s, about 0.3 s to slow down, and distance points while lit',
    k && Math.abs(k.ratio - 2.2) < 0.05 && k.halfway && k.back && k.gained > 50, JSON.stringify(k));
  k = await fd(page, () => {
    __fd.startRun(3, { empty: true, invincible: true }); __fd.step(0.2);
    const banners = [];
    for (let g = 1; g <= 3; g++) {
      for (let i = 0; i < 3; i++) __fd.spawn('drone', 60 + i * 3, __fd.player.band, __fd.player.position.x).group = g;
      __fd.chain.add(g, 3);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
      for (let t = 0; t < 40 && __fd.enemies.activeCount() > 0; t++) __fd.step(0.05);
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
      banners.push(document.getElementById('banner').textContent);
    }
    return { count: __fd.chain.count, last: banners[2] };
  }).catch((e) => String(e));
  check('three whole formations in a row earn a power-up with a CHAIN banner', k && k.count === 3 && /CHAIN/.test(k.last), JSON.stringify(k));
  k = await fd(page, (H) => {
    __fd.startRun(3, { empty: true, invincible: true }); __fd.step(0.2);
    const z = __fd.player.position.z;
    // a hand-made wall with a bonus gate right ahead
    const slot = __fd.world.debugInsertRow({ z: z + 30, type: 'wall', gaps: [{ band: 0, x: -15, width: 18 }, { band: 2, x: 10, width: 18, bonus: true }], blockedBands: [1, 3] });
    __fd.player.teleport(10, 2.5 * H); __fd.step(1.0);
    return { banner: document.getElementById('banner').textContent, slot };
  }, H).catch((e) => String(e));
  check('flying through a bonus gate grants a power-up and says so', k && /BONUS GATE/.test(k.banner), JSON.stringify(k));

  k = await fd(page, () => {
    __fd.startRun(3, { empty: true }); __fd.step(1.5);
    const cruise = __fd.player.speed;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }));
    __fd.step(0.2); const slow = __fd.player.speed / cruise;
    __fd.step(1.5); const empty = { cap: __fd.cap, ratio: __fd.player.speed / cruise };
    __fd.step(1.0); const stillHeld = __fd.player.speed / cruise;
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ShiftLeft' }));
    __fd.step(3); const refill = __fd.cap;
    return { slow, empty, stillHeld, refill };
  }).catch((e) => String(e));
  check('brake: slows hard at once, the capacitor empties in about a second and refills slowly',
    k && Math.abs(k.slow - 0.4) < 0.03 && k.empty.cap < 0.1 && k.empty.ratio > 0.99 && k.stillHeld > 0.99 && k.refill > 0.2 && k.refill < 0.4, JSON.stringify(k));
  await fd(page, () => { __fd.showDebug(false); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F2', key: 'F2' })); });
  check(DIST ? 'F2 does nothing in the release build' : 'F2 opens the debug menu', await fd(page, () => document.getElementById('debug').classList.contains('show')) === !DIST);
  k = await fd(page, () => {
    __fd.startRun(3, { empty: true }); __fd.step(0.3);
    __fd.showDebug(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit5' }));
    const open = document.getElementById('debug').classList.contains('show');
    __fd.step(0.2);
    return { open, biome: __fd.world.biome, boss: !!__fd.enemies.boss(), phase: __fd.interlude.phase, cheated: __fd.G.cheated, music: __fd.audio.music.mood };
  }).catch((e) => String(e));
  if (!DIST) check('debug menu: "Boss now" jumps into deep space with the boss, and marks the run as cheated',
    k && !k.open && k.biome === 'space' && k.boss && k.phase === 'boss' && k.cheated && k.music === 'boss', JSON.stringify(k));

  k = await fd(page, () => {
    __fd.manual = true; __fd.startRun(3, { empty: true }); __fd.step(0.3);
    __fd.score = 1000;
    __fd.spawn('drone', 20, 3, 25);   // out of the ship's way, it simply flies past
    __fd.step(2.5);
    const afterOne = __fd.score;
    __fd.score = 5; __fd.spawn('gunship', 20, 3, 25); __fd.step(0.2);
    __fd.enemies.boss();   // no-op, keeps the API exercised
    return { afterOne, leak: document.getElementById('leak').textContent };
  }).catch((e) => String(e));
  check('an enemy flying past costs 20 % of its value', k && k.afterOne === 1000 - 20 && /20/.test(k.leak), JSON.stringify(k));
  k = await fd(page, () => {
    __fd.startRun(3, { empty: true }); __fd.step(1.0);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
    const x0 = __fd.player.position.x; __fd.step(0.6); const x1 = __fd.player.position.x;
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Tab' }));
    __fd.step(0.8); const x2 = __fd.player.position.x;
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' }));
    return { lit: x1 - x0, after: x2 - x1 };
  }).catch((e) => String(e));
  check('no steering while the afterburner burns; steering returns after it dies down', k && Math.abs(k.lit) < 0.5 && k.after > 5, JSON.stringify(k));
  k = await fd(page, () => {
    __fd.G.lastRun = { score: 76577, level: 17, date: new Date(Date.UTC(2026, 11, 17)) };
    const link = __fd.bragLink(__fd.G.lastRun);
    return { link };
  }).catch((e) => String(e));
  check('a brag link carries the run in its hash', k && /#brag-[0-9a-z-]+$/.test(k.link), JSON.stringify(k));

  k = await fd(page, () => {
    __fd.startRun(3, { empty: true }); __fd.warp(3); __fd.step(0.2);
    __fd.showDebug(true); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    const banner = document.getElementById('banner').textContent;
    __fd.step(6); const full = __fd.world.weatherAmount; const stormMusic = __fd.audio.music.mood;
    __fd.step(20); const after = __fd.world.weatherAmount;
    __fd.frame(16);
    return { banner, full, after, stormMusic, afterMusic: __fd.audio.music.mood };
  }).catch((e) => String(e));
  check('weather: announced, rolls in to full strength, then clears again', k && /SANDSTORM INCOMING/.test(k.banner) && k.full > 0.99 && k.after === 0 && k.stormMusic === 'storm' && k.afterMusic === 'normal', JSON.stringify(k));

  k = await fd(page, () => {
    __fd.startRun(3, { empty: true }); __fd.step(0.3);
    __fd.collect('spread'); __fd.collect('rapid'); __fd.step(0.1); __fd.frame(16);
    const ret = document.getElementById('reticle');
    return {
      stacked: __fd.pickupState.has('spread') && __fd.pickupState.has('rapid'), rate: __fd.player.fireRate, pattern: __fd.player.shotPattern,
      ring: !!ret, weaponsShown: ret ? ret.querySelectorAll('.gauge.weapon.on').length : 0,
    };
  }).catch((e) => String(e));
  check('spread and rapid stack (fast fan), and the ring around the ship shows both', k && k.stacked && k.pattern === 'spread' && k.rate > 6 && k.ring && k.weaponsShown === 2, JSON.stringify(k));
  k = await fd(page, () => {
    __fd.startRun(3, { empty: true }); __fd.step(1.0);
    const frames = (n) => { for (let i = 0; i < n; i++) __fd.frame(16); };
    frames(30); const z0 = __fd.camera.position.z;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab' })); __fd.step(0.8); frames(60);
    const back = __fd.camera.position.z;
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Tab' })); __fd.step(1.5); frames(90);
    return { pulled: back - z0, returned: Math.abs(__fd.camera.position.z - z0) };
  }).catch((e) => String(e));
  check('afterburner: the camera falls back while it burns and closes in again after', k && k.pulled > 6 && k.returned < 0.5, JSON.stringify(k));

  k = await fd(page, () => {
    __fd.startRun(3, { empty: true }); __fd.step(0.2); __fd.frame(16);
    document.getElementById('level').classList.remove('pop'); const before = false;
    __fd.warp(4); __fd.step(0.1); __fd.frame(16);
    return { before, after: document.getElementById('level').classList.contains('pop'), text: document.getElementById('level').textContent };
  }).catch((e) => String(e));
  check('a level up makes the level number pop', k && !k.before && k.after && k.text === '05', JSON.stringify(k));

  // ---------------------------------------------------------------- deep-space interlude
  k = await fd(page, () => {
    __fd.manual = true; __fd.startRun(7, { invincible: true }); __fd.step(0.5);
    // fly from the last ocean section into deep space for real, so the gate starts the interlude
    __fd.warp(8);
    let guard = 0; while (__fd.world.biome !== 'space' && guard++ < 4000) __fd.step(0.05);
    const entered = { biome: __fd.world.biome, phase: __fd.interlude.phase, music: (__fd.step(0.05), __fd.audio.music.mood) };
    __fd.step(5);
    const waves = __fd.enemies.activeCount();
    for (let i = 0; i < __fd.interlude.goal; i++) __fd.interlude.onKill('drone');
    __fd.step(3);
    const boss = __fd.enemies.boss();
    const bossSeen = !!boss && __fd.interlude.phase === 'boss';
    if (boss) { boss.hp = 1; __fd.player.teleport(boss.x, boss.y); }
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    guard = 0; while (__fd.interlude.phase === 'boss' && guard++ < 400) { const b = __fd.enemies.boss(); if (b) __fd.player.teleport(b.x, b.y); __fd.step(0.05); }
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
    __fd.step(0.05);
    const won = { phase: __fd.interlude.phase, weapon: __fd.pickupState.weapon, kept: __fd.pickupState.weaponKept, jump: __fd.jumping, music: __fd.audio.music.mood };
    guard = 0; while (__fd.world.biome === 'space' && guard++ < 4000) __fd.step(0.05);
    const out = { biome: __fd.world.biome, phase: __fd.interlude.phase, speed: __fd.player.speed, normal: __fd.rules.speedForLevel(__fd.world.level), kept: __fd.pickupState.weaponKept };
    __fd.frame(16);
    return { entered, waves, bossSeen, won, out };
  }).catch((e) => String(e));
  check('flying into deep space starts the interlude and sends waves', k && k.entered && k.entered.biome === 'space' && k.entered.phase === 'waves' && k.entered.music === 'space' && k.waves > 0, JSON.stringify(k).slice(0, 300));
  check('enough kills call the boss; beating it keeps a weapon and jumps out', k && k.bossSeen && k.won.phase === 'over' && k.won.kept && k.won.weapon !== 'none' && k.won.jump && k.won.music === 'jump', JSON.stringify(k?.won));
  check('the jump ends at the next sector at normal speed, weapon still kept', k && k.out.biome === 'urban' && k.out.phase === 'off' && Math.abs(k.out.speed - k.out.normal) < 1e-6 && k.out.kept, JSON.stringify(k?.out));
  k = await fd(page, () => {
    __fd.startRun(7, { invincible: true }); __fd.step(0.2); __fd.interlude.start(9);
    for (let i = 0; i < 5; i++) __fd.interlude.onKill('drone');
    __fd.step(__fd.CONFIG.interlude.waveSeconds + 0.5);
    return { phase: __fd.interlude.phase, jump: __fd.jumping, banner: document.getElementById('banner').textContent, boss: !!__fd.enemies.boss() };
  }).catch((e) => String(e));
  check('too few kills: no boss, and the banner says how close it was', k && k.phase === 'over' && k.jump && !k.boss && /NOT REACHED/.test(k.banner) && /\/ 25/.test(k.banner), JSON.stringify(k));
  await fd(page, () => { __fd.manual = false; __fd.toTitle(); });

  check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();   // a software-rendered attract mode left running starves the next page loads

  // ---------------------------------------------------------------- a quick key at the pause menu is not lost
  const quick = await open();
  k = await fd(quick.page, () => {
    const press = (code) => { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { code, key: code })); __fd.frame(16); };
    __fd.manual = true; __fd.startRun(1, { empty: true }); __fd.frame(16);
    press('Escape'); const paused = __fd.state;
    __fd.frame(100); __fd.frame(100);
    press('Escape'); const asking = __fd.G.quitAsk;
    press('Escape'); const bounced = __fd.state;   // a double tap must not answer the question
    press('KeyW');
    return { paused, asking, bounced, after: __fd.state };
  });
  check('a key right after the question resumes, a double tap on Esc does not end the run', k.paused === 'pause' && k.asking && k.bounced === 'pause' && k.after === 'play', JSON.stringify(k));
  await quick.page.close();

  // ---------------------------------------------------------------- first impressions: skip, click, volume, controls
  const first = await open();
  const wait = (fn) => first.page.waitForFunction(fn, null, { timeout: 40000 }).then(() => true, () => false);
  await first.page.keyboard.press('Enter');
  await wait(() => __fd.title.phase === 'load');
  await first.page.keyboard.press('Enter');
  check('a second key skips the loading sequence', await first.page.waitForFunction(() => __fd.state === 'title', null, { timeout: 2500 }).then(() => true, () => false));
  k = await first.page.locator('#title-ui').innerText();
  check('the title lists afterburner, brake and volume, and does not advertise the debug menu', /AFTERBURNER/.test(k) && /BRAKE/.test(k) && /VOLUME/.test(k) && !/DEBUG/.test(k), k);
  k = await fd(first.page, () => {
    const fits = [];
    for (const el of document.querySelectorAll('#title-ui .pix')) { const r = el.getBoundingClientRect(); fits.push(r.top >= 0 && r.bottom <= innerHeight); }
    return fits.every(Boolean);
  });
  check('the title fits the window', k);
  await first.page.keyboard.press('-');
  await first.page.keyboard.press('-');
  check('minus turns the volume down, says so and stores it', await wait(() => __fd.audio.volume === 8 && /VOLUME 8/.test(document.getElementById('toast').textContent) && /"volume":8/.test(localStorage.getItem('future-defender.audio'))));
  await first.page.waitForTimeout(500);
  await first.page.mouse.click(400, 300);
  check('a mouse click starts the game from the title', await wait(() => __fd.state === 'play'));
  await first.page.close();

  // ---------------------------------------------------------------- embedded like on itch.io
  const portal = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  await portal.route(`${CDN}**`, (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(PROJECT, 'node_modules/three', route.request().url().slice(CDN.length))) }));
  await portal.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  await portal.goto(URL_.replace('127.0.0.1', 'localhost') + 'portal');
  const frame = await (await portal.waitForSelector('iframe')).contentFrame();
  await frame.waitForFunction(() => window.__fd && window.__fd.ready, null, { timeout: 15000 });
  await portal.mouse.click(300, 300);
  await frame.evaluate(() => { document.addEventListener('copy', () => { window.__copied = String(document.activeElement.value ?? getSelection()); }); __fd.G.lastRun = { score: 4321, level: 2, date: new Date() }; __fd.toTitle(); });
  await portal.keyboard.press('KeyC');
  k = await frame.waitForFunction(() => /COPIED/.test(document.getElementById('toast').textContent), null, { timeout: 5000 }).then(() => true, () => false);
  const copied = await frame.evaluate(() => window.__copied ?? '');
  check('in a portal the brag is copied as text, without the address of the inner frame', k && /0004321/.test(copied) && !/127\.0\.0\.1/.test(copied) && (!DIST || copied.endsWith('\n' + JSON.parse(fs.readFileSync(path.join(PROJECT, 'package.json'), 'utf8')).homepage)), `${k} ${copied}`);
  await frame.evaluate(() => __fd.startRun(1, { empty: true }));
  await portal.click('#outside');
  check('clicking outside the frame pauses', await frame.waitForFunction(() => __fd.state === 'pause', null, { timeout: 5000 }).then(() => true, () => false));
  await portal.close();

  // ---------------------------------------------------------------- broken localStorage
  const broken = await open(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } }); });
  k = await fd(broken.page, () => {
    if (!window.__fd) return 'no __fd';
    __fd.manual = true; __fd.startRun(1, { empty: true }); __fd.step(0.5);
    __fd.player.lives = 1; __fd.pickupState.absorbHit(true); __fd.spawn('drone', 6, __fd.player.band, __fd.player.position.x); __fd.score = 500; __fd.step(0.5); __fd.frame(16);
    return __fd.state;
  }).catch((e) => String(e));
  check('game runs and ends with localStorage throwing', k === 'gameover' && broken.errors.length === 0, `${k} ${broken.errors.slice(0, 2).join(' | ')}`);

  // ---------------------------------------------------------------- no gamepad API
  const nopad = await open(() => { Object.defineProperty(Navigator.prototype, 'getGamepads', { value() { throw new Error('blocked'); } }); });
  k = await fd(nopad.page, () => { if (!window.__fd) return null; __fd.manual = true; __fd.startRun(1, { empty: true }); __fd.step(0.2); return __fd.input.poll(); }).catch((e) => String(e));
  check('a blocked Gamepad API falls back to keyboard silently', k && k.x === 0 && nopad.errors.length === 0, JSON.stringify(k));

  // ---------------------------------------------------------------- a keyboard receiver listed ahead of the pad
  const twoPads = await open(() => {
    const btn = (on) => ({ pressed: on, value: on ? 1 : 0 });
    const keychron = { index: 0, id: 'Keychron Link (Vendor: 3434)', connected: true, mapping: '', timestamp: 1, axes: [], buttons: Array.from({ length: 8 }, () => btn(false)) };
    const xbox = { index: 1, id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', connected: true, mapping: 'standard', timestamp: 1, axes: [1, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => btn(i === 0)) };
    Object.defineProperty(Navigator.prototype, 'getGamepads', { value() { return [keychron, xbox]; } });
  });
  k = await fd(twoPads.page, () => { if (!window.__fd) return null; __fd.manual = true; __fd.startRun(1, { empty: true }); __fd.step(0.1); return __fd.input.poll(); }).catch((e) => String(e));
  check('the real controller wins over a keyboard receiver listed as gamepad 0', k && k.x > 0.9 && k.fire && twoPads.errors.length === 0, JSON.stringify(k));

  // ---------------------------------------------------------------- controller pulled mid-flight
  const stuck = await open(() => {
    // a pad whose stick stays hard right and trigger stays held, like a browser keeping a stale entry after unplugging
    const pad = { index: 0, id: 'fake', connected: true, mapping: 'standard', timestamp: 1, axes: [1, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 7, value: i === 7 ? 1 : 0 })) };
    Object.defineProperty(Navigator.prototype, 'getGamepads', { value() { return [pad]; } });
    window.__stuckPad = pad;
  });
  k = await fd(stuck.page, () => {
    if (!window.__fd) return null;
    __fd.manual = true; __fd.startRun(1, { empty: true }); __fd.step(0.2);
    const before = __fd.input.poll();
    const ev = new Event('gamepaddisconnected'); ev.gamepad = window.__stuckPad; window.dispatchEvent(ev);
    __fd.frame(16);
    const after = __fd.input.poll();
    return { beforeX: before.x, beforeFire: before.fire, afterX: after.x, afterFire: after.fire, state: __fd.state };
  }).catch((e) => String(e));
  check('a pulled controller pauses the game and its stale stick and trigger are ignored',
    k && k.beforeX > 0.9 && k.beforeFire && k.afterX === 0 && !k.afterFire && k.state === 'pause' && stuck.errors.length === 0, JSON.stringify(k));
} catch (e) {
  check('smoke script ran to the end', false, String(e.stack || e));
}

if (DIST) check('the release build loads nothing from other servers', external.size === 0, [...external].join(' '));

console.log(results.join('\n'));
console.log(`\n${results.length - failed}/${results.length} checks passed`);
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
