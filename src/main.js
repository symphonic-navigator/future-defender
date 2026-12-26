// Future Defender: boot, state machine, fixed-timestep loop, and the glue between the modules.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import * as rules from './rules.js';
import { makeRng, ROUND } from './trackgen.js';
import { VOLUME_KEYS, createInput } from './input.js';
import { createTouch } from './touch.js';
import { createPlayer } from './player.js';
import { createWorld } from './world.js';
import { createEnemies } from './enemies.js';
import { createPickups } from './pickups.js';
import { createInterlude } from './interlude.js';
import { createChain } from './chain.js';
import { bragHash, bragText, readBrag } from './brag.js';
import { splitFrame } from './timestep.js';
import { MAX_VOLUME, changeVolume, loadAudioSettings, loadOptions, nextOption, saveAudioSettings, saveOptions } from './settings.js';
import { createPickupState, rollDrop } from './pickupstate.js';
import { createFx } from './fx.js';
import { QUALITY_TIERS, createQuality } from './quality.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import { createTitle } from './title.js';
import { loadHighScore, saveHighScore } from './highscore.js';

const storage = () => { try { return window.localStorage; } catch { return null; } };
const rad = THREE.MathUtils.degToRad;
const clamp = THREE.MathUtils.clamp;

// The release build fills these in (tools/build.mjs); in the sources they are empty.
const RELEASE = document.documentElement.hasAttribute('data-release');
const PAGE_URL = document.querySelector('meta[name="fd-page"]')?.content ?? '';
const EMBEDDED = window.top !== window.self;
// A phone or tablet: a finger is the main pointer. Decides the graphics; the controls follow whatever is being used.
const HANDHELD = window.matchMedia?.('(pointer: coarse)').matches ?? false;

// ---------------------------------------------------------------- setup
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setClearColor(0x05020f, 1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CONFIG.cameraFov, 16 / 9, 0.5, 900);
camera.rotation.order = 'YXZ';

const input = createInput(window);
const audio = createAudio();
const hud = createHud(document);
const world = createWorld(scene);
const player = createPlayer(scene);
const enemies = createEnemies(scene);
const pickups = createPickups(scene);
const pickupState = createPickupState();
const chain = createChain();
const spawnEnemy = (sp) => { chain.add(sp.group, sp.groupSize); return enemies.spawn(sp); };
const interlude = createInterlude({ rng: () => G.rng(), spawn: spawnEnemy });
const WEAPON_BANNER = { spread: 'SPREAD SHOT', rapid: 'RAPID FIRE' };
const fx = createFx(scene, renderer, camera, { handheld: HANDHELD });
const quality = createQuality(HANDHELD ? { start: CONFIG.handheldStartTier, best: CONFIG.handheldBestTier } : {});
const title = createTitle(renderer, audio);

const G = {
  state: 'boot',            // 'boot' | 'title' | 'play' | 'pause' | 'gameover'
  score: 0,
  highScore: loadHighScore(storage()),
  seed: 1,
  opts: {},
  rng: makeRng(1),
  sinceDrop: 0,
  shieldFlash: 0,
  jump: false,              // hyperjump out of deep space once the interlude is decided
  cruise: CONFIG.baseSpeed, // forward speed without the afterburner
  burn: 0,                  // afterburner 0..1
  burnPoints: 0,            // fractional distance points not yet added
  brake: 0,                 // brake 0..1
  cap: 1,                   // brake capacitor charge 0..1
  cheated: false,           // a cheat was used: this run's score is not saved
  mood: 'normal',
  wx: { phase: 'off', t: 0, kind: 'urban', level: -1 },   // weather
  lastRun: null,            // {score, level, date} of the last finished run, for the brag link           // seconds the shield bubble still shows after an absorbed hit
  stateT: 0,
  attractZ: 0,
  tickCount: 0,             // simulated time in 1/120 s, whatever the display's refresh rate
  simTime: 0,
  quitAsk: false,           // the pause menu is asking whether to end the run
  wallWarned: false,
  armed: false,             // fire must be seen released once before it can start or continue
};
const debug = { kills: [], rowHits: 0, structHits: 0, invincible: false, get shotsFired() { return player.shotsFired; } };
const cam = { x: 0, y: 20, follow: CONFIG.cameraFollowX, baseFov: CONFIG.cameraFov, pull: 0 };
const prev = { fire: false, pause: false, mute: false };
let lastAny = 0, lastGesture = 0, lastClick = 0, lastTap = 0;

const PICKUP_BANNERS = { spread: 'SPREAD SHOT', rapid: 'RAPID FIRE', shield: 'SHIELD', bomb: 'SMART BOMB', life: 'EXTRA SHIP' };
const BIOME_BANNERS = { urban: 'SECTOR: METRO', desert: 'SECTOR: WASTELAND', sea: 'SECTOR: OCEAN', space: 'DEEP SPACE' };
const AMBIENT = { urban: 5, desert: 8, sea: 4, space: 5 };   // fx palette indices: blue, gold, cyan

// ---------------------------------------------------------------- state
function setState(s) {
  G.state = s; G.stateT = 0; G.armed = false; G.quitAsk = false;
  document.body.dataset.state = s; touch.clear(); showOptions(false);
  const inGame = s === 'play' || s === 'pause' || s === 'gameover';
  hud.show(inGame);
  hud.showPause(s === 'pause');
  hud.showTitle(s === 'title', G.highScore);
  if (s !== 'gameover') hud.showGameOver(null);
  if (s === 'play') { audio.music.setVolume(0.42); audio.music.resume(); }
  else if (s === 'title') { G.mood = 'title'; audio.music.setMood('title'); audio.music.setLevel(-4); audio.music.setVolume(0.26); audio.music.resume(); }
  else audio.music.stop();
}

