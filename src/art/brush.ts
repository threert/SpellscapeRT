import * as T from 'three/webgpu'
import { TAU, vec, clamp } from '../game/terrain.ts'
import { axis, flat, rgb, turn, type V } from './form.ts'

function texture(kind: 'glow' | 'beam' | 'seal') {
  const n = kind === 'seal' ? 512 : 64
  const data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const x = (((i % n) + 0.5) / n) * 2 - 1,
      y = ((Math.floor(i / n) + 0.5) / n) * 2 - 1,
      r = Math.hypot(x, y)
    let f = 0
    if (kind === 'glow') f = clamp(0.86 * Math.exp(-r * r * 13) + 0.14 * Math.exp(-r * r * 3) - 0.007)
    else if (kind === 'beam') f = Math.exp(-y * y * 18)
    else {
      const a = Math.atan2(y, x)
      const mark = (radius: number, width: number) => clamp(1.4 - Math.abs(r - radius) / width)
      f = mark(0.97, 0.006) + mark(0.948, 0.003) + mark(0.781, 0.004) + mark(0.45, 0.006)
      const corner = Math.cos(((a + TAU / 12) % (TAU / 6)) - TAU / 12)
      const spoke = (k: number) => Math.abs(Math.sin(a * k))
      const line = (p: number) => clamp(1.3 - Math.abs(p) / 0.005)
      f += line(r * corner - 0.655) + line(r * Math.abs(Math.cos(a * 3)) - 0.365) * 0.59
      if (r > 0.85 && r < 0.915 && spoke(64) < 0.25) f += 0.91
      if (r > 0.795 && r < 0.939 && spoke(8) < 0.035) f += 1
      if (r > 0.23 && r < 0.44 && spoke(16) < 0.17) f += 0.64
      if (r > 0.55 && r < 0.76 && spoke(6) < 0.042) f += 1
      if (r > 0.795 && r < 0.945) f += line(0.12 - spoke(8) * 0.2 - Math.abs(r - 0.87)) * 0.61
      if (r < 0.34) f += line(Math.abs(x) + Math.abs(y) - 0.29)
      f = clamp(f)
    }
    data[4 * i] = data[4 * i + 1] = data[4 * i + 2] = 255
    data[4 * i + 3] = 255 * f
  }
  const t = new T.DataTexture(data, n, n)
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
const blend = {
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  side: T.DoubleSide,
  forceSinglePass: true,
  fog: false,
}
const labelIsSprite = (name: string) =>
  name === 'Corona' || name === 'Sharp light' || name === 'Glyphs' || name === 'Petals'
