import * as T from 'three/webgpu'
import { random, TAU, vec, type Terrain } from '../game/terrain.ts'
import { Form, Instances, rgb, turn, xform, type Materials, type V } from './form.ts'
import type { Bounds } from './surface.ts'
import { noise } from './weather.ts'

export function tree(seed = 579, low = false) {
  const f = new Form(),
    rng = random(seed)
  const bark = 0x504131
  function branch(p: V, d: V, r: number, level: number) {
    const q = p.clone().add(d)
    f.rod('stone', bark, p, q, r, r * 0.58, level > 1 ? 7 : 4)
    if (level > 0) {
      const count = level === 3 ? 5 : level === 2 ? 3 : 2
      for (let i = 0; i < count; i++) {
        const a = ((i + rng() * 0.6) * TAU) / count + level
        const rise = 0.28 + rng() * 0.79
        const spread = level === 3 ? 0.8 : 0.55
        const dir = vec(Math.cos(a) * spread, rise, Math.sin(a) * spread)
        dir
          .addScaledVector(d, 0.32)
          .normalize()
          .multiplyScalar(d.length() * (0.6 + rng() * 0.28))
        branch(p.clone().lerp(q, 0.6 + rng() * 0.4), dir, r * 0.52, level - 1)
      }
    } else {
      // A branch terminates in hundreds of tapered leaves per crown. Thin
      // meshes cast detailed silhouettes on both raster and ray traced paths.
      const col = rgb(0x486b37, 0.55 + rng() * 0.64)
      f.sphere('leaf', col, q, vec(0.43, 0.365, 0.48), turn(rng(), rng(), rng()), 1)
      const count = low ? 52 : 81
      for (let j = 0; j < count; j++) {
        const angle = rng() * TAU,
          h = rng() * 2 - 1,
          s = Math.sqrt(1 - h * h),
          w = 0.085 + rng() * 0.125
        const tip = q
          .clone()
          .add(
            vec(
              Math.cos(angle) * s * (0.38 + rng() * 0.41),
              h * (0.3 + rng() * 0.24),
              Math.sin(angle) * s * (0.39 + rng() * 0.4),
            ),
          )
        const tint = rgb(j % 4 === 0 ? 0x80a947 : 0x568a4c, 0.64 + rng() * 0.88 + h * 0.32)
        f.add(
          leaf,
          'leaf',
          tint,
          tip,
          vec(w, w * 0.65, w * 1.45),
          turn(rng() * 1.2 - 0.5, angle, rng() * 1.24 - 0.62),
        )
      }
    }
  }
  branch(vec(), vec(0.11, 2.25, 0), 0.238, 3)
  for (let i = 0; i < 6; i++) {
    const a = (TAU * i) / 6
    f.rod('rock', bark, vec(0, 0.75, 0), vec(Math.cos(a) * 0.67, 0, Math.sin(a) * 0.67), 0.16, 0.047, 5)
  }
  return f
}
const leaf = new T.BufferGeometry()
leaf.setAttribute(
  'position',
  new T.Float32BufferAttribute([0, 0, -1, -0.47, 0.11, 0.18, 0.48, 0.12, 0, 0, -0.29, 1.16], 3),
)
leaf.setIndex([0, 1, 2, 1, 3, 2])
leaf.computeVertexNormals()
function tuft() {
  const f = new Form(),
    rnd = random(453)
  const blade = new T.BufferGeometry()
  blade.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [-0.5, 0, 0, 0.5, 0, 0, -0.28, 0.58, 0.16, 0.26, 0.61, 0.19, 0, 1, 0.56],
      3,
    ),
  )
  blade.setAttribute(
    'color',
    new T.Float32BufferAttribute(
      [0.24, 0.31, 0.33, 0.25, 0.29, 0.25, 0.83, 0.93, 0.8, 0.98, 1, 0.88, 1.5, 1.53, 1.27],
      3,
    ),
  )
  blade.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4])
  blade.computeVertexNormals()
  for (let i = 0; i < 16; i++) {
    const x = (rnd() - 0.5) * 0.66,
      z = (rnd() - 0.5) * 0.66,
      h = 0.11 + rnd() * 0.39
    f.add(
      blade,
      'leaf',
      rgb(i % 3 ? 0x619043 : 0x88a34c, 0.54 + rnd() * 0.61),
      vec(x, -0.034, z),
      vec(0.027 + rnd() * 0.038, h, h * 0.48),
      turn(rnd() * 0.5 - 0.09, rnd() * TAU, rnd() * 0.69 - 0.345),
    )
  }
  return f
}
export function meadow(root: T.Group, land: Terrain, m: Materials) {
  const rnd = random(7413),
    city = land.world === 3
  const trees = new Instances(root, tree(17, true), m, 44)
  const grass = new Instances(root, tuft(), m, 6300, false)
  type Cluster = { matrix: T.Matrix4; shade: T.Color; slot: number }
  const clusters: Cluster[] = []
  const visible: Cluster[] = []
  const trunks: V[] = []
  for (let j = 0; j < 44; j++) {
    const x = (j % 2 ? 1 : -1) * (city ? 7.25 + rnd() * 2 : 9 + rnd() * 40),
      z = rnd() * 101 - 70
    const p = land.surface(x, z),
      s = city ? 0.62 + rnd() * 0.71 : 0.82 + rnd() * 1.22
    trunks.push(p)
    trees.put(xform(p, turn(0, rnd() * TAU), vec(s, s, s)), rgb(0xffffff, 0.56 + rnd() * 0.64))
  }
  trees.finish()
  for (let i = 0; i < 6300; i++) {
    const x = (rnd() - 0.5) * (city ? 18 : 44),
      z = 18 - rnd() * (city ? 47 : 43)
    if (city && Math.abs(x) < 5.35 && noise(x * 0.5, z * 0.39) * rnd() < 0.54) continue
    const seed = rnd()
    const s = (0.4 + seed * 0.88) * (city ? 0.91 : 1.07)
    clusters.push({
      matrix: xform(vec(x, 0, z), turn(0, seed * TAU), vec(s, s, s)),
      shade: rgb(0xffffff, 0.52 + noise(x * 0.26, z * 0.23) * 0.84),
      slot: -1,
    })
  }
  // Keep the visible clumps packed. Flooding a clump moves one other clump
  // into the hole, so most brush strokes only change the Y translations.
  const mesh = grass.parts[0]
  return (terrain: Terrain, { xmin, xmax, zmin, zmax }: Bounds) => {
    let first = clusters.length,
      last = -1,
      recolored = false
    function upload(c: Cluster, tint: boolean) {
      first = Math.min(first, c.slot)
      last = Math.max(last, c.slot)
      if (tint) {
        mesh.setMatrixAt(c.slot, c.matrix)
        mesh.setColorAt(c.slot, c.shade)
        recolored = true
      } else mesh.instanceMatrix.array[c.slot * 16 + 13] = c.matrix.elements[13]
    }
    for (const c of clusters) {
      const e = c.matrix.elements,
        x = e[12],
        z = e[14]
      if (x < xmin || x > xmax || z < zmin || z > zmax) continue
      const y = terrain.height(x, z)
      if (y < terrain.lake(x, z, false)) {
        if (c.slot < 0) continue
        const tail = visible.pop()!
        if (tail !== c) {
          visible[c.slot] = tail
          tail.slot = c.slot
          upload(tail, true)
        }
        c.slot = -1
      } else if (c.slot < 0) {
        e[13] = y
        c.slot = visible.length
        visible.push(c)
        upload(c, true)
      } else if (e[13] !== y) {
        e[13] = y
        upload(c, false)
      }
    }
    mesh.count = visible.length
    mesh.visible = mesh.count > 0
    if (last >= 0) {
      const attr = mesh.instanceMatrix
      attr.clearUpdateRanges()
      attr.addUpdateRange(first * 16, (last - first + 1) * 16)
      attr.needsUpdate = true
      if (recolored && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    trunks.forEach(({ x, z }, i) => {
      if (x < xmin || x > xmax || z < zmin || z > zmax) return
      const y = terrain.height(x, z)
      for (const part of trees.parts) {
        part.instanceMatrix.array[i * 16 + 13] = y
        part.instanceMatrix.needsUpdate = true
      }
    })
  }
}
function facade(seed: number, width: number, floors: number) {
  const f = new Form(),
    rng = random(seed)
  const wall = rgb(0x717169, 0.6 + rng() * 0.56)
  const height = floors * 3.5
  f.box('stone', wall, vec(0, height / 2, -5.6), vec(width, height, 11.1))
  const n = Math.floor(width / 2.7)
  const pane = width / n
  for (let j = 0; j < floors; j++) {
    const y = j * 3.5
    f.box('stone', 0x49474b, vec(0, y + 0.07, 0.02), vec(width, 0.24, 0.74))
    for (let k = 0; k < n; k++) {
      const x = (k - (n - 1) / 2) * pane
      const broken = rng() < 0.23
      f.box(
        broken ? 'rubber' : 'metal',
        broken ? 0x101821 : rgb(0x334759, 0.41 + rng() * 0.74),
        vec(x, y + 1.88, 0.055),
        vec(pane * 0.76, j === 0 ? 3 : 2.18, 0.25),
      )
      f.box('stone', wall, vec(x, y + 0.68, 0.25), vec(pane * 0.87, 0.17, 0.6))
      if (!broken) {
        f.box('metal', 0x383739, vec(x, y + 1.79, 0.2), vec(0.087, 2.18, 0.083))
        f.box('metal', 0x303838, vec(x, y + 2.32, 0.21), vec(pane * 0.79, 0.069, 0.088))
      }
      if (rng() < 0.18) {
        const length = rng() * 4.6 + 0.8
        for (let a = 0; a < 11; a++) {
          const r = 0.39 + rng() * 0.53
          f.sphere(
            'leaf',
            rgb(0x47602d, 0.56 + rng() * 0.83),
            vec(x + rng() * 1.3 - 0.65, y + 0.8 - length * rng(), 0.52),
            vec(0.54 * r, r, 0.47 * r),
            turn(0, 0, rng()),
            0,
          )
        }
        f.rod('leaf', 0x374b31, vec(x, y + 0.89, 0.55), vec(x + 0.16, y - length, 0.47), 0.16, 0.04, 4)
      }
    }
  }
  for (let i = 0; i < 7; i++) {
    const h = rng() * 3,
      w = rng() * 2 + 0.8
    f.box('stone', wall, vec((rng() - 0.5) * width, height + h * 0.42, -rng() * 7), vec(w, h, 2.6))
  }
  return f
}
export function avenue(root: T.Group, land: Terrain, m: Materials) {
  const f = new Form(),
    rnd = random(54)
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const z = 38 - 14.8 * i
      const building = facade(i * 112 + sign, 14.4, 4 + Math.floor(rnd() * 10))
      const block = building.mesh(m)
      block.position.set(sign * (10.4 + rnd() * 3), -0.24, z)
      block.rotation.set(0, (-sign * Math.PI) / 2, (rnd() - 0.4) * 0.04)
      root.add(block)
      const x = sign * 7.48
      const post = vec(x, 0, z)
      const tip = vec(sign * (3.3 + rnd() * 1.1), 5.28 + rnd() * 1.26, z + rnd() * 1.25)
      f.pipe('metal', 0x262c2b, [post, vec(x, 5.3, z), vec(x - sign * 0.25, 6.22, z), tip], 0.077, 18, 5)
      f.box('metal', 0x22262d, tip, vec(1.35, 0.24, 0.59))
      f.box(
        'light',
        i % 3 === 0 ? 0xffc575 : 0x27303b,
        tip.clone().add(vec(0, -0.123, 0)),
        vec(0.79, 0.055, 0.42),
      )
      if (i % 3 === 0) {
        f.box('stone', 0x5d2523, vec(x + sign * 0.43, 4, z), vec(0.82, 1.74, 0.05))
        f.ring('gold', 0xbdb391, vec(x + sign * 0.43, 4.34, z + 0.04), 0.22, 0.04)
      }
      for (let w = 0; w < 4; w++)
        f.box('stone', 0x635c55, vec(sign * 6.7, 0.145, z - w * 3.7), vec(0.41, 0.27, 3.65))
      if (sign === 1 && (i === 3 || i === 7)) {
        f.rod('metal', 0x272a30, vec(7, 0, z), vec(7, 5.7, z), 0.11)
        f.rod('metal', 0x21232a, vec(7, 5.6, z), vec(-2.4, 5.6, z), 0.095)
        for (const x2 of [-2.24, 4.24]) {
          f.box('metal', 0x232932, vec(x2, 4.88, z), vec(0.5, 1.43, 0.46))
          for (let k = 0; k < 3; k++)
            f.rod(
              k === 0 ? 'fire' : 'rubber',
              k === 0 ? 0xff3816 : 0x35363d,
              vec(x2, 5.31 - k * 0.43, z + 0.22),
              vec(x2, 5.31 - k * 0.43, z + 0.29),
              0.16,
              0.16,
              10,
            )
        }
        for (let k = 0; k < 3; k++)
          f.pipe(
            'rubber',
            0x15191c,
            [vec(-12, 9 + k, z + 3), vec(-1, 6.6 + k * 0.33, z), vec(11, 9.1 + k * 0.67, z - 1)],
            0.028,
            16,
            4,
          )
      }
    }
  }
  for (let i = -18; i < 39; i++) {
    const z = -i * 3.2
    f.box('stone', 0xcaa865, vec(0, land.height(0, z) + 0.022, z), vec(0.15, 0.017, 1.79))
    for (const side of [-1, 1]) f.box('stone', 0x968f83, vec(side * 4.3, 0.065, z), vec(0.085, 0.022, 3.21))
  }
  for (let i = 0; i < 6; i++)
    f.box('stone', 0xadb0a4, vec((i - 2.5) * 1.22, 0.066, -4), vec(0.69, 0.019, 3.36))
  f.place(vec(0, 13, -44), turn(0.12, 0.17, -0.16), () => {
    f.box('stone', 0x595953, vec(), vec(35, 2.3, 6))
    for (let i = 0; i < 12; i++)
      f.box('metal', 0x664c33, vec(i * 2.7 - 15, 1.74, 2.6), vec(0.11, 1.7, 0.13))
    f.box('metal', 0x423938, vec(0, 2.5, 2.6), vec(35, 0.12, 0.2))
    for (const i of [-1, 1]) f.box('stone', 0x63605a, vec(i * 10, -8, 0), vec(2.1, 17, 2.42))
  })
  root.add(f.mesh(m))
  // Broken concrete and fallen road signs collect at the verge.
  const damage = new Form()
  for (let i = 0; i < 31; i++) {
    const s = i % 2 ? 1 : -1
    const at = land.surface(s * (4.43 + rnd() * 2.8), 23 - rnd() * 87)
    const size = 0.31 + rnd() * 1.6
    damage.place(at, turn((rnd() - 0.4) * 0.71, rnd() * TAU, (rnd() - 0.45) * 0.52), () => {
      damage.box('rock', 0x636359, vec(0, 0.07, 0), vec(size, 0.18 * size, 0.55 * size))
      if (i % 3 === 0)
        for (let j = 0; j < 4; j++)
          damage.rod(
            'metal',
            0x7b4331,
            vec(j * 0.22 - 0.36, 0.074, 0),
            vec(j * 0.22 - 0.38, rnd() * 0.37 + 0.11, -size * 0.54),
            0.013,
            0.014,
            5,
          )
    })
  }
  root.add(damage.mesh(m))
}
