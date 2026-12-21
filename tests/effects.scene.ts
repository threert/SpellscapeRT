// Also used by the native screenshot runner. The chosen move is injected
// before boot. All gameplay is driven through the normal input entry points.
import { stage } from '../src/art/stage.ts'
import { app } from '../src/ui/state.ts'
import type { Spell } from '../src/game/cues.ts'
const captures: Record<Spell, [string, number, number]> = {
  qi: ['1', 1.3, 0.57],
  scan: ['2', 1.3, 0.63],
  blade: ['3', 1.3, 0.33],
  hole: ['4', 1.3, 2.65],
  rift: ['5', 1, 2.42],
  ex: ['6', 0, 1.92],
  court: ['7', 0, 4.14],
  bloom: ['8', 0, 3.52],
  blast: ['R', 0, 1.16],
  thunder: ['F', 0, 0.63],
  eye: ['V', 0, 1.9],
  field: ['B', 0, 3.23],
  sword: ['K', 0, 1.07],
}
const id = (globalThis as unknown as { __spell?: Spell }).__spell ?? 'hole'
const view = await stage(document.querySelector('canvas')!)
const client = app(view, new URLSearchParams('lang=zh&play=1&world=1&touch=0'))
const g = client.g
client.action('F1')
g.trap = false
if (id === 'scan') g.press('Y')
const advance = (time: number) => {
  while (time > 1e-5) {
    g.tick(Math.min(1 / 60, time))
    time -= 1 / 60
  }
}
await view.vfx.preload(id)
if (view.vfx.errors.size) throw Error('Failed to load ' + id + ' ' + view.vfx.errors.get(id))
const [key, hold, elapsed] = captures[id]
g.down(key)
advance(hold)
g.up(key)
if (key === 'K') {
  g.energy = 1
  g.press('RMB')
}
if (key === 'R' || key === 'F') g.press('LMB')
advance(elapsed)
let count = 0
await view.renderer.setAnimationLoop(() => {
  client.render(1 / 60)
  if (!view.vfx.playing.has(id) || view.vfx.errors.size)
    throw Error('Failed to draw ' + id + ' ' + view.vfx.errors.get(id))
  if (count++ === 5) console.log('Spellscape VFX ' + id + ' ready · ' + view.backend)
})