class Layer {
  mesh: T.InstancedMesh
  used = 0
  matrix = new T.Matrix4()
  c = new T.Color()
  constructor(
    parent: T.Object3D,
    name: string,
    geometry: T.BufferGeometry,
    material: T.Material,
    n: number,
  ) {
    this.mesh = new T.InstancedMesh(geometry, material, n)
    if (labelIsSprite(name)) this.mesh.userData.threeRTComposite = true
    this.mesh.name = name
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.setColorAt(0, this.c)
    parent.add(this.mesh)
  }
  put(point: V, q: T.Quaternion, size: V, col: number, gain: number) {
    if (gain < 0.001 || this.used >= this.mesh.instanceMatrix.count) return
    this.matrix.compose(point, q, size)
    this.mesh.setMatrixAt(this.used, this.matrix)
    this.mesh.setColorAt(this.used, this.c.setHex(col).multiplyScalar(gain))
    this.used++
  }
  finish() {
    const mesh = this.mesh
    mesh.count = this.used
    mesh.visible = !!this.used
    if (this.used > 0) {
      for (const attr of [mesh.instanceMatrix, mesh.instanceColor!]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, this.used * attr.itemSize)
        attr.needsUpdate = true
      }
    }
    this.used = 0
  }
}
export function frame(direction: V) {
  const forward = direction.clone().normalize()
  if (!forward.lengthSq()) forward.set(0, 0, 1)
  const right = vec(0, 1, 0)
  if (Math.abs(forward.y) > 0.96) right.set(1, 0, 0)
  right.cross(forward).normalize()
  const up = forward.clone().cross(right).normalize()
  const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(right, up, forward))
  return { right, up, q, forward }
}
// Draw a camera-facing ribbon along a 3D polyline. Vertices are paired, so
// curved streaks keep a continuous luminous core through tight turns.
class Ribbons {
  mesh: T.Mesh
  camera: T.Camera
  p: T.BufferAttribute
  col: T.BufferAttribute
  static max = 28000
  count = 0
  private normal = vec()
  private ray = vec()
  private tint = new T.Color()
  constructor(scene: T.Scene, camera: T.Camera) {
    this.camera = camera
    const n = Ribbons.max
    const g = new T.BufferGeometry()
    this.p = new T.BufferAttribute(new Float32Array(n * 6), 3).setUsage(T.DynamicDrawUsage)
    this.col = new T.BufferAttribute(new Float32Array(n * 6), 3).setUsage(T.DynamicDrawUsage)
    const uv = new Float32Array(n * 4),
      indices = new Uint16Array(n * 6)
    for (let j = 0; j < n; j++) {
      const i = j * 2
      uv.set([0.5, 0, 0.5, 1], j * 4)
      indices.set([i, i + 1, i + 2, i + 2, i + 1, i + 3], j * 6)
    }
    g.setIndex(new T.BufferAttribute(indices, 1))
    g.setAttribute('position', this.p)
    g.setAttribute('color', this.col)
    g.setAttribute('uv', new T.BufferAttribute(uv, 2))
    this.mesh = new T.Mesh(
      g,
      new T.MeshBasicMaterial({ ...blend, map: texture('beam'), vertexColors: true }),
    )
    // These eye-facing ribbons change topology every frame. They remain in
    // the main pass, while physical cores, runes and rings can be traced.
    this.mesh.userData.threeRTComposite = true
    this.mesh.name = 'Curved trails'
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
  }
  draw(points: V[], width: number, color: number, gain: number, taper = true) {
    if (points.length < 2 || this.count + points.length + 2 >= Ribbons.max || gain < 0.001) return
    const c = this.tint.setHex(color).multiplyScalar(gain)
    const last = points.length - 1
    for (let i = -1; i <= last + 1; i++) {
      const j = clamp(i, 0, last)
      const p = points[j],
        prev = points[Math.max(0, j - 1)],
        next = points[Math.min(last, j + 1)]
      const weight = i === j ? (taper ? clamp(Math.sin(Math.PI * (j / last))) ** 0.52 : 1) : 0
      const n = this.normal
        .subVectors(next, prev)
        .cross(this.ray.subVectors(this.camera.position, p))
        .normalize()
        .multiplyScalar(width * weight)
      const dst = this.count++ * 2
      this.p.setXYZ(dst, p.x - n.x, p.y - n.y, p.z - n.z)
      this.p.setXYZ(dst + 1, p.x + n.x, p.y + n.y, p.z + n.z)
      this.col.setXYZ(dst, c.r * weight, c.g * weight, c.b * weight)
      this.col.setXYZ(dst + 1, c.r * weight, c.g * weight, c.b * weight)
    }
  }
  finish() {
    this.mesh.visible = this.count > 1
    this.mesh.geometry.setDrawRange(0, Math.max(0, this.count - 1) * 6)
    for (const a of [this.p, this.col])
      if (this.count > 0) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, this.count * 6)
        a.needsUpdate = true
      }
    this.count = 0
  }
}
export class Brush {
  layers: Layer[] = []
  glowLayer: Layer
  vapour: Layer
  smoke: Layer
  orbs: Layer
  cores: Layer
  rings: Layer
  seals: Layer
  debris: Layer
  petals: Layer
  blades: Layer
  camera: T.Camera
  tape: Ribbons
  constructor(scene: T.Scene, camera: T.Camera) {
    this.camera = camera
    this.tape = new Ribbons(scene, camera)
    const group = new T.Group()
    group.name = 'Spell light'
    scene.add(group)
    const make = (label: string, g: T.BufferGeometry, m: T.Material, count: number) => {
      const layer = new Layer(group, label, g, m, count)
      this.layers.push(layer)
      return layer
    }
    const light = new T.MeshBasicMaterial(blend)
    const solid = new T.MeshBasicMaterial({ fog: false })
    this.glowLayer = make(
      'Corona',
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({ ...blend, map: texture('glow') }),
      6000,
    )
    const haze = (opacity: number) => {
      const mat = new T.MeshBasicMaterial({
        map: texture('glow'),
        transparent: true,
        depthWrite: false,
        opacity,
        fog: false,
      })
      mat.userData.threeRTComposite = true
      return mat
    }
    this.vapour = make('Low mist', new T.PlaneGeometry(1, 1), haze(0.2), 92)
    this.smoke = make('Embers and smoke', new T.PlaneGeometry(1, 1), haze(0.41), 240)
    this.seals = make(
      'Glyphs',
      new T.PlaneGeometry(2, 2),
      new T.MeshBasicMaterial({ ...blend, map: texture('seal') }),
      72,
    )
    this.orbs = make('Cores', new T.SphereGeometry(1, 12, 8), light, 760)
    this.cores = make('Singularities', new T.SphereGeometry(1, 36, 22), solid, 16)
    this.rings = make('Rings', new T.TorusGeometry(1, 0.007, 4, 72), light, 320)
    this.debris = make(
      'Debris',
      new T.IcosahedronGeometry(1, 0),
      new T.MeshStandardMaterial({ roughness: 0.7, metalness: 0.26 }),
      1350,
    )
    this.petals = make('Petals', new T.OctahedronGeometry(1), light, 2100)
    this.blades = make('Sharp light', new T.OctahedronGeometry(1), light, 2150)
  }
  glow(p: V, size: number, color: number, gain = 1, aspect = 1) {
    this.glowLayer.put(p, this.camera.quaternion, vec(size * aspect, size, 1), color, gain)
  }
  flare(p: V, r: number, c: number, power = 1) {
    this.orbs.put(p, identity, vec(r, r, r), c, power * 3.5)
    this.glow(p, r * 9, c, power * 0.74)
    this.glow(p, r * 1.4, c, power * 0.58, 13)
  }
  ring(p: V, r: number, c: number, gain = 1, q = flat) {
    this.rings.put(p, q, vec(r, r, r), c, gain)
  }
  seal(p: V, r: number, color: number, gain: number, rotation = 0, q = flat) {
    this.seals.put(p, q.clone().multiply(turn(0, 0, rotation)), vec(r, r, r), color, gain)
  }
  ray(a: V, b: V, w: number, c: number, gain = 1) {
    this.tape.draw([a, b], w, c, gain, false)
  }
  line(points: V[], w: number, c: number, gain = 1, taper = true) {
    this.tape.draw(points, w, c, gain, taper)
  }
  streak(a: V, b: V, width: number, c: number, power: number) {
    const d = b.clone().sub(a)
    const q = new T.Quaternion().setFromUnitVectors(axis, d.clone().normalize())
    this.blades.put(a.clone().lerp(b, 0.5), q, vec(width, width, d.length() * 0.5), c, power)
  }
  spark(p: V, r: number, c: number, gain = 1) {
    this.glow(p, r * 5.4, c, gain)
    this.orbs.put(p, identity, vec(r * 0.42, r * 0.42, r * 0.42), c, gain * 3)
  }
  arc(
    p: V,
    q: T.Quaternion,
    r: number,
    a: number,
    b: number,
    w: number,
    c: number,
    power: number,
    ratio = 1,
  ) {
    const points: V[] = []
    const n = Math.ceil((Math.abs(a - b) / TAU) * 64) + 3
    for (let i = 0; i <= n; i++) {
      const phase = a + ((b - a) * i) / n
      points.push(
        vec(Math.cos(phase) * r, Math.sin(phase) * r * ratio, 0)
          .applyQuaternion(q)
          .add(p),
      )
    }
    this.line(points, w, c, power)
  }
  finish() {
    for (const layer of this.layers) layer.finish()
    this.tape.finish()
  }
}
const identity = new T.Quaternion()
export const white = rgb(0xfffaf7).getHex()