function startRun(seed = ((Date.now() % 2147483647) ^ Math.floor(Math.random() * 1e9)) >>> 0, opts = {}) {
  G.seed = seed; G.opts = opts; G.score = 0; G.tickCount = 0; G.simTime = 0; G.wallWarned = false;
  G.rng = makeRng((seed ^ 0x9e3779b9) >>> 0);
  G.sinceDrop = CONFIG.dropMinGap * 0.5;
  debug.invincible = !!opts.invincible; debug.kills.length = 0; debug.rowHits = 0; debug.structHits = 0;
  player.reset(); enemies.reset(); pickups.reset(); pickupState.reset(); fx.reset(); G.shieldFlash = 0; G.jump = false; interlude.stop(); chain.reset(); G.burn = 0; G.burnPoints = 0; G.cruise = rules.speedForLevel(0); G.brake = 0; G.cap = 1; G.brakeLock = false; G.cheated = !!opts.invincible; hud.resetLevel(); stopWeather(); G.mood = 'normal'; audio.music.setMood('normal');
  world.reset(seed, 0, opts);
  cam.x = 0; cam.y = player.position.y * CONFIG.cameraHeightFollow + CONFIG.cameraUp;
  audio.music.setLevel(0); audio.music.start();
  setState('play');
  hud.banner('GET READY');
}

/** Jump to the start of section `index` of the current run (tests and debugging). */
function warp(index) {
  world.reset(G.seed, index, G.opts);
  enemies.reset(); pickups.reset(); interlude.stop(); G.jump = false;
  player.position.z = 0;
  player.speed = G.cruise = rules.speedForLevel(index); G.burn = 0;
  stopWeather();
}

function toTitle() {
  enemies.reset(); pickups.reset(); pickupState.reset();
  player.visible = false;
  world.reset(((Math.random() * 1e9) | 0) + 1, 0, { empty: true });
  G.attractZ = 0;
  title.showLogo();
  setState('title');
}

/** Leave a run from the pause menu: a better score still counts, unless cheats were on. */
function quitToTitle() {
  if (G.score > G.highScore && !G.cheated) { G.highScore = G.score; saveHighScore(storage(), G.score); }
  if (G.score > 0 && !G.cheated) G.lastRun = { score: G.score, level: world.level, date: new Date() };
  toTitle();
}

function gameOver() {
  const isNew = G.score > G.highScore && !G.cheated;   // cheats never set a high score
  if (isNew) { G.highScore = G.score; saveHighScore(storage(), G.score); }
  player.visible = false;
  if (!G.cheated) G.lastRun = { score: G.score, level: world.level, date: new Date() };
  setState('gameover');
  hud.showGameOver({ score: G.score, highScore: G.highScore, level: world.level, isNew });
}

// ---------------------------------------------------------------- game events
function addScore(points) {
  const before = G.score;
  G.score += points;
  for (let n = rules.livesEarned(before, G.score); n > 0; n--) grantLife();
}
function grantLife() {
  if (player.lives >= CONFIG.maxLives) return;
  player.lives++;
  audio.sfx('life'); hud.banner(PICKUP_BANNERS.life);
}

function handleKills(kills, allowDrop) {
  for (let i = 0; i < kills.length; i++) {
    const k = kills[i];
    addScore(k.score);
    if (interlude.onKill(k.type) === 'won') bossBeaten();
    if (chain.kill(k.group) === 'reward') grantReward(`CHAIN \u00D7${chain.count}`);
    const big = k.type === 'gunship' || k.type === 'prize' || k.type === 'boss';
    fx.burst(big ? 'bigExplosion' : 'explosion', k.x, k.y, k.z);
    audio.sfx(big ? 'bigExplosion' : 'explosion');
    if (debug.kills.length < 500) debug.kills.push({ type: k.type, score: k.score });
    if (k.type === 'prize') pickups.drop('life', k.x, 4, k.z);
    else if (allowDrop) {
      const kind = rollDrop(G.rng, G.sinceDrop);
      if (kind && pickups.drop(kind, k.x, Math.max(k.y, 3), k.z)) G.sinceDrop = 0;
    }
  }
}

/** A guaranteed power-up from a chain or a bonus gate; the banner says where it came from. */
function grantReward(source) {
  const kinds = CONFIG.rewardKinds.filter((k) => k !== pickupState.kept);
  const kind = kinds[Math.floor(G.rng() * kinds.length)];
  collect(kind, `${source} \u00B7 ${PICKUP_BANNERS[kind]}`);
}

function collect(kind, banner) {
  const p = player.position;
  const effects = pickupState.collect(kind);
  fx.burst(kind === 'bomb' ? 'pickup' : 'powerUp', p.x, p.y, p.z + 4);
  audio.sfx(kind === 'bomb' ? 'pickup' : 'powerUp');
  if (kind !== 'bomb' && kind !== 'life') { hud.powerUp(kind); G.powerFlash = 0.6; }
  if (kind !== 'life') hud.banner(banner ?? PICKUP_BANNERS[kind] ?? kind.toUpperCase());
  for (const e of effects) {
    if (e === 'bomb') { fx.burst('bomb', p.x, p.y, p.z); audio.sfx('bomb'); handleKills(enemies.clearVisible(player), false); }
    else if (e === 'life') grantLife();
  }
}

