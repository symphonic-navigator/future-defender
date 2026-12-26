// All tuning numbers for Future Defender live here. Nothing else holds magic numbers.

function deepFreeze(o) {
  for (const v of Object.values(o)) if (v && typeof v === 'object' && !Object.isFrozen(v)) deepFreeze(v);
  return Object.freeze(o);
}

export const CONFIG = deepFreeze({
  // --- play corridor -------------------------------------------------------
  bands: 4,
  bandHeight: 7,
  corridorHalfWidth: 30,
  shipMinY: 1.6,
  shipHalfExtents: { hw: 1.9, hh: 0.75, hd: 2.2 },

  // --- movement ------------------------------------------------------------
  baseSpeed: 60,
  speedPerLevel: 0.04,     // gentler climb: the cap is reached around level 31 instead of 21
  speedCapFactor: 2.25,
  strafeSpeedX: 38,
  strafeSpeedY: 26,
  strafeAccel: 9,          // how fast velocity follows the stick (1/s)
  maxRoll: Math.PI / 6,    // 30 degrees
  maxPitch: Math.PI / 12,  // 15 degrees
  tiltEase: 8,

  // --- camera --------------------------------------------------------------
  cameraFov: 60,
  cameraMaxFov: 78,
  cameraBack: 13,
  cameraUp: 6,
  cameraHeightFollow: 0.75,
  cameraFollowX: 0.75,
  cameraPitch: (12 * Math.PI) / 180,
  cameraLag: 6,
  viewDistance: 420,

  // --- timing --------------------------------------------------------------
  fixedDt: 1 / 120,
  maxFrameDt: 0.1,
  sectionSeconds: 20,
  sectionsPerBiome: 3,
  minReactionSeconds: 1.5,
  rowHalfDepth: 1.5,
  fairnessWindow: 3,       // seconds around a structure in which rows must leave a way past it
  wallReactionSeconds: 0.5, // a wall hides what stands behind it: extra time to see it through the gap

  // --- lives and score -----------------------------------------------------
  startLives: 3,
  maxLives: 5,
  firstLifeAt: 20000,
  lifeGapFactor: 1.6,
  invulnSeconds: 2,
  scorePerLevel: 0.1,
  baseScore: { drone: 100, weaver: 150, diver: 200, gunship: 500, target: 300, turret: 400, flak: 450, prize: 1500, boss: 10000 },

  // --- weapons and pickups -------------------------------------------------
  fireRate: 6,
  rapidFactor: 3,
  shotSpeed: 300,
  shotRange: 280,
  shotHalfWidth: 0.5,
  shotHalfDepth: 2.2,
  spreadAngles: [0, -0.12, 0.12, 0, 0],       // three shots fan out sideways ...
  spreadBandOffsets: [0, 0, 0, 1, -1],        // ... and two climb / dive into the neighbouring bands
  dropChance: 0.08,
  dropMinGap: 12,
  dropWeights: { spread: 4, rapid: 4, shield: 3, bomb: 1 },
  pickupSeconds: 9,
  pickupRadius: 4.5,
  shieldBurstRadius: 45,

  // --- regenerating shield -------------------------------------------------
  shieldMax: 3,               // hits the shield absorbs before a ship is lost
  shieldRechargeDelay: 3.0,   // seconds without a hit before it starts to recharge
  shieldRechargeSeconds: 2.5, // seconds per recharged point
  shieldHitInvuln: 0.6,       // grace after an absorbed hit
  shieldFlashSeconds: 0.45,   // how long the bubble shows after an absorbed hit

  // --- enemies -------------------------------------------------------------
  enemy: {
    drone: { hp: 1, hw: 2.0, hh: 1.2, hd: 2.0, speed: 22, fireDz: 170, fireChance: 0.3, fireChancePerLevel: 0.06, fireChanceMax: 0.85 },
    weaver: { hp: 1, hw: 2.0, hh: 1.2, hd: 2.0, speed: 16, weaveAmp: 11, weaveFreq: 1.7, fireEvery: 2.6, minRange: 50, maxRange: 210 },
    diver: { hp: 1, hw: 1.8, hh: 1.3, hd: 2.2, speed: 26, diveAt: 150 },
    gunship: { hp: 4, hw: 3.4, hh: 1.8, hd: 3.4, holdDistance: 110, holdSeconds: 7, fireEvery: 1.5 },
    target: { hp: 1, hw: 2.4, hh: 1.7, hd: 2.4 },
    turret: { hp: 2, hw: 2.0, hh: 2.0, hd: 2.0, fireEvery: 1.6, minRange: 45, maxRange: 190 },
    flak: { hp: 2, hw: 2.2, hh: 1.6, hd: 2.2, fireEvery: 2.6, minRange: 60, maxRange: 200, fuse: 0.9, radius: 5.5, linger: 0.25, rowClearSeconds: 1.0 },
    prize: { hp: 6, hw: 3.0, hh: 2.4, hd: 3.0 },
    boss: { hp: 60, hw: 12, hh: 4.2, hd: 8, scale: 1.35, holdDistance: 95, fireEvery: 1.15, fanAngle: 0.16, moveSpeed: 9, bandEvery: 4.5 },
  },
  enemyShotSpeed: 62,
  enemyShotRadius: 0.9,
  spawnAhead: 400,
  gunshipFromLevel: 2,

  // --- afterburner (Tab, or X / B on the pad) -------------------------------
  afterburner: {
    factor: 2.2,            // forward speed while lit; strafing does NOT get faster, that is the risk
    rampUp: 0.1,            // seconds to full burn
    rampDown: 0.3,          // seconds to slow down again: think before you light it
    pointsPerUnit: 1,       // score per unit of distance flown on top of normal speed
    cameraPull: 9,          // the camera falls back this far while it burns
    cameraRise: 2.5,
    fovBoost: 7,
  },

  // --- brake capacitor (L2, or Left Shift) ---------------------------------
  brake: {
    factor: 0.4,            // forward speed while braking: time to pull up at a wall
    rampUp: 0.1,
    rampDown: 0.2,
    drainSeconds: 1.2,      // a full capacitor lasts this long
    rechargeSeconds: 14,    // from empty to full: an emergency tool, not a habit
    minCharge: 0.15,        // below this it will not fire up again from cold
  },

  // --- weather: fog in the city, sandstorms in the wasteland, typhoons at sea ---
  weather: {
    chance: 0.3,            // per sector section from fromLevel on
    fromLevel: 2,
    warnSeconds: 2.5,       // banner first, then it rolls in
    rampSeconds: 2.5,
    holdSeconds: 11,
    near: 6, far: 82,       // fog distances at full strength (walls, grids and enemy fire still shine through)
    urban: { name: 'FOG BANK', color: 0x4a4466 },
    desert: { name: 'SANDSTORM', color: 0xb07a3c },
    sea: { name: 'TYPHOON', color: 0x1e2c3c },
  },

  // --- chains and bonus gates ----------------------------------------------
  escapePenalty: 0.2,       // share of an enemy's score lost when it flies past unharmed (score never below 0)
  chainLength: 3,           // cleared formations in a row that earn a power-up
  bonusGateChance: 0.25,    // share of two-gap walls whose upper gap is a bonus gate
  rewardKinds: ['spread', 'rapid', 'shield', 'bomb'],

  // --- deep-space interlude (after every round of the three sectors) -------
  interlude: {
    seconds: 80,            // length of the space section at section speed; a hyperjump ends it early
    waveSeconds: 30,        // time to fight off the waves
    killGoals: [25, 30, 35], // kills inside waveSeconds that call the boss: 1st, 2nd, 3rd and later interludes
    waveEvery: 2.0,         // a new wave this often
    bossSeconds: 20,        // the boss escapes after this long
    jumpFactor: 8,          // hyperjump speed multiplier once the interlude is over (twice as fast = half the time)
    jumpFov: 96,            // the view opens up while jumping
  },

  // --- pools ---------------------------------------------------------------
  maxShots: 160,
  maxEnemyShots: 96,
  maxEnemiesPerType: 64,
  maxPickups: 8,
  maxFlakBursts: 16,
  maxParticles: 40000,
  maxRings: 28,

  // --- resolution ----------------------------------------------------------
  maxPixelRatio: 2,
  handheldMaxPixels: 2.5e6,    // phones and tablets: the canvas never gets more pixels than this
  // FSR: sharpening in stops (0 = strongest, 2 = nearly none) at 60 % and at 85 % render scale; antialiasing of its source
  fsr: { sharp60: 0.65, sharp85: 1.3, samples: 4 },

  // --- touch controls ------------------------------------------------------
  touch: {
    radius: 0.115,             // button radius as a share of the shorter screen side ...
    minRadius: 36, maxRadius: 62,   // ... within these limits (CSS pixels)
    margin: 16,                // distance from the screen edge or the notch
    deadZone: 0.1,
    slop: 1.5,                 // a button still reacts this far out, in button radii
    sizes: { S: 0.85, M: 1, L: 1.2 },
    travel: { LOW: 1.3, MEDIUM: 1, HIGH: 0.72 },   // thumb travel to full deflection, by sensitivity
  },

  // --- quality governor ----------------------------------------------------
  handheldStartTier: 2,        // phones and tablets start here ...
  handheldBestTier: 1,         // ... and never climb above this: full resolution only costs battery and heat
  slowFrameMs: 20,
  fastFrameMs: 18,             // just above a 60 Hz frame: vsync hides any headroom, so on-time counts as good
  slowFramesToStepDown: 90,
  cappedFrameShare: 0.9,       // if the cheapest tier still takes this share of the frame time, the picture is not the limit
  fastFramesToStepUp: 600,
  fastFramesToStepUpMax: 9600, // the wait doubles each time a better tier proves too heavy

  // --- colours -------------------------------------------------------------
  signalColor: 0xff1a6e,                       // reserved for things that kill you
  bandColors: [0xffb000, 0x3cff7a, 0x2ee6ff, 0xa97bff],
  shotColor: 0xaef2ff,
  biomes: {
    urban: { skyTop: 0x0a0424, skyMid: 0x5a1a7a, horizon: 0xff5aa8, sun: 0xffd36e, ground: 0x0b0d1c, groundLine: 0x3a48ff, fog: 0x3a1458 },
    desert: { skyTop: 0x1a0830, skyMid: 0xb23a4a, horizon: 0xffb25a, sun: 0xfff0a0, ground: 0x7a3a1c, groundLine: 0xffa050, fog: 0x8a3c3a },
    sea: { skyTop: 0x04142e, skyMid: 0x1a5a8c, horizon: 0x6ef0e0, sun: 0xffffff, ground: 0x06284a, groundLine: 0x50e0ff, fog: 0x1a5078 },
    space: { skyTop: 0x000004, skyMid: 0x06031c, horizon: 0x2a0d5a, sun: 0xb48cff, ground: 0x000000, groundLine: 0x3a2a8a, fog: 0x03020c },
  },
});
