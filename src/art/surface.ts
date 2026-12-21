import { BufferAttribute, BufferGeometry, Color, Sphere } from 'three/webgpu'
import { ease, vec, type Edit, type Terrain } from '../game/terrain.ts'
import { climates, noise } from './weather.ts'

// The same ordered height field feeds the GPU and gameplay. Edits often touch
// less than 1% of the map. Keep a snapshot of their footprints, then refresh
// only changed regions with a one-vertex gutter for the normal derivatives.
const bank = new Color(0x93754f),
  curb = new Color(0x606568)
export type Bounds = { xmin: number; xmax: number; zmin: number; zmax: number }
export function surfaceGrid(world: number) {
  const d = world === 3 ? 244 : 206,
    n = d + 1
  const points = new Float32Array(n * n * 3),
    uv = new Float32Array(n * n * 2)
  const normals = new Float32Array(points.length),
    tints = new Float32Array(points.length)
  const indices = new Uint16Array(d * d * 6),
    shades = new Float32Array(n * n)
  const mesh = new BufferGeometry()
  const attrs = [points, normals, tints].map((data) => new BufferAttribute(data, 3))
  mesh.setAttribute('position', attrs[0])
  mesh.setAttribute('normal', attrs[1])
  mesh.setAttribute('color', attrs[2])
  mesh.setAttribute('uv', new BufferAttribute(uv, 2))
  mesh.setIndex(new BufferAttribute(indices, 1))
  mesh.boundingSphere = new Sphere(vec(), 160)
  const soil = new Color(climates[world].soil),
    cliff = new Color(climates[world].rock),
    color = new Color()
  // Near the camera the sampling interval is finer, especially across the
  // rippled asphalt in Greyhaven. The last row still reaches the horizon.
  function axis(k: number) {
    const ratio = 110 / Math.sinh(k)
    return Float32Array.from({ length: n }, (_, i) => Math.sinh(((i * 2) / d - 1) * k) * ratio)
  }
  const columns = axis(world === 3 ? 3.97 : 2.24),
    rows = axis(world === 3 ? 3.08 : 2.04)
  for (let j = 0; j < n; j++) {
    const z = rows[j]
    for (let i = 0; i < n; i++) {
      const x = columns[i],
        v = j * n + i,
        k = 3 * v
      points[k] = x
      points[k + 2] = z
      uv[2 * v] = x * 0.16
      uv[2 * v + 1] = z * 0.16
      shades[v] = 0.62 + 0.72 * noise(x * 0.31, z * 0.31) + 0.39 * (noise(x * 0.79, z * 0.95) - 0.5)
      if (i === d || j === d) continue
      const index = (j * d + i) * 6
      indices[index] = v
      indices[index + 1] = v + n
      indices[index + 2] = v + 1
      indices[index + 3] = v + n
      indices[index + 4] = v + n + 1
      indices[index + 5] = v + 1
    }
  }
  let old: Edit[] | undefined
  function update(terrain: Terrain) {
    let xmin = 110,
      xmax = -110,
      zmin = 110,
      zmax = -110
    function include(e?: Edit) {
      if (!e) return
      const x = e.at.x + e.axis.x * e.length,
        z = e.at.z + e.axis.z * e.length
      xmin = Math.min(xmin, Math.min(e.at.x, x) - e.width)
      xmax = Math.max(xmax, Math.max(e.at.x, x) + e.width)
      zmin = Math.min(zmin, Math.min(e.at.z, z) - e.width)
      zmax = Math.max(zmax, Math.max(e.at.z, z) + e.width)
    }
    if (old) {
      for (let i = 0; i < Math.max(old.length, terrain.edits.length); i++) {
        const a = old[i],
          b = terrain.edits[i]
        if (a && b && a.at === b.at && a.width === b.width && a.height === b.height) continue
        include(a)
        include(b)
      }
    } else {
      xmin = zmin = -110
      xmax = zmax = 110
    }
    old = terrain.edits.map((e) => ({ ...e }))
    if (xmin > xmax || zmin > zmax) return
    let left = 0,
      right = d,
      top = 0,
      bottom = d
    while (left < d && columns[left] < xmin) left++
    while (right > 0 && columns[right] > xmax) right--
    while (top < d && rows[top] < zmin) top++
    while (bottom > 0 && rows[bottom] > zmax) bottom--
    for (let j = top; j <= bottom; j++)
      for (let i = left; i <= right; i++) {
        const x = columns[i],
          z = rows[j],
          v = j * n + i,
          k = 3 * v,
          y = terrain.height(x, z)
        points[k + 1] = y
        color.copy(soil).lerp(cliff, ease(0.4, 4, y) * 0.69)
        if (world === 2) color.lerp(bank, ease(0.23, -0.03, y))
        if (world === 3 && Math.abs(x) > 6.65) color.lerp(curb, 0.72)
        color.multiplyScalar(shades[v])
        tints[k] = color.r
        tints[k + 1] = color.g
        tints[k + 2] = color.b
      }
    top = Math.max(0, top - 1)
    bottom = Math.min(d, bottom + 1)
    left = Math.max(0, left - 1)
    right = Math.min(d, right + 1)
    for (let j = top; j <= bottom; j++)
      for (let i = left; i <= right; i++) {
        const k = 3 * (j * n + i)
        const l = i === 0 ? k : k - 3,
          r = i === d ? k : k + 3,
          u = j === 0 ? k : k - 3 * n,
          b = j === d ? k : k + 3 * n
        const x = (points[l + 1] - points[r + 1]) / (points[r] - points[l])
        const z = (points[u + 1] - points[b + 1]) / (points[b + 2] - points[u + 2])
        const inv = 1 / Math.sqrt(x * x + z * z + 1)
        normals[k] = x * inv
        normals[k + 1] = inv
        normals[k + 2] = z * inv
      }
    for (const attr of attrs) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(top * n * 3, (bottom - top + 1) * n * 3)
      attr.needsUpdate = true
    }
    return { xmin, xmax, zmin, zmax }
  }
  return { mesh, update }
}
