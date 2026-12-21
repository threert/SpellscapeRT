import type { Cue } from '../game/game.ts'

// Durations also set the tails of the optional standalone Windows sound bank.
export const tails = {
  impact: 0.87,
  bolt: 0.34,
  slash: 0.71,
  thunder: 2.2,
  beam: 1.96,
  heal: 1.96,
  warp: 1.87,
  star: 1.25,
  blast: 1.84,
  cleave: 1.02,
  hole: 2.21,
  bloom: 2.18,
  swords: 2.1,
  sky: 1.33,
  storm: 2.35,
  eclipse: 1.6,
  scan: 1.64,
  rupture: 2.23,
  collapse: 2.54,
  swordfall: 2.22,
  flourish: 2.32,
  draw: 0.84,
  thrust: 1.31,
}
export type Sound = keyof typeof tails
export function soundOf(skill: Cue['skill']): Sound {
  if (Object.hasOwn(tails, skill)) return skill as Sound
  switch (skill) {
    case 'lightning':
      return 'thunder'
    case 'shatter':
      return 'impact'
    case 'press':
    case 'dive':
      return 'rupture'
    case 'meteor':
    case 'shower':
      return 'sky'
    case 'moon':
    case 'lunge':
      return 'slash'
    case 'fuse':
    case 'orbit':
    case 'volley':
      return 'beam'
    case 'grove':
    case 'restore':
    case 'rewind':
    case 'awaken':
    case 'frost':
    case 'ice':
    case 'freeze':
      return 'heal'
    case 'stop':
    case 'lift':
    case 'gates':
    case 'waygate':
    case 'sword':
    case 'circle':
    case 'antigravity':
    case 'echo':
    case 'blink':
      return 'warp'
    default:
      return 'bolt'
  }
}
type Wave = OscillatorType | 'noise'
type Play = (
  pitch: number,
  end: number,
  length: number,
  volume: number,
  type?: Wave,
  delay?: number,
  attack?: number,
  pan?: number,
) => void

