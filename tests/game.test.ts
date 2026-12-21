import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Game } from '../src/game/game.ts'
import { schools, verbs } from '../src/game/atlas.ts'
import { primary, genesis, alternate, art, worlds } from '../src/game/catalog.ts'
import { distance, vec } from '../src/game/terrain.ts'
import { visible } from '../src/game/entities.ts'

function wait(g: Game, seconds: number) {
  for (let t = 0; t < seconds - 1e-8; t += 0.1) g.tick(Math.min(seconds - t, 0.1))
}
function use(g: Game, chord: string, seconds = 0.1) {
  const keys = chord.split('+')
  for (const key of keys) g.down(key)
  wait(g, seconds)
  for (const key of keys.reverse()) g.up(key)
  wait(g, 0.12)
}

test('five realms, movement, character, sprint, blink, reset, and input cleanup', () => {
  const g = new Game()
  assert.equal(worlds.length, 5)
  for (let i = 0; i < 5; i++) {
    assert.equal(g.world, i)
    g.press('U')
    assert.equal(g.alternate, i % 2 === 0)
    const start = g.at.clone()
    use(g, 'Shift+W+Q', 0.46)
    assert(g.at.z < start.z - 4 && g.at.y > start.y + 4)
    const before = g.at.clone()
    g.press('C')
    assert(g.at.distanceTo(before) > 7)
    g.down('1')
    g.resetInput()
    assert(!g.cast && !g.keys.size && !g.shots.length)
    g.press('T')
  }
  assert.equal(g.world, 0)
  g.press('9')
  assert(g.ice)
  g.down('R')
  g.up('R')
  assert.equal(g.marker, 'blast')
  g.press('RMB')
  assert.equal(g.marker, undefined)
  g.press('F')
  g.press('LMB')
  wait(g, 0.4)
  assert(g.effects.some((e) => e.art === 'thunder'))
  assert(g.land.edits.length)
  g.press('L')
  assert(!g.land.edits.length)
})
test('all key layers resolve to playable actions in all five worlds', () => {
  for (const [layer, table] of Object.entries({ '': primary, 'Tab+': genesis, 'Tab+RMB+': alternate })) {
    for (const [key, skill] of Object.entries(table)) {
      assert(art[skill])
      const g = new Game()
      for (let i = 0; i < 5; i++) {
        g.load(i)
        use(g, layer + key)
        if (g.marker) g.press('LMB')
        wait(g, 0.32)
        assert(!g.keys.size && !g.cast)
        assert(
          g.objects.every((o) => o.at.toArray().every(Number.isFinite)),
          skill,
        )
        assert(g.at.toArray().every(Number.isFinite))
      }
    }
  }
})
test('a player can earn all ten seals and all 31 discoveries through the keys', () => {
  const g = new Game()
  assert.deepEqual(schools.flatMap((s) => s.spells).sort(), Object.keys(verbs).sort())
  assert.equal(Object.keys(verbs).length, 31)
  function seal(index: number) {
    assert(
      g.atlas.seals.has(index),
      schools[index].title[1] + ' step ' + g.atlas.steps[index] + ': ' + JSON.stringify(g.atlas.save),
    )
    g.press('L')
  }
  use(g, 'X', 0.6)
  use(g, 'Tab+2')
  seal(0)
  use(g, 'Tab+2')
  use(g, '8')
  wait(g, 0.72)
  use(g, 'Tab+Z')
  seal(1)
  use(g, 'Tab+1')
  use(g, 'Tab+RMB+1')
  wait(g, 2.8)
  seal(2)
  use(g, 'Z')
  use(g, 'Tab+RMB+1')
  seal(3)
  use(g, 'Tab+3')
  use(g, 'Tab+4', 0.6)
  use(g, 'Tab+5')
  use(g, 'Tab+RMB+5')
  seal(4)
  use(g, 'Tab+F')
  use(g, 'Tab+6')
  const time = g.clock
  for (let i = 0; i < 3; i++) use(g, 'Tab+RMB+6')
  assert.equal(g.clock, time)
  assert.equal(g.stored, 3)
  assert.equal(g.shots.length, 36)
  use(g, 'Tab+6')
  seal(5)
  use(g, 'Tab+RMB+X')
  use(g, 'Tab+X')
  use(g, 'Tab+K')
  use(g, 'Tab+RMB+7')
  g.look(-540, 0)
  use(g, 'Tab+RMB+7')
  assert.equal(g.gates.length, 2)
  g.look(540, 0)
  use(g, 'Shift+W', 1.04)
  seal(6)
  use(g, 'Tab+B')
  use(g, 'Tab+8')
  g.look(440, 0)
  use(g, 'Tab+RMB+8')
  wait(g, 0.66)
  seal(7)
  use(g, 'Tab+V')
  use(g, 'Space')
  use(g, 'Tab+RMB+V')
  use(g, 'V')
  seal(8)
  g.press('T')
  g.press('T')
  use(g, 'Tab+Space')
  use(g, 'Tab+0')
  wait(g, 1.5)
  use(g, 'Tab+RMB+Space')
  assert(g.pilot)
  use(g, 'W', 0.4)
  use(g, 'Tab+RMB+0')
  assert(!g.pilot)
  seal(9)
  assert.equal(g.atlas.bonus, 45)
  assert.equal(g.atlas.seen.size, 31)
  assert(g.atlas.unlocked)
  const save = JSON.parse(JSON.stringify(g.atlas.save))
  const next = new Game(save)
  next.load(2)
  use(next, 'X')
  assert(next.atlas.clock > 104)
  wait(next, 106)
  assert(next.atlas.expired)
  next.press('L')
  for (const chord of ['X', 'Tab+2', 'Z', 'Tab+RMB+1', 'Tab+B', 'Tab+8', 'V']) use(next, chord)
  assert.equal(next.atlas.seals.size, 11, 'finale stopped at ' + next.atlas.stage)
})
test('sculpt and freeze respect spatial constraints', () => {
  const g = new Game()
  use(g, 'X', 1)
  g.look(1030, 0)
  use(g, 'Tab+2')
  assert(!g.atlas.seals.has(0))
  use(g, 'Tab+RMB+R')
  assert(!g.objects.some((b) => b.kind === 'tower'))
  use(g, 'Tab+RMB+Z')
  assert(!g.land.edits.length)
  use(g, 'Tab+1')
  g.look(-1030, 0)
  use(g, 'Tab+RMB+1')
  wait(g, 3)
  assert(!g.atlas.seals.has(2))
})
test('charged abilities, combat and restoration change the world', () => {
  const g = new Game()
  g.press('Y')
  assert.equal(g.enemies.length, 96)
  use(g, '2', 1)
  wait(g, 2.8)
  assert(g.kills > 0)
  g.press('Y')
  assert.equal(g.enemies.length, 0)
  g.press('K')
  assert.equal(g.objects.filter((b) => b.kind === 'dummy').length, 3)
  for (let i = 0; i < 8; i++) use(g, 'LMB', 0.25)
  assert(g.energy > 0)
  g.press('K')
  assert(!g.sword)
  g.press('L')
  const b = g.spawn('rock', g.target)
  use(g, '1', 1.3)
  assert(!visible(b))
  wait(g, 13)
  assert(visible(b) && distance(b.at, b.origin) < 0.1)
})
test('running replay is independent of live state and cleared across world changes', () => {
  const g = new Game()
  wait(g, 1)
  const start = g.at.clone()
  assert(g.reel.start())
  use(g, 'D', 0.32)
  assert(g.at.x > start.x)
  assert.equal(g.reel.frame?.at.x, start.x)
  g.reel.paused = true
  g.reel.camera = 3
  const p = g.reel.position
  wait(g, 0.5)
  assert.equal(g.reel.position, p)
  g.press('T')
  assert(!g.reel.playing && !g.reel.frames.length)
})
test('a gate carries physical projectiles as well as pilots', () => {
  const g = new Game()
  g.gates = [
    { at: vec(0, 4, 8), dir: vec(0, 0, 1), age: 1 },
    { at: vec(24, 4, 3), dir: vec(1, 0, 0), age: 1 },
  ]
  const s = g.projectile('bolt', vec(0, 4, 12), vec(0, 4, 0), 40, 0.2, 1)
  wait(g, 0.13)
  assert(s.at.x > 25 && s.v.x > 0)
})

