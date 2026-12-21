import * as T from 'three/webgpu'
import { Form, Instances, turn, flat, rgb, xform, type Materials, type V } from './form.ts'
import { crag } from './landmarks.ts'
import { tree } from './vegetation.ts'
import { TAU, clamp, ease, random, vec } from '../game/terrain.ts'
import { visible, type Shape, type Body } from '../game/entities.ts'
import type { View } from '../game/reel.ts'

const blue = 0x58ddff,
  brass = 0xc49352,
  ink = 0x151722,
  plate = 0x4d5060,
  steel = 0x9596a5,
  red = 0xff3420
function watcher(small: boolean) {
  const f = new Form()
  const light = small ? red : blue
  const n = small ? 14 : 36
  f.ring('metal', ink, vec(), 0.692, 0.188, undefined, n)
    .ring('metal', plate, vec(0, 0, 0.096), 0.58, 0.094, undefined, n)
    .ring('light', light, vec(0, 0, 0.201), 0.351, 0.021, undefined, n)
    .ring('metal', brass, vec(0, 0, 0.225), 0.387, 0.044, undefined, n)
    .sphere('metal', 0x192533, vec(), vec(0.55, 0.55, 0.382), undefined, 1)
    .sphere('fire', light, vec(0, 0, 0.35), vec(0.177, 0.177, 0.112), undefined, 1)
    .sphere('light', light, vec(0, 0, -0.33), vec(0.22, 0.22, 0.075), undefined, 1)
  const parts = small ? 10 : 22
  for (let i = 0; i < parts; i++) {
    const a = (TAU * i) / parts
    f.place(vec(Math.cos(a) * 0.823, Math.sin(a) * 0.823, 0), turn(0, 0, a), () => {
      f.box('metal', i % 4 === 0 ? steel : plate, vec(), vec(0.194, small ? 0.38 : 0.174, 0.298))
      f.box('metal', ink, vec(0.021, 0, 0.144), vec(0.155, 0.145, 0.067))
      if (i % 2 === 0) f.box('light', light, vec(-0.022, 0, 0.185), vec(0.046, 0.065, 0.025))
      if (!small) {
        f.box('metal', brass, vec(0.057, 0, -0.16), vec(0.043, 0.057, 0.073))
        f.box('metal', 0x384855, vec(0.055, 0.085, 0), vec(0.189, 0.093, 0.154), turn(0.28, 0, 0.14))
        f.box('light', 0xffba63, vec(0.094, 0, 0.179), vec(0.024, 0.039, 0.039))
      }
    })
  }
  for (const sign of [-1, 1]) {
    const a = vec(sign * 0.59, 0.46, 0),
      b = vec(sign * 1.08, 0.71, 0.04)
    f.rod('metal', ink, a, b, 0.194, 0.109, 6)
    f.rod('metal', steel, b, b.clone().add(vec(-sign * 0.145, -0.065, 0.015)), 0.128, 0.163, 6)
    f.sphere('light', light, b, vec(0.068, 0.068, 0.097), undefined, 0)
    f.rod('metal', ink, vec(sign * 0.52, -0.57, 0), vec(sign * 0.8, -0.92, 0.1), 0.15, 0.047, 5)
  }
  if (!small)
    for (let i = 0; i < 11; i++) {
      const a = (i * TAU) / 11
      f.box(
        'metal',
        plate,
        vec(Math.cos(a) * 0.485, Math.sin(a) * 0.485, 0.23),
        vec(0.12, 0.087, 0.091),
        turn(0, 0, a),
      )
    }
  return f
}
function dummy() {
  const f = new Form()
  f.box('stone', 0x85422a, vec(0, 0.79, 0), vec(0.32, 1.56, 0.29))
    .rod('metal', ink, vec(0, 1.42, 0), vec(0, 1.87, 0), 0.193, 0.17, 8)
    .box('rock', 0x583223, vec(0, 1.19, 0), vec(1.27, 0.144, 0.15))
  for (let i = 0; i < 3; i++) {
    const a = vec(Math.cos((i * TAU) / 3) * 0.41, 0.06, Math.sin((i * TAU) / 3) * 0.41)
    f.beam('rock', 0x402820, vec(0, 0.41, 0), a, 0.13)
    f.ring(i ? 'metal' : 'light', i ? 0xbb4135 : red, vec(0, 1.24, 0.17), 0.074 + 0.088 * i, 0.041)
  }
  return f
}
function car() {
  const f = new Form()
  f.box('stone', 0x463e3c, vec(0, 0.54, 0), vec(1.75, 0.62, 3.94))
    .box('metal', ink, vec(0, 0.37, 1.96), vec(1.81, 0.22, 0.23))
    .box('metal', plate, vec(0, 0.88, 1.51), vec(1.77, 0.13, 0.95), turn(0.13, 0, 0))
    .box('stone', 0x70605b, vec(0, 1.54, -0.24), vec(1.5, 0.09, 1.94))
    .box('metal', 0x22323b, vec(0, 1.17, -0.27), vec(1.46, 0.71, 2.37))
  for (const s of [-1, 1]) {
    f.rod('metal', ink, vec(0.84 * s, 0.87, 1.24), vec(s * 0.69, 1.52, 0.68), 0.07)
    f.rod('metal', plate, vec(0.86 * s, 0.87, -1.68), vec(s * 0.69, 1.52, -1.15), 0.07)
    f.box('light', 0xff905c, vec(0.62 * s, 0.69, 1.99), vec(0.28, 0.16, 0.093))
    for (const side of [-1, 1]) {
      const center = vec(0.78 * s, 0.36, side * 1.29)
      f.rod('rubber', 0x191925, center, center.clone().add(vec(0.21 * s, 0, 0)), 0.4, 0.4, 16)
      f.rod('metal', 0x695958, center, center.clone().add(vec(0.22 * s, 0, 0)), 0.239, 0.239, 10)
    }
  }
  return f
}
function tower() {
  const f = new Form()
  for (let i = 0; i < 5; i++) {
    const y = i * 1.23,
      r = 1.27 - i * 0.164
    f.rod('stone', 0xb09a7a, vec(0, y, 0), vec(0, y + 0.19, 0), r * 1.15, r * 1.09, 8)
    f.rod('rock', 0x41414b, vec(0, y + 0.1, 0), vec(0, y + 1, 0), r * 0.85, r * 0.8, 8)
    for (let j = 0; j < 8; j++) {
      f.place(vec(), turn(0, (j * TAU) / 8), () => {
        f.rod('gold', brass, vec(0, y, r * 0.88), vec(0, y + 1.12, r * 0.83), 0.07, 0.055, 6)
        f.box('light', 0x89fbff, vec(0, y + 0.61, r * 0.83), vec(0.066, 0.58, 0.055))
      })
    }
    f.rod('metal', 0x488887, vec(0, y + 1, 0), vec(0, y + 1.29, 0), r * 1.31, r * 0.68, 8)
    f.rod('gold', brass, vec(0, y + 0.951, 0), vec(0, y + 1, 0), r * 1.23, r * 1.31, 8)
  }
  f.rod('gold', brass, vec(0, 6, 0), vec(0, 8.2, 0), 0.54, 0.014, 8)
  f.ring('light', blue, vec(0, 7.2, 0), 0.72, 0.024, flat)
  f.sphere('fire', 0x9eefff, vec(0, 7.19, 0), vec(0.28, 0.28, 0.28), undefined, 1)
  return f
}
function bridge() {
  const f = new Form()
  for (let i = 0; i < 27; i++) {
    const a = ((i + 0.5) * Math.PI) / 27,
      x = Math.cos(a) * 4,
      y = Math.sin(a) * 2.3
    f.box('stone', i % 2 ? 0xc1a578 : 0x8c7f70, vec(0, y, x), vec(2.6, 0.41, 0.57), turn(a - Math.PI / 2))
    for (const s of [-1, 1]) {
      f.rod('gold', brass, vec(s * 1.3, y, x), vec(s * 1.3, y + 0.63, x), 0.043)
      f.box('gold', brass, vec(s * 1.3, y + 0.62, x), vec(0.1, 0.11, 0.54), turn(a - Math.PI / 2))
      if (i % 4 === 1)
        f.sphere('light', blue, vec(s * 1.3, y + 0.74, x), vec(0.084, 0.12, 0.084), undefined, 0)
    }
  }
  return f
}
function temple() {
  const f = new Form()
  for (let i = 0; i < 5; i++)
    f.rod(
      'stone',
      0xceb893,
      vec(0, i * 0.154, 0),
      vec(0, (i + 1) * 0.154, 0),
      3 - i * 0.16,
      3 - i * 0.16,
      12,
    )
  for (let i = 0; i < 12; i++) {
    const a = (TAU * i) / 12,
      x = Math.cos(a) * 2,
      z = Math.sin(a) * 2
    f.rod('stone', 0xd3c3a6, vec(x, 0.59, z), vec(x, 3.4, z), 0.17, 0.15, 9)
    f.rod('gold', brass, vec(x, 3.1, z), vec(x, 3.44, z), 0.19, 0.28, 8)
  }
  f.rod('metal', brass, vec(0, 3.42, 0), vec(0, 3.76, 0), 2.6, 2.65, 12)
    .rod('metal', 0x468580, vec(0, 3.76, 0), vec(0, 4.18, 0), 2.78, 1.86, 12)
    .ring('light', 0x81efff, vec(0, 4.36, 0), 1.32, 0.061, flat)
    .sphere('fire', 0xffd879, vec(0, 4.72, 0), vec(0.47, 0.47, 0.47), undefined, 1)
  return f
}
function isle() {
  const f = new Form(),
    rng = random(931)
  f.loft(
    'rock',
    0x2c4f48,
    [
      [-3.8, 0.1, 0.1],
      [-2.9, 1.84, 1.9],
      [-1.7, 3.72, 3.82],
      [-0.5, 5.26, 5.22],
      [0.65, 5.7, 5.8],
      [1.22, 5.4, 5.4],
    ],
    32,
    (v, a, j) => {
      v.x += Math.sin(5 * a) * 0.27
      v.y += rng() * 0.28 * (5 - j) * 0.31
    },
  )
  f.rod('rock', 0x587143, vec(0, 1.1, 0), vec(0, 1.34, 0), 5.64, 5.5, 48)
  // The helm doubles as a compass. The twin long inlays point down the valley.
  const jade = 0x65efc6,
    rim = 0xc8ac72,
    granite = 0x687975
  f.rod('stone', granite, vec(0, 1.31, 0), vec(0, 1.39, 0), 2.44, 2.34, 48)
  f.rod('metal', 0x293e40, vec(0, 1.38, 0), vec(0, 1.405, 0), 1.72, 1.72, 48)
  for (const r of [0.65, 0.85, 1.68, 1.77, 2.31, 4.55])
    f.ring(
      r === 0.85 || r === 1.77 ? 'light' : 'gold',
      r === 0.85 || r === 1.77 ? jade : rim,
      vec(0, r > 3 ? 1.36 : r > 1.74 ? 1.398 : 1.413, 0),
      r,
      0.016,
      flat,
      64,
    )
  for (let i = 0; i < 24; i++) {
    const a = (TAU * i) / 24
    f.place(vec(), turn(0, a), () => {
      f.box('gold', rim, vec(0, 1.416, 1.53), vec(0.032, 0.013, i % 3 ? 0.14 : 0.25))
      if (i % 3 === 0) {
        f.box('stone', 0x415756, vec(0, 1.366, 3.36), vec(0.62, 0.07, 2.18))
        f.box('light', jade, vec(0, 1.406, 3.4), vec(0.034, 0.018, 2.05))
        f.box('gold', rim, vec(0, 1.419, 1.14), vec(0.27, 0.016, 0.27), turn(0, 0.785))
        if (i % 6 === 0) {
          f.rod('stone', 0x243d3e, vec(0, 1.34, 4.52), vec(0, 1.98, 4.52), 0.27, 0.14, 6)
          f.ring('gold', rim, vec(0, 1.96, 4.52), 0.16, 0.03, flat, 16)
          f.sphere('light', jade, vec(0, 2.15, 4.52), vec(0.098, 0.19, 0.098), turn(0, 0.2, 0), 0)
        }
      }
    })
  }
  const flora = random(135)
  for (let i = 0; i < 760; i++) {
    const a = flora() * TAU,
      d = 2.4 + flora() * 3
    if (Math.abs(Math.sin(a * 4)) * d < 1.45) continue
    const p = vec(d * Math.cos(a), 1.33, d * Math.sin(a))
    const top = p.clone().add(vec((flora() - 0.5) * 0.14, 0.052 + flora() * 0.31, 0.045))
    f.rod('leaf', rgb(i % 3 === 0 ? 0xcac565 : 0x849f55, 0.5 + flora() * 0.84), p, top, 0.035, 0.001, 3)
    if (i % 8 === 0)
      f.sphere('leaf', i % 16 ? 0xf5cd66 : 0xffdced, top, vec(0.067, 0.037, 0.061), undefined, 0)
  }
  for (let i = 0; i < 65; i++) {
    const a = rng() * TAU,
      d = 4 + rng() * 1.64
    const p = vec(Math.cos(a) * d, 1.34, Math.sin(a) * d)
    f.sphere('rock', 0x48574a, p, vec(0.27, rng() * 0.8, 0.26), undefined, 0)
    if (i % 3 === 0)
      f.rod(
        'light',
        0x4eedbf,
        p.clone().add(vec(0, -0.23, 0)),
        p
          .clone()
          .multiplyScalar(0.26)
          .add(vec(0, -4, 0)),
        0.028,
        0.014,
        4,
      )
  }
  for (let i = 0; i < 4; i++)
    f.ring(
      'light',
      0x38cc8c,
      vec(0, -0.34 - i * 0.43, 0),
      6 - i * 0.6,
      0.024,
      turn(-1.6, 0.1 * i, 0.06),
      64,
    )
  return f
}
function titan(m: Materials, root: T.Group) {
  const batches: Instances[] = []
  function batch(f: Form, n: number) {
    const b = new Instances(root, f, m, n)
    batches.push(b)
    return b
  }
  const rock = new Form(),
    chip = random(234)
  // Chunky counterweights and split stone cuffs stay attached while the
  // neighbouring arm segments swing in opposite directions.
  rock.loft(
    'rock',
    0x67727a,
    [
      [-1, 0.44, 0.48],
      [-0.76, 0.75, 0.77],
      [-0.34, 0.92, 0.93],
      [0.38, 1, 0.94],
      [0.79, 0.8, 0.82],
      [1, 0.51, 0.54],
    ],
    11,
    (v, a, _j, _i, c) => {
      v.x += 0.066 * Math.sin(a * 3) + 0.069 * chip()
      v.y += chip() * 0.075
      c.setScalar(0.65 + 0.52 * chip())
    },
  )
  rock.loft(
    'stone',
    0x474f56,
    [
      [-0.49, 0.94, 0.95],
      [-0.4, 1.02, 1],
      [-0.31, 0.94, 0.93],
    ],
    10,
  )
  rock.loft(
    'stone',
    0x3c4749,
    [
      [0.55, 0.98, 0.94],
      [0.67, 0.9, 0.9],
    ],
    10,
  )
  for (const s of [-1, 1])
    rock.sphere(
      'rock',
      0x556267,
      vec(s * 0.58, 0.22, 0.54),
      vec(0.44, 0.62, 0.38),
      turn(0.12, 0, s * 0.29),
      0,
    )
  const bone = batch(rock, 1080)
  const f = new Form()
  for (let i = 0; i < 3; i++) {
    f.sphere(
      'rock',
      0x56666c,
      vec(0, i * 0.31, 0),
      vec(0.6 + i * 0.16, 0.42, 0.49 + i * 0.062),
      undefined,
      1,
    )
  }
  f.sphere('rock', 0x343f46, vec(0, 1.32, 0.01), vec(0.38, 0.54, 0.45), undefined, 1)
    .rod('fire', 0xff7a32, vec(0, 1.12, 0.428), vec(0, 1.56, 0.417), 0.044, 0.025)
    .sphere('light', 0xf1a450, vec(0, 0.47, 0.58), vec(0.14, 0.25, 0.11), undefined, 0)
  for (const sign of [-1, 1]) {
    f.sphere(
      'rock',
      0x7c8380,
      vec(sign * 0.48, 0.71, 0.29),
      vec(0.56, 0.42, 0.45),
      turn(0, 0, sign * 0.27),
      1,
    )
    f.rod('light', 0xff8630, vec(0.04 * sign, 0.72, 0.68), vec(0.68 * sign, 0.96, 0.57), 0.016, 0.015)
  }
  f.loft(
    'rock',
    0x47545b,
    [
      [-0.43, 0.54, 0.38],
      [-0.22, 0.64, 0.47],
      [0.2, 0.72, 0.59],
      [0.62, 0.94, 0.62],
      [0.91, 0.88, 0.53],
      [1.04, 0.46, 0.38],
    ],
    17,
  )
  for (const sign of [-1, 1]) {
    f.sphere(
      'rock',
      0x46575e,
      vec(sign * 0.91, 0.68, 0),
      vec(0.61, 0.49, 0.64),
      turn(0.14, 0, sign * 0.1),
      1,
    )
    f.rod('stone', 0x2e3a43, vec(sign * 0.32, 0.29, 0.648), vec(sign * 0.67, 0.79, 0.64), 0.05, 0.075, 5)
    f.rod('stone', 0x3b4852, vec(sign * 0.12, 1.1, 0.408), vec(sign * 0.17, 1.54, 0.396), 0.08, 0.12, 5)
    f.rod('gold', 0xb6a575, vec(sign * 0.19, 1.27, 0.434), vec(sign * 0.16, 1.52, 0.479), 0.021, 0.014, 6)
    for (let k = 0; k < 7; k++) {
      const x = 0.71 + chip() * 0.55
      f.sphere(
        'leaf',
        0x657750,
        vec(sign * x, 1.02 + chip() * 0.13, chip() * 0.72 - 0.39),
        vec(0.18, 0.086, 0.17),
        undefined,
        0,
      )
    }
  }
  const torso = batch(f, 78)
  return {
    put(b: Body, t: number, col: T.Color) {
      const moving = b.state === 'walk' || (!b.was && !b.born)
      const phase = t * 2.88 + b.id,
        walk = moving ? Math.sin(phase) : 0
      const frame = xform(b.at, turn(0, b.yaw), vec().setScalar(b.scale))
      const piece = (a: V, d: V, r: number) => {
        const q = new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), d.clone().sub(a).normalize())
        bone.put(
          frame
            .clone()
            .multiply(xform(a.clone().lerp(d, 0.5), q, vec(r, a.distanceTo(d) * 0.76, r * 1.06))),
          col,
        )
      }
      const y = 2.73 + Math.abs(walk) * 0.1
      torso.put(frame.clone().multiply(xform(vec(0, y, 0), turn(0.1, walk * 0.15))), col)
      piece(vec(0, y - 0.81, 0), vec(0, y - 0.05, 0), 0.77)
      for (const s of [-1, 1]) {
        const raised = moving ? Math.max(0, s * Math.cos(phase)) : 0
        const hip = vec(0.36 * s, y - 0.58, 0),
          knee = vec(0.45 * s, 1.12 + raised * 0.27, 0.14 + walk * s * 0.38),
          foot = vec(0.51 * s, 0.19 + raised * 0.38, s * walk * 0.71)
        piece(hip, knee, 0.46)
        piece(knee, foot, 0.38)
        piece(foot.clone().add(vec(0, 0, -0.13)), foot.clone().add(vec(0, 0, 0.56)), 0.36)
        const shoulder = vec(0.91 * s, y + 0.65, 0),
          elbow = vec(1.28 * s, y - 0.22, -0.24 - walk * s * 0.44),
          hand = vec(1.53 * s, y - 1.22, 0.17 - walk * s * 0.87)
        piece(shoulder, elbow, 0.48)
        piece(elbow, hand, 0.39)
        piece(hand, hand.clone().add(vec(0, -0.52, 0.08)), 0.34)
        for (let i = 0; i < 3; i++) {
          const a = hand.clone().add(vec(0.055 * s, -0.32, i * 0.185 - 0.16))
          piece(a, a.clone().add(vec(-0.14 * s, -0.39, 0.056)), 0.127)
        }
      }
    },
    finish() {
      for (const b of batches) b.finish()
    },
  }
}
export function actors(root: T.Group, world: number, m: Materials) {
  const groups = new Map<Shape, Instances>()
  function get(kind: Shape) {
    const cached = groups.get(kind)
    if (cached) return cached
    const factories = {
      rock: () => crag(world, 312),
      car,
      dummy,
      sentinel: () => watcher(false),
      drone: () => watcher(true),
      tree: () => tree(577, true),
      tower,
      bridge,
      temple,
      isle,
      block: () => new Form().box('stone', 0xc1ab8f, vec(0, 0.5, 0), vec(1, 1, 1)),
      chunk: () =>
        new Form().sphere('rock', 0x7d6c66, vec(0, 0.22, 0), vec(0.45, 0.29, 0.41), undefined, 0),
      titan: () => new Form(),
    }
    const batch = new Instances(
      root,
      factories[kind](),
      m,
      kind === 'isle' ? 1 : kind === 'drone' ? 96 : kind === 'tree' ? 54 : kind === 'rock' ? 95 : 32,
    )
    groups.set(kind, batch)
    return batch
  }
  const rocks = Array.from({ length: 5 }, (_, i) => new Instances(root, crag(world, 16 + i * 72), m, 32))
  const giants = titan(m, root)
  const rotors = new Instances(
    root,
    new Form()
      .ring('metal', 0x9ca8b7, vec(), 0.99, 0.04, undefined, 46, TAU * 0.73)
      .box('light', blue, vec(1, 0, 0), vec(0.047, 0.11, 0.089)),
    m,
    24,
  )
  const pulse = new Instances(
    root,
    new Form().ring('light', 0x6bdbff, vec(), 0.27, 0.024, undefined, 24),
    m,
    22,
  )
  const columns = new Instances(
    root,
    new Form().sphere('light', 0xf39f4c, vec(), vec(0.16, 0.07, 0.15), undefined, 1),
    m,
    26,
  )
  const white = rgb(0xffffff),
    tint = new T.Color(),
    ice = rgb(0x91dafa, 2)
  return (g: View) => {
    for (const b of g.objects) {
      if (!visible(b)) continue
      const t = b.cold > 0 ? 0 : g.clock
      tint.copy(b.cold > 0 ? ice : white)
      if (b.fire > 0) tint.setRGB(1.42, 0.58, 0.25)
      if (b.hit > 0) tint.multiplyScalar(3)
      if (b.kind === 'titan') {
        giants.put(b, t, tint)
        continue
      }
      const at = b.at.clone()
      const s =
        b.scale *
        (b.born && ['tree', 'tower', 'temple', 'bridge'].includes(b.kind)
          ? clamp(ease(0, 0.55, b.age), 0.02, 1)
          : 1)
      let q = turn(0, b.yaw)
      if (b.kind === 'sentinel' || b.kind === 'drone') {
        at.y += s * (b.kind === 'drone' ? 0.52 : 1.02)
        q = turn(Math.sin(t + b.id) * 0.18, b.yaw, 0.19 * Math.sin(t * 1.77 + b.id))
        if (b.kind === 'drone' && b.elite) tint.setRGB(2, 1, 0.47)
        if (b.kind === 'sentinel') {
          rotors.put(xform(at, q.clone().multiply(turn(0, 0, t * 1.5 + b.id)), vec(s, s, s)))
          pulse.put(
            xform(
              at.clone().add(vec(0, 0, s * 0.42).applyQuaternion(q)),
              q,
              vec().setScalar(s * (1 + 0.085 * Math.sin(t * 5))),
            ),
          )
        }
      } else if (b.state === 'flight' || b.state === 'orbit') q = turn(b.age * 2, b.yaw, b.age * 1.77)
      if (b.kind === 'tower')
        columns.put(xform(at.clone().add(vec(0, s * (8 + 0.27 * Math.cos(t * 2)), 0)), q, vec(s, s, s)))
      if (b.kind === 'rock') {
        const i = b.id % rocks.length
        const size = s * (world === 3 ? 0.61 : world === 2 ? 0.78 : 1)
        q.multiply(turn(0.21 * Math.cos(b.id * 8), 0, 0.26 * Math.sin(b.id)))
        rocks[i].put(
          xform(
            at,
            q,
            vec(size * (0.82 + 0.29 * Math.sin(b.id)), size * (0.72 + (0.67 * (b.id % 13)) / 13), size),
          ),
          tint.multiplyScalar(0.72 + 0.39 * Math.abs(Math.sin(b.id))),
        )
      } else get(b.kind).put(xform(at, q, vec(s, s, s)), tint)
    }
    for (const b of groups.values()) b.finish()
    for (const rock of rocks) rock.finish()
    pulse.finish()
    columns.finish()
    rotors.finish()
    giants.finish()
  }
}