export function sound(name: Sound, play: Play) {
  const rumble = (p: number, len: number, delay = 0) => {
    play(125, 29, len, 0.32 * p, 'triangle', delay)
    play(2400, 75, len, 0.56 * p, 'noise', delay)
    play(81, 34, len * 1.37, 0.31 * p, 'sine', delay + 0.032)
  }
  const chime = (notes: number[], root: number, duration: number, interval: number) => {
    for (const [i, n] of notes.entries()) {
      const f = root * 2 ** (n / 12)
      play(f, f * 0.997, duration, 0.092, 'sine', i * interval, 0.007, i % 2 ? 0.42 : -0.46)
      play(f * 3.05, f * 2.96, 0.36, 0.028, 'sine', i * interval, 0.005, i % 2 ? -0.28 : 0.31)
    }
  }
  switch (name) {
    case 'rupture':
    case 'collapse':
    case 'swordfall':
      rumble(1.08, 1.49)
      play(9200, 136, 0.51, 0.47, 'noise', 0, 0.003)
      play(670, 41, 0.59, 0.29, 'sawtooth', 0.008)
      play(1250, 63, 1.47, 0.47, 'noise', 0.17, 0.066, -0.4)
      play(1000, 110, 1.67, 0.48, 'noise', 0.24, 0.15, 0.47)
      if (name === 'swordfall') chime([19, 14, 12, 7, 0], 293, 1.41, 0.068)
      if (name === 'collapse') play(164, 29, 2.33, 0.27, 'sine', 0.05, 0.11)
      return
    case 'draw':
      play(170, 12300, 0.809, 0.43, 'noise', 0, 0.677)
      play(62, 351, 0.81, 0.13, 'triangle', 0, 0.656)
      return
    case 'slash':
    case 'thrust':
      play(130, 7700, 0.53, 0.53, 'noise', 0, 0.084, -0.38)
      play(8900, 196, 0.47, 0.32, 'noise', 0.079, 0.003, 0.46)
      play(158, 47, 0.49, 0.3, 'triangle', 0.064)
      play(3700, 3460, 0.54, 0.079, 'sine', 0.11, 0.002)
      if (name === 'thrust') {
        rumble(0.79, 0.82, 0.064)
        play(1702, 922, 0.93, 0.11, 'triangle', 0.14)
      }
      return
    case 'thunder':
      rumble(0.87, 1.46, 0.13)
      for (const [i, t] of [0.013, 0.09, 0.163, 0.225, 0.58].entries()) {
        play(12200, 385, 0.38, 0.61 / (1 + i * 0.22), 'noise', t, 0.001, i % 2 ? -0.57 : 0.58)
      }
      return
    case 'hole':
      play(102, 31, 2.05, 0.28, 'triangle', 0, 0.16)
      play(136, 43, 1.95, 0.23, 'sine', 0.042, 0.34)
      play(4790, 110, 1.73, 0.24, 'noise', 0.02, 0.23, -0.43)
      play(143, 3410, 1.85, 0.18, 'noise', 0.08, 0.39, 0.41)
      return
    case 'storm':
      rumble(0.78, 1.42)
      play(514, 3480, 2.21, 0.25, 'noise', 0, 0.54, -0.58)
      play(2436, 340, 2, 0.45, 'noise', 0.23, 0.68, 0.58)
      return
    case 'sky':
    case 'cleave':
    case 'blast':
      play(112, 51, 0.75, 0.35, 'triangle')
      play(151, 6280, 0.91, 0.46, 'noise', 0, 0.45)
      play(160, 570, 0.85, 0.16, 'sine', 0.015, 0.54)
      if (name === 'blast') play(61, 34, 1.6, 0.28, 'sine', 0.13, 0.55)
      return
    case 'star':
      for (let i = 0; i < 8; i++) {
        play(2630, 114, 0.39, 0.33, 'noise', i * 0.106, 0.013, i % 2 ? 0.62 : -0.62)
        play(536, 182, 0.27, 0.1, 'triangle', i * 0.106)
      }
      return
    case 'scan':
      for (let i = 0; i < 8; i++) {
        const hz = 510 + i * 113
        play(hz, hz * 0.77, 0.23, 0.121, 'sine', i * 0.073, 0.003, i % 2 ? 0.56 : -0.54)
      }
      play(5900, 128, 1.59, 0.29, 'noise')
      return
    case 'beam':
      play(778, 84, 0.94, 0.24, 'triangle')
      play(5600, 181, 1.38, 0.48, 'noise')
      play(110, 58, 1.84, 0.33, 'sine')
      play(168, 268, 1.3, 0.18, 'sawtooth', 0.047, 0.19)
      return
    case 'heal':
    case 'bloom':
    case 'flourish':
    case 'swords':
      chime(name === 'swords' ? [7, 14, 19, 24, 26, 31] : [0, 7, 12, 15, 19, 24], 293.665, 1.48, 0.062)
      play(2100, 9100, 0.87, 0.137, 'noise', 0, 0.07)
      if (name === 'flourish') {
        chime([7, 12, 15, 19, 24, 31], 220, 1.64, 0.12)
        play(112, 46, 1.84, 0.29, 'sine', 0.06, 0.23)
      }
      return
    case 'warp':
    case 'eclipse':
      play(68, 340, 1.54, 0.155, 'triangle', 0, 0.22)
      play(137, 681, 1.4, 0.097, 'sine', 0.026, 0.22)
      play(124, 3820, 1.1, 0.287, 'noise', 0, 0.29)
      return
    case 'impact':
      rumble(0.74, 0.48)
      return
    case 'bolt':
      play(479, 68, 0.23, 0.19, 'triangle')
      play(5100, 254, 0.31, 0.22, 'noise')
      return
  }
}
