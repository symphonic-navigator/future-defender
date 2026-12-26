// Everything you hear is synthesised here with Web Audio. All methods are no-ops until unlock() succeeds.

import { MAX_VOLUME } from './settings.js';
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
// Four bars: Am, F, C, G. Bass roots (MIDI) and arpeggio chord tones.
const BARS = [
  { root: 33, chord: [57, 60, 64, 69] },
  { root: 29, chord: [53, 57, 60, 65] },
  { root: 36, chord: [55, 60, 64, 67] },
  { root: 31, chord: [55, 59, 62, 67] },
];
const BASS_STEPS = [0, -1, 12, 0, -1, 0, 12, -1, 0, -1, 12, 0, 7, -1, 12, 7];   // semitone offsets per 16th, -1 = rest
const ARP_STEPS = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 3, 2, 1, 2];

/**
 * The same tune in three moods. 'storm' (fog, sandstorm, typhoon): darker minor turn with a harmonic-minor
 * E chord, a relentless eighth-note bass and a lower, grittier arpeggio. 'boss': phrygian and faster, with a
 * double-time kick, heavier snare and a crash on every bar.
 */
const MOODS = {
  normal: { bars: BARS, bass: BASS_STEPS, arp: ARP_STEPS, tempo: 1, arpUp: 12, arpWave: 'square', kick: [0, 4, 8, 12], snare: [4, 12], crash: false, drone: false },
  storm: {
    bars: [
      { root: 33, chord: [57, 60, 64, 69] },   // Am
      { root: 29, chord: [53, 57, 60, 65] },   // F
      { root: 26, chord: [50, 53, 57, 62] },   // Dm
      { root: 28, chord: [52, 56, 59, 64] },   // E (G sharp: the harmonic-minor pull back to Am)
    ],
    bass: [0, 0, 12, 0, 0, 0, 12, 0, 0, 0, 12, 0, 0, 1, 12, 0],
    arp: [0, 2, 1, 3, 0, 2, 1, 3, 3, 1, 2, 0, 3, 1, 2, 0],
    tempo: 1.08, arpUp: 0, arpWave: 'sawtooth', kick: [0, 4, 8, 12, 14], snare: [4, 12], crash: false, drone: true,
  },
  boss: {
    bars: [
      { root: 33, chord: [57, 60, 64, 69] },   // Am
      { root: 34, chord: [58, 62, 65, 70] },   // Bb: the phrygian half step up, the menace
      { root: 31, chord: [55, 58, 62, 67] },   // Gm
      { root: 34, chord: [58, 62, 65, 70] },   // Bb
    ],
    bass: [0, 0, 12, 0, 0, 0, 12, 0, 0, 0, 12, 0, 0, 12, 0, 12],
    arp: [3, 2, 1, 0, 3, 2, 1, 0, 2, 3, 2, 1, 0, 1, 2, 3],
    tempo: 1.18, arpUp: 12, arpWave: 'sawtooth', kick: [0, 2, 4, 6, 8, 10, 12, 14], snare: [4, 12, 15], crash: true, drone: true,
  },
  // deep space without the boss: slow, open, glassy. High triangle sparkle over pads, barely any drums.
  space: {
    bars: [
      { root: 33, chord: [57, 64, 67, 71] },   // Am9 (no third, wide)
      { root: 29, chord: [53, 60, 64, 69] },   // Fmaj7
      { root: 26, chord: [50, 57, 60, 64] },   // Dm9
      { root: 28, chord: [52, 57, 59, 64] },   // Esus
    ],
    bass: [0, -1, 12, 0, -1, 12, 7, -1, 0, -1, 12, 0, -1, 12, 7, 12],
    arp: [0, 2, 3, 1, 2, 3, 0, 3, 1, 2, 3, 2, 0, 1, 3, 2],
    tempo: 1.06, arpUp: 24, arpWave: 'triangle', kick: [0, 6, 8, 14], snare: [4, 12], crash: false, drone: true, hats: [2, 6, 10, 14], soft: true,
  },
  // hyperspace: each bar a whole step higher, a fast saw arpeggio and a riser: the never-ending climb
  jump: {
    bars: [
      { root: 33, chord: [57, 60, 64, 69] },   // Am
      { root: 35, chord: [59, 62, 66, 71] },   // Bm
      { root: 37, chord: [61, 64, 68, 73] },   // C#m
      { root: 39, chord: [63, 66, 70, 75] },   // D#m
    ],
    bass: [0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 0, 12],
    arp: [0, 1, 2, 3, 1, 2, 3, 0, 2, 3, 0, 1, 3, 0, 1, 2],
    tempo: 1.4, arpUp: 24, arpWave: 'sawtooth', kick: [0, 4, 8, 12], snare: [], crash: true, drone: true, hats: [1, 3, 5, 7, 9, 11, 13, 15], riser: true,
  },
  // title: a martial, Origin-style fanfare in D minor. Timpani, snare rolls, brass stabs and a lead line.
  title: {
    bars: [
      { root: 26, chord: [62, 65, 69] },   // Dm
      { root: 22, chord: [58, 62, 65] },   // Bb
      { root: 29, chord: [60, 65, 69] },   // F
      { root: 24, chord: [60, 64, 67] },   // C
    ],
    bass: [0, -1, -1, -1, -1, -1, 0, -1, 0, -1, -1, -1, 12, -1, 0, -1],
    arp: null,
    lead: [
      [74, -1, -1, 69, -1, -1, 74, -1, 77, -1, -1, -1, 76, -1, 74, -1],
      [77, -1, -1, 74, -1, -1, 70, -1, 74, -1, -1, -1, 72, -1, 70, -1],
      [72, -1, -1, 69, -1, -1, 72, -1, 77, -1, -1, -1, 79, -1, 77, -1],
      [76, -1, -1, -1, -1, -1, 72, -1, 76, -1, 79, -1, 81, -1, -1, -1],
    ],
    stabs: [0, 6, 8],
    tempo: 1.14, arpUp: 0, arpWave: 'square', kick: [], timpani: [0, 8], snare: [4, 10, 12], roll: [13, 14, 15], crash: true, drone: false, hats: [2, 6, 10, 14],
  },
};

