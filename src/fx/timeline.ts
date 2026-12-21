import * as T from 'three/webgpu'
import { effects, isMove, type CastCue, type Spell } from '../game/cues.ts'
import { clamp, ease, vec } from '../game/terrain.ts'
import type { View } from '../game/reel.ts'
import type { Sample } from './media.ts'

export interface Play {
  cue: CastCue
  id: Spell
  time: number
  holding: boolean
  position: T.Vector3
  opening: boolean
}

// Breakpoints are gameplay seconds followed by the authored animation clock.
// A short tap still gets anticipation. Hits stay at the physics contact time.
function stretch(t: number, ...keys: number[]) {
  for (let i = 2; i < keys.length; i += 2) {
    if (t <= keys[i]) {
      const a = keys[i - 2],
        b = keys[i]
      return T.MathUtils.lerp(keys[i - 1], keys[i + 1], clamp((t - a) / (b - a)))
    }
  }
  return -1
}
function phase(c: CastCue, t: number, flight: number) {
  const hit = c.impact
  switch (c.art) {
    case 'beam':
      return stretch(t, 0, 2.55, 0.13, 3.02, 1.22, 4.28, 2.35, 6.28)
    case 'scan':
      return stretch(t, 0, 3, 1.25, 4.86, 2.9, 7)
    case 'star':
      return hit === undefined
        ? 2.65 + flight * 0.49
        : stretch(t - hit, 0, 3.14, 0.94, 4.93, 1.24, 5.44, 1.78, 6.53, 2.7, 9.8)
    case 'hole':
      return hit === undefined
        ? 0.7 + flight * 0.7
        : stretch(t - hit, 0, 1.4, 3.87, 4.77, 4.58, 5.23, 5.9, 6.85)
    case 'meteor':
    case 'sky':
      return stretch(t, 0, 1, 0.7, 3.2, 1.8, 6.25, 4.75, 11, 6.4, 15.94)
    case 'lightning':
      return stretch(t, 0, 1.58, 0.31, 2.53, 1.75, 5.63, 2.16, 6.31)
    case 'thunder':
      return stretch(t, 0, 1.12, 0.19, 1.57, 0.8, 2.39, 2.81, 4.88, 3.9, 6.29)
    case 'blast':
      return stretch(t, 0, 0.6, 0.54, 2.17, 0.73, 3.06, 1.85, 4.3, 4.08, 8, 6.7, 13)
    case 'cleave':
      return stretch(t, 0, 1.22, 0.5, 3.65, 0.82, 4.74, 1.89, 6.78, 4.2, 10.11)
    case 'swords':
      return stretch(t, 0, 0.08, 1.08, 2.44, 3.29, 5.78, 4.2, 6.91, 6.3, 9.85)
    case 'bloom':
      return stretch(t, 0, 0.69, 0.36, 3.48, 0.88, 5.48, 3.66, 9.17, 5.67, 11.92)
    case 'storm':
      return stretch(t, 0, 0.06, 0.87, 1.69, 4.45, 6.6, 6.68, 9.14)
    case 'shower':
      return stretch(t, 0, 0.08, 1.18, 1.27, 4.12, 4.65, 5.55, 6.25)
    case 'eclipse':
      return stretch(t, 0, 9.25, 0.74, 10.67, 1.14, 11.02, 2.25, 12.58)
    case 'slash': {
      const from = [0.87, 1.39, 2.19, 2.8][(c.combo + 3) % 4]
      return stretch(t, 0, from, 0.51, from + 0.58)
    }
    case 'moon':
      return stretch(t, 0, 5.27, 0.65, 6.12)
    case 'lunge':
      return stretch(t, 0, 3.65, 0.59, 4.36)
  }
}

export function collect(g: View, opening: boolean) {
  const plays: Play[] = []
  if (opening) {
    const center = vec(1.25, 5.64 + 0.12 * Math.sin(g.clock * 0.6), -3)
    plays.push({
      id: 'hole',
      time: 2.62 + Math.sin(g.clock * 0.37) * 0.92,
      holding: false,
      opening: true,
      position: center,
      cue: {
        id: -2,
        art: 'hole',
        time: 0,
        source: g.at,
        hand: g.hand,
        target: center,
        forward: g.forward,
        ice: false,
        power: 1,
        combo: 0,
      },
    })
    return plays
  }
  for (const c of g.cues) {
    const id = effects[c.art]
    if (g.cast && isMove(g.cast.art) && effects[g.cast.art] === id) continue
    const shot = c.missile !== undefined ? g.shots.find((s) => s.id === c.missile) : undefined
    if (c.missile !== undefined && !shot && c.impact === undefined) continue
    const time = phase(c, g.clock - c.time, shot ? clamp(shot.age / shot.life) : 1)
    if (time >= 0)
      plays.push({ id, cue: c, time, holding: false, opening: false, position: shot?.at ?? c.target })
  }
  const cast = g.cast
  if (cast && isMove(cast.art)) {
    const id = effects[cast.art]
    const end = id === 'qi' ? 2.55 : id === 'hole' ? 0.7 : id === 'scan' ? 3 : id === 'blade' ? 2.65 : 1
    const t = g.charge
    const wave = g.charge >= 1 ? 0.043 * (1 - Math.cos((cast.life - 1.28) * 5.5)) : 0
    plays.push({
      id,
      time: end * (0.12 + 0.87 * t - wave),
      holding: true,
      opening: false,
      cue: {
        id: -1,
        art: cast.art,
        source: g.at,
        target: g.cursor,
        forward: g.forward,
        hand: g.hand,
        time: g.clock,
        power: 0.4 + 0.6 * t,
        ice: g.ice,
        combo: g.combo,
      },
      position: g.hand,
    })
  }
  return plays
}
const up = vec(0, 1, 0)
const horizontal = (v: T.Vector3) => v.clone().setY(0).normalize()
const angle = (v: T.Vector3) => Math.atan2(v.x, v.z)

