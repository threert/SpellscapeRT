import { clamp } from '../game/terrain.ts'
import type { Voice } from './instruments.ts'

// Fallen Orbit · original action theme. One bar is 50 video frames at 30 fps.
export const bpm = 144
export const stepTime = 60 / bpm / 4
export const stepsPerBar = 16
export const bars = 32
const transpose = [0, -2, 3, -3, 2]
// Bass, inner voice, fifth. Inversions keep the string section together.
const harmony = [
  [0, 3, 7],
  [-4, 0, 3],
  [3, 7, 10],
  [-2, 2, 5],
  [0, 3, 7],
  [-4, 0, 3],
  [5, 8, 12],
  [-5, -1, 2],
]
// Sixteenth, pitch relative to D4, duration in sixteenths. An eight-bar call
// and answer, with shorter statements over the second half of the loop.
const theme = [
  [
    [0, 0, 3],
    [3, 7, 2],
    [6, 10, 2],
    [8, 12, 5],
    [14, 10, 2],
  ],
  [
    [0, 8, 3],
    [3, 7, 2],
    [6, 3, 6],
    [12, 0, 2],
    [14, 3, 2],
  ],
  [
    [0, 7, 4],
    [4, 10, 2],
    [7, 12, 3],
    [10, 15, 4],
    [14, 12, 2],
  ],
  [
    [0, 10, 5],
    [6, 7, 2],
    [8, 5, 6],
    [14, 2, 2],
  ],
  [
    [0, 0, 3],
    [3, 7, 2],
    [6, 10, 2],
    [8, 12, 3],
    [11, 15, 2],
    [13, 14, 2],
  ],
  [
    [0, 12, 5],
    [6, 10, 2],
    [8, 8, 4],
    [12, 7, 2],
    [14, 3, 2],
  ],
  [
    [0, 5, 4],
    [4, 7, 2],
    [6, 8, 4],
    [10, 12, 3],
    [14, 8, 2],
  ],
  [
    [0, 7, 7],
    [8, 2, 3],
    [11, -1, 2],
    [14, 7, 2],
  ],
]
const bridge = [6, 0, 1, 3, 6, 1, 4, 7]
const drums = [
  [0, 6, 8, 11],
  [0, 3, 7, 10],
  [0, 6, 8, 14],
  [0, 3, 6, 10, 13],
]
const riff = [0, 2, 1, 2, 0, 1, 2, 1]
export interface Note {
  voice: Voice
  pitch: number
  gain: number
  pan: number
  beats: number
  offset: number
}
export type Mood = { world: number; action: number; stopped: boolean }
export function notes(step: number, mood: Mood) {
  const out: Note[] = []
  const put = (voice: Voice, pitch: number, gain: number, pan = 0, beats = 0, offset = 0) => {
    out.push({ voice, pitch, gain, pan, beats, offset })
  }
  const stepInLoop = step % (stepsPerBar * bars)
  const bar = Math.floor(stepInLoop / 16)
  const section = Math.floor(bar / 8)
  const b = bar % 8
  const i = step % 16
  const turn = b === 3 || b === 7
  const chord = section === 2 ? bridge[b] : b
  const [root, third, fifth] = harmony[chord]
  const d = transpose[mood.world] ?? 0
  const heat = clamp(mood.action)
  const heavy = section === 1 || section === 3 || heat > 0.6
  const side = i % 4 === 0 ? 1 : -1
  if (mood.stopped) {
    // Time magic lets the beat continue under a glassy half-time refrain.
    if (i % 8 === 0) put('kick', -3, 0.28)
    if (i % 4 === 0) put('pick', 62 + d + [root, third, fifth, third][i / 4], 0.16, 0.31 * side)
    if (i === 0) put('brass', 50 + d + root, 0.14, -0.17, 14)
    if (i === 8) put('drum', -5, 0.15, 0.4)
    return out
  }

  const kick = section === 2 && b < 4 ? i === 0 || i === 8 : drums[b % 4].includes(i) || (heavy && i === 8)
  // Let the solo carry the bridge. Pull the drums out for the last two
  // eighth notes so the next downbeat lands clearly.
  if (section === 2 && b < 4) {
    if (i === 0 || i === 8) put('kick', -1, 0.57)
    if (i === 8) put('snare', -4, 0.39)
    if (i === 3 || i === 11 || i === 14) put('drum', i === 11 ? -2 : 3, 0.24, i < 8 ? -0.43 : 0.45)
  } else if (!(b === 7 && i >= 12 && section % 2 === 1)) {
    // Breakbeat, interlocking drums and alternating left and right hat accents.
    if (kick) put('kick', 0, i === 0 ? 0.66 : 0.55)
    if (i === 4 || i === 12) {
      put('snare', 0, 0.47)
      put('snare', 3, 0.16, 0.38, 0, 0.014)
    }
    if (i % 2 === 0) put('tick', i % 4 ? 0 : -4, i % 4 ? 0.134 : 0.063, 0.29 * side)
    if ((heavy || turn) && [3, 7, 11, 15].includes(i)) put('tick', 2, 0.06, -0.44, 0, 0.009)
    if (i === 0 && b % 4 === 0) put('crash', b === 4 ? 2 : 0, 0.32, 0.23)
    if (i === 0 || i === 6 || i === 11 || (i === 14 && heavy)) {
      put(
        'drum',
        i === 0 ? -3 : i === 6 ? 3 : 1,
        (i === 0 ? 0.29 : 0.19) + heat * 0.062,
        i === 0 ? -0.25 : 0.39,
        0,
        0.006,
      )
    }
    if (turn && i >= 12) {
      const n = i - 12
      put('drum', [7, 5, 1, -2][n], 0.172 + n * 0.04, 0.56 - n * 0.34)
      if (b === 7 || heavy) put('snare', n - 3, 0.09 + 0.039 * n, 0.21 * (n - 2))
    }
    if ((i === 2 || i === 10) && heavy) put('drum', 8, 0.091, side * 0.41, 0, 0.011)
  }

  // Pulse bass, bowed ostinato and short horn chords.
  if ([0, 3, 6, 8, 11, 14].includes(i)) {
    const up = i === 14 || (heavy && i === 6) ? 12 : 0
    put(
      'bass',
      38 + d + root + up,
      (up ? 0.194 : 0.288) * (kick ? 0.91 : 1),
      0,
      i === 6 || i === 14 ? 1.77 : 2.56,
      kick ? 0.022 : 0.002,
    )
  }
  if (i % 2 === 0) {
    const pitch = 50 + d + [root, third, fifth][riff[i / 2]]
    put('bow', pitch, 0.137 + heat * 0.024, side * 0.52, i % 4 ? 1.6 : 1.27)
    if (heavy || section === 2) put('bow', pitch + 12, 0.073, -0.5 * side, 1.8, 0.011)
  }
  if (i === 0 || (i === 8 && heavy)) {
    put('brass', 50 + d + root, 0.129, -0.37, i === 0 ? 6 : 3.4)
    put('brass', 50 + d + fifth, 0.119, 0.4, i === 0 ? 6 : 3.4, 0.015)
    if (heavy) put('brass', 62 + d + third, 0.08, 0.13, 3.5, 0.01)
  }
  if (i === 2 || i === 7 || i === 10 || i === 15) {
    const p = 62 + d + (i === 15 ? third : i === 7 ? root : fifth)
    put('pick', p + (i === 10 ? 12 : 0), i === 15 ? 0.1 : 0.125, i > 7 ? -0.49 : 0.47, 0, 0.009)
  }

  if (section !== 2 || b >= 6) {
    for (const [on, pitch, length] of theme[b]) {
      if (i !== on) continue
      const key = 62 + d + pitch
      put('lead', key, heavy ? 0.196 : 0.17, 0.035, length)
      put('pick', key, 0.132, -0.14, length + 0.84)
      if (heavy) put('brass', key - 12, 0.098, -0.15, length + 0.1, 0.009)
      if (section === 3 && length >= 4) put('pick', key + 12, 0.066, 0.65, 2.5, 0.014)
    }
  } else if ([0, 3, 6, 10, 14].includes(i)) {
    const note = 62 + d + (i === 10 ? fifth + 12 : i === 3 ? third : i === 6 ? fifth : root)
    put('pick', note, 0.22, -0.17, 4)
    put('lead', note - 12, 0.135, 0.2, 2.75)
  }
  if (section === 2 && b < 4) for (const n of out) n.gain *= 0.83
  if (section === 3) for (const n of out) n.gain *= 1.105
  return out
}