test('time stop holds windups, projectiles and field lifetimes while the pilot moves', () => {
  const g = new Game()
  g.press('V')
  const storm = g.effects.find((e) => e.art === 'storm')!
  const start = g.at.clone()
  use(g, 'Tab+6')
  const age = storm.age
  use(g, 'Tab+RMB+6')
  const position = g.shots[0].at.clone()
  use(g, 'D', 1)
  assert(storm.age === age && start.distanceTo(g.at) > 4)
  assert(g.shots[0].at.equals(position))
  assert(!g.effects.some((e) => e.art === 'thunder'))
  use(g, 'Tab+6')
  wait(g, 0.23)
  assert(storm.age > age)
  assert(g.effects.some((e) => e.art === 'thunder'))
})

test('charge changes casting radius, and adjacent water feeds an orb', () => {
  const size = (chord: string, time: number, wet = false) => {
    const g = new Game()
    g.load(3, false)
    if (wet) g.land.patch('puddle', g.at, 2, 8)
    for (const k of chord.split('+')) g.down(k)
    wait(g, time)
    for (const k of chord.split('+').reverse()) g.up(k)
    if (chord === '5') wait(g, 0.7)
    return g.shots[0].r
  }
  for (const chord of ['3', '4', '5', 'Tab+3', 'Tab+RMB+3']) assert(size(chord, 0.1) < size(chord, 1.4))
  assert(size('Tab+3', 1.4, true) > size('Tab+3', 1.4) * 1.4)
})

test('island and pilot stay together at the edge, then sword stance disembarks', () => {
  const g = new Game()
  g.load(2, false)
  use(g, 'Tab+0')
  use(g, 'Tab+RMB+Space')
  const isle = g.pilot
  assert(isle)
  use(g, 'Shift+D+Q', 7)
  assert.equal(isle.at.x, 85)
  assert.equal(g.at.x, isle.at.x)
  assert(isle.at.y <= 42 && g.at.y > isle.at.y)
  g.press('K')
  wait(g, 0.25)
  assert(!g.pilot && g.sword)
  assert.equal(isle.state, 'rest')
  assert(g.at.y < isle.at.y)
})
