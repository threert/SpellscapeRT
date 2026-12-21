import type { Cue, Game } from '../game/game.ts'
import { random } from '../game/terrain.ts'

import { sound, soundOf, type Sound } from './foley.ts'
import { orchestra } from './orchestra.ts'

// Separate music and spell buses leave both mute switches instantaneous.
function mix() {
  return createMix(new AudioContext())
}
export function createMix<A extends BaseAudioContext>(a: A) {
  const music = a.createGain(),
    effects = a.createGain(),
    out = a.createGain()
  music.connect(out)
  effects.connect(out)
  const master = a.createDynamicsCompressor()
  master.threshold.value = -10
  master.knee.value = 9
  master.ratio.value = 3.6
  master.attack.value = 0.002
  master.release.value = 0.105
  out.connect(master)
  const trim = a.createGain()
  master.connect(trim)
  trim.connect(a.destination)
  trim.gain.value = 0.71
  out.gain.value = 0.83
  const theme = orchestra(a, music)
  const hiss = a.createBuffer(1, a.sampleRate * 2, a.sampleRate),
    rand = random(22)
  const samples = hiss.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = rand() * 2 - 1
  function play(
    pitch: number,
    end: number,
    length: number,
    volume: number,
    type: OscillatorType | 'noise' = 'sine',
    delay = 0,
    attack = 0.009,
    pan = 0,
  ) {
    const start = a.currentTime + 0.008 + delay
    const envelope = a.createGain()
    envelope.gain.setValueAtTime(0.00001, start)
    envelope.gain.linearRampToValueAtTime(volume, start + attack)
    envelope.gain.exponentialRampToValueAtTime(0.00001, start + length)
    if (pan) {
      const channel = a.createStereoPanner()
      channel.pan.value = pan
      envelope.connect(channel)
      channel.connect(effects)
    } else envelope.connect(effects)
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
  function cue({ skill, power }: Cue) {
    const p = Math.max(0.25, Math.min(power, 1.15))
    sound(soundOf(skill), (a, b, length, gain, wave, delay, attack, pan) =>
      play(a, b, length, p * gain, wave, delay, attack, pan),
    )
  }
  return { a, music, effects, theme, cue }
}
export class Audio {
  mix?: ReturnType<typeof mix>
  muted = false
  private readonly companion =
    (globalThis as { __spellDesktopAudio?: boolean }).__spellDesktopAudio === true
  private enabled = false
  private status = ''
  private last = new Map<Sound, number>()
  music = true
  effects = true
  get audible() {
    return this.enabled && !this.muted && this.music && (this.companion || !!this.mix)
  }
  unlock() {
    if (this.muted) return
    this.enabled = true
    if (this.companion || typeof AudioContext === 'undefined') return
    try {
      this.mix ??= mix()
      if (this.mix.a.state === 'suspended') void this.mix.a.resume().catch(() => {})
    } catch (error) {
      console.warn('Spellscape audio', error)
      this.muted = true
    }
  }
  suspend() {
    this.enabled = false
    if (this.companion) this.sync()
    void this.mix?.a.suspend().catch(() => {})
  }
  private sync() {
    const playing = this.enabled && !this.muted
    const status = Number(playing && this.music) + '|' + Number(playing && this.effects)
    if (this.status === status) return
    this.status = status
    console.log('SpellscapeSound|mix|' + status)
  }
  update(g: Game, showcase = false) {
    const bus = this.mix
    if (this.companion) this.sync()
    if (this.muted || !(this.companion ? this.enabled : bus?.a.state === 'running')) {
      g.sounds.length = 0
      return
    }
    try {
      if (bus) {
        const theme = this.music ? 1 : 0,
          fx = this.effects ? 1 : 0
        if (bus.music.gain.value !== theme) bus.music.gain.value = theme
        if (bus.effects.gain.value !== fx) bus.effects.gain.value = fx
        if (this.music) bus.theme.update(g, showcase)
      }
      // Exploding a cluster of enemies should not stack 96 identical thuds.
      const now = bus?.a.currentTime ?? performance.now() / 1000
      let played = 0
      if (this.effects)
        for (const c of g.sounds) {
          const voice = soundOf(c.skill)
          const spacing = voice === 'impact' || voice === 'thunder' ? 0.089 : 0.039
          if (now - (this.last.get(voice) ?? -1) < spacing) continue
          this.last.set(voice, now)
          if (this.companion) console.log('SpellscapeSound|cue|' + voice + '|' + c.power.toFixed(2))
          else bus?.cue(c)
          if (++played === 5) break
        }
    } catch (error) {
      console.warn('Spellscape audio', error)
      this.muted = true
      this.suspend()
    }
    g.sounds.length = 0
  }
}