function damage(crash) {
  const p = player.position;
  if (pickupState.absorbHit(crash)) {
    // the regenerating shield takes it: a flash, a moment of grace, no ship lost
    fx.burst('shieldBurst', p.x, p.y, p.z); audio.sfx('shield');
    if (crash) { fx.shake(0.35); hud.hurt(); }
    player.grantInvulnerability(CONFIG.shieldHitInvuln);
    G.shieldFlash = CONFIG.shieldFlashSeconds;
    return;
  }
  if (!player.hit()) return;
  fx.burst('bigExplosion', p.x, p.y, p.z); audio.sfx('playerDeath'); hud.hurt();
  pickupState.reset();                        // the new ship comes with a full shield
  chain.reset();
  enemies.clearVisible(player, 40);          // breathing room, no score
  if (player.lives <= 0) gameOver();
}

// ---------------------------------------------------------------- weather
function stopWeather() { G.wx.phase = 'off'; G.wx.t = 0; G.wx.level = world.level; world.setWeather(0, 0); }
function startWeather(kind) {
  const W = CONFIG.weather[kind];
  if (!W) return;
  G.wx.phase = 'warn'; G.wx.t = 0; G.wx.kind = kind;
  hud.banner(`${W.name} INCOMING`); audio.sfx('wallWarning');
}
function tickWeather(dt, onBeat) {
  const C = CONFIG.weather, wx = G.wx, p = player.position;
  if (world.level !== wx.level) {
    wx.level = world.level;
    if (wx.phase === 'off' && world.biome !== 'space' && world.level >= C.fromLevel && G.rng() < C.chance) startWeather(world.biome);
  }
  if (wx.phase === 'off') return;
  // a sector change or deep space blows the weather away quickly
  if ((world.biome !== wx.kind) && wx.phase !== 'out') { wx.phase = 'out'; wx.t = C.rampSeconds * 0.6; }
  wx.t += dt;
  let a = 0;
  if (wx.phase === 'warn') { if (wx.t >= C.warnSeconds) { wx.phase = 'in'; wx.t = 0; } }
  else if (wx.phase === 'in') { a = Math.min(1, wx.t / C.rampSeconds); if (a >= 1) { wx.phase = 'hold'; wx.t = 0; } }
  else if (wx.phase === 'hold') { a = 1; if (wx.t >= C.holdSeconds) { wx.phase = 'out'; wx.t = 0; } }
  else if (wx.phase === 'out') { a = Math.max(0, 1 - wx.t / C.rampSeconds); if (a <= 0) { stopWeather(); return; } }
  world.setWeather(a, C[wx.kind].color);
  if (a > 0 && onBeat && G.tickCount % 2 === 0) fx.weather(wx.kind, p.x, p.y, p.z, Math.round((wx.kind === 'urban' ? 2 : 5) * a));
  if (wx.kind === 'sea' && a > 0.6 && G.rng() < 0.42 * dt) { fx.flash(0.55); audio.sfx('thunder'); }   // lightning in the typhoon
}

// ---------------------------------------------------------------- deep-space interlude
function hyperjump() {
  G.jump = true;
  enemies.clearVisible(player);   // no score: the jump simply leaves them behind
  fx.burst('gate', player.position.x, player.position.y, player.position.z + 20); audio.sfx('jump'); fx.shake(0.9);
}
function bossBeaten() {
  const kind = G.rng() < 0.5 ? 'spread' : 'rapid';
  pickupState.keepWeapon(kind);
  hud.banner(`BOSS DOWN · ${WEAPON_BANNER[kind]} KEPT`);
  hyperjump();
}
function interludeEvent(ev) {
  if (ev === 'boss') {
    enemies.spawn({ type: 'boss', band: 2, x: 0, z: player.position.z + CONFIG.spawnAhead * 0.75, pattern: 'single', phase: 0 });
    hud.banner('WARNING: BOSS'); audio.sfx('wallWarning');
  } else if (ev === 'missed') {
    hud.banner(`BOSS NOT REACHED · ${interlude.kills} / ${interlude.goal}`);
    hyperjump();
  } else if (ev === 'escaped') {
    enemies.bossEscape(); hud.banner('BOSS ESCAPED');
    hyperjump();
  }
}
function interludeStatus() {
  if (interlude.phase === 'waves') return `KILLS ${String(interlude.kills).padStart(2, '0')} / ${interlude.goal} · ${Math.ceil(interlude.timeLeft)}s`;
  if (interlude.phase === 'boss') {
    const b = enemies.boss();
    const hp = b ? Math.max(0, b.hp) / CONFIG.enemy.boss.hp : 0;
    return `BOSS ${'\u25AE'.repeat(Math.ceil(hp * 12))}${'\u25AF'.repeat(12 - Math.ceil(hp * 12))} · ${Math.ceil(interlude.timeLeft)}s`;
  }
  if (G.jump) return 'HYPERJUMP';
  return null;
}