// Render the pack in its authored coordinate system. Transforming the camera
// instead of every object also retargets GPU simulation volumes and raw WGSL
// reading world positions. Scale both clip distances to preserve scene depth.
export function retarget(
  camera: T.PerspectiveCamera,
  eye: T.PerspectiveCamera,
  p: Play,
  at: (t: number) => Sample,
) {
  const { cue: c, id, time, holding } = p
  const sample = at(time)
  const m = sample.marks
  let local = sample.hero.clone()
  let dest = c.source.clone().add(vec(0, 0.96, 0))
  let fwd = at(2.98).forward
  const aim = c.target.clone().sub(c.source)
  const distance = aim.length()
  let look = horizontal(aim)
  if (look.lengthSq() < 0.01 || holding) look = c.forward
  let size = 1
  const turn = new T.Quaternion()
  let align = false
  switch (id) {
    case 'qi': {
      const arm = m.anchor ?? at(3.3).marks.anchor
      local = arm
      dest = c.hand
      const dir = c.target.clone().sub(c.hand)
      const forward = m.axis ?? at(3.4).marks.axis
      const amount = clamp(dir.length() / 48, 0.42, 1.35)
      size = T.MathUtils.lerp(0.89, amount, ease(2.6, 3.53, time))
      if (!holding) {
        turn.setFromUnitVectors(forward.clone().normalize(), dir.normalize())
        align = true
      }
      break
    }
    case 'hole': {
      local = m.center ?? m.holdPoint ?? at(2.35).marks.center
      dest = p.position.clone()
      if (!holding && !p.opening && c.impact === undefined) {
        const u = clamp((time - 0.7) / 0.7)
        const y = c.source.y + 4.3 * (0.42 + 0.58 * c.power)
        dest.y += Math.max(0, y - dest.y) * ease(0, 1, u)
      }
      size = (0.52 + 0.48 * c.power) * (p.opening ? 0.73 : 0.83)
      fwd = at(2).marks.center
      look = c.forward
      break
    }
    case 'blade': {
      local = m.blade ?? at(6.46).marks.blade ?? at(5).marks.blade
      dest = holding ? c.source.clone().add(vec(0, 2.59, 0)) : p.position
      size = (0.7 + 0.24 * c.power) * (0.41 + 0.59 * ease(2.73, 3.19, time))
      if (!holding) {
        const rise = ease(2.64, 3.14, time) * ease(6.7, 5.61, time)
        dest = dest.clone().add(vec(0, 2.16 * rise, 0))
      }
      look = c.forward
      break
    }
    case 'eye':
      local = at(2).marks.eye
      dest = c.target
      size = clamp(distance / 37, 0.43, 0.9)
      break
    case 'thunder':
      local = at(2.2).marks.point
      dest = c.target
      size = clamp(distance / 20, 0.58, 1.17)
      break
    case 'blast':
      local = at(3.4).marks.point
      dest = c.target
      size = clamp(distance / 49, 0.4, 0.95)
      break
    case 'court':
      local = at(2).marks.Target
      dest = c.target
      size = clamp(distance / 24, 0.48, 1.22)
      break
    case 'field':
      local = at(3).marks.center
      dest = c.target
      size = clamp(distance / 32, 0.48, 1.12)
      break
    case 'ex':
      local = at(3).marks.base
      dest = c.source.clone().add(vec(0, -0.46, 0))
      look = c.forward
      size = 0.62
      break
    case 'bloom': {
      const u = ease(3.57, 5.39, time)
      local = at(2.8).marks.m_Grip.clone().lerp(at(5.6).marks.Target, u)
      dest = c.hand.clone().lerp(c.target, u)
      size = clamp(distance / 26, 0.52, 1.24)
      break
    }
    case 'rift': {
      local = m.from?.lengthSq() ? m.from : (m.anchor ?? at(1).marks.anchor)
      dest = c.hand
      size = T.MathUtils.lerp(0.76, 0.19, ease(0.98, 2.12, time))
      break
    }
    case 'scan':
      local = m.anchor ?? at(3.6).marks.anchor
      dest = c.hand
      size = 0.69
      look = c.forward
      break
    case 'sword':
      local = sample.hero
      look = c.forward
      size = 1.04
      fwd = sample.forward
      break
  }
  if (!align) turn.setFromAxisAngle(up, angle(look) - angle(fwd))
  turn.invert()
  camera.position.copy(eye.position).sub(dest).applyQuaternion(turn).divideScalar(size).add(local)
  camera.quaternion.copy(turn).multiply(eye.quaternion)
  camera.near = eye.near / size
  camera.far = eye.far / size
  camera.aspect = eye.aspect
  camera.fov = eye.fov
  camera.zoom = eye.zoom
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return { ...sample, t: time, camera, source: false }
}
