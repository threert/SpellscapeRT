import { Vector3 } from 'three/webgpu'

export const vec = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export const TAU = 2 * Math.PI
export const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x))
export const ease = (a: number, b: number, n: number) => {
  const t = clamp((n - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const distance = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z)
export function random(seed: number) {
  let x = seed | 0
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) | 0
    return (x >>> 0) / 4294967296
  }
}
export type Edit = {
  kind: 'hill' | 'river' | 'crater' | 'rift'
  at: Vector3
  axis: Vector3
  width: number
  height: number
  length: number
  water: number
}
export type Patch = {
  kind: 'fire' | 'ice' | 'meadow' | 'ash' | 'puddle' | 'flowers'
  at: Vector3
  radius: number
  time: number
}

export function channel(z: number) {
  return 6 * Math.sin(z * 0.128 - 0.45) + 2.1 * Math.cos(z * 0.25)
}
export function base(world: number, x: number, z: number) {
  const h =
    Math.sin(x * 0.24 + z * 0.085) * 0.34 +
    Math.cos(z * 0.31 - x * 0.08) * 0.24 +
    Math.sin(x * 0.96 + z * 0.68) * 0.065
  if (world === 2) {
    const d = Math.abs(x - channel(z))
    const hill = ease(9, 39, d)
    return (
      -0.65 +
      ease(1.5, 4.6, d) * (0.97 + h * 0.45) +
      hill * (3 + 2 * Math.sin(z * 0.19 + x * 0.03) + h * 1.7)
    )
  }
  if (world === 3) {
    const rut =
      Math.sin(x * 2.3 - z * 0.41) * 0.009 +
      Math.sin(x * 3.56 + z * 1.52) * 0.006 +
      Math.cos(z * 1.79) * 0.005
    return 0.041 + 0.13 * ease(6.4, 6.75, Math.abs(x)) + 0.034 * h + rut
  }
  if (world === 4)
    return (
      -0.42 +
      0.75 * ease(0.25, 0.85, Math.sin(x * 0.25 + Math.sin(z * 0.19)) * 0.74 + Math.cos(z * 0.31) * 0.32) +
      h * 0.32
    )
  if (world === 1) return -0.16 + ease(6, 14, Math.abs(x)) * (0.36 + h * 0.48)
  return (
    -0.03 +
    0.23 * h +
    Math.sin(x * 1.7 - z * 0.9) * 0.012 +
    ease(6, 21, Math.abs(x)) * (0.9 + 0.8 * Math.sin(z * 0.21) + h)
  )
}
export function editWeight(edit: Edit, x: number, z: number) {
  const dx = x - edit.at.x,
    dz = z - edit.at.z
  const t = clamp(dx * edit.axis.x + dz * edit.axis.z, 0, edit.length)
  const a = dx - t * edit.axis.x,
    b = dz - t * edit.axis.z
  const q = (a * a + b * b) / (edit.width * edit.width)
  if (q >= 1) return 0
  return edit.kind === 'river' ? ease(1, 0.32, q) : (1 - q) * (1 - q)
}

export class Terrain {
  world: number
  edits: Edit[] = []
  patches: Patch[] = []
  revision = 0
  surfaceRevision = 0
  constructor(world: number) {
    this.world = world
  }
  height(x: number, z: number) {
    let h = base(this.world, x, z)
    for (const edit of this.edits) {
      const f = editWeight(edit, x, z)
      if (f > 0) h += f * (edit.kind === 'river' ? edit.water - h - 0.88 : edit.height)
    }
    return clamp(h, -12, 19)
  }
  lake(x: number, z: number, includePuddles = true) {
    let level = this.world === 3 ? 0.031 : 0
    for (const e of this.edits)
      if (e.kind === 'river' && editWeight(e, x, z) > 0.25) level = Math.max(level, e.water)
    if (!includePuddles) return level
    for (const p of this.patches)
      if (p.kind === 'puddle' && (x - p.at.x) ** 2 + (z - p.at.z) ** 2 < p.radius * p.radius)
        level = Math.max(level, p.at.y + 0.08)
    return level
  }
  floor(x: number, z: number) {
    return Math.max(this.lake(x, z), this.height(x, z))
  }
  surface(x: number, z: number) {
    return vec(x, this.floor(x, z), z)
  }
  wet(at: Vector3) {
    return this.height(at.x, at.z) < this.lake(at.x, at.z)
  }
  add(kind: Edit['kind'], at: Vector3, width: number, height: number, axis = vec(), length = 0) {
    const edit = {
      kind,
      at: at.clone(),
      width,
      height,
      axis: vec(axis.x, 0, axis.z).normalize(),
      length,
      water: Math.max(0.02, at.y - 0.06),
    }
    this.edits.push(edit)
    if (this.edits.length > 48) this.edits.shift()
    this.revision++
    return edit
  }
  undo() {
    if (!this.edits.pop()) return false
    this.revision++
    return true
  }
  patch(kind: Patch['kind'], at: Vector3, radius: number, time: number) {
    this.patches = this.patches.filter((p) => distance(at, p.at) > radius * 0.55 || p.kind !== kind)
    this.patches.push({ kind, at: at.clone(), radius, time })
    if (this.patches.length > 70) this.patches.shift()
    this.surfaceRevision++
  }
  erase(at: Vector3, radius: number, ...kinds: Patch['kind'][]) {
    const removed = this.patches.filter((p) => kinds.includes(p.kind) && distance(p.at, at) <= radius)
    if (removed.length > 0) {
      this.patches = this.patches.filter((p) => !removed.includes(p))
      this.surfaceRevision++
    }
    return removed
  }
  tick(dt: number) {
    for (let i = this.patches.length - 1; i >= 0; i--) {
      const p = this.patches[i]
      p.time -= dt
      if (p.time <= 0) {
        this.patches.splice(i, 1)
        this.surfaceRevision++
      }
    }
  }
  // Fixed steps bracket the first hit. The bisection keeps the marker at the
  // same location for a preview, an actual spell and a flying projectile.
  ray(origin: Vector3, dir: Vector3, limit = 65) {
    let t = 0.1
    const hit = (s: number) =>
      origin.y + dir.y * s <= this.floor(origin.x + dir.x * s, origin.z + dir.z * s)
    for (; t <= limit; t += 0.48)
      if (hit(t)) {
        let lo = t - 0.48,
          hi = t
        for (let i = 0; i < 7; i++) {
          const mid = (lo + hi) / 2
          if (hit(mid)) hi = mid
          else lo = mid
        }
        return this.surface(origin.x + dir.x * hi, origin.z + dir.z * hi)
      }
    const flat = vec(dir.x, 0, dir.z).normalize().multiplyScalar(Math.min(25, limit))
    return this.surface(origin.x + flat.x, origin.z + flat.z)
  }
}
