import type { PerspectiveCamera } from 'three/webgpu'
import { effects, isMove, type Spell } from '../game/cues.ts'
import { ease, clamp } from '../game/terrain.ts'
import type { View } from '../game/reel.ts'

// Keep the simulation eye and hit ray unchanged. Follow the envelope of the
// actual cast, including the delays between lift, apex and impact. A turn,
// manual aim or an alternate replay camera releases the shot.
export function frameSpell(g: View, camera: PerspectiveCamera, available: (id: Spell) => boolean) {
  const cue = g.cues.at(-1)
  const art = g.cast?.art ?? cue?.art
  if (!art || !isMove(art) || !available(effects[art])) return false
  const holding = !!g.cast
  if (!holding && (g.marker || (g.pose && g.pose.art !== art))) return false
  const age = holding ? g.cast!.life : g.clock - cue!.time
  const cursor = holding ? g.forward : cue!.forward
  const facing = -Math.sin(g.yaw) * cursor.x - Math.cos(g.yaw) * cursor.z
  const alignment = ease(0.38, 0.93, facing) * ease(1.15, 0.38, Math.abs(g.pitch + 0.15))
  let distance = 0,
    height = 0,
    tilt = 0,
    widen = 0,
    side = 0
  let fade = 0.65,
    enter = 0.45,
    end = 0
  switch (art) {
    case 'star': {
      const throwTime = holding ? 0 : ease(0.04, 0.64, age)
      end = 2.93
      enter = 0.27
      fade = 1.08
      distance = 1.12 + 1.34 * throwTime
      side = 1.19 + 0.91 * throwTime
      tilt = 0.165 - 0.118 * throwTime
      height = -1.2 + 1.66 * throwTime
      widen = 7 - 3 * throwTime
      break
    }
    case 'meteor':
    case 'sky': {
      const upper = holding ? 0 : ease(0, 0.73, age) * ease(5.15, 2.75, age)
      end = 5.42
      fade = 1.65
      enter = 0.41
      distance = 2.3 + 1.38 * upper
      height = -0.66 - 0.49 * upper
      tilt = 0.32 + 0.205 * upper
      widen = 13 + 11 * upper
      side = -1.36
      break
    }
    case 'swords': {
      const apex = ease(0.22, 1.88, age) * ease(4.38, 3.48, age)
      end = 5.81
      fade = 1.29
      enter = 0.81
      distance = 3.83 + 1.13 * apex
      height = -0.33 - 0.75 * apex
      tilt = 0.285 + 0.22 * apex
      widen = 12 + 8 * apex
      break
    }
    case 'storm':
      end = 6.23
      fade = 1.55
      enter = 0.79
      distance = 4.04
      height = -0.56
      tilt = 0.353
      widen = 14
      side = -1.35
      break
    case 'shower':
      end = 5.42
      fade = 1.33
      enter = 0.8
      distance = 4.1
      height = 1.35
      tilt = 0.256
      widen = 18
      side = 1
      break
    case 'bloom': {
      const blossom = ease(0.75, 3.47, age)
      end = 5.34
      fade = 1.2
      enter = 0.66
      distance = 2.26 + 1.65 * blossom
      height = -0.38
      tilt = 0.14 + 0.118 * blossom
      widen = 5 + 7 * blossom
      side = 1.05
      break
    }
    case 'blast':
      end = 4.91
      fade = 1.67
      enter = 0.62
      distance = 2.35
      height = 0.24
      tilt = 0.21 + 0.08 * ease(1.65, 2.47, age)
      widen = 9
      break
    case 'lightning':
    case 'thunder':
      end = 3.26
      fade = 1.02
      enter = 0.33
      distance = 1.61
      height = -0.38
      tilt = 0.233
      widen = 9
      side = 1.85
      break
    case 'cleave':
      end = 3.86
      fade = 1.1
      enter = 0.51
      distance = 2.67
      height = 0.7
      tilt = 0.125
      widen = 8
      side = -1.61
      break
    case 'eclipse':
      end = 2.26
      fade = 0.72
      enter = 0.5
      distance = 2.86
      height = -0.41
      tilt = 0.284
      widen = 8
      break
    default:
      return false
  }
  const charged = !holding && (art === 'sky' || art === 'star') ? ease(0, 1, cue!.power) : 0
  const w =
    alignment * (charged + (1 - charged) * ease(0, enter, age)) * (holding ? 1 : ease(end, end - fade, age))
  if (w < 0.001) return false
  const narrow = clamp((1.5 - camera.aspect) * 0.84)
  camera.position
    .addScaledVector(g.forward, -w * (distance + 2 * narrow))
    .addScaledVector(g.right, side * w * (1 - narrow))
  camera.position.y = Math.max(
    camera.position.y + w * height,
    g.land.floor(camera.position.x, camera.position.z) + 0.34,
  )
  camera.fov += w * (widen + 10 * narrow)
  camera.rotateX(tilt * w)
  return true
}
