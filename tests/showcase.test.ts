import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { PerspectiveCamera, Vector3 } from 'three/webgpu'
import { effects } from '../src/game/cues.ts'
import { snapshot } from '../src/game/reel.ts'
import { takes, Showcase } from '../src/game/showcase.ts'
import { collect, retarget } from '../src/fx/timeline.ts'
import { decode, readSamples, sources } from '../src/fx/media.ts'
import { frameSpell } from '../src/art/framing.ts'
import { bars, bpm, notes, stepTime, stepsPerBar } from '../src/ui/score.ts'
import { synth, voices, type Voice } from '../src/ui/instruments.ts'
import { sound, tails, type Sound } from '../src/ui/foley.ts'

function step(demo: Showcase, t: number) {
  while (demo.game.time < t - 1e-7) demo.tick(Math.min(1 / 60, t - demo.game.time))
}

test('the reel plays every spell with a fresh clock and the full authored motion track', async () => {
  const d = new Showcase()
  assert.equal(new Set(takes.map((s) => effects[s.art])).size, 13)
  assert.deepEqual(new Set(sources.map((s) => s.id)), new Set(takes.map((s) => effects[s.art])))
  for (const [i, take] of takes.entries()) {
    d.select(i)
    const { id, game: g } = d
    assert.equal(g.time, 0)
    assert.equal(g.clock, 0)
    const bytes = await readFile(new URL('../src/assets/vfx/' + id + '.bin', import.meta.url))
    const { at } = readSamples(await decode(bytes))
    const camera = new PerspectiveCamera(55, 16 / 9, 0.07, 380)
    const local = camera.clone()
    let sampled = 0
    for (let t = 0; t < take.seconds; t += 0.1) {
      step(d, t)
      camera.position.copy(g.eye)
      camera.rotation.set(g.pitch, g.yaw, 0, 'YXZ')
      camera.fov = 55
      frameSpell(g, camera, () => true)
      camera.updateMatrixWorld()
      camera.updateProjectionMatrix()
      for (const p of collect(g, false)) {
        if (p.id !== id) continue
        const f = retarget(local, camera, p, at)
        assert(f.t >= 0 && f.t < 16)
        assert(local.matrixWorld.elements.every(Number.isFinite), id + ' transform at ' + t)
        assert(local.projectionMatrix.elements.every(Number.isFinite))
        assert(Math.abs(local.near / local.far - camera.near / camera.far) < 1e-7)
        assert(local.position.distanceTo(new Vector3()) < 10000)
        sampled++
      }
    }
    assert(sampled > 13, id + ' has no visible cast')
    assert(g.cues.some((c) => c.art === take.art))
    d.paused = true
    const time = g.time
    d.tick(0.16)
    assert.equal(g.time, time)
  }
  d.select(takes.length)
  assert.equal(d.index, 0)
  d.select(-1)
  assert.equal(d.index, takes.length - 1)
})

test('a black hole follows contact, pause and rewind without rewriting past snapshots', () => {
  const d = new Showcase()
  d.select(0)
  const g = d.game
  step(d, 1.71)
  const before = snapshot(g)
  const flight = collect(before, false)[0]
  assert.equal(flight.id, 'hole')
  assert.equal(flight.cue.impact, undefined)
  step(d, 3.64)
  const arrived = collect(g, false)[0]
  assert(arrived.cue.impact! > 0)
  assert(arrived.position.y > flight.position.y)
  const still = arrived.time
  g.stopped = true
  step(d, 5.5)
  assert.equal(collect(g, false)[0].time, still)
  assert.equal(collect(before, false)[0].time, flight.time)
  assert.equal(before.cues[0].impact, undefined)
  assert.equal(g.sounds.filter((s) => s.skill === 'collapse').length, 0)
  g.stopped = false
  step(d, 9.45)
  assert.equal(g.sounds.filter((s) => s.skill === 'collapse').length, 1)
})

test('the score holds one tempo, responds to action, and leaves a half-time pulse under time stop', () => {
  assert.equal(bpm, 144)
  assert.equal(Math.round(bars * stepsPerBar * stepTime * 30), 1600)
  const totals = [0, 0, 0]
  for (const [i, mood] of [
    { world: 0, action: 0, stopped: false },
    { world: 2, action: 1, stopped: false },
    { world: 3, action: 1, stopped: true },
  ].entries()) {
    for (let step = 0; step < stepsPerBar * bars; step++) {
      const beat = notes(step, mood)
      if (step % 16 === 0) assert(beat.some((s) => s.voice === 'kick'))
      for (const n of beat) {
        assert(Number.isFinite(n.pitch))
        assert(n.gain > 0 && n.gain < 1 && Math.abs(n.pan) <= 1 && n.offset < stepTime)
        totals[i] += n.gain
      }
    }
    assert.deepEqual(notes(0, mood), notes(stepsPerBar * bars, mood))
  }
  assert(totals[1] > totals[0] && totals[0] > totals[2] * 2)
  for (const id of Object.keys(voices) as Voice[]) {
    const s = synth(id)
    assert(s.every((v) => Number.isFinite(v) && Math.abs(v) <= 1))
    assert(s.some((v) => Math.abs(v) > 0.9))
  }
  for (const id of Object.keys(tails) as Sound[]) {
    let count = 0
    sound(id, (freq, end, len, volume, _wave, delay = 0, attack = 0.009, pan = 0) => {
      assert(freq > 0 && end > 0 && volume > 0 && attack < len && Math.abs(pan) <= 1)
      assert(delay + len + 0.008 <= tails[id], id + ' exceeds its audio slot')
      count++
    })
    assert(count > 0)
  }
})