// ---------------------------------------------------------------- debug menu (F2)
const dbg = { open: false, round: 0 };
const dbgEl = document.getElementById('debug'), dbgText = document.getElementById('debug-text');
function drawDebug() {
  if (!dbgText) return;
  dbgText.innerHTML = [
    '<b>FUTURE DEFENDER · DEBUG</b>          F2 / Esc: close',
    '',
    `round  <b>${dbg.round + 1}</b>   (+ / -)       level ${dbg.round * ROUND}..${dbg.round * ROUND + ROUND - 1}`,
    '',
    '<b>1</b>  Metro          <b>2</b>  Wasteland      <b>3</b>  Ocean',
    '<b>4</b>  Deep space     <b>5</b>  Boss now',
    `<b>6</b>  Invincible: ${debug.invincible ? 'ON' : 'off'}`,
    '<b>7</b>  Full shield + brake          <b>0</b>  Extra ship',
    '<b>8</b>  Keep spread    <b>9</b>  Keep rapid     <b>B</b>  Bomb',
    '<b>W</b>  Weather now (fog, sandstorm or typhoon, by sector)',
    '',
    'Cheats switch off the high score for this run.',
  ].join('\n');
}
function showDebug(on) {
  dbg.open = on;
  if (dbgEl) dbgEl.classList.toggle('show', on);
  if (on) drawDebug();
}
function goSection(offset) {
  const idx = dbg.round * ROUND + offset;
  warp(idx);
  if (offset === ROUND - 1) { pickupState.dropWeapon(); interlude.start(idx); hud.banner(BIOME_BANNERS.space); }
}
function cheat(code) {
  if (G.state !== 'play' && G.state !== 'pause') startRun();
  G.cheated = true;
  switch (code) {
    case 'Digit1': goSection(0); break;
    case 'Digit2': goSection(3); break;
    case 'Digit3': goSection(6); break;
    case 'Digit4': goSection(ROUND - 1); break;
    case 'Digit5':
      if (interlude.phase === 'off' || interlude.phase === 'over') goSection(ROUND - 1);
      interlude.debugCallBoss();
      break;
    case 'Digit6': debug.invincible = !debug.invincible; break;
    case 'Digit7': pickupState.collect('shield'); G.cap = 1; break;
    case 'Digit8': pickupState.keepWeapon('spread'); break;
    case 'Digit9': pickupState.keepWeapon('rapid'); break;
    case 'Digit0': grantLife(); break;
    case 'KeyB': collect('bomb'); break;
    case 'KeyW': if (world.biome !== 'space') startWeather(world.biome); break;
    case 'Equal': case 'NumpadAdd': case 'BracketRight': dbg.round = Math.min(20, dbg.round + 1); G.cheated = G.cheated; break;
    case 'Minus': case 'NumpadSubtract': case 'Slash': dbg.round = Math.max(0, dbg.round - 1); break;
    default: return false;
  }
  return true;
}
// ---------------------------------------------------------------- brag links
const toastEl = document.getElementById('toast');
function toast(text) {
  if (!toastEl) return;
  toastEl.textContent = text; toastEl.classList.remove('show'); void toastEl.offsetWidth; toastEl.classList.add('show');
}
function bragLink(run) { return `${location.origin}${location.pathname}#${bragHash(run)}`; }
/** Without the clipboard API (an embedding page may block it), the old copy command still works. */
function copyByCommand(text) {
  const field = document.createElement('textarea');
  field.value = text; field.readOnly = true; field.style.cssText = 'position:fixed;opacity:0;font-size:16px';   // read-only: no on-screen keyboard
  document.body.append(field); field.select(); field.setSelectionRange(0, text.length);
  try { return document.execCommand('copy'); } catch { return false; } finally { field.remove(); }
}
async function copyBrag() {
  const run = G.lastRun;
  if (!run) { toast('PLAY A RUN FIRST'); return; }
  // a link only works where the game is the page itself; a portal such as itch.io shows it in a frame
  const text = EMBEDDED || PAGE_URL ? bragText(run, PAGE_URL) : bragLink(run);
  let copied = copyByCommand(text);
  if (!copied) { try { await navigator.clipboard.writeText(text); copied = true; } catch { /* refused */ } }
  toast(copied ? 'SCORE COPIED' : text);
}
const bragEl = document.getElementById('brag');
function showIncomingBrag() {
  if (!bragEl || !location.hash.startsWith('#brag-')) return;
  const r = readBrag(location.hash);
  const pad = (n, l) => String(n).padStart(l, '0');
  bragEl.querySelector('.big').textContent = r ? pad(r.score, 7) : 'INVALID';
  bragEl.querySelector('.sub').textContent = r
    ? `VERIFIED HIGH SCORE \u00B7 LEVEL ${pad(r.level + 1, 2)} \u00B7 ${r.date.toISOString().slice(0, 10)}`
    : 'THIS BRAG LINK DOES NOT CHECK OUT';
  bragEl.classList.add('show');
  const close = () => { bragEl.classList.remove('show'); history.replaceState(null, '', location.pathname + location.search); removeEventListener('keydown', close); removeEventListener('pointerdown', close); };
  addEventListener('keydown', close); addEventListener('pointerdown', close);
}
showIncomingBrag();

// ---------------------------------------------------------------- volume
const audioSettings = loadAudioSettings(storage());
audio.setMasterVolume(audioSettings.volume); audio.setMuted(audioSettings.muted);
function audioChanged() {
  drawOptions();
  saveAudioSettings(storage(), { volume: audio.volume, muted: audio.muted });
  toast(audio.muted ? 'MUTED' : `VOLUME ${audio.volume} / ${MAX_VOLUME}`);
}

// ---------------------------------------------------------------- touch: controls, buttons, options
const options = loadOptions(storage());
const touch = createTouch(document.getElementById('touch'), () => options);
const optionsEl = document.getElementById('options');
let touching = false, optionsOpen = false;

/** Show the on-screen controls and prompts, or those for keyboard and gamepad. */
function setTouching(on) {
  if (on === touching) return;
  touching = title.touch = on;
  document.body.classList.toggle('touch', on);
  touch.relayout();
}
input.onDevice((device) => setTouching(device === 'touch'));
input.setTouch(() => {
  if (!touching || G.state !== 'play') return null;
  const s = touch.state();
  return { ...s, fire: s.fire || options.autofire };
});

