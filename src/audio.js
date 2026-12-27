// The songs and sound effects of Future Defender. Kosmotron's synth plays them.
import { arcadeSfx } from 'kosmotron';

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
 * The same tune in several moods. 'storm' (fog, sandstorm, typhoon): darker minor turn with a harmonic-minor
 * E chord, a relentless eighth-note bass and a lower, grittier arpeggio. 'boss': phrygian and faster, with a
 * double-time kick, heavier snare and a crash on every bar.
 */
export const SONGS = {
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

/** Beats per minute: the music gets faster with the level, up to a limit. */
export const tempoForLevel = (level) => Math.min(164, 112 + Math.max(0, level) * 2.6);

/** Shots, explosions and pickups are Kosmotron's; these are the game's own. */
export function sfx(synth) {
  const { tone, noise } = synth, arcade = arcadeSfx(synth);
  return {
    ...arcade,
    bomb() { noise(1.7, 0.7, 6000, 60); tone('sine', 200, 22, 1.4, 0.7); tone('square', 1800, 90, 0.9, 0.12); },
    thunder() { noise(1.6, 0.5, 1800, 60, 0.15); tone('sine', 70, 30, 1.2, 0.35, 0.1); },
    jump() { tone('sawtooth', 80, 1600, 1.1, 0.16); noise(1.2, 0.22, 300, 9000, 0, undefined, 'bandpass'); },
    brake() { tone('sawtooth', 900, 120, 0.35, 0.1); noise(0.3, 0.12, 2000, 300, 0, undefined, 'lowpass'); },
    playerDeath() { arcade.bigExplosion(); tone('sawtooth', 700, 50, 0.9, 0.25); },
    wallWarning() { tone('square', 620, 620, 0.07, 0.1); tone('square', 620, 620, 0.07, 0.1, 0.12); },
    loadNoise() { for (let i = 0; i < 14; i++) tone('square', Math.random() < 0.5 ? 1200 : 2400, Math.random() < 0.5 ? 1200 : 2400, 0.022, 0.07, i * 0.024); },
  };
}
