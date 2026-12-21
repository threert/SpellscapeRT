import type { Cue, Game } from '../game/game.ts'
import { random } from '../game/terrain.ts'

// All voices (including percussion) are synthesized on the audio clock.
// The pad and the effects use independent buses, so muting is instantaneous.
const keys = [55, 46.25, 65.41, 49, 73.42]
const score = [
  [0, 7, 14, 15, 19, 22],
  [0, 7, 10, 14, 15, 24],
  [0, 7, 14, 16, 21, 23],
  [0, 5, 7, 10, 15, 17],
  [0, 7, 12, 16, 19, 26],
]
function mix() {
  const a = new AudioContext()
  const music = a.createGain(),
    effects = a.createGain(),
    out = a.createGain()
  music.connect(out)
  effects.connect(out)
  out.connect(a.destination)
  out.gain.value = 0.55
  const hiss = a.createBuffer(1, a.sampleRate * 2, a.sampleRate),
    rand = random(22)
  const samples = hiss.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = rand() * 2 - 1
  function play(
    bus: GainNode,
    pitch: number,
    end: number,
    length: number,
    volume: number,
    type: OscillatorType | 'noise' = 'sine',
    delay = 0,
    attack = 0.009,
  ) {
    const start = a.currentTime + 0.008 + delay
    const envelope = a.createGain()
    envelope.gain.setValueAtTime(0.00001, start)
    envelope.gain.linearRampToValueAtTime(volume, start + attack)
    envelope.gain.exponentialRampToValueAtTime(0.00001, start + length)
    envelope.connect(bus)
    if (type === 'noise') {
      const src = a.createBufferSource(),
        filter = a.createBiquadFilter()
      src.buffer = hiss
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(pitch, start)
      filter.frequency.exponentialRampToValueAtTime(end, start + length)
      src.connect(filter)
      filter.connect(envelope)
      src.start(start)
      src.stop(start + length)
    } else {
      const osc = a.createOscillator()
      osc.type = type
      osc.frequency.setValueAtTime(pitch, start)
      osc.frequency.exponentialRampToValueAtTime(end, start + length)
      osc.connect(envelope)
      osc.start(start)
      osc.stop(start + length)
    }
  }
  let next = 0,
    bar = 0,
    last = -1
  function landscape(world: number) {
    if (world !== last) {
      next = a.currentTime
      last = world
      bar = 0
    }
    if (a.currentTime < next) return
    next = a.currentTime + 3.65
    const tone = keys[world],
      notes = score[world]
    const hertz = (i: number) => tone * 2 ** (notes[i] / 12)
    for (const i of [0, 1, 2, bar % 2 ? 3 : 4]) {
      const p = hertz(i)
      play(music, p, p * 1.009, 13.6, i === 0 ? 0.115 : 0.05, 'sine', i * 0.15, 2.08)
      play(music, p * 2.004, p * 1.999, 10, 0.014, 'triangle', i * 0.2, 1.7)
    }
    if (bar % 4 !== 3)
      for (let j = 0; j < 3; j++) {
        const p = hertz((bar * 3 + j * (world + 1)) % 6) * 2
        play(music, p, p, 4, 0.042, 'sine', 0.35 + j * 0.82, 0.053)
        play(music, p * 2.001, p * 2.003, 1.82, 0.013, 'sine', 0.35 + j * 0.82)
      }
    bar++
  }
  function cue({ skill, power }: Cue) {
    const p = Math.max(0.25, Math.min(power, 1.15))
    if (
      [
        'blast',
        'storm',
        'sky',
        'shower',
        'cleave',
        'meteor',
        'thunder',
        'lightning',
        'dive',
        'press',
        'hole',
        'impact',
        'shatter',
      ].includes(skill)
    ) {
      const boom = skill === 'impact' || skill === 'shatter' ? 0.48 : 1.75
      play(effects, 160, 26, boom, 0.37 * p, 'triangle')
      play(effects, 2900, 90, boom, 0.5 * p, 'noise')
      play(effects, 68, 34, boom * 1.62, 0.32 * p, 'sine', 0.07)
    } else if (
      [
        'heal',
        'bloom',
        'grove',
        'restore',
        'rewind',
        'awaken',
        'freeze',
        'frost',
        'ice',
        'swords',
      ].includes(skill)
    ) {
      for (const [i, n] of [0, 7, 16, 19, 24].entries()) {
        const f = 330 * 2 ** (n / 12)
        play(effects, f, f * 0.999, 1.6, 0.11 * p, 'sine', 0.055 * i)
      }
      play(effects, 2100, 9100, 0.68, 0.081 * p, 'noise', 0, 0.07)
    } else if (
      [
        'warp',
        'stop',
        'eclipse',
        'lift',
        'gates',
        'waygate',
        'sword',
        'circle',
        'antigravity',
        'echo',
      ].includes(skill)
    ) {
      play(effects, 68, 340, 1.7, 0.15 * p, 'triangle', 0, 0.22)
      play(effects, 137, 681, 1.4, 0.09 * p, 'sine', 0.026, 0.22)
      play(effects, 124, 3820, 1.1, 0.24 * p, 'noise', 0, 0.29)
    } else if (['beam', 'star', 'scan', 'orbit', 'fuse'].includes(skill)) {
      play(effects, 778, 84, 0.94, 0.27 * p, 'triangle')
      play(effects, 2700, 240, 0.89, 0.34 * p, 'noise')
      play(effects, 110, 58, 1.84, 0.26 * p, 'sine')
    } else {
      play(effects, 479, 68, 0.23, 0.17 * p, 'triangle')
      play(effects, 5100, 254, 0.31, 0.18 * p, 'noise')
    }
  }
  return { a, music, effects, landscape, cue }
}
export class Audio {
  mix?: ReturnType<typeof mix>
  muted = false
  music = true
  effects = true
  unlock() {
    if (this.muted || typeof AudioContext === 'undefined') return
    try {
      this.mix ??= mix()
      if (this.mix.a.state === 'suspended') void this.mix.a.resume().catch(() => {})
    } catch {
      this.muted = true
    }
  }
  suspend() {
    void this.mix?.a.suspend().catch(() => {})
  }
  update(g: Game) {
    const bus = this.mix
    if (!bus || this.muted || bus.a.state !== 'running') {
      g.sounds.length = 0
      return
    }
    try {
      const theme = this.music ? 1 : 0,
        fx = this.effects ? 1 : 0
      if (bus.music.gain.value !== theme) bus.music.gain.value = theme
      if (bus.effects.gain.value !== fx) bus.effects.gain.value = fx
      if (this.music) bus.landscape(g.world)
      // Exploding a cluster of enemies should not stack 96 identical thuds.
      const played = new Set<string>()
      if (this.effects)
        for (const c of g.sounds)
          if (!played.has(c.skill) && played.size < 5) {
            bus.cue(c)
            played.add(c.skill)
          }
    } catch {
      this.muted = true
      this.suspend()
    }
    g.sounds.length = 0
  }
}
