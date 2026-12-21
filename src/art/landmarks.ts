import * as T from 'three/webgpu'
import { TAU, random, vec, type Terrain } from '../game/terrain.ts'
import { Form, Instances, flat, rgb, turn, xform, type Materials, type V } from './form.ts'
import { climates, noise } from './weather.ts'
import type { Bounds } from './surface.ts'
import { avenue, meadow } from './vegetation.ts'

const copper = 0xad7346,
  hull = 0x41414c,
  dark = 0x212330,
  steel = 0x676374,
  blue = 0x679aff
export function crag(index: number, seed: number, cliff = false) {
  const shape = new Form(),
    rand = random(seed * 4113 + 55),
    colour = rgb(climates[index].rock)
  const mars = index === 0,
    n = cliff ? 18 : 12,
    rows = cliff ? 24 : 9
  const offset = rand() * 7,
    lean = rand() * 0.45 - 0.225
  const profile: [number, number, number, number, number][] = []
  for (let j = 0; j <= rows; j++) {
    const h = j / rows
    let width = (1 - h ** 3 * 0.43) * (0.86 + noise(h * 4, offset) * 0.32)
    if (mars) width *= 0.95 + 0.047 * Math.sin(j * 2.35 + offset) + rand() * 0.053
    if (index === 1) width *= 0.76
    if (h === 1) width *= 0.52
    profile.push([h * 1.65 - 0.11, width, width * (0.69 + offset * 0.056), h * lean, h * 0.07])
  }
  shape.loft('rock', colour, profile, n, (p, a, j, i, c) => {
    const stratum = noise(j * 1.86, offset)
    const crease = noise(i * 1.5, offset + Math.floor(j * 0.25)) - 0.5
    const ripple = (mars ? 0.025 : 0.14) * noise(i * 0.45 + j * 0.34, offset)
    const r = 0.8 + noise(i * 0.97, offset) * 0.35 + 0.31 * crease + ripple
    p.x *= r
    p.z *= r
    p.y +=
      (Math.sin(a + offset) * 0.084 + noise(i * 1.9 + offset, j * 0.32) * 0.12) * (j / rows) -
      0.015 * Math.sin(a * 4)
    if (mars) p.y += Math.cos(i * 0.75 + j * 0.69) * 0.035 + 0.085 * Math.sin(a + 0.19 * j)
    if (!cliff) {
      p.x += 0.14 * noise(i * 0.41, j * 0.27)
      p.y += 0.21 * crease + 0.11 * Math.cos(3 * a + offset)
    }
    c.setScalar((0.54 + stratum * 0.72 + crease * 0.31) * (0.59 + 0.41 * Math.min(1, j * 0.36)))
    if (mars && j % 5 === 1) c.multiply(new T.Color(1.22, 1.36, 1.3))
  })
  return shape
}
function mountains(root: T.Group, world: number, m: Materials) {
  const rand = random(world * 617 + 57)
  const cliffs = Array.from({ length: 5 }, (_, i) => new Instances(root, crag(world, i, true), m, 38))
  for (let i = 0; i < 128; i++) {
    const a = (TAU * i) / 128
    const inner = i % 3 === 0
    const r = inner ? 50 + rand() * 38 : 90 + rand() * 38
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r
    const h = world === 0 ? 6 + rand() * 23 : world === 1 ? 7 + rand() * 22 : 10 + rand() * 19
    const gap = z < 0 && Math.abs(x) < (world === 0 ? 26 : 19)
    const w = 6 + rand() * 10
    cliffs[i % 5].put(
      xform(vec(x, -5, z), turn(0, rand() * TAU), vec(w, gap ? h * 0.21 : h, w)),
      rgb(0xffffff, 0.54 + rand() * 0.48),
    )
  }
  if (world < 2)
    for (let i = 0; i < 48; i++) {
      const side = i % 2 ? -1 : 1
      const p = vec(side * (14 + rand() * 22), -1, -64 + rand() * 112)
      const h = world === 0 ? 5 + rand() * 13 : 3 + rand() * 10
      const scale = world === 0 ? 3 + rand() * 6 : 1.6 + rand() * 4.5
      cliffs[i % 5].put(
        xform(p, turn(rand() * 0.12, rand() * TAU, (rand() - 0.5) * 0.21), vec(scale, h, scale)),
      )
    }
  for (const c of cliffs) c.finish()
}
function derelict(form: Form, p: V, h: number, s: number, r: number) {
  form.place(
    p,
    turn(0, r),
    () => {
      for (const i of [-1, 1]) {
        form.box('stone', hull, vec(i * 1.55, h / 2, 0), vec(1.9, h, 2.1), turn(0, 0, -0.045 * i))
        form.box('metal', steel, vec(i * 2.51, h * 0.43, 0), vec(0.21, h * 0.78, 1.6))
        for (let j = 1; j < 5; j++)
          form.box('light', blue, vec(i * 1.53, h * 0.41 + 0.41 * j, 1.06), vec(0.21, 0.26, 0.09))
      }
      for (let k = 0; k < 3; k++) {
        const w = 6 + k * 1.1
        form.box('metal', k === 1 ? dark : hull, vec(0, h + k * 0.72, 0), vec(w, 0.73, w * 0.73))
        for (let j = 0; j < 6; j++)
          form.box(
            'light',
            j === 3 ? 0xff9944 : blue,
            vec((j - 2.5) * 0.89, h + k * 0.72, w * 0.369),
            vec(0.3, 0.085, 0.08),
          )
      }
      for (let j = 0; j < 12; j++) {
        const x = j % 2 === 0 ? -2.4 : 1.42
        form.box('metal', steel, vec(x, h + 2.34, j * 0.38 - 2.2), vec(1.4, 0.9, 0.32), turn(0, 0.13))
      }
      form.rod('metal', dark, vec(1.8, h + 2, 0), vec(1.8, h + 6, 0), 0.16, 0.045)
      form.sphere('fire', 0xff3b21, vec(1.8, h + 6, 0), vec(0.115, 0.115, 0.115))
      form.box('stone', dark, vec(0, h * 0.68, -0.24), vec(4, h * 0.26, 1.7))
    },
    vec(s, s, s),
  )
}
function fallen(root: T.Group, m: Materials) {
  const f = new Form(),
    rand = random(2381)
  // The ring is a segment of an inhabited, tilted torus. Radial braces,
  // separate inner decks, strips of windows and a broken end reveal its scale.
  f.place(vec(-71, 56, -65), turn(0.17, -0.25, -0.04), () => {
    for (let i = 0; i < 68; i++) {
      if ([22, 23, 28].includes(i)) continue
      const a = -0.95 + i * 0.055
      const damaged = i < 4 || i > 62 || Math.abs(i - 23) < 3
      const radius = 77 + (damaged ? rand() * 1.75 : 0)
      const v = vec(Math.cos(a) * radius, Math.sin(a) * radius, damaged ? rand() * 2.2 : 0)
      f.place(v, turn(0, damaged ? 0.16 : 0, a), () => {
        f.box('metal', dark, vec(), vec(8.6, 4.28, 8.9))
        for (let j = 0; j < 5; j++) {
          if (damaged && rand() > 0.59) continue
          const x = (j - 2) * 1.82
          const dz = 5.4 - Math.abs(x) * 0.225
          f.box(
            'stone',
            j === 1 ? 0x343241 : rgb(hull, 0.64 + rand() * 0.69),
            vec(x, 0, 0.3),
            vec(1.76, 4.02, dz * 2),
          )
          const col = rand() > 0.86 ? 0xff8a42 : blue
          for (let k = 0; k < 5; k++) {
            if (rand() > 0.41 || j === 1)
              f.box(
                'light',
                col,
                vec(x - 0.38, (k - 2) * 0.69, dz + 0.35),
                vec(j === 1 ? 0.38 : 0.13, 0.36, 0.09),
              )
          }
          if (i % 3 === 0) f.box('metal', steel, vec(x, 1.9, dz + 0.34), vec(1.81, 0.27, 0.32))
        }
        for (const sign of [-1, 1]) {
          f.box('metal', steel, vec(sign * 4.58, 0, 0), vec(0.26, 4.1, 7))
          f.box('light', blue, vec(sign * 4.79, 0, 1.7), vec(0.085, 3.9, 0.11))
        }
        if (i % 4 === 0) f.box('metal', copper, vec(0, -1.81, 0), vec(10, 0.3, 11.3))
      })
    }
  })
  for (const s of [-1, 1]) {
    let last: V | undefined
    for (let j = 0; j < 6; j++) {
      const h = 6 + rand() * 6,
        p = vec(s * (11 + rand() * 4), 0, 6 - j * 12),
        size = 0.62 + rand() * 0.51
      derelict(f, p, h, size, rand() * 0.95)
      const top = p.clone().add(vec(0, (h + 2.4) * size, 0))
      if (last)
        for (const k of [0, 0.25]) {
          const mid = top
            .clone()
            .lerp(last, 0.5)
            .add(vec(0, -1.5 + k, 0))
          f.pipe('rubber', dark, [last, mid, top], 0.041, 12, 4)
        }
      last = top
    }
  }
  root.add(f.mesh(m))
}
function obsidian(root: T.Group, m: Materials) {
  const f = new Form(),
    rand = random(883)
  for (let i = 0; i < 26; i++) {
    const a = (i * TAU) / 26
    if (i === 0 || i === 13) continue
    const r = 30 + rand() * 4,
      h = 4 + rand() * 12
    f.place(vec(Math.sin(a) * r, -0.5, Math.cos(a) * r - 9), turn(0.05, a, (rand() - 0.5) * 0.4), () => {
      for (let j = 0; j < 4; j++) {
        const y = (h / 4) * (j + 0.5)
        f.box('stone', 0x293440, vec(0, y, 0), vec(2.9 - j * 0.12, h / 4 - 0.045, 3.3))
        f.box('light', 0x4795ac, vec(0, y + h * 0.125, 1.3), vec(0.66, 0.055, 0.3))
      }
      f.rod('gold', 0x977a62, vec(0, h, 0), vec(0, h + 2, 0), 1.35, 0.02, 4)
    })
  }
  root.add(f.mesh(m))
}
function vault(root: T.Group, m: Materials) {
  const f = new Form()
  for (let i = 0; i < 48; i++) {
    const a = (i * TAU) / 48 + 0.03
    const r = 61,
      w = (TAU * r) / 48
    f.place(vec(r * Math.sin(a), 0, r * Math.cos(a) - 9), turn(0, a), () => {
      f.box('stone', 0xac9f7f, vec(-w / 2, 5.5, 0), vec(1.55, 11, 3.4))
      f.box('stone', 0x806d54, vec(-w / 2, 1, 0), vec(2.4, 2.2, 4.2))
      f.box('stone', 0xcdb995, vec(-w / 2, 10, 0), vec(2.15, 0.67, 4))
      for (let j = 0; j < 15; j++) {
        const th = ((j + 0.5) * Math.PI) / 15,
          radius = w * 0.47
        const x = Math.cos(th) * radius,
          y = 10 + Math.sin(th) * radius
        f.box('stone', j === 7 ? 0xe9d3a5 : 0xb59e7c, vec(x, y, 0), vec(1.27, 0.91, 3.75), turn(0, 0, th))
        f.box('gold', copper, vec(x, y, -1.93), vec(0.12, 0.86, 0.09), turn(0, 0, th))
      }
      for (let j = 0; j < 4; j++)
        f.box(
          'stone',
          j === 1 ? 0x746957 : 0xc7b99c,
          vec(0, 14.55 + j * 0.78, 0),
          vec(w + 0.31, 0.81, j === 2 ? 4.9 : 4.2),
        )
      for (let j = 0; j < 14; j++) {
        const x = -j * j * 0.12,
          y = 17 + 1.58 * j
        f.box(
          'stone',
          rgb(0xafa18b, 1 - 0.025 * j),
          vec(0, y, x),
          vec(w + x * 0.132 + 0.27, 1.81, 4.2),
          turn(-Math.atan(j * 0.15)),
        )
        if (j % 4 === 0) f.box('gold', copper, vec(0, y, x - 2.22), vec(w + x * 0.13 + 0.19, 0.24, 0.22))
      }
    })
  }
  root.add(f.mesh(m))
}
function aureole(root: T.Group, m: Materials) {
  const rand = random(295)
  const f = new Form()
  // Each suspended shelf is a stack of closed, elliptical contour lines.
  for (const side of [-1, 1]) {
    for (let j = 0; j < 36; j++) {
      const y = 10 + j * 0.54 + rand() * 0.24
      const path = []
      for (let i = 0; i <= 32; i++) {
        const z = 68 - i * 5.6
        const x =
          side *
          (16 + Math.sin(z * 0.085 + side) * 6 + (j < 9 ? 9 - j : j * 0.21) + Math.sin(j * 0.71) * 1.2)
        path.push(vec(x, y + Math.cos(z * 0.09) * 2, z))
      }
      f.pipe('rock', rgb(0x425453, 0.61 + rand() * 0.75), path, 0.96, 63, 6)
    }
    for (let j = 0; j < 38; j++) {
      const path = []
      for (let i = 0; i <= 36; i++) {
        const z = 69 - i * 4.9
        const x = side * (13 + j * 0.29 + Math.sin(z * 0.084 + side) * 6 + Math.sin(z * 0.27 + side) * 0.51)
        path.push(vec(x, 9.2 + Math.cos(z * 0.09) * 1.6 + Math.sin(j * 0.16) * 0.64, z))
      }
      f.pipe(
        j % 7 === 0 ? 'light' : 'gold',
        j % 7 === 0 ? 0xffad50 : rgb(0xd58940, 0.56 + rand() * 0.84),
        path,
        0.075 + rand() * 0.16,
        80,
        5,
      )
    }
    for (let j = 0; j < 46; j++) {
      const p = vec(side * (15 + rand() * 12), 0, rand() * 117 - 68)
      f.rod('light', 0x889ba4, p, p.clone().add(vec(0.04, 11, 0)), rand() * 0.024 + 0.004, 0.009, 3)
    }
  }
  for (let i = 0; i < 22; i++) {
    const path = []
    const off = (i - 10) * 0.088
    for (let j = 0; j < 34; j++) {
      const z = 24 - j * 2.6
      path.push(vec(2.3 * Math.sin((z - 13) * 0.26) + off, 0.22 + Math.cos(z * 0.26) * 0.09, z))
    }
    f.pipe(i % 4 === 0 ? 'gold' : 'rock', i % 4 === 0 ? 0x998448 : 0x476349, path, 0.076, 110, 5)
  }
  root.add(f.mesh(m))
}
function astrolabe(root: T.Group, m: Materials, index: number) {
  const f = new Form()
  const r = index === 1 ? 10 : 6.9
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4
    const p = vec(Math.sin(a) * r, Math.cos(a) * r, 0)
    const next = vec(Math.sin(a + Math.PI / 2) * r, Math.cos(a + Math.PI / 2) * r, 0)
    f.beam('metal', hull, p, next, 0.84, 1.6)
    f.beam('gold', copper, p.clone().add(vec(0, 0, 0.86)), next.clone().add(vec(0, 0, 0.86)), 0.12, 0.08)
    f.beam('stone', dark, p, vec(), 0.43, 1.3)
    f.box('gold', copper, p, vec(1.22, 1.22, 1.82), turn(0, 0, Math.PI / 4))
    f.box('light', blue, p.clone().add(vec(0, 0, 0.92)), vec(0.4, 0.4, 0.1), turn(0, 0, Math.PI / 4))
    for (let j = 1; j <= 4; j++) {
      const d = (j * r) / 5
      f.beam(
        'metal',
        0x232536,
        p.clone().multiplyScalar(d / r),
        next.clone().multiplyScalar((r - d) / r),
        0.24,
        0.84,
      )
    }
  }
  f.ring('gold', copper, vec(), r * 0.59, 0.12, undefined, 72)
  f.ring('light', 0x81eaff, vec(), r * 0.56, 0.031, undefined, 72)
  f.sphere('fire', 0xc8faff, vec(), vec(1.3, 1.3, 1.3), undefined, 1)
  const gate = f.mesh(m)
  gate.position.set(0, r + 2, -43)
  root.add(gate)
  return gate
}
export function landmarks(root: T.Group, terrain: Terrain, m: Materials) {
  const world = terrain.world,
    rand = random(741 + world)
  if (world !== 3) mountains(root, world, m)
  if (world === 0) fallen(root, m)
  if (world === 1) obsidian(root, m)
  if (world === 2) vault(root, m)
  if (world === 4) aureole(root, m)
  if (world === 3) avenue(root, terrain, m)
  const garden = [2, 3].includes(world) ? meadow(root, terrain, m) : null
  const gate = world < 2 ? astrolabe(root, m, world) : null
  const chunks = new Instances(root, crag(world, 487), m, 100)
  const floaters = Array.from({ length: world < 2 ? 85 : 0 }, () => {
    const size = 0.14 + rand() ** 3 * 2.64
    return {
      p: vec((rand() - 0.5) * 105, 7 + rand() * 27, rand() * 85 - 60),
      s: vec(size, size * (0.35 + rand()), size),
      phase: rand() * TAU,
    }
  })
  const scatter = new Instances(
    root,
    new Form().sphere('rock', climates[world].rock, vec(), vec(1, 0.6, 1), undefined, 0),
    m,
    1400,
    false,
  )
  for (let i = 0; i < 1400; i++) {
    const x = (rand() - 0.5) * 84,
      z = (rand() - 0.5) * 94,
      s = 0.038 + rand() ** 4 * (Math.abs(x) < 6 ? 0.16 : 0.54)
    scatter.put(
      xform(
        terrain.surface(x, z),
        turn(rand() * 0.35, rand() * TAU, rand() * 0.4),
        vec(s, s * (0.52 + rand()), s * 0.87),
      ),
      rgb(0xffffff, 0.58 + rand() * 0.74),
    )
  }
  scatter.finish()
  const disc = new Form().ring('light', 0x55cfff, vec(), 2.46, 0.031, flat, 64)
  for (let i = 0; i < 42; i++) {
    const a = (i * TAU) / 42
    disc.box(
      'light',
      0x78c6ff,
      vec(Math.sin(a) * 2.17, 0, Math.cos(a) * 2.17),
      vec(0.06, 0.023, i % 3 ? 0.14 : 0.38),
      turn(0, a),
    )
  }
  const trap = disc.mesh(m, false)
  trap.position.copy(terrain.surface(0, -2))
  trap.position.y += 0.12
  root.add(trap)
  return (time: number, armed: boolean, terrain: Terrain, bounds?: Bounds) => {
    for (const b of floaters)
      chunks.put(
        xform(
          b.p.clone().add(vec(0, Math.sin(b.phase + time * 0.43) * 0.57, 0)),
          turn(b.phase + time * 0.05, b.phase, time * 0.09),
          b.s,
        ),
      )
    chunks.finish()
    if (gate) {
      gate.rotation.y = Math.sin(time * 0.23) * 0.26
      gate.rotation.z = Math.sin(time * 0.31) * 0.08
      gate.position.y = (world === 0 ? 9 : 12) + Math.sin(time * 0.79) * 0.55
    }
    trap.visible = armed
    trap.rotation.y = time * 0.36
    trap.position.y = terrain.floor(0, -2) + 0.14
    if (bounds) garden?.(terrain, bounds)
  }
}