const OPTION_TEXT = { swap: (v) => (v ? 'RIGHT' : 'LEFT') };
function drawOptions() {
  document.getElementById('opt-volume').textContent = audio.muted ? 'MUTED' : `${audio.volume} / ${MAX_VOLUME}`;
  for (const el of optionsEl.querySelectorAll('[data-option]')) {
    const name = el.dataset.option, v = options[name];
    el.querySelector('b').textContent = OPTION_TEXT[name]?.(v) ?? (typeof v === 'boolean' ? (v ? 'ON' : 'OFF') : v);
  }
}
function showOptions(on) {
  optionsOpen = on; G.armed = false;
  optionsEl.classList.toggle('show', on);
  if (on) drawOptions();
}
function cycleOption(name) {
  options[name] = nextOption(name, options[name]);
  saveOptions(storage(), options);
  if (name === 'graphics') applyGraphics();
  if (name === 'fps') fpsMeter.reset();
  touch.relayout(); drawOptions();
}
function setVolume(by) { audio.setMasterVolume(changeVolume(audio.volume, by)); audio.setMuted(false); audioChanged(); }

function askQuit() { G.quitAsk = true; G.stateT = 0; hud.askQuit(true); }
const BUTTONS = {
  pause: () => { if (G.state === 'play') setState('pause'); },
  resume: () => { if (G.state === 'pause') setState('play'); },
  quit: () => { if (G.state === 'pause') askQuit(); },
  'quit-yes': () => { if (G.state === 'pause' && G.quitAsk) quitToTitle(); },
  options: () => showOptions(true),
  'options-close': () => showOptions(false),
  option: (el) => cycleOption(el.dataset.option),
  'volume-up': () => setVolume(1),
  'volume-down': () => setVolume(-1),
  mute: () => { audio.setMuted(!audio.muted); audioChanged(); },
  copy: () => copyBrag(),
};
document.addEventListener('click', (e) => {
  const el = e.target.closest?.('[data-ui]');
  if (!el) return;
  el.blur?.();   // a focused button would react to the space bar
  BUTTONS[el.dataset.ui]?.(el);
});
document.addEventListener('contextmenu', (e) => { if (touching) e.preventDefault(); });   // a long press is not a right click

/** Fullscreen and landscape, where the browser allows it (not on an iPhone, nor in every embedding page). */
async function goFullscreen() {
  const root = document.documentElement;
  if (!options.fullscreen || document.fullscreenElement || !root.requestFullscreen) return;
  try { await root.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape'); } catch { /* refused */ }
}
input.onTap(() => { if (G.state === 'title' && !optionsOpen) goFullscreen(); });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && touching && G.state === 'play') setState('pause'); });

// ---------------------------------------------------------------- graphics
const GRAPHICS_TIER = { HIGH: 0, MEDIUM: 2, LOW: QUALITY_TIERS.length - 1 };
const wantedTier = () => GRAPHICS_TIER[options.graphics] ?? quality.level;
function applyGraphics() { if (wantedTier() !== fx.qualityTier()) fx.applyQuality(wantedTier()); }
fx.setUpscaler(new URLSearchParams(location.search).get('up'));   // ?up=smooth: without FSR, to compare

/** The optional line at the bottom: frames per second, the slowest frame, and what is being rendered. */
const fpsMeter = {
  el: document.getElementById('fps'), t: 0, n: 0, worst: 0,
  reset() { this.t = this.n = this.worst = 0; this.el.textContent = ''; },
  frame(ms) {
    if (!options.fps) return;
    this.t += ms; this.n++; this.worst = Math.max(this.worst, ms);
    if (this.t < 500) return;
    const i = fx.info();
    this.el.textContent = `${Math.round((this.n * 1000) / this.t)} FPS · slowest ${Math.round(this.worst)} ms · ${i.scene.join('x')} > ${i.canvas.join('x')} ${i.upscaler.toUpperCase()} · tier ${i.tier}`;
    this.t = this.n = this.worst = 0;
  },
};

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;   // browser shortcuts: Ctrl+C, Ctrl and minus
  if (!dbg.open && VOLUME_KEYS.has(e.key)) {
    setVolume(VOLUME_KEYS.get(e.key));
    return;
  }
  if (e.code === 'KeyC' && !dbg.open && (G.state === 'gameover' || G.state === 'title')) { copyBrag(); return; }
  if (e.code === 'F2' && !RELEASE) { e.preventDefault(); showDebug(!dbg.open); return; }
  if (!dbg.open) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.code === 'Escape') { showDebug(false); return; }
  const round = /Equal|Minus|NumpadAdd|NumpadSubtract|BracketRight|Slash/.test(e.code);
  if (cheat(e.code)) { drawDebug(); if (!round) showDebug(false); }
}, true);

enemies.onHit = (x, y, z) => { fx.burst('spark', x, y, z); audio.sfx('hit'); };
enemies.onBurst = () => { fx.shake(0.3); audio.sfx('explosion'); };
enemies.rowAhead = (z) => world.nextRowDistance(z);
enemies.onEscape = (e) => {
  chain.lost(e.group);
  if (G.state !== 'play') return;
  // whoever gets past you hits something behind you: points lost, and a flash on the horizon
  const pen = Math.round(rules.scoreForKill(e.type, world.level) * CONFIG.escapePenalty);
  const lost = Math.min(pen, G.score);
  G.score -= lost;
  hud.leak(lost);
  audio.sfx('wallWarning');
};
world.onGate = (sec) => {
  if (G.state !== 'play') return;
  if (sec.biome === 'space') { pickupState.dropWeapon(); interlude.start(sec.level); }
  else if (interlude.phase !== 'off') {
    // out of the hyperjump: back to sector speed at once, before the first wall
    interlude.stop(); G.jump = false; player.speed = G.cruise = rules.speedForLevel(sec.level);
  }
  const p = player.position;
  fx.burst('gate', p.x, p.y, p.z + 20); audio.sfx('shield'); hud.banner(BIOME_BANNERS[sec.biome] ?? '');
};
world.onLevel = (level) => { if (G.state === 'play') audio.music.setLevel(level); };
const onPlayerShot = (x, y, z) => { audio.sfx('shot'); fx.burst('muzzle', x, y, z + 3); };
const onShotBlocked = (x, y, z) => { fx.burst('block', x, y, z - 1.5); };

