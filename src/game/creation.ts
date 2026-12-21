import type { Vector3 } from 'three/webgpu'
import { palette, tint, words as w, type Art } from './catalog.ts'
import { center, isBuilding, portable, visible, type Body } from './entities.ts'
import type { Game } from './game.ts'
import { radial, restoreBody } from './physics.ts'
import { freeze, ignite } from './spells.ts'
import { TAU, distance, vec } from './terrain.ts'

const needStone = w('请靠近岩石或造物', 'Find stone or a building', '岩や建築に近づく')
const needGates = w('先在两处设门', 'Link a pair of gates', '先に双門を設置')
const needIsle = w(
  '在青岚谷按 Tab + 0 升岛',
  'Raise an isle in the Vale with Tab + 0',
  '谷で Tab + 0 を押す',
)
function stones(g: Game, p: Vector3, near = 12) {
  return g.objects
    .filter((b) => portable(b) && b.state !== 'held' && b.state !== 'orbit' && distance(b.at, p) < near)
    .sort((a, b) => distance(a.at, p) - distance(b.at, p))
}
function nearest(g: Game, p: Vector3, predicate: (b: Body) => boolean) {
  return g.objects.filter(predicate).sort((a, b) => distance(a.at, p) - distance(b.at, p))[0]
}
function gate(g: Game, p: Vector3, world: boolean) {
  const at = p.clone().add(vec(0, 1.86, 0))
  const dir = g.forward.clone().negate()
  if (world) {
    const destination = (g.world + 1 + Math.floor(g.rng() * 4)) % 5
    g.waygate = { at, dir, age: 0, world: destination }
    g.message(w('飞过光环前往异界', 'Fly through the ring', '輪をくぐると異界へ'))
  } else {
    if (g.gates.length >= 2) g.gates = []
    if (g.gates[0] && g.gates[0].at.distanceTo(at) < 4.5) {
      g.message(
        w('换个位置设置另一扇门', 'Place the other gate farther away', '別の場所にもう一つの門を置く'),
      )
      return
    }
    g.gates.push({ at, dir, age: 0 })
    g.mark(g.gates.length === 1 ? 'gateA' : 'link', p)
  }
  g.mark('gate', p)
  g.fx('warp', at, 2.5, palette.blue, 0.76)
}
function island(g: Game, skill: 'lift' | 'pilot' | 'dive', p: Vector3) {
  const b = g.isle
  if (g.world !== 2) {
    g.message(needIsle)
    return
  }
  if (skill === 'lift') {
    if (b) {
      g.message(w('右键 + Tab + 空格 驾驶', 'Tab + RMB + Space to pilot', 'Tab + 右 + スペースで操縦'))
      return
    }
    if (Math.hypot(p.x, p.z) > 44) {
      g.message(w('瞄准山谷中央', 'Aim at the valley basin', '谷の中央を狙う'))
      return
    }
    const isle = g.spawn('isle', p, 1.5)
    g.land.add('crater', p, 7.4, -5.6)
    isle.origin.y += 0.8
    g.fx('lift', p, 8, palette.jade, 2.1)
    g.mark('isle', p)
    g.shake = 0.3
    return
  }
  if (!b || b.state === 'fall') {
    g.message(needIsle)
    return
  }
  if (skill === 'pilot') {
    if (g.pilot) {
      g.pilot = undefined
      b.state = 'rest'
      b.origin.copy(b.at)
      b.origin.y -= 9
      return
    }
    b.state = 'pilot'
    b.at.y = Math.max(8, b.at.y)
    g.pilot = b
    g.mark('pilot', b.at)
    g.message(
      w(
        'WASD 驾驶 · Tab + 右键 + 0 砸落',
        'Pilot with WASD · Tab + RMB + 0 to drop',
        'WASD 操縦 · Tab + 右 + 0 落下',
      ),
      3,
    )
  } else {
    b.state = 'fall'
    b.target = p.clone()
    g.pilot = undefined
    g.at.y = Math.max(g.at.y, b.at.y + 2)
    g.mark('dive', p)
    g.fx('circle', p, 8, palette.amber, 1.5)
  }
}
export function create(g: Game, skill: Art, p: Vector3) {
  const color = tint(skill)
  g.animate(skill, 0.53, p)
  switch (skill) {
    case 'river': {
      const start = g.at.clone().addScaledVector(g.forward, 2.7)
      const surface = g.land.surface(start.x, start.z)
      const length = 38
      g.land.add('river', surface, 2.7, -1.35, g.forward, length)
      g.fx('river', surface, 3, palette.blue, 1.8, surface.clone().addScaledVector(g.forward, length))
      g.mark('river', p)
      break
    }
    case 'ignite':
      ignite(g, p)
      break
    case 'freeze':
      freeze(g, p)
      break
    case 'frost': {
      const a = g.land.surface(g.at.x, g.at.z)
      g.mark('frost', a)
      freeze(g, a, 9.8)
      g.fx('frost', a, 10, color, 1.68)
      for (const s of g.shots) if (s.at.distanceTo(g.at) < 12 && s.art === 'water') s.art = 'ice'
      break
    }
    case 'lightning': {
      g.fx('lightning', p, 3.5, color, 0.78, p.clone().add(vec(0, 42, 0)))
      radial(g, p, 4.3, 6, skill)
      g.mark('bolt', p)
      break
    }
    case 'gust': {
      for (const b of g.objects)
        if (visible(b) && b.state === 'rest' && distance(g.at, b.at) < 26 && b.kind !== 'isle') {
          b.cold = 0
          b.state = 'flight'
          b.v.copy(g.forward).multiplyScalar(10 + g.rng() * 9)
          b.v.y = 4 + g.rng() * 4
        }
      g.fx('gust', g.at, 5, color, 1.05, g.at.clone().addScaledVector(g.forward, 30))
      g.mark('gust', p)
      break
    }
    case 'grove': {
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4,
          r = Math.sqrt(i) * 2.1
        const b = g.spawn(
          'tree',
          g.land.surface(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r),
          0.6 + g.rng() * 0.63,
        )
        b.yaw = g.rng() * TAU
      }
      const trees = g.objects.filter((b) => b.kind === 'tree')
      for (const b of trees.slice(0, -54)) g.remove(b)
      g.land.patch('meadow', p, 7, 95)
      g.fx('grove', p, 6, palette.jade, 1.58)
      g.mark('grove', p)
      g.mark('grow', p)
      break
    }
    case 'restore': {
      const b = nearest(g, p, (b) => b.state === 'petals' && distance(p, b.at) < 14)
      if (!b) {
        g.message(w('瞄准花瓣消散处', 'Aim near a bloom', '花びらが散った場所を狙う'))
        return
      }
      g.mark('restore', b.at)
      restoreBody(g, b)
      g.land.erase(b.at, 7, 'flowers')
      break
    }
    case 'undoBuild': {
      const b = g.objects.findLast(
        (b) => b.born && (isBuilding(b) || b.was === 'tower' || b.was === 'temple' || b.was === 'bridge'),
      )
      if (!b) {
        g.message(w('没有可撤销的建筑', 'Nothing to undo', '戻せる建物なし'))
        return
      }
      g.remove(b)
      g.fx('shatter', b.at, 2.65, color, 0.8)
      break
    }
    case 'undoLand': {
      const edit = g.land.edits.at(-1)
      if (!g.land.undo()) {
        g.message(w('没有可撤销的地形', 'No terrain edits', '地形変更なし'))
        return
      }
      if (edit) g.fx('rewind', edit.at, edit.width, color, 0.75)
      break
    }
    case 'orbit': {
      const count = g.orbit.length
      const items = stones(g, p, 22)
        .filter((b) => !isBuilding(b))
        .slice(0, Math.min(3, 12 - count))
      if (!items.length && count < 3) {
        g.message(needStone)
        return
      }
      for (const b of items) {
        b.state = 'orbit'
        b.v.setScalar(0)
        b.scale = Math.min(0.64, b.scale)
        g.fx('orbit', b.at, 1, palette.lilac, 0.65, g.at)
      }
      g.mark('orbit', p)
      if (g.orbit.length >= 3) g.mark('triple', p)
      break
    }
    case 'fireOne':
    case 'fuse': {
      const list = g.orbit
      if (!list.length) {
        g.message(w('按 Tab + 5 聚星', 'Gather with Tab + 5', 'Tab + 5 で集める'))
        return
      }
      if (skill === 'fireOne') {
        const b = list[0]
        b.state = 'flight'
        b.scale = b.baseScale
        b.v.copy(g.cursor).sub(b.at).normalize().multiplyScalar(37)
        b.v.y += 3
        g.mark('throw', b.at)
      } else {
        for (const b of list) {
          g.fx('orbit', b.at, 1, color, 0.32, g.hand)
          b.state = 'gone'
          b.timer = 10
        }
        g.projectile(skill, g.hand, g.cursor, 38, 0.55 + list.length * 0.2, 5 + list.length)
        if (list.length >= 3) g.mark('fuse', p)
      }
      break
    }
    case 'antigravity':
    case 'press': {
      const lift = skill === 'antigravity'
      for (const b of stones(g, p, 13)) {
        b.state = lift ? 'air' : 'flight'
        b.v.set(0, lift ? 4 : -24, 0)
        b.timer = 2.6
        b.cold = 0
      }
      g.fx(skill, p, 9, palette.lilac, 1.15)
      if (lift) g.mark('lift', p)
      else {
        radial(g, p, 9, 1, 'press')
        g.land.add('crater', p, 5, -1.35)
      }
      break
    }
    case 'stop': {
      g.stopped = !g.stopped
      if (g.stopped) {
        g.frozenAt.copy(g.at)
        g.mark('stop')
        g.stored = 0
      } else {
        g.mark('resume')
        g.stored = 0
        g.shake = 0.27
      }
      g.fx('stop', g.at, 27, palette.blue, 1.3)
      break
    }
    case 'rewind': {
      const past = g.reel.past(3.8)
      for (const b of g.objects) {
        if (distance(p, b.at) > 16 || ['held', 'pilot', 'orbit'].includes(b.state) || b.kind === 'isle')
          continue
        const a = past.get(b.id)
        if (a && visible(a) && a.state !== 'held' && a.state !== 'orbit') {
          g.fx('trail', b.at, 0.7, palette.jade, 0.77, a.at)
          b.at.copy(a.at)
          b.state = a.state
          b.v.copy(a.v)
          b.hp = a.hp
          b.fire = a.fire
          b.cold = a.cold
          b.scale = a.scale
        } else if (b.kind !== 'drone') restoreBody(g, b)
      }
      g.land.erase(p, 16, 'fire', 'ice', 'ash')
      g.fx('rewind', p, 16, color, 1.36)
      g.mark('rewind', p)
      break
    }
    case 'echo': {
      for (let i = 0; i < 4; i++) {
        const past = g.reel.frames.at(-1 - i * 12)
        const a = (past?.at ?? g.at)
          .clone()
          .addScaledVector(g.right, (i % 2 ? 1 : -1) * (1.85 + Math.floor(i / 2)))
        g.fx('echo', a, 1, color, 3.1, g.cursor)
        const to = g.cursor.clone()
        for (let j = 0; j < 4; j++)
          g.later(j * 0.55 + i * 0.1, () =>
            g.projectile('echo', a.clone().add(vec(0, 1.42, 0)), to, 35, 0.16, 2),
          )
      }
      g.mark('echo', p)
      break
    }
    case 'waygate':
    case 'gates':
      gate(g, p, skill === 'waygate')
      break
    case 'swap': {
      if (g.gates.length !== 2) {
        g.message(needGates)
        return
      }
      const a = stones(g, g.gates[0].at, 12)[0],
        b = stones(g, g.gates[1].at, 12).find((x) => x !== a)
      if (!a && !b) {
        g.message(needStone)
        return
      }
      const orig = a?.at.clone() ?? g.gates[0].at
      if (a) a.at.copy(b?.at ?? g.gates[1].at)
      if (b) b.at.copy(orig)
      for (const gate of g.gates) g.fx('warp', gate.at, 2, color, 0.7)
      g.mark('pass')
      break
    }
    case 'redirect': {
      g.redirect = 5
      for (const s of g.shots) {
        if (s.at.distanceTo(g.at) > 34) continue
        s.enemy = false
        s.target = undefined
        s.color = palette.jade
        s.v.copy(g.cursor).sub(s.at).normalize().multiplyScalar(37)
      }
      g.fx('redirect', g.at, 4, palette.jade, 1.12)
      g.mark('redirect')
      break
    }
    case 'enchant': {
      g.flight = (g.flight + 1) % 4
      g.fx('heal', g.at, 2, [palette.white, palette.amber, palette.blue, palette.rose][g.flight], 0.78)
      g.message(
        [
          w('飞行附魔已关闭', 'Trail off', '飛行属性なし'),
          w('飞行附魔 · 火', 'Fire trail', '火の軌跡'),
          w('飞行附魔 · 冰', 'Ice trail', '氷の軌跡'),
          w('飞行附魔 · 花', 'Bloom trail', '花の軌跡'),
        ][g.flight],
      )
      break
    }
    case 'awaken': {
      const b = g.pick(portable, 1.65) ?? stones(g, p, 14)[0]
      if (!b) {
        g.message(needStone)
        return
      }
      b.was = b.kind
      b.kind = 'titan'
      b.state = 'rest'
      b.order = 0
      b.scale = 1.32
      b.hp = 9
      b.cold = b.fire = 0
      g.fx('awaken', b.at, 4, palette.jade, 1.8)
      g.mark('awaken', b.at)
      break
    }
    case 'command':
    case 'release': {
      const giants = g.objects.filter((b) => b.kind === 'titan' && b.was && visible(b))
      if (!giants.length) {
        g.message(w('先按 Tab + 8 唤醒巨像', 'Awaken with Tab + 8 first', '先に Tab + 8 で覚醒'))
        return
      }
      for (const b of giants) {
        if (skill === 'release') {
          restoreBody(g, b)
          continue
        }
        b.target = p.clone()
        b.order = 0
        b.state = 'walk'
        g.fx('command', center(b), 1.4, color, 0.75, p)
      }
      if (skill === 'command') g.mark('command', p)
      break
    }
    case 'lift':
    case 'dive':
    case 'pilot':
      island(g, skill, p)
      break
  }
}
