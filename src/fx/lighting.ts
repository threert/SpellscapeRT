import * as T from 'three/webgpu'
import { mix, vec3, vec4 } from 'three/tsl'
import { clamp, ease } from '../game/terrain.ts'
import type { Play } from './timeline.ts'

// A cast can switch elements without recompiling the GPU pipeline. Preserve
// additive alpha and the beam's authored luminance changes on both paths.
export function frost(root: T.Object3D, ice: T.Node<'float'>) {
  const seen = new Set<T.NodeMaterial>()
  root.traverse((item) => {
    const m = (item as T.Mesh).material as T.NodeMaterial
    if (!m?.isNodeMaterial || seen.has(m) || m.userData.screenPass) return
    seen.add(m)
    if (m.fragmentNode) {
      const f = m.fragmentNode as T.Node<'vec4'>
      m.fragmentNode = vec4(mix(f.rgb, vec3(f.b, f.g.mul(1.25), f.r), ice), f.a)
    } else if (m.colorNode) {
      const c = m.colorNode as T.Node<'vec3'>
      m.colorNode = mix(c, vec3(c.b, c.g.mul(1.25), c.r), ice)
    }
  })
}

// The effect host packs four local point lights in two matrices. Transfer the
// strongest useful source into the stage's existing light budget. Both the
// raster and ray tracing paths now light actual terrain and the player.
export function makeLight() {
  const location = new T.Vector3()
  const color = new T.Color()
  const lamp = { location, color, weight: 0, range: 0 }
  const point = new T.Vector3()
  function update(
    lights: T.Matrix4,
    colors: T.Matrix4,
    local: T.PerspectiveCamera,
    eye: T.PerspectiveCamera,
    cold: boolean,
  ) {
    const p = lights.elements,
      rgb = colors.elements,
      scale = eye.near / local.near
    lamp.weight = 0
    for (let i = 0; i < 16; i += 4) {
      if (!(p[i + 3] > 0)) continue
      const magnitude = Math.max(rgb[i], rgb[i + 1], rgb[i + 2])
      if (!(magnitude > 0.001 && Number.isFinite(magnitude))) continue
      point
        .fromArray(p, i)
        .applyMatrix4(local.matrixWorldInverse)
        .multiplyScalar(scale)
        .applyMatrix4(eye.matrixWorld)
      const range = clamp(scale / Math.sqrt(p[i + 3]), 5, 36)
      const weight = (Math.sqrt(magnitude) * range) / (range + point.distanceTo(eye.position))
      if (!(weight > lamp.weight)) continue
      lamp.weight = weight
      lamp.range = range
      lamp.location.copy(point)
      color
        .setRGB(rgb[i + (cold ? 2 : 0)], rgb[i + 1], rgb[i + (cold ? 0 : 2)])
        .multiplyScalar(1 / magnitude)
    }
  }
  return { lamp, update }
}
export function illuminate(target: T.PointLight, lights: ReturnType<typeof makeLight>[]) {
  target.distance = 19
  let power = 0
  for (const { lamp } of lights) {
    if (lamp.weight <= power) continue
    power = lamp.weight
    target.position.copy(lamp.location)
    target.distance = lamp.range
    target.color.copy(lamp.color)
    target.intensity = clamp(power * 18, 0, 195)
  }
}

// The bright sun and its reflection yield to large flashes. Keep the fade
// on simulation time for scrubbing, pause and deterministic film capture.
export function attenuation(plays: Iterable<Play>) {
  let strength = 0
  for (const p of plays) {
    if (p.opening) continue
    const t = p.time
    let peak = 0.59,
      start = 0,
      end = 0,
      tail = 1.1
    switch (p.id) {
      case 'hole':
        end = 6.48
        peak = 0.72
        break
      case 'blade':
        end = 7
        break
      case 'bloom':
        end = 11.82
        peak = 0.69
        tail = 2
        break
      case 'blast':
        end = 10.8
        peak = 0.72
        tail = 4
        break
      case 'eye':
        end = 8.97
        peak = 0.79
        break
      case 'ex':
        end = 9.7
        peak = 0.65
        tail = 2.3
        break
      case 'rift':
        end = 14
        peak = 0.77
        tail = 4
        break
      case 'court':
        end = 9.66
        peak = 0.78
        tail = 2
        break
      case 'thunder':
        end = 5.84
        peak = 0.78
        start = 1.1
        tail = 2
        break
      case 'field':
        end = 6.21
        peak = 0.77
        break
      case 'sword':
        if (p.cue.art !== 'eclipse') continue
        start = 9.25
        end = 12.54
        peak = 0.83
        break
      case 'scan':
        end = 6.76
        break
      case 'qi':
        end = 5.8
        break
    }
    strength = Math.max(strength, peak * ease(start, start + 0.68, t) * ease(end, end - tail, t))
  }
  return strength
}
