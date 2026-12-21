import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { surfaceGrid } from '../src/art/surface.ts'
import { Terrain, vec } from '../src/game/terrain.ts'
import { Game } from '../src/game/game.ts'
import { Group, InstancedMesh } from 'three/webgpu'
import { meadow } from '../src/art/vegetation.ts'
import { grain, materials } from '../src/art/weather.ts'
import { disposeTree } from '../src/art/form.ts'

test('incremental terrain matches a full rebuild after resize, undo, replay and reset', () => {
  const world = 3
  const land = new Terrain(world),
    grid = surfaceGrid(world)
  const verify = () => {
    grid.update(land)
    const full = surfaceGrid(world)
    full.update(land)
    for (const k of ['position', 'color', 'normal']) {
      assert.deepEqual(
        grid.mesh.getAttribute(k).array,
        full.mesh.getAttribute(k).array,
        k + ' after revision ' + land.revision,
      )
    }
    full.mesh.dispose()
  }
  verify()
  const a = land.add('hill', vec(-5, 0, -4), 7, 4)
  verify()
  a.width = 1.8
  a.height = -4
  verify()
  land.add('river', vec(-12, 1, 14), 2, -3, vec(3, 0, -1), 16)
  verify()
  land.add('crater', vec(22, 0, -33), 3, -1)
  land.add('rift', vec(-32, 0, 2), 6, -4, vec(1, 0, 2), 44)
  verify()
  land.undo()
  land.undo()
  verify()
  land.edits.length = 0
  verify()
  grid.mesh.dispose()
})

test('recording captures a sculpt in progress without retaining the live height', () => {
  const g = new Game()
  g.down('X')
  g.tick(0.25)
  const first = g.reel.frames[0]
  const height = first.land.edits[0].height
  g.tick(0.25)
  g.up('X')
  assert(g.land.edits[0].height > height)
  assert.equal(first.land.edits[0].height, height)
})
test('holding the confirmation button cannot leak a primary attack', () => {
  const g = new Game()
  for (const key of ['R', 'F']) {
    g.press(key)
    g.down('LMB')
    g.tick(0.25)
    assert(!g.shots.some((s) => s.art === 'bolt'))
    g.up('LMB')
  }
  g.down('LMB')
  g.tick(0.25)
  assert(g.shots.some((s) => s.art === 'bolt'))
})

test('grass and trees follow sculpt, flooding and undo without stale instance colors', () => {
  const land = new Terrain(2)
  const grid = surfaceGrid(land.world)
  const root = new Group()
  const m = materials(grain())
  const update = meadow(root, land, m)
  function plantData(group: Group) {
    return group.children.map((o) => {
      assert(o instanceof InstancedMesh)
      const matrices = o.instanceMatrix.array
      const colors = o.instanceColor!.array
      return Array.from({ length: o.count }, (_, i) =>
        [...matrices.subarray(i * 16, i * 16 + 16), ...colors.subarray(i * 3, i * 3 + 3)].join(','),
      ).sort()
    })
  }
  const verify = () => {
    const changes = grid.update(land)
    if (changes) update(land, changes)
    const all = new Group()
    meadow(all, land, m)(land, { xmin: -110, xmax: 110, zmin: -110, zmax: 110 })
    assert.deepEqual(plantData(root), plantData(all))
    disposeTree(all)
  }
  verify()
  const edit = land.add('hill', vec(7, 0, -8), 10, -2)
  verify()
  edit.width = 4
  edit.height = 2.5
  verify()
  land.add('river', vec(-15, 0.25, 11), 4, -1, vec(1, 0, -1), 38)
  verify()
  land.undo()
  land.undo()
  verify()
  disposeTree(root)
  grid.mesh.dispose()
})
