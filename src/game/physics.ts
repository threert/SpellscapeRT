import type { Vector3 } from 'three/webgpu'
import { palette, words as w, type Art } from './catalog.ts'
import {
  center,
  height,
  portable,
  radius,
  visible,
  type Body,
  type Effect,
  type Gate,
  type Shot,
} from './entities.ts'
import { arrive } from './cues.ts'
import type { Game } from './game.ts'
import { TAU, clamp, distance, ease, vec } from './terrain.ts'
import { freeze, ignite } from './spells.ts'

export function swarm(g: Game, enabled: boolean) {
  g.objects = g.objects.filter((b) => b.kind !== 'drone')
  g.shots = g.shots.filter((b) => !b.enemy)
  g.hunt = enabled
  if (!enabled) {
    g.message(w('机群已遣散', 'Swarm dismissed', '群れを解除'))
    return
  }
  g.kills = g.hits = g.streak = g.elites = g.best = 0
  for (let i = 0; i < 96; i++) {
    const row = Math.floor(i / 12),
      col = i % 12
    const p = g.at
      .clone()
      .addScaledVector(g.forward, 14 + row * 2.5 + g.rng() * 3)
      .addScaledVector(g.right, (col - 5.5) * 2.45)
    p.y += 1.6 + row * 0.92 + Math.sin(col * 0.65) * 1.45
    p.y = Math.max(p.y, g.land.floor(p.x, p.z) + 1.1)
    const b = g.spawn('drone', p, i % 16 === 0 ? 1.32 : 0.76)
    b.elite = i % 16 === 0
    b.hp = b.maxHp = b.elite ? 4 : 1
    b.timer = 0.8 + g.rng() * 9
  }
  g.message(w('监视者已出现', 'Watchers approaching', '監視者が出現'))
  g.play('warp')
}
function unmake(g: Game, b: Body, petals: boolean) {
  const p = center(b)
  b.hp = 0
  b.state = petals ? 'petals' : 'gone'
  b.timer = petals ? 30 : b.kind === 'dummy' ? 4 : 12
  b.fire = b.cold = 0
  b.v.setScalar(0)
  g.fx(
    petals ? 'bloom' : 'shatter',
    p,
    Math.min(3, radius(b)),
    petals ? palette.rose : b.kind === 'drone' ? palette.red : palette.gold,
    petals ? 2.8 : 1.48,
  )
  if (b.kind === 'drone') {
    g.kills++
    g.streak++
    g.best = Math.max(g.best, g.streak)
    g.streakTimer = 2.5
    if (b.elite) g.elites++
    if (!g.enemies.length) {
      g.hunt = false
      g.shots = g.shots.filter((s) => !s.enemy)
      g.message(w('机群已清空', 'Sky clear', '全機撃破'), 3, true)
      g.play('heal')
    }
  }
}
export function restoreBody(g: Game, b: Body) {
  b.at.copy(b.origin)
  b.v.setScalar(0)
  b.hp = b.maxHp
  b.fire = b.cold = b.hit = b.timer = 0
  b.state = 'rest'
  b.scale = b.baseScale
  b.target = undefined
  if (b.was) {
    b.kind = b.was
    b.was = undefined
  }
  g.fx('heal', b.at, Math.min(3, radius(b)), palette.jade, 0.86)
}
export function hurt(g: Game, b: Body, power: number, skill: Art, at: Vector3) {
  if (!visible(b) || ['orbit', 'held', 'pilot', 'fall'].includes(b.state) || b.kind === 'isle') return false
  b.hit = 0.17
  if (b.kind === 'drone') g.hits++
  if (skill === 'bloom' && portable(b)) {
    unmake(g, b, true)
    g.mark('bloom', b.at)
    return true
  }
  if (skill === 'ice' || (skill === 'beam' && g.ice)) {
    b.cold = 6
    b.fire = 0
  }
  b.hp -= power * (b.cold > 0 && skill !== 'ice' ? 1.5 : 1)
  if (b.hp <= 0) unmake(g, b, false)
  else if (portable(b) && power >= 1.5 && b.cold <= 0) {
    b.v
      .copy(center(b))
      .sub(at)
      .normalize()
      .multiplyScalar(power * 1.3)
    b.v.y += 2
    b.state = 'flight'
  }
  return true
}
export function radial(g: Game, p: Vector3, r: number, power: number, skill: Art) {
  let hits = 0
  for (const b of g.objects) {
    if (!visible(b)) continue
    const dy = clamp(p.y - b.at.y, 0, height(b))
    if ((b.at.x - p.x) ** 2 + (b.at.z - p.z) ** 2 + (b.at.y + dy - p.y) ** 2 > (r + radius(b)) ** 2)
      continue
    if (hurt(g, b, power, skill, p)) hits++
  }
  if (hits > 0 || power > 3) g.shake = Math.max(g.shake, Math.min(0.55, 0.054 * power))
  return hits
}
export function line(g: Game, a: Vector3, b: Vector3, r: number, power: number, skill: Art) {
  const ray = b.clone().sub(a),
    d = Math.max(0.001, ray.lengthSq())
  let count = 0
  for (const body of g.objects) {
    if (!visible(body)) continue
    const c = center(body)
    const t = clamp(c.clone().sub(a).dot(ray) / d)
    const contact = a.clone().addScaledVector(ray, t)
    const dy = clamp(contact.y - body.at.y, 0, height(body))
    c.y = body.at.y + dy
    if (c.distanceTo(contact) < r + radius(body) && hurt(g, body, power, skill, contact)) count++
  }
  return count
}
function transit(g: Game, gate: Gate, exit: Gate, p: Vector3, v: Vector3) {
  g.fx('warp', gate.at, 1.85, palette.blue, 0.62)
  const speed = v.length()
  const offset = clamp(p.y - gate.at.y, -1, 1)
  p.copy(exit.at).addScaledVector(exit.dir, 2.25)
  p.y += offset
  v.copy(exit.dir).multiplyScalar(speed)
  g.fx('warp', exit.at, 1.85, palette.gold, 0.62)
  g.play('warp')
  g.mark('pass', gate.at)
}
function cross(g: Game, p: Vector3, v: Vector3, r = 0.1) {
  if (g.gates.length !== 2) return false
  for (const [i, gate] of g.gates.entries()) {
    if (gate.at.distanceTo(p) > 1.88 + Math.min(r, 0.85)) continue
    transit(g, gate, g.gates[1 - i], p, v)
    return true
  }
  return false
}
export function movePlayer(g: Game, dt: number) {
  const k = (key: string) => Number(g.keys.has(key))
  const input = g.forward
    .clone()
    .multiplyScalar(k('W') - k('S') + g.moveY)
    .addScaledVector(g.right, k('D') - k('A') + g.moveX)
  input.y = g.sword ? 0 : k('Q') - k('E')
  const sprint = g.keys.has('Shift') && !g.sword
  const speed = g.sword ? 5.6 : sprint ? 20 : 8.4
  input.clampLength(0, 1).multiplyScalar(speed)
  g.velocity.lerp(input, 1 - Math.exp(-dt * (g.sword ? 19 : 11)))
  if (g.pilot) {
    const isle = g.pilot
    isle.at.addScaledVector(g.velocity, dt)
    isle.at.x = clamp(isle.at.x, -85, 85)
    isle.at.z = clamp(isle.at.z, -85, 85)
    isle.at.y = clamp(isle.at.y, Math.max(5, g.land.floor(isle.at.x, isle.at.z) + 4), 42)
    g.at.copy(isle.at)
    g.at.y += 2.19
  } else g.at.addScaledVector(g.velocity, dt)
  const p = g.at
  p.x = clamp(p.x, -85, 85)
  p.z = clamp(p.z, -85, 85)
  const y = g.land.floor(p.x, p.z)
  if (g.sword) p.y = y + 0.01
  else p.y = clamp(p.y, y + 0.18, 60)
  for (const b of g.objects) {
    if (
      !visible(b) ||
      b.state !== 'rest' ||
      ['drone', 'sentinel', 'chunk', 'isle'].includes(b.kind) ||
      p.y > b.at.y + height(b) ||
      p.y + 1.75 < b.at.y
    )
      continue
    const d = distance(p, b.at),
      r = radius(b) * 0.78 + 0.27
    if (d >= r) continue
    if (!g.sword && p.y > b.at.y + height(b) - 0.36) {
      p.y = b.at.y + height(b)
      continue
    }
    const diff = p.clone().sub(b.at)
    diff.y = 0
    if (d < 0.001) diff.z = 1
    p.addScaledVector(diff.normalize(), r - d)
  }
  if (g.gateDelay <= 0) {
    const torso = p.clone().add(vec(0, 1, 0))
    if (g.waygate && g.waygate.age > 0.4 && g.waygate.at.distanceTo(torso) < 2.3) {
      g.load(g.waygate.world!)
      return
    }
    if (cross(g, torso, g.velocity, 0.23)) {
      p.copy(torso)
      p.y -= 1
      g.gateDelay = 0.7
    }
  }
  if (g.trap && Math.hypot(p.x, p.z + 2) < 2.7 && p.y < 3.6) {
    g.trap = false
    if (!g.hunt) swarm(g, true)
  }
  if ((sprint || g.flight) && g.velocity.lengthSq() > 2 && (g.trailTimer -= dt) <= 0) {
    g.trailTimer = 0.055
    const color = [palette.blue, palette.amber, palette.blue, palette.rose][g.flight]
    g.fx('trail', p, 0.56, color, 0.5, p.clone().addScaledVector(g.velocity, -0.15))
    if (g.flight && p.y - y < 2.2 && g.time % 0.32 < 0.069)
      g.land.patch(
        g.flight === 1 ? 'fire' : g.flight === 2 ? 'ice' : 'flowers',
        g.land.surface(p.x, p.z),
        1.25,
        3,
      )
  }
}
function fly(g: Game, b: Body, dt: number) {
  if (b.state === 'air') {
    b.v.y += dt * 4
    if ((b.timer -= dt) <= 0) b.state = 'flight'
  } else b.v.y -= dt * 16
  b.at.addScaledVector(b.v, dt)
  b.yaw += dt * 3.6
  const c = center(b)
  if (b.gateDelay <= 0 && cross(g, c, b.v, radius(b))) {
    b.at.copy(c)
    b.at.y -= height(b) / 2
    b.gateDelay = 0.66
  }
  const y = g.land.floor(b.at.x, b.at.z)
  const hit =
    b.v.lengthSq() > 110 &&
    g.objects.some(
      (a) =>
        a !== b &&
        visible(a) &&
        a.state === 'rest' &&
        center(a).distanceTo(c) < radius(a) + radius(b) * 0.65,
    )
  if (hit || b.at.y <= y || Math.max(Math.abs(b.at.x), Math.abs(b.at.z)) > 92) {
    const force = b.v.length()
    b.at.y = Math.max(y, b.at.y)
    b.state = 'rest'
    b.v.setScalar(0)
    if (force > 9) {
      const r = clamp(radius(b) * 1.75 + force * 0.06, 1, 7)
      g.fx('impact', b.at, r, palette.amber, 0.65)
      radial(g, b.at, r, force * 0.17, 'grab')
      g.play('impact')
    }
    if (visible(b)) b.at.y = y
    if (Math.max(Math.abs(b.at.x), Math.abs(b.at.z)) > 92) restoreBody(g, b)
  }
}
function enemy(g: Game, b: Body, dt: number) {
  const drone = b.kind === 'drone',
    phase = b.id * 2.39 + g.clock * (drone ? 0.86 : 0.37)
  const home = b.origin.clone()
  home.y += Math.sin(phase * 1.83) * (drone ? 0.6 : 0.36)
  home.x += Math.sin(phase) * (drone ? 1.4 : 0.46)
  home.z += Math.cos(phase) * 0.58
  if (!drone && g.sword) {
    const index = g.objects.filter((o) => o.kind === 'sentinel').indexOf(b)
    if (index < 3) {
      home
        .copy(g.at)
        .addScaledVector(g.forward, 4.5)
        .addScaledVector(g.right, (index - 1) * 4.4)
      home.y = g.land.floor(home.x, home.z) + 0.2
    }
  }
  if (drone) {
    if (g.sword) {
      home
        .copy(g.at)
        .add(vec(Math.sin(phase * 0.3) * (2 + (b.id % 8)), 0, Math.cos(phase * 0.3) * (2 + (b.id % 8))))
      home.y = g.land.floor(home.x, home.z) + 0.25
    } else if (distance(g.at, b.at) > 30) home.lerp(g.at, 0.46)
    if ((b.timer -= dt) <= 0 && b.id % 6 === 0) {
      b.timer = 3 + g.rng() * 4
      g.projectile('bolt', center(b), g.at.clone().add(vec(0, 1, 0)), 8, 0.12, 1, undefined, true)
    }
  }
  b.at.lerp(home, 1 - Math.exp(-dt * 2.2))
  b.at.y = Math.max(g.land.floor(b.at.x, b.at.z) + 0.16, b.at.y)
  b.yaw = Math.atan2(g.at.x - b.at.x, g.at.z - b.at.z)
}
function walk(g: Game, b: Body, dt: number) {
  const target = b.target
  if (!target) {
    if (!b.born) {
      b.at.x = b.origin.x + Math.sin(g.clock * 0.19 + b.id) * 4.1
      b.at.z = b.origin.z + Math.cos(g.clock * 0.19 + b.id) * 3.7
      b.at.y = g.land.floor(b.at.x, b.at.z)
      b.yaw = g.clock * 0.19 + b.id + Math.PI / 2
    }
    return
  }
  const d = distance(b.at, target),
    diff = target.clone().sub(b.at)
  diff.y = 0
  b.yaw = Math.atan2(diff.x, diff.z)
  b.at.addScaledVector(diff.normalize(), Math.min(d, dt * 3.6))
  b.at.y = g.land.floor(b.at.x, b.at.z)
  b.order += dt
  if (b.order > 0.28) g.mark('walk', b.at)
  if (d < 0.4) {
    b.target = undefined
    b.state = 'rest'
    g.fx('impact', b.at, 2.6, palette.jade, 0.55)
  }
}
export function moveActors(g: Game, dt: number, real: number) {
  let orbit = 0
  const count = g.orbit.length
  for (const b of g.objects) {
    b.age += dt
    b.hit -= real
    b.gateDelay -= dt
    if (b.state === 'held' || b.state === 'pilot') continue
    if (b.state === 'orbit') {
      const a = (++orbit * TAU) / count + g.time * 1.85
      b.at.copy(g.at).add(vec(Math.sin(a) * 3, 2.2 + Math.sin(a * 2) * 0.52, Math.cos(a) * 3))
      b.yaw += real * 4.2
      continue
    }
    if (!visible(b)) {
      if ((b.timer -= dt) < 0 && !['drone', 'chunk', 'block'].includes(b.kind)) restoreBody(g, b)
      continue
    }
    if (dt === 0) continue
    if ((b.cold -= dt) > 0) continue
    if (b.fire > 0) {
      b.fire -= dt
      if (b.fire < 100 && b.fire <= 0) hurt(g, b, 4, 'ignite', b.at)
    }
    if (b.state === 'fall') {
      const t = b.target!
      b.v.y -= dt * 34
      b.at.y += b.v.y * dt
      b.at.x += (t.x - b.at.x) * dt * 6
      b.at.z += (t.z - b.at.z) * dt * 6
      if (b.at.y <= t.y) {
        g.fx('meteor', t, 14, palette.amber, 2.5)
        radial(g, t, 15, 12, 'dive')
        g.play('meteor', 2)
        g.land.add('crater', t, 8, -3.5)
        b.state = 'gone'
        b.timer = -1
      }
    } else if (b.state === 'air' || b.state === 'flight') fly(g, b, dt)
    else if (b.kind === 'drone' || b.kind === 'sentinel') enemy(g, b, dt)
    else if (b.kind === 'titan') walk(g, b, dt)
    else if (b.kind === 'isle')
      b.at.y = b.origin.y + 9 * (1 - Math.exp(-b.age * 1.8)) + 0.34 * Math.sin(b.age)
    else b.at.y = g.land.floor(b.at.x, b.at.z)
  }
  g.objects = g.objects.filter(
    (b) => !(b.state === 'gone' && b.timer < 0) && !(b.kind === 'chunk' && b.age > 14),
  )
}