// ---------------------------------------------------------------- simulation
function tick(dt, inp) {
  const p = player.position;
  G.simTime += dt; G.sinceDrop += dt;
  // effects run on a steady 120 Hz beat, so a fast display does not get more of them
  const beat = Math.floor(G.simTime / CONFIG.fixedDt + 1e-6);
  const onBeat = beat !== G.tickCount;
  G.tickCount = beat;

  const target = rules.speedForLevel(world.level) * (G.jump ? CONFIG.interlude.jumpFactor : 1);
  G.cruise += (target - G.cruise) * Math.min(1, dt * (G.jump ? 3 : 0.8));
  // afterburner: lights in 0.1 s, takes 0.3 s to wind down; strafing stays as it is
  const AB = CONFIG.afterburner;
  const burning = inp.boost && !G.jump;
  G.burn = burning ? Math.min(1, G.burn + dt / AB.rampUp) : Math.max(0, G.burn - dt / AB.rampDown);
  // brake capacitor: drains fast, refills slowly, will not restart from nearly empty
  const BR = CONFIG.brake;
  if (G.brakeLock && !inp.brake) G.brakeLock = false;   // an empty capacitor needs the button let go first
  const braking = inp.brake && !G.brakeLock && !G.jump && (G.brake > 0 || G.cap >= BR.minCharge);
  if (braking && G.brake === 0) audio.sfx('brake');
  G.brake = braking ? Math.min(1, G.brake + dt / BR.rampUp) : Math.max(0, G.brake - dt / BR.rampDown);
  G.cap = braking ? Math.max(0, G.cap - dt / BR.drainSeconds) : Math.min(1, G.cap + dt / BR.rechargeSeconds);
  if (braking && G.cap <= 0) G.brakeLock = true;
  player.speed = G.cruise * (1 + (AB.factor - 1) * G.burn) * (1 - (1 - BR.factor) * G.brake);
  // afterburner: the ship goes where it points; no steering until the burn has died down
  player.update(dt, G.burn > 0 ? { ...inp, x: 0, y: 0 } : inp, onPlayerShot);
  if (G.burn > 0 && !G.jump) {
    G.burnPoints += Math.max(0, player.speed - G.cruise) * dt * AB.pointsPerUnit;
    const whole = Math.floor(G.burnPoints);
    if (whole > 0) { G.burnPoints -= whole; addScore(whole); }
  }
  if (interlude.phase !== 'off') { const ev = interlude.tick(dt, p.z); if (ev) interludeEvent(ev); }
  tickWeather(dt, onBeat);
  // music follows the drama: storms darken it, the boss turns it phrygian and fast
  const mood = G.jump ? 'jump' : interlude.phase === 'boss' ? 'boss' : world.biome === 'space' ? 'space' : (G.wx.phase === 'warn' || G.wx.phase === 'in' || G.wx.phase === 'hold') ? 'storm' : 'normal';
  if (mood !== G.mood) { G.mood = mood; audio.music.setMood(mood); }
  // spread and rapid stack: both at once means a fast fan
  player.fireRate = CONFIG.fireRate * (pickupState.has('rapid') ? CONFIG.rapidFactor : 1);
  player.shotPattern = pickupState.has('spread') ? 'spread' : 'single';

  world.update(dt, p.z);
  const spawns = world.pendingSpawns(p.z);
  for (let i = 0; i < spawns.length; i++) spawnEnemy(spawns[i]);
  enemies.update(dt, player, world.level);

  const shots = player.shots();
  world.blockShots(shots, onShotBlocked);
  handleKills(enemies.resolveShots(shots), true);

  if (world.bonusGate(player)) grantReward('BONUS GATE');
  const got = pickups.update(dt, player);
  for (let i = 0; i < got.length; i++) collect(got[i]);

  if (!player.invulnerable) {
    const kind = world.collisionKind(player);
    if (kind === 1) debug.rowHits++; else if (kind === 2) debug.structHits++;
    if (!debug.invincible) {
      if (kind !== 0) damage(true);
      else if (enemies.hitsPlayer(player)) damage(false);
    }
  }
  pickupState.tick(dt);
  if (G.shieldFlash > 0) G.shieldFlash = Math.max(0, G.shieldFlash - dt);
  if (G.powerFlash > 0) { G.powerFlash = Math.max(0, G.powerFlash - dt); if (onBeat && G.tickCount % 3 === 0) fx.trail(p.x, p.y, p.z, fx.palette.GOLD, 7, 0.35); }

  // effects that follow the simulation
  if (onBeat && G.tickCount % 2 === 0) {
    for (let i = 0; i < shots.length; i++) { const s = shots[i]; if (s.active) fx.trail(s.x, s.y, s.z - 2, 4); }
    fx.exhaust(p.x, p.y, p.z, player.speed);
    if (G.burn > 0.3) fx.exhaust(p.x, p.y, p.z, player.speed);   // the afterburner flame
    if (G.jump) fx.jumpStreaks(p.x, p.y, p.z, 10);
  }
  if (onBeat && G.tickCount % 3 === 0) fx.ambient(p.x, 0, p.z, 1, AMBIENT[world.biome] ?? 4);

  const wall = world.nextWallDistance(p.z);
  const warnAt = CONFIG.minReactionSeconds * player.speed;
  if (wall < warnAt && !G.wallWarned) { G.wallWarned = true; audio.sfx('wallWarning'); }
  else if (wall > warnAt) G.wallWarned = false;
}

