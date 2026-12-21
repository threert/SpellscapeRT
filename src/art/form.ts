import * as T from 'three/webgpu'
import { TAU, vec } from '../game/terrain.ts'

export type V = T.Vector3
export type Paint = number | T.Color
export const rgb = (c: Paint, s = 1) => new T.Color(c).multiplyScalar(s)
export const up = vec(0, 1, 0)
export const axis = vec(0, 0, 1)
export const turn = (x = 0, y = 0, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ'))
export const orient = (dir: V) => new T.Quaternion().setFromUnitVectors(up, dir.clone().normalize())
export const xform = (at = vec(), q = new T.Quaternion(), size = vec(1, 1, 1)) =>
  new T.Matrix4().compose(at, q, size)
export const flat = turn(-Math.PI / 2)
const unit = new T.BoxGeometry()
const ball = new T.SphereGeometry(1, 16, 12)
const gem = new T.IcosahedronGeometry(1, 0)
const pebble = new T.IcosahedronGeometry(1, 1)
const tubeCache = new Map<string, T.BufferGeometry>()
export function cylinder(top: number, bottom: number, sides = 16) {
  const key = [top, bottom, sides].join(':')
  let geo = tubeCache.get(key)
  if (!geo) {
    geo = new T.CylinderGeometry(top, bottom, 1, sides)
    tubeCache.set(key, geo)
  }
  return geo
}
export type Surface =
  | 'rock'
  | 'metal'
  | 'skin'
  | 'silk'
  | 'ceramic'
  | 'gold'
  | 'stone'
  | 'leaf'
  | 'light'
  | 'fire'
  | 'ice'
  | 'glass'
  | 'soil'
  | 'rubber'
  | 'chalk'
interface Layout {
  p: number[]
  n: number[]
  uv: number[]
  c: number[]
  idx: number[]
}
export type Pieces = Map<Surface, T.BufferGeometry>
export type Materials = Record<Surface, T.Material>
function geometry(l: Layout) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(l.p, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(l.n, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(l.c, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(l.uv, 2))
  g.setIndex(l.idx)
  g.computeBoundingSphere()
  return g
}
// Batch a sculpted part by physical surface, preserving hard edges, UV seams,
// hand-painted vertex colours and normals under non-uniform transforms.
export class Form {
  layers = new Map<Surface, Layout>()
  matrix = new T.Matrix4()
  place(at: V, q: T.Quaternion, build: () => void, scale = vec(1, 1, 1)) {
    const save = this.matrix
    this.matrix = save.clone().multiply(xform(at, q, scale))
    build()
    this.matrix = save
    return this
  }
  add(
    g: T.BufferGeometry,
    mat: Surface,
    paint: Paint,
    at = vec(),
    size = vec(1, 1, 1),
    q = new T.Quaternion(),
    uvScale = 1,
  ) {
    let layer = this.layers.get(mat)
    if (!layer) {
      layer = { p: [], n: [], uv: [], c: [], idx: [] }
      this.layers.set(mat, layer)
    }
    const { p, n, uv, c, idx } = layer,
      base = p.length / 3
    const m = this.matrix.clone().multiply(xform(at, q, size)),
      nm = new T.Matrix3().getNormalMatrix(m)
    const { position, normal, uv: tex, color } = g.attributes
    const v = vec(),
      tint = rgb(paint)
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(m)
      p.push(v.x, v.y, v.z)
      v.fromBufferAttribute(normal, i).applyNormalMatrix(nm)
      n.push(v.x, v.y, v.z)
      uv.push((tex?.getX(i) ?? 0) * uvScale, (tex?.getY(i) ?? 0) * uvScale)
      if (color) c.push(tint.r * color.getX(i), tint.g * color.getY(i), tint.b * color.getZ(i))
      else c.push(tint.r, tint.g, tint.b)
    }
    if (g.index) for (let j = 0; j < g.index.count; j++) idx.push(g.index.getX(j) + base)
    else for (let j = 0; j < position.count; j++) idx.push(base + j)
    return this
  }
  box(mat: Surface, color: Paint, p: V, size: V, q?: T.Quaternion) {
    return this.add(unit, mat, color, p, size, q)
  }
  sphere(mat: Surface, color: Paint, p: V, size: V, q?: T.Quaternion, detail = 2) {
    return this.add(detail === 0 ? gem : detail === 1 ? pebble : ball, mat, color, p, size, q)
  }
  rod(mat: Surface, color: Paint, a: V, b: V, r: number, r2 = r, sides = 12) {
    const d = b.clone().sub(a)
    if (d.length() < 1e-5 || r <= 0) return this
    const ratio = Math.round((r2 / r) * 100) / 100
    return this.add(
      cylinder(ratio, 1, sides),
      mat,
      color,
      a.clone().lerp(b, 0.5),
      vec(r, d.length(), r),
      orient(d),
    )
  }
  beam(mat: Surface, color: Paint, a: V, b: V, width: number, depth = width) {
    const d = b.clone().sub(a)
    return this.box(mat, color, a.clone().lerp(b, 0.5), vec(width, d.length(), depth), orient(d))
  }
  ring(mat: Surface, color: Paint, p: V, r: number, tube: number, q?: T.Quaternion, n = 36, arc = TAU) {
    return this.add(new T.TorusGeometry(r, tube, 6, n, arc), mat, color, p, undefined, q)
  }
  pipe(mat: Surface, color: Paint, points: V[], r: number, segments = 14, sides = 5) {
    return this.add(
      new T.TubeGeometry(new T.CatmullRomCurve3(points), segments, r, sides, false),
      mat,
      color,
    )
  }
  // Profiles are elliptical sections from bottom to top. Offsetting their
  // centres builds actual curved shafts, necks, calves and tapered armour.
  loft(mat: Surface, color: Paint, profile: Section[], sides = 20, warp?: Warp) {
    return this.add(loft(profile, sides, warp), mat, color)
  }
  pieces() {
    const map: Pieces = new Map()
    for (const [key, layer] of this.layers) map.set(key, geometry(layer))
    return map
  }
  mesh(materials: Materials, shadow = true) {
    const group = new T.Group()
    for (const [key, geo] of this.pieces()) {
      const mesh = new T.Mesh(geo, materials[key])
      mesh.name = key
      mesh.castShadow = mesh.receiveShadow = shadow && key !== 'light' && key !== 'fire' && key !== 'glass'
      group.add(mesh)
    }
    return group
  }
}
type Section = [y: number, rx: number, rz: number, x?: number, z?: number]
type Warp = (v: V, angle: number, row: number, i: number, color: T.Color) => void
export function loft(profile: Section[], sides = 24, warp?: Warp) {
  const p: number[] = [],
    c: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  const v = vec(),
    tint = new T.Color()
  for (const [j, [y, w, d, x = 0, z = 0]] of profile.entries()) {
    for (let i = 0; i < sides; i++) {
      const a = (TAU * i) / sides
      v.set(x + w * Math.cos(a), y, z + d * Math.sin(a))
      tint.setScalar(1)
      warp?.(v, a, j, i, tint)
      p.push(v.x, v.y, v.z)
      c.push(tint.r, tint.g, tint.b)
      uv.push(v.x * 0.23 + v.z * 0.3, v.y * 0.37 + v.z * 0.08)
      if (j) {
        const k = j * sides + i,
          l = j * sides + ((i + 1) % sides)
        idx.push(k - sides, k, l, l, l - sides, k - sides)
      }
    }
  }
  for (let i = 1; i < sides - 1; i++) {
    const k = (profile.length - 1) * sides
    idx.push(0, i, i + 1, k, k + i + 1, k + i)
  }
  const g = geometry({ p, n: [], c, idx, uv })
  g.deleteAttribute('normal')
  g.computeVertexNormals()
  return g
}
export function disposeTree(root: T.Object3D) {
  const seen = new Set<T.BufferGeometry>()
  root.traverse((item) => {
    if (item instanceof T.Mesh || item instanceof T.Line || item instanceof T.Points) {
      if (!seen.has(item.geometry)) {
        seen.add(item.geometry)
        item.geometry.dispose()
      }
      // The renderer also keeps per-object bindings when materials are
      // shared with other worlds. Disposing geometry alone leaves them live.
      item.dispose?.()
    }
  })
  root.removeFromParent()
}
export class Instances {
  parts: T.InstancedMesh[] = []
  used = 0
  capacity: number
  constructor(parent: T.Object3D, form: Form, materials: Materials, max: number, shadow = true) {
    this.capacity = max
    for (const [key, geo] of form.pieces()) {
      const mesh = new T.InstancedMesh(geo, materials[key], max)
      mesh.name = key
      mesh.count = 0
      mesh.castShadow = mesh.receiveShadow = shadow && !['light', 'fire', 'glass'].includes(key)
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.setColorAt(0, new T.Color())
      this.parts.push(mesh)
      parent.add(mesh)
    }
  }
  put(m: T.Matrix4, tint = new T.Color()) {
    if (this.used >= this.capacity) return
    for (const part of this.parts) {
      part.setMatrixAt(this.used, m)
      part.setColorAt(this.used, tint)
    }
    this.used++
  }
  finish() {
    for (const part of this.parts) {
      part.visible = this.used > 0
      part.count = this.used
      if (this.used) {
        part.instanceMatrix.needsUpdate = true
        if (part.instanceColor) part.instanceColor.needsUpdate = true
      }
    }
    this.used = 0
  }
}
