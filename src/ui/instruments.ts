// One short reference recording per voice, synthesized in memory on unlock.
// Pitch shifting a shared buffer keeps the audio graph small during a swarm.
import { random, TAU } from '../game/terrain.ts'

export const voices = {
  kick: [0.48, 0],
  drum: [1.24, 0],
  snare: [0.42, 0],
  tick: [0.18, 0],
  crash: [1.86, 0],
  bass: [0.78, 38],
  bow: [0.84, 57],
  brass: [2.65, 62],
  pick: [1.89, 69],
  lead: [2.24, 69],
} as const
export type Voice = keyof typeof voices
export const sampleRate = 32000

export function synth(voice: Voice) {
  const [length, key] = voices[voice]
  const f = 440 * 2 ** ((key - 69) / 12)
  const rand = random(1967 + key)
  const data = new Float32Array(Math.ceil(sampleRate * length))
  const { sin, exp, tanh, min, max } = Math
  let last = 0,
    air = 0,
    low = 0,
    peak = 0.01
  for (let i = 0; i < data.length; i++) {
    const t = i / sampleRate
    const white = rand() * 2 - 1
    low += 0.21 * (white - low)
    air += 0.65 * (white - air)
    const noise = air - low
    const high = white - last
    last = white
    const x = TAU * f * t
    let v = 0
    switch (voice) {
      case 'kick': {
        const a = TAU * (48 * t + 2.7 * (1 - exp(-44 * t)) + 0.34 * (1 - exp(-370 * t)))
        const skin = tanh(1.65 * (sin(a) + 0.21 * sin(2 * a) * exp(-8 * t)))
        v = skin * exp(-7.45 * t) + high * 0.34 * exp(-206 * t) + 0.26 * sin(3.4 * a) * exp(-44 * t)
        break
      }
      case 'drum': {
        const a = TAU * (79 * t + 1.47 * (1 - exp(-29 * t)))
        v =
          (sin(a) + 0.62 * sin(1.55 * a) + 0.35 * sin(2.13 * a)) * exp(-3.82 * t) +
          (0.48 * sin(3.82 * a) + 0.44 * sin(5.12 * a) + noise * 0.94) * exp(-26 * t) +
          1.1 * low * exp(-6 * t)
        v = tanh(v * 1.06)
        break
      }
      case 'snare': {
        const a = TAU * (172 * t + 1.48 * (1 - exp(-71 * t)))
        const flam = t < 0.013 ? 0 : exp(-41 * (t - 0.013))
        v =
          0.7 * sin(a) * exp(-16 * t) +
          0.36 * sin(a * 1.76) * exp(-23 * t) +
          noise * (1.22 * exp(-11.7 * t) + 0.67 * flam) +
          0.31 * high * exp(-32 * t)
        v = tanh(v * 1.52)
        break
      }
      case 'tick':
      case 'crash': {
        const ring = sin(25100 * t) * sin(37723 * t) + 0.36 * sin(46870 * t)
        v =
          (0.35 * high + 0.15 * ring + 0.35 * noise) *
          (voice === 'tick'
            ? exp(-41 * t)
            : 0.34 * exp(-1.95 * t) + 0.3 * exp(-11 * t) + 0.18 * exp(-130 * t))
        break
      }
      case 'bass': {
        const p = x + 0.27 * (1 - exp(-82 * t))
        v =
          tanh(
            (sin(p) + 0.31 * sin(2 * p) + 0.48 * sin(p * 0.5) + 0.22 * sin(3 * p - 0.55)) * 1.48 +
              0.57 * sin(4 * p + sin(p) * 0.76) * exp(-15 * t),
          ) * exp(-3.85 * t)
        break
      }
      case 'bow':
      case 'brass': {
        // Detuned runs of partials. The brighter bow attack recedes quickly.
        const bowed = voice === 'bow'
        const p = x + 0.084 * sin(31 * t)
        const bright = exp(-t * (bowed ? 10 : 3.2))
        for (let k = 1; k <= 10; k++) {
          const u = k * p
          const h = sin(u) + 0.51 * sin(u * 1.006 + 0.5 * k) + 0.44 * sin(u * 0.995 - 0.6 * k)
          v += (h * (k <= 3 ? 1 : bright * 0.66 + 0.31)) / (k + 1)
        }
        v += noise * (bowed ? 0.37 : 0.09) * exp(-34 * t)
        v = tanh(v * (bowed ? 1.75 : 1.16)) * exp(-t * (bowed ? 6.4 : 1.21))
        break
      }
      case 'pick': {
        const p = x + 0.24 * (1 - exp(-111 * t))
        const shimmer =
          sin(2.008 * p) * 0.38 + sin(3.014 * p) * 0.32 + sin(5.025 * p) * 0.15 + sin(6.047 * p) * 0.12
        v = sin(p) * exp(-3.43 * t) + shimmer * exp(-7 * t) + 0.38 * noise * exp(-68 * t)
        break
      }
      case 'lead': {
        const p = x + 0.31 * sin(32 * t) * min(1, 4 * t) - 0.56 * exp(-36 * t)
        const body = sin(p) + 0.45 * sin(2 * p - 0.25) + 0.28 * sin(3 * p - 0.37) + 0.13 * sin(4 * p)
        const sides = 0.44 * sin(0.994 * p + 0.42) + 0.46 * sin(1.007 * p - 0.55)
        v = tanh(0.88 * (body + sides + 0.15 * sin(5 * p) * exp(-7 * t))) * exp(-1.37 * t)
        break
      }
    }
    const attack =
      voice === 'brass' ? 0.062 : voice === 'lead' ? 0.028 : voice === 'bow' ? 0.009 : key ? 0.003 : 0.00038
    data[i] = v * min(1, t / attack, (length - t) / 0.044)
    peak = max(peak, Math.abs(data[i]))
  }
  for (let i = 0; i < data.length; i++) data[i] /= peak
  return data
}