/** Advance the simulation by `seconds` in fixed steps, ignoring wall-clock time. */
function step(seconds) {
  const inp = input.poll();
  const n = Math.round(seconds / CONFIG.fixedDt);
  for (let i = 0; i < n && G.state === 'play'; i++) tick(CONFIG.fixedDt, inp);
}

// ---------------------------------------------------------------- camera / resize
const shipScreen = new THREE.Vector3();
/** Where the ship is on screen, and what the ring around it shows. */
function reticleState() {
  shipScreen.set(player.position.x, player.position.y, 0).project(camera);
  return {
    x: (shipScreen.x * 0.5 + 0.5) * window.innerWidth, y: (-shipScreen.y * 0.5 + 0.5) * window.innerHeight,
    spread: pickupState.weaponLevel('spread'), rapid: pickupState.weaponLevel('rapid'), kept: pickupState.kept,
  };
}

function updateCamera(dt, snap = false) {
  const p = player.position;
  const k = snap ? 1 : Math.min(1, CONFIG.cameraLag * dt);
  cam.x += (p.x * cam.follow - cam.x) * k;
  cam.y += (p.y * CONFIG.cameraHeightFollow + CONFIG.cameraUp - cam.y) * k;
  // afterburner: the camera falls back as the ship surges ahead, and closes in again as it slows
  const pullTo = G.state === 'play' ? G.burn : 0;
  cam.pull += (pullTo - cam.pull) * (snap ? 1 : Math.min(1, dt * (pullTo > cam.pull ? 5 : 7)));
  const AB = CONFIG.afterburner;
  camera.position.set(cam.x + fx.shakeX, cam.y + fx.shakeY + cam.pull * AB.cameraRise, CONFIG.cameraBack + cam.pull * AB.cameraPull);
  camera.rotation.set(-CONFIG.cameraPitch, 0, -player.roll * 0.1);
  const fov = (G.jump ? Math.max(cam.baseFov, CONFIG.interlude.jumpFov) : cam.baseFov) + cam.pull * AB.fovBoost;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov += (fov - camera.fov) * (snap ? 1 : Math.min(1, dt * 4)); camera.updateProjectionMatrix(); }
}
function attractCamera(time) {
  camera.position.set(Math.sin(time * 0.23) * 12, 15 + Math.sin(time * 0.31) * 4, CONFIG.cameraBack);
  camera.rotation.set(-CONFIG.cameraPitch * 0.7, 0, Math.sin(time * 0.23) * -0.02);
}

function resize() {
  const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
  const aspect = w / h;
  const need = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(rad(36)) / aspect));   // keep at least 72 degrees across
  camera.fov = cam.baseFov = clamp(Math.max(CONFIG.cameraFov, need), CONFIG.cameraFov, CONFIG.cameraMaxFov);
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  const halfWidth = CONFIG.cameraBack * Math.tan(rad(camera.fov / 2)) * aspect;
  cam.follow = clamp(1 - (0.86 * halfWidth - CONFIG.shipHalfExtents.hw - 1) / CONFIG.corridorHalfWidth, CONFIG.cameraFollowX, 0.97);
  fx.resize(w, h);
  touch.relayout();
  if (touching && h > w && G.state === 'play') setState('pause');   // held upright: the hint to turn the device covers the game
}

const probe = new THREE.PerspectiveCamera();
const v = new THREE.Vector3();
/** True if the ship is fully on screen at every corner of the play corridor. */
function corridorOnScreen() {
  probe.copy(camera);
  const s = CONFIG.shipHalfExtents;
  const top = CONFIG.bands * CONFIG.bandHeight - 1.2;
  for (const px of [-CONFIG.corridorHalfWidth, CONFIG.corridorHalfWidth]) for (const py of [CONFIG.shipMinY, top]) {
    probe.position.set(px * cam.follow, py * CONFIG.cameraHeightFollow + CONFIG.cameraUp, CONFIG.cameraBack);
    probe.rotation.set(-CONFIG.cameraPitch, 0, 0);
    probe.updateMatrixWorld(true);
    for (const dx of [-s.hw, s.hw]) for (const dy of [-s.hh, s.hh]) {
      v.set(px + dx, py + dy, 0).project(probe);
      if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || v.z > 1) return false;
    }
  }
  return true;
}

// ---------------------------------------------------------------- frame
function render(dt) {
  const front = G.state === 'boot' || G.state === 'title';
  const origin = front ? G.attractZ : player.position.z;
  const time = fx.time();
  fx.update(G.state === 'pause' ? 0 : dt, origin);
  if (front) attractCamera(time); else updateCamera(dt);

  world.render(time, origin, camera);
  player.render(time, G.shieldFlash > 0, G.state === 'play' ? G.burn : 0);
  enemies.render(time, origin);
  pickups.render(time, origin);

  hud.tick(dt);
  if (!front) {
    hud.update({
      score: G.score, highScore: Math.max(G.highScore, G.score), lives: player.lives, level: world.level, band: player.band,
      y: player.position.y, weapon: pickupState.weapon, weaponRemaining: pickupState.weaponRemaining, weaponKept: pickupState.weaponKept,
      reticle: reticleState(), interlude: interludeStatus(), chain: chain.count, burn: G.burn, cap: G.cap, braking: G.brake > 0.05, cheated: G.cheated, shieldHp: pickupState.shieldHp, shieldLevel: pickupState.shieldLevel,
    });
  }

  if (G.state === 'boot' && title.opaque()) { renderer.setRenderTarget(null); renderer.clear(); }
  else fx.render();
  if (front) {
    renderer.autoClear = false;
    renderer.clearDepth();
    title.render(camera.aspect);
    renderer.autoClear = true;
  }
}