function impact(g: Game, s: Shot) {
  const at = s.at
  const r =
    s.potency *
    (s.art === 'meteor'
      ? 9
      : s.art === 'fuse'
        ? 5.6
        : s.art === 'shower'
          ? 3.4
          : s.art === 'star'
            ? 3
            : s.art === 'water' || s.art === 'ice'
              ? 3.5
              : Math.max(0.8, s.r * 2))
  const floor = g.land.surface(at.x, at.z)
  if (s.art === 'star') arrive(g, s, at)
  if (s.art === 'meteor' || s.art === 'shower') {
    g.land.add('crater', floor, r * 0.72, -r * 0.25)
    g.fx('meteor', at, r, palette.amber, 1.42).origin = s.origin ?? s.art
    g.play('impact', 1.4)
  } else if (s.art === 'water') {
    g.land.erase(floor, r, 'fire')
    g.land.patch('puddle', floor, r, 28)
    g.fx('water', floor, r, s.color, 0.9)
    for (const body of g.objects) if (distance(at, body.at) < r) body.fire = 0
  } else if (s.art === 'ice') freeze(g, floor, r)
  else if (s.art === 'hole') {
    const core = at.clone()
    core.y = Math.max(core.y, floor.y + 4.3 * s.potency)
    arrive(g, s, core)
    g.fx('hole', core, 7.4 * s.potency, palette.lilac, 5)
    g.play('hole', 1.5)
    return
  } else g.fx('impact', at, r, s.color, 0.54)
  radial(g, at, r, s.damage, s.art)
}
function contact(g: Game, s: Shot, dt: number) {
  if (s.target !== undefined) {
    const b = g.objects.find((b) => b.id === s.target && visible(b))
    if (b) {
      const desired = center(b).sub(s.at).normalize().multiplyScalar(s.v.length())
      s.v.lerp(desired, 1 - Math.exp(-dt * 15))
    }
  }
  if (g.redirect > 0 && s.enemy && s.at.distanceTo(g.at) < 12) {
    s.enemy = false
    s.color = palette.jade
    s.target = g.enemies[0]?.id
    s.v.copy(g.cursor).sub(s.at).normalize().multiplyScalar(33)
    g.fx('redirect', s.at, 1.6, palette.jade, 0.5)
    g.mark('redirect', s.at)
  }
  s.at.addScaledVector(s.v, dt)
  s.gateDelay -= dt
  if (s.gateDelay <= 0 && cross(g, s.at, s.v, s.r)) {
    s.gateDelay = 0.6
    s.target = undefined
  }
  if (s.enemy) {
    if (distance(s.at, g.at) < 0.95 && Math.abs(s.at.y - g.at.y - 1) < 1.2) {
      if (g.sword && g.pose && g.pose.age < 0.32) {
        s.v.multiplyScalar(-3)
        s.enemy = false
        s.color = palette.lilac
        g.energy = clamp(g.energy + 0.24)
        g.fx('slash', s.at, 1.7, palette.lilac, 0.5)
        return false
      }
      g.barrier = 0.42
      g.shake = 0.14
      g.fx('sparks', s.at, 0.73, s.color, 0.44)
      return true
    }
    return s.at.y <= g.land.floor(s.at.x, s.at.z) || s.age >= s.life
  }
  const ground = s.at.y <= g.land.floor(s.at.x, s.at.z) + 0.04
  const bodyHit = g.objects.some((b) => {
    if (!visible(b) || b.state === 'held' || b.state === 'orbit' || b.kind === 'isle') return false
    const y = s.at.y - b.at.y
    return y >= -s.r && y < height(b) + s.r && distance(s.at, b.at) <= radius(b) + s.r
  })
  if (bodyHit || ground || s.age >= s.life) {
    impact(g, s)
    return true
  }
  return false
}
export function moveShots(g: Game, dt: number) {
  if (dt <= 0) return
  for (const s of [...g.shots]) {
    s.age += dt
    // Fast projectiles must still meet narrow stones and both portal planes.
    const n = Math.ceil(Math.max(1, (s.v.length() * dt) / 0.42))
    for (let j = 0; j < n; j++)
      if (contact(g, s, dt / n)) {
        const i = g.shots.indexOf(s)
        if (i >= 0) g.shots.splice(i, 1)
        break
      }
  }
}
function singularity(g: Game, e: Effect, dt: number) {
  const end = e.life - e.age < 0.42
  for (const b of g.objects) {
    if (!visible(b) || b.state === 'held' || b.state === 'orbit' || b.kind === 'isle') continue
    const d = center(b).distanceTo(e.at)
    if (d > e.radius * 1.85) continue
    if (end || d < e.radius * 0.4 * ease(0, 0.2, e.age / e.life)) {
      hurt(g, b, 9, 'hole', e.at)
      continue
    }
    const diff = e.at.clone().sub(center(b)),
      turn = vec(-diff.z, 0, diff.x)
    b.at.addScaledVector(diff, dt * 1.9).addScaledVector(turn, dt * 1.2)
    b.yaw += dt * 4
    b.cold = 0.08
  }
}
export function updateFields(g: Game, dt: number) {
  for (const e of g.effects) {
    if (g.stopped && !['trail', 'glow', 'stop', 'circle', 'warp', 'volley', 'blink'].includes(e.art))
      continue
    e.age += dt
    if (e.age < 0 || g.stopped) continue
    if (e.art === 'hole') singularity(g, e, dt)
    if (e.art === 'storm') {
      for (const b of g.objects)
        if (visible(b) && b.state === 'rest' && distance(b.at, e.at) < e.radius) {
          const delta = e.at.clone().sub(b.at)
          b.at.addScaledVector(vec(delta.x - delta.z, 1, delta.z + delta.x), dt * 1.22)
        }
    }
    if (e.art === 'beam' && e.age - dt <= 0.12 && e.age > 0.12) {
      const p = g.land.surface(e.to.x, e.to.z)
      if (e.to.y - p.y < 4) {
        if (e.color === palette.blue) freeze(g, p, e.radius * 1.9)
        else ignite(g, p, e.radius * 1.9)
      }
    }
  }
  g.effects = g.effects.filter((e) => e.age < e.life)
}