export function createAudio() {
  let ctx = null, master = null, sfxBus = null, musicBus = null, noiseBuffer = null;
  let volume = MAX_VOLUME;
  // squared, because loudness is not heard linearly
  const masterGain = () => (muted ? 0 : 0.8 * (volume / MAX_VOLUME) ** 2);
  let muted = false, lastShot = 0;
  let timer = null, nextStep = 0, step = 0, tempo = 112, playing = false;
  let mood = MOODS.normal, wantMood = MOODS.normal;

  function build() {
    master = ctx.createGain(); master.gain.value = masterGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6;
    master.connect(comp); comp.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.42; musicBus.connect(master);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const ready = () => !!ctx && ctx.state === 'running';

  function tone(type, f0, f1, dur, vol, when = 0, bus = sfxBus) {
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, f0, f1, when = 0, bus = sfxBus, type = 'lowpass') {
    const t = ctx.currentTime + when;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuffer; s.loop = true;
    f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus);
    s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }

  const SFX = {
    shot() { const now = ctx.currentTime; if (now - lastShot < 0.05) return; lastShot = now; tone('square', 1100, 240, 0.09, 0.09); },
    hit() { noise(0.05, 0.16, 6000, 2500, 0, sfxBus, 'highpass'); tone('triangle', 1400, 700, 0.05, 0.1); },
    explosion() { noise(0.45, 0.4, 2400, 140); tone('sine', 150, 40, 0.3, 0.4); },
    bigExplosion() { noise(1.1, 0.6, 3200, 80); tone('sine', 110, 26, 0.8, 0.6); tone('sawtooth', 220, 40, 0.5, 0.15); },
    pickup() { [72, 76, 79, 84].forEach((n, i) => tone('square', NOTE(n), NOTE(n), 0.09, 0.12, i * 0.055)); },
    shield() { tone('sawtooth', 180, 1400, 0.3, 0.18); noise(0.3, 0.15, 800, 6000, 0, sfxBus, 'bandpass'); },
    bomb() { noise(1.7, 0.7, 6000, 60); tone('sine', 200, 22, 1.4, 0.7); tone('square', 1800, 90, 0.9, 0.12); },
    powerUp() {
      // a rising level-up run with a shimmer on top
      [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => tone('square', NOTE(n), NOTE(n), 0.12, 0.12, i * 0.045));
      [84, 88, 91, 96].forEach((n, i) => tone('triangle', NOTE(n), NOTE(n + 12), 0.35, 0.08, 0.3 + i * 0.06));
      tone('sawtooth', 220, 1760, 0.5, 0.06, 0.05);
      noise(0.6, 0.08, 4000, 12000, 0.25, sfxBus, 'highpass');
    },
    thunder() { noise(1.6, 0.5, 1800, 60, 0.15); tone('sine', 70, 30, 1.2, 0.35, 0.1); },
    jump() { tone('sawtooth', 80, 1600, 1.1, 0.16); noise(1.2, 0.22, 300, 9000, 0, sfxBus, 'bandpass'); },
    brake() { tone('sawtooth', 900, 120, 0.35, 0.1); noise(0.3, 0.12, 2000, 300, 0, sfxBus, 'lowpass'); },
    life() { [72, 76, 79, 76, 79, 84, 88].forEach((n, i) => tone('square', NOTE(n), NOTE(n), 0.11, 0.13, i * 0.08)); },
    playerDeath() { SFX.bigExplosion(); tone('sawtooth', 700, 50, 0.9, 0.25); },
    wallWarning() { tone('square', 620, 620, 0.07, 0.1); tone('square', 620, 620, 0.07, 0.1, 0.12); },
    beep() { tone('square', 1000, 1000, 0.06, 0.12); },
    loadNoise() { for (let i = 0; i < 14; i++) tone('square', Math.random() < 0.5 ? 1200 : 2400, Math.random() < 0.5 ? 1200 : 2400, 0.022, 0.07, i * 0.024); },
  };

  function schedule() {
    if (!ready() || !playing) return;
    if (nextStep < ctx.currentTime) nextStep = ctx.currentTime + 0.05;
    while (nextStep < ctx.currentTime + 0.14) {
      const s = step % 16;
      if (wantMood !== mood && s % 4 === 0) mood = wantMood;   // moods change on the beat, never mid-note
      const M = mood;
      const stepDur = 60 / (tempo * M.tempo) / 4;
      const when = nextStep - ctx.currentTime;
      const bar = M.bars[Math.floor(step / 16) % M.bars.length];
      const b = M.bass[s];
      if (b >= 0) {
        const t = ctx.currentTime + when;
        const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = 'sawtooth'; o.frequency.value = NOTE(bar.root + b);
        f.type = 'lowpass'; f.Q.value = M.drone ? 11 : 7; f.frequency.setValueAtTime(M.drone ? 1100 : 1500, t); f.frequency.exponentialRampToValueAtTime(M.drone ? 140 : 180, t + stepDur * 0.95);
        g.gain.setValueAtTime(M.drone ? 0.42 : 0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 0.98);
        o.connect(f); f.connect(g); g.connect(musicBus); o.start(t); o.stop(t + stepDur);
      }
      const barIdx = Math.floor(step / 16) % M.bars.length;
      if (M.arp) {
        const n = bar.chord[M.arp[s] % bar.chord.length] + M.arpUp;
        tone(M.arpWave, NOTE(n), NOTE(n), stepDur * (M.soft ? 1.3 : 0.8), M.arpWave === 'square' ? 0.045 : (M.soft ? 0.05 : 0.035), when, musicBus);
      }
      if (M.lead && M.lead[barIdx][s] >= 0) {
        const n = M.lead[barIdx][s];
        tone('square', NOTE(n), NOTE(n), stepDur * 2.6, 0.06, when, musicBus);
        tone('sawtooth', NOTE(n - 12), NOTE(n - 12), stepDur * 2.6, 0.025, when, musicBus);
      }
      if (M.stabs && M.stabs.includes(s)) for (const c of bar.chord) tone('sawtooth', NOTE(c - 12), NOTE(c - 12), stepDur * 1.4, 0.035, when, musicBus);   // brass
      if (M.timpani && M.timpani.includes(s)) tone('sine', NOTE(bar.root + 12) * 1.5, NOTE(bar.root + 12), 0.45, 0.6, when, musicBus);
      if (M.roll && M.roll.includes(s)) for (const k of [0, 0.5]) noise(0.06, 0.16, 6000, 2000, when + k * stepDur, musicBus, 'bandpass');
      if (M.drone && s === 0) {
        // a low sustained root under the whole bar: the floor drops out from under the player
        tone('triangle', NOTE(bar.root + 12), NOTE(bar.root + 12), stepDur * 15.5, M.soft ? 0.09 : 0.11, when, musicBus);
        tone(M.soft ? 'sine' : 'sawtooth', NOTE(bar.chord[1] - 12), NOTE(bar.chord[1] - 12), stepDur * 15.5, M.soft ? 0.06 : 0.03, when, musicBus);
      }
      if (M.kick.includes(s)) tone('sine', 150, 42, 0.16, 0.7, when, musicBus);                // kick
      if (M.snare.includes(s)) noise(0.14, M.crash ? 0.34 : 0.28, 5000, 1200, when, musicBus, 'bandpass');  // snare
      if (M.hats ? M.hats.includes(s) : s % 2 === 0) noise(0.03, 0.08, 9000, 7000, when, musicBus, 'highpass');   // hat
      if (M.crash && s === 0) noise(0.9, 0.16, 12000, 4000, when, musicBus, 'highpass');       // crash
      if (M.riser && s === 0) noise(stepDur * 16, 0.07, 400, 9000, when, musicBus, 'bandpass');  // a whoosh that climbs the whole bar
      nextStep += stepDur;
      step++;
    }
  }

  const audio = {
    get muted() { return muted; },
    get volume() { return volume; },
    state: () => (ctx ? ctx.state : 'none'),

    /** Must be called from inside a user gesture. Resolves false if audio is refused; never throws. */
    async unlock() {
      try {
        if (!ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return false;
          ctx = new AC();
          build();
        }
        if (ctx.state !== 'running') await ctx.resume();
        return ctx.state === 'running';
      } catch {
        return false;
      }
    },
    /** Silence while the page is out of sight; false brings the sound back, at the latest with the next touch. */
    sleep(on) { if (ctx) (on ? ctx.suspend() : ctx.resume()).catch(() => {}); },

    sfx(name) {
      if (!ready() || muted) return;
      const f = SFX[name];
      if (f) { try { f(); } catch { /* a failed sound must never stop the game */ } }
    },

    music: {
      start() { playing = true; step = 0; nextStep = 0; if (!timer) timer = setInterval(schedule, 30); },
      /** Continue (or begin) without restarting the pattern. */
      resume() { if (!playing) { playing = true; nextStep = 0; } if (!timer) timer = setInterval(schedule, 30); },
      stop() { playing = false; },
      /** Tempo rises with the level, capped. */
      setLevel(level) { tempo = Math.min(164, 112 + Math.max(0, level) * 2.6); },
      /** 'normal' | 'storm' | 'boss' | 'space' | 'jump' | 'title'. Switches on the next beat. */
      setMood(name) { wantMood = MOODS[name] ?? MOODS.normal; },
      get mood() { return Object.keys(MOODS).find((k) => MOODS[k] === wantMood); },
      /** Quieter, e.g. on the title screen. */
      setVolume(v) { if (musicBus) musicBus.gain.value = v; },
    },

    setMuted(on) {
      muted = !!on;
      if (master) master.gain.value = masterGain();
    },
    /** Overall volume, 0 to MAX_VOLUME. */
    setMasterVolume(v) {
      volume = v;
      if (master) master.gain.value = masterGain();
    },
  };
  return audio;
}