function frame(ms) {
  const dt = Math.min(CONFIG.maxFrameDt, Math.max(0, ms / 1000));
  const inp = input.poll();
  const any = input.anyCount();
  const anyKey = any !== lastAny; lastAny = any;
  const gestures = input.gestureCount(), clicks = input.clickCount();
  const anyGesture = gestures !== lastGesture, clicked = clicks !== lastClick;
  lastGesture = gestures; lastClick = clicks;
  const taps = input.tapCount(), tapped = taps !== lastTap;
  lastTap = taps;
  const pauseEdge = inp.pause && !prev.pause, muteEdge = inp.mute && !prev.mute;
  prev.fire = inp.fire; prev.pause = inp.pause; prev.mute = inp.mute;
  if (muteEdge) { audio.setMuted(!audio.muted); audioChanged(); }
  G.stateT += dt;

  switch (G.state) {
    case 'boot':
      title.update(dt, tapped || (title.phase === 'boot' ? anyGesture : anyKey));
      if (!title.opaque()) { G.attractZ += 75 * dt; world.update(dt, G.attractZ, true); }
      break;
    case 'title':
      title.update(dt, false);
      G.attractZ += 75 * dt; world.update(dt, G.attractZ, true);
      if (optionsOpen) { if (anyKey || tapped) showOptions(false); break; }
      if ((clicked || tapped) && G.stateT > 0.3) { startRun(); break; }
      if (!inp.fire) G.armed = true;
      else if (G.armed && G.stateT > 0.3) startRun();
      break;
    case 'play':
      if (pauseEdge) { setState('pause'); break; }
      if (!FD.manual && !dbg.open) {
        const { n, h } = splitFrame(dt, CONFIG.fixedDt);
        for (let i = 0; i < n && G.state === 'play'; i++) tick(h, inp);
      }
      break;
    case 'pause':
      if (optionsOpen) { if (anyKey || tapped) showOptions(false); break; }
      if (pauseEdge) {
        if (G.stateT < 0.15) break;   // a double tap must not answer the question
        if (G.quitAsk) quitToTitle();
        else askQuit();
      } else if (anyKey && !inp.pause) setState('play');
      break;
    case 'gameover':
      if (!inp.fire) G.armed = true;
      if (G.stateT > 1) { hud.allowContinue(); if ((G.armed && inp.fire) || anyKey || tapped) toTitle(); }
      break;
    default: break;
  }
  render(dt);
}

let lastNow = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const ms = lastNow ? now - lastNow : 16;
  lastNow = now;
  frame(ms);
  if (G.state === 'play' && !FD.manual) {
    if (options.graphics === 'AUTO') quality.sample(ms);
    applyGraphics();
  }
  fpsMeter.frame(ms);
}

// ---------------------------------------------------------------- wiring
input.onGesture(() => { audio.unlock(); });
title.onLogo = () => { audio.music.start(); setState('title'); };
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 300));   // iOS reports the new size late
document.addEventListener('visibilitychange', () => {
  if (document.hidden && G.state === 'play') setState('pause');
  if (HANDHELD) audio.sleep(document.hidden);   // no title music out of a pocket
});
window.addEventListener('blur', () => { if (G.state === 'play') setState('pause'); });   // a click beside the embedded game: nobody is steering any more
input.onPadLost(() => { if (G.state === 'play') setState('pause'); });   // pulled controller: pause, never keep its last stick or trigger

/** Debug and test handle. */
const FD = {
  ready: false,
  manual: false,           // true: the animation loop renders but does not advance the simulation
  G, CONFIG, rules, debug, input, player, world, enemies, pickups, pickupState, fx, audio, title, hud, touch, options, quality,
  get touching() { return touching; },
  get state() { return G.state; },
  get score() { return G.score; }, set score(n) { G.score = n; },
  get highScore() { return G.highScore; },
  setState, startRun, toTitle, warp, step, frame, collect, corridorOnScreen,
  crtActive: () => title.crtActive(),
  interlude, chain, cheat, showDebug, camera, copyBrag, bragLink, quitToTitle,
  get cap() { return G.cap; },
  get burn() { return G.burn; },
  get jumping() { return G.jump; },
  spawn: (type, dz, band, x) => enemies.spawn({ type, band, x, z: player.position.z + dz, pattern: 'single', phase: 0 }),
  dropPickup: (kind, dz, x, y) => pickups.drop(kind, x, y, player.position.z + dz),
  /** Renders a frame and returns how many distinct colours a 6x6 sample of the canvas holds. */
  snapshotColors() {
    render(0);
    const gl = renderer.getContext();
    const px = new Uint8Array(4), seen = new Set();
    for (let i = 1; i <= 6; i++) for (let j = 1; j <= 6; j++) {
      gl.readPixels(Math.floor((gl.drawingBufferWidth * i) / 7), Math.floor((gl.drawingBufferHeight * j) / 7), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      seen.add(px.join(','));
    }
    return seen.size;
  },
};
window.__fd = FD;

setTouching(HANDHELD);
fx.applyQuality(wantedTier());
resize();
player.visible = false;
world.reset(((Math.random() * 1e9) | 0) + 1, 0, { empty: true });
title.start();
setState('boot');
const fail = document.getElementById('loadfail');
if (fail) fail.style.display = 'none';
FD.ready = true;
requestAnimationFrame(loop);
