import { synth, sampleRate, voices, type Voice } from './instruments.ts'
import { notes, stepTime, type Mood, type Note } from './score.ts'
import type { Game } from '../game/game.ts'

export function orchestra(a: BaseAudioContext, music: GainNode) {
  const bank = new Map<Voice, AudioBuffer>()
  for (const voice of Object.keys(voices) as Voice[]) {
    const data = synth(voice)
    const sample = a.createBuffer(1, data.length, sampleRate)
    sample.getChannelData(0).set(data)
    bank.set(voice, sample)
  }

  const hall = a.createGain()
  const echo = a.createDelay(1)
  const damp = a.createBiquadFilter()
  const repeat = a.createGain()
  const wet = a.createGain()
  echo.delayTime.value = 3 * stepTime
  damp.frequency.value = 3900
  repeat.gain.value = 0.247
  wet.gain.value = 0.24
  hall.connect(echo)
  echo.connect(damp)
  damp.connect(repeat)
  repeat.connect(echo)
  damp.connect(wet)
  wet.connect(music)

  function strike(time: number, { voice, pitch, gain, pan, beats, offset }: Note) {
    const start = time + offset
    const source = a.createBufferSource()
    source.buffer = bank.get(voice)!
    source.playbackRate.value = 2 ** ((pitch - voices[voice][1]) / 12)
    const level = a.createGain()
    level.gain.value = gain
    source.connect(level)
    let channel: AudioNode = level
    if (pan !== 0) {
      const stage = a.createStereoPanner()
      stage.pan.value = pan
      level.connect(stage)
      channel = stage
    }
    channel.connect(music)
    if (voice === 'pick' || voice === 'lead' || voice === 'bow' || voice === 'drum') channel.connect(hall)
    source.start(start)
    if (beats > 0) {
      const release = start + beats * stepTime
      const tail = voice === 'bass' ? 0.024 : voice === 'lead' ? 0.078 : 0.12
      level.gain.setValueAtTime(gain, release - 0.021)
      level.gain.linearRampToValueAtTime(0, release + tail)
      source.stop(release + tail)
    }
  }

  // Schedule on the audio clock. A slow shader compile must not change tempo
  // or play all the missed beats in a single frame when the tab comes back.
  let start = -1,
    step = 0
  function schedule(mood: Mood, horizon = a.currentTime + 0.34) {
    const now = a.currentTime
    if (start < 0) start = now + 0.018
    step = Math.max(step, Math.ceil((now - start - 0.025) / stepTime))
    while (start + step * stepTime < horizon) {
      const when = Math.max(now, start + step * stepTime)
      for (const note of notes(step, mood)) strike(when, note)
      step++
    }
  }
  function update(g: Game, showcase = false) {
    if (showcase) return schedule({ world: 0, action: 1, stopped: false })
    const cue = g.cues.at(-1)
    const action =
      g.hunt || g.sword ? 1 : g.cast?.art ? g.charge : cue && g.clock - cue.time < 3.9 ? 0.83 : 0
    schedule({ world: g.world, action, stopped: g.stopped })
  }
  return { schedule, update }
}
