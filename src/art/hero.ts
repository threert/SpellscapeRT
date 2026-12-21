import * as T from 'three/webgpu'
import type { View } from '../game/reel.ts'
import { clamp, ease, random, TAU, vec } from '../game/terrain.ts'
import { Form, turn, flat, rgb, type Materials, type Surface } from './form.ts'

const ink = 0x141625,
  onyx = 0x272a3e,
  plate = 0x485269,
  ivory = 0xf6f2ea,
  gilt = 0xeab365,
  gold = 0xffcd78,
  lit = 0xffc466,
  pupil = 0x63eaff,
  blue = 0x303d64
function diamond(
  f: Form,
  y: number,
  z: number,
  w: number,
  h: number,
  r: number,
  col: number,
  mat: Surface = 'gold',
) {
  for (const s of [-1, 1]) {
    f.rod(mat, col, vec(0, y + h, z), vec(s * w, y, z), r, r, 6)
    f.rod(mat, col, vec(s * w, y, z), vec(0, y - h, z), r, r, 6)
  }
}
function core(silver: boolean) {
  const f = new Form(),
    c = silver ? ivory : 0x242b40
  f.loft('silk', ink, [
    [-0.07, 0.139, 0.098],
    [0.012, 0.18, 0.122],
    [0.1, 0.16, 0.093],
    [0.16, 0.128, 0.089],
    [0.24, 0.14, 0.091],
    [0.38, 0.192, 0.112],
    [0.44, 0.196, 0.109],
    [0.5, 0.165, 0.086],
    [0.555, 0.066, 0.064],
  ])
  f.loft(
    'ceramic',
    c,
    [
      [0.248, 0.145, 0.099],
      [0.3, 0.167, 0.112],
      [0.37, 0.184, 0.129, 0, -0.01],
      [0.446, 0.202, 0.118],
      [0.487, 0.188, 0.097],
      [0.54, 0.071, 0.07],
    ],
    32,
    (v, a, j) => {
      if (!j) v.y -= Math.max(0, Math.sin(a)) ** 8 * 0.12
      if (j === 1) v.y -= Math.sin(a) ** 4 * 0.05
      v.z *= 0.99 + 0.035 * Math.cos(6 * a)
    },
  )
  for (let i = 0; i < 4; i++)
    f.loft(
      'metal',
      i % 2 ? blue : onyx,
      [
        [0.075 + i * 0.042, 0.154 - i * 0.006, 0.096],
        [0.114 + i * 0.042, 0.153 - i * 0.006, 0.094],
      ],
      22,
    )
  f.loft('metal', ink, [
    [0.47, 0.133, 0.098],
    [0.51, 0.085, 0.075],
    [0.62, 0.065, 0.064],
  ])
  f.loft('gold', gilt, [
    [0.515, 0.111, 0.098],
    [0.532, 0.121, 0.109],
  ])
  if (silver)
    f.loft(
      'ceramic',
      ivory,
      [
        [0.477, 0.097, 0.087],
        [0.597, 0.142, 0.136],
      ],
      24,
      (v, a, j) => {
        if (j) v.y += Math.sin(a) * 0.051
      },
    )
  f.loft('gold', gilt, [
    [0.05, 0.172, 0.109],
    [0.071, 0.174, 0.106],
  ])
  f.loft('silk', silver ? blue : ink, [
    [0.031, 0.175, 0.115],
    [0.066, 0.175, 0.109],
  ])
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const y = 0.43 - k * 0.042
      f.pipe(
        k === 0 && !silver ? 'light' : 'gold',
        k === 0 ? lit : gilt,
        [
          vec(0.048 * side, y - 0.092, 0.121),
          vec(0.118 * side, y - 0.049, 0.107),
          vec(0.192 * side, y, 0.052),
        ],
        0.008 - k * 0.001,
        9,
      )
    }
    f.pipe(
      'gold',
      gold,
      [vec(0.025 * side, 0.065, 0.112), vec(0.036 * side, 0.22, 0.101), vec(0.047 * side, 0.314, 0.126)],
      0.0067,
      12,
    )
    f.pipe(
      'gold',
      gilt,
      [vec(side * 0.16, 0.29, -0.043), vec(side * 0.104, 0.4, -0.108), vec(0, 0.48, -0.102)],
      0.0058,
    )
    f.sphere('ceramic', c, vec(0.19 * side, 0.465, 0), vec(0.089, 0.06, 0.096), turn(0, 0, -side * 0.15))
    f.sphere(
      'gold',
      gilt,
      vec(0.193 * side, 0.471, 0),
      vec(0.098, 0.042, 0.106),
      turn(0, 0, -side * 0.21),
      1,
    )
    f.rod('metal', c, vec(0.201 * side, 0.446, 0), vec(0.254 * side, 0.477, 0), 0.082, 0.024, 5)
    f.box(
      'gold',
      gold,
      vec(0.162 * side, 0.024, 0.048),
      vec(0.034, 0.084, 0.066),
      turn(0.21, 0.2, side * 0.14),
    )
  }
  diamond(f, 0.37, 0.13, 0.091, 0.128, 0.009, gold)
  diamond(f, 0.37, 0.133, 0.049, 0.072, 0.005, silver ? gilt : lit, 'light')
  diamond(f, 0.37, -0.136, 0.049, 0.065, 0.006, gold)
  if (silver) {
    f.loft(
      'silk',
      blue,
      [
        [0.042, 0.178, 0.117],
        [0.084, 0.169, 0.114],
        [0.15, 0.141, 0.098],
        [0.215, 0.143, 0.104],
        [0.263, 0.156, 0.103],
      ],
      30,
    )
    for (const s of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        f.pipe(
          'gold',
          gilt,
          [
            vec(0, 0.077 + i * 0.047, -0.119),
            vec(s * 0.055, 0.102 + i * 0.047, -0.106),
            vec(s * 0.133, 0.18 + i * 0.052, -0.064),
          ],
          0.004,
        )
      }
      f.pipe(
        'gold',
        gold,
        [
          vec(0, 0.235, -0.11),
          vec(s * 0.093, 0.29, -0.106),
          vec(s * 0.172, 0.402, -0.067),
          vec(s * 0.153, 0.481, -0.065),
        ],
        0.005,
      )
      f.loft(
        'ceramic',
        ivory,
        [
          [-0.202, 0.018, 0.017, s * 0.205, 0.052],
          [-0.138, 0.052, 0.093, s * 0.18, 0.036],
          [-0.015, 0.059, 0.11, s * 0.148, 0.01],
          [0.062, 0.045, 0.087, s * 0.12, 0.007],
        ],
        16,
      )
      f.pipe(
        'gold',
        gilt,
        [vec(s * 0.123, 0.042, -0.071), vec(s * 0.142, -0.077, -0.079), vec(s * 0.205, -0.202, 0.044)],
        0.006,
      )
      f.sphere('gold', gilt, vec(s * 0.122, 0.476, -0.08), vec(0.02, 0.017, 0.02), undefined, 0)
      f.pipe(
        'gold',
        gilt,
        [vec(s * 0.122, 0.477, -0.083), vec(s * 0.054, 0.453, -0.12), vec(0, 0.476, -0.112)],
        0.004,
      )
    }
    f.sphere('gold', gilt, vec(0, 0.37, -0.139), vec(0.025, 0.044, 0.01), undefined, 0)
    f.sphere('light', pupil, vec(0, 0.37, -0.145), vec(0.014, 0.027, 0.008), undefined, 0)
  }
  f.sphere('light', silver ? pupil : lit, vec(0, 0.37, 0.137), vec(0.016, 0.034, 0.009), undefined, 0)
  f.rod('gold', gold, vec(0, 0.133, 0.117), vec(0, 0.328, 0.129), 0.009, 0.003)
  f.sphere('metal', blue, vec(0, 0.05, 0.105), vec(0.052, 0.038, 0.015))
  diamond(f, 0.056, 0.127, 0.034, 0.049, 0.005, gilt)
  return f
}
function head(silver: boolean) {
  const f = new Form()
  if (!silver) {
    f.loft(
      'ceramic',
      0x30394c,
      [
        [-0.112, 0.044, 0.06, 0, -0.024],
        [-0.08, 0.079, 0.084, 0, -0.023],
        [-0.022, 0.101, 0.108],
        [0.057, 0.103, 0.11, 0, 0.006],
        [0.1, 0.084, 0.09, 0, 0.009],
        [0.127, 0.04, 0.055],
        [0.133, 0.008, 0.01],
      ],
      32,
    )
    f.sphere('metal', 0x141d31, vec(0, 0.004, -0.073), vec(0.102, 0.057, 0.054))
    for (const side of [-1, 1]) {
      f.pipe(
        'light',
        pupil,
        [vec(0, 0.001, -0.125), vec(0.06 * side, 0.009, -0.117), vec(0.09 * side, 0.029, -0.09)],
        0.0045,
      )
      f.rod('metal', gilt, vec(side * 0.09, 0, 0), vec(side * 0.113, 0, 0), 0.042, 0.034)
      f.rod('light', lit, vec(side * 0.112, 0, 0), vec(side * 0.116, 0, 0), 0.018)
      f.pipe(
        'metal',
        plate,
        [
          vec(0.034 * side, -0.086, 0.049),
          vec(0.062 * side, -0.017, 0.085),
          vec(0.064 * side, 0.068, 0.08),
          vec(0.044 * side, 0.121, 0.034),
        ],
        0.016,
      )
      f.pipe(
        'gold',
        gilt,
        [vec(0.018 * side, -0.064, 0.075), vec(0.038 * side, 0, 0.11), vec(0.033 * side, 0.093, 0.079)],
        0.004,
      )
      f.rod('gold', gilt, vec(side * 0.1, 0.024, 0.024), vec(side * 0.111, 0.093, 0.084), 0.013, 0.001, 6)
    }
    f.pipe('light', lit, [vec(0, -0.056, 0.09), vec(0, -0.011, 0.111), vec(0, 0.057, 0.119)], 0.003)
  } else {
    // A rounded brow and a narrow chin, with separate eyelids, irises and
    // catchlights. The longest locks flank the face and overlap the collar.
    f.loft(
      'skin',
      0xf0bca9,
      [
        [-0.111, 0.014, 0.024, 0, -0.067],
        [-0.099, 0.046, 0.053, 0, -0.047],
        [-0.077, 0.071, 0.076, 0, -0.032],
        [-0.042, 0.093, 0.09, 0, -0.022],
        [0.011, 0.105, 0.103, 0, -0.009],
        [0.065, 0.101, 0.101],
        [0.117, 0.055, 0.06],
      ],
      38,
      (v, a, j, _i, c) => {
        if (j > 0 && j < 4) v.z -= 0.003 * Math.max(0, -Math.sin(a)) ** 3
        if (j === 3 && Math.sin(a) < -0.5) c.setRGB(1, 0.88, 0.88)
      },
    )
    f.sphere('silk', 0xb6c4ea, vec(0, 0.041, 0.024), vec(0.119, 0.125, 0.129))
    f.sphere('silk', 0x6c739d, vec(0, -0.035, 0.046), vec(0.12, 0.105, 0.09))
    f.sphere('skin', 0xeeb7a0, vec(0, -0.049, -0.112), vec(0.009, 0.011, 0.008), turn(-0.34))
    f.pipe(
      'silk',
      0xb96765,
      [vec(-0.015, -0.072, -0.109), vec(0, -0.074, -0.112), vec(0.015, -0.072, -0.109)],
      0.0015,
      10,
      4,
    )
    for (const s of [-1, 1]) {
      const slant = turn(0, -0.42 * s, 0.12 * s)
      f.sphere('skin', 0xfff7f4, vec(s * 0.045, -0.02, -0.1025), vec(0.024, 0.013, 0.0055), slant)
      f.sphere('silk', 0x1b3056, vec(s * 0.044, -0.02, -0.108), vec(0.012, 0.013, 0.0036), slant)
      f.sphere('ceramic', 0x23a1db, vec(s * 0.044, -0.021, -0.109), vec(0.011, 0.011, 0.004), slant)
      f.sphere('silk', 0x161f40, vec(s * 0.044, -0.018, -0.112), vec(0.005, 0.008, 0.002), slant)
      f.sphere(
        'light',
        0xe4fbff,
        vec(s * 0.044 - 0.002, -0.014, -0.114),
        vec(0.003, 0.002, 0.0018),
        slant,
        1,
      )
      f.pipe(
        'silk',
        0x36293d,
        [
          vec(s * 0.021, -0.017, -0.111),
          vec(s * 0.036, -0.008, -0.112),
          vec(s * 0.055, -0.007, -0.105),
          vec(s * 0.071, -0.009, -0.092),
          vec(s * 0.079, -0.004, -0.085),
        ],
        0.0034,
        15,
        5,
      )
      f.pipe(
        'silk',
        0x877789,
        [vec(s * 0.023, 0.012, -0.111), vec(s * 0.047, 0.018, -0.108), vec(s * 0.064, 0.013, -0.09)],
        0.0023,
        12,
        5,
      )
      f.rod('gold', gold, vec(s * 0.105, -0.034, -0.057), vec(s * 0.123, -0.126, -0.079), 0.0026)
      f.sphere('light', pupil, vec(s * 0.124, -0.13, -0.082), vec(0.007, 0.016, 0.009), undefined, 0)
    }
    const rand = random(317)
    for (let i = 0; i < 62; i++) {
      const a = (TAU * i) / 62 - 0.6,
        s = Math.sin(a),
        c = Math.cos(a)
      const front = s < -0.726,
        under = i % 3 === 0
      const length = front
        ? 0.14 + rand() * 0.04 + 0.025 * (1 - Math.abs(c) * 1.43)
        : 0.255 + rand() * 0.078
      const shade = rgb(under ? 0x9da8d4 : 0xe3e7ff, 0.76 + rand() * 0.34)
      const curve = 0.23 + rand() * 0.32
      const profile: Parameters<Form['loft']>[2] = []
      for (let j = 12; j >= 0; j--) {
        const t = j / 12
        const h = t ** 1.48
        const r = (0.128 + Number(!under) * 0.008) * Math.sin(1.72 * t ** 0.72)
        const spread = Math.max(0.05, Math.sin(((t + 0.075) * Math.PI) / 1.075) ** 0.55)
        const w = (front ? 0.026 : 0.024) * spread
        const bend = curve * (1 - t) + Math.sin(t * 5.48) * 0.057
        const x = Math.cos(a + bend) * r + 0.018 * (1 - t) + 0.008 * Math.sin(a * 4 + t * 3) * t
        const z = Math.sin(a + bend) * r + 0.016 - (front ? 0.011 : 0.002) * t
        profile.push([0.171 - length * h, w, w * 0.43, x, z])
      }
      f.loft('silk', shade, profile, 8, (v, _angle, j, _i, col) => {
        const pt = profile[j],
          x = v.x - pt[3]!,
          z = v.z - pt[4]!
        v.x = pt[3]! + x * s + z * c
        v.z = pt[4]! - x * c + z * s
        const root = j / 12
        col.setRGB(0.28 + 0.77 * root, 0.28 + 0.79 * root, 0.56 + 0.44 * root)
        col.multiplyScalar(1 - 0.14 * Math.sin(j * 0.85))
      })
    }
    for (const s of [-1, 1]) {
      f.pipe(
        'gold',
        gold,
        [vec(s * 0.137, -0.031, -0.023), vec(s * 0.142, 0.033, 0.015), vec(s * 0.1, 0.122, 0.042)],
        0.005,
      )
      f.rod('gold', gold, vec(s * 0.141, 0.024, 0.024), vec(s * 0.142, 0.127, 0.079), 0.014, 0.001, 5)
      f.sphere('light', pupil, vec(s * 0.143, 0.023, 0.024), vec(0.01, 0.019, 0.009), undefined, 0)
    }
  }
  return f
}
function arm(silver: boolean, s: number) {
  const a = new Form(),
    b = new Form(),
    palm = new Form(),
    c = silver ? ivory : plate
  a.sphere('metal', ink, vec(), vec(0.079, 0.083, 0.081))
    .loft('ceramic', c, [
      [-0.301, 0.052, 0.052],
      [-0.244, 0.053, 0.056],
      [-0.134, 0.068, 0.073],
      [-0.038, 0.079, 0.081],
      [0.002, 0.071, 0.06],
    ])
    .loft('gold', gilt, [
      [-0.255, 0.059, 0.059],
      [-0.238, 0.061, 0.061],
    ])
    .pipe(
      'gold',
      gold,
      [vec(0.06 * s, -0.233, 0.013), vec(0.055 * s, -0.171, 0.052), vec(0.071 * s, -0.096, 0.045)],
      0.0045,
    )
  b.sphere('metal', onyx, vec(), vec(0.055, 0.056, 0.057))
    .loft('ceramic', c, [
      [-0.283, 0.036, 0.041],
      [-0.231, 0.044, 0.047],
      [-0.114, 0.059, 0.059],
      [-0.064, 0.056, 0.064],
      [-0.027, 0.046, 0.053],
    ])
    .loft('metal', ink, [
      [-0.278, 0.044, 0.043],
      [-0.23, 0.051, 0.049],
    ])
    .loft('gold', gold, [
      [-0.262, 0.049, 0.05],
      [-0.249, 0.049, 0.048],
    ])
  for (const r of [-1, 1]) {
    b.pipe(
      silver ? 'gold' : 'light',
      lit,
      [
        vec(0.04 * s, -0.233, r * 0.02),
        vec(0.045 * s, -0.166, r * 0.033),
        vec(0.06 * s, -0.098, r * 0.005),
      ],
      0.006,
    )
  }
  b.rod('gold', gilt, vec(0.055 * s, -0.11, 0), vec(0.063 * s, -0.015, 0.026), 0.014, 0.001, 5)
  palm.sphere('metal', ink, vec(0, -0.044, 0), vec(0.035, 0.067, 0.05))
  palm.sphere('light', lit, vec(0.028 * s, -0.036, 0), vec(0.007, 0.024, 0.026), undefined, 1)
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * 0.021,
      a = vec(0, -0.077, z),
      b = vec(0.006 * s, -0.121 + Math.abs(z) * 0.15, z * 1.29)
    palm
      .rod('silk', ink, a, b, 0.011, 0.01, 6)
      .rod('metal', plate, b, vec(-0.007 * s, b.y - 0.029, b.z), 0.011, 0.007, 6)
  }
  palm.rod('metal', onyx, vec(0, -0.031, -0.036), vec(-0.027 * s, -0.088, -0.061), 0.016, 0.01, 6)
  return { upper: a, lower: b, palm }
}
function leg(silver: boolean, s: number) {
  const upper = new Form(),
    lower = new Form(),
    boot = new Form()
  const metal = silver ? ivory : plate
  upper.loft('silk', silver ? blue : ink, [
    [-0.466, 0.065, 0.07],
    [-0.373, 0.077, 0.081],
    [-0.229, 0.095, 0.106],
    [-0.093, 0.111, 0.119, 0, 0.008],
    [0.012, 0.102, 0.102, 0, 0.012],
    [0.061, 0.077, 0.064],
  ])
  upper.loft(
    'ceramic',
    silver ? ink : onyx,
    [
      [-0.297, 0.086, 0.096],
      [-0.212, 0.098, 0.11],
      [-0.113, 0.113, 0.124],
    ],
    22,
    (v, a, j) => {
      v.y -= 0.055 * Math.cos(a) * s * (1 - j * 0.27)
    },
  )
  for (const i of [-1, 1]) {
    upper.pipe(
      'gold',
      gilt,
      [
        vec(0.056 * s, -0.396, i * 0.058),
        vec(0.089 * s, -0.28, i * 0.044),
        vec(0.093 * s, -0.145, i * 0.079),
        vec(0.084 * s, -0.055, i * 0.069),
      ],
      0.0043,
    )
  }
  lower
    .sphere('metal', onyx, vec(), vec(0.073, 0.075, 0.077))
    .loft('ceramic', silver ? 0x272d4b : 0x1d2333, [
      [-0.446, 0.044, 0.054],
      [-0.37, 0.054, 0.058],
      [-0.215, 0.069, 0.087, 0, 0.015],
      [-0.138, 0.075, 0.086, 0, 0.019],
      [-0.078, 0.065, 0.076, 0, 0.006],
      [-0.03, 0.062, 0.063],
    ])
    .sphere('ceramic', metal, vec(0, -0.006, -0.059), vec(0.069, 0.096, 0.037), turn(-0.13, 0, 0), 1)
    .loft('gold', gilt, [
      [-0.091, 0.071, 0.083],
      [-0.074, 0.072, 0.082],
    ])
    .pipe(
      'gold',
      gilt,
      [
        vec(0.015 * s, -0.387, 0.059),
        vec(0.033 * s, -0.228, 0.095),
        vec(0.05 * s, -0.117, 0.087),
        vec(0.059 * s, -0.08, 0.044),
      ],
      0.005,
    )
    .rod('light', silver ? pupil : lit, vec(0, -0.286, 0.087), vec(0, -0.179, 0.106), 0.005, 0.011, 5)
  boot
    .sphere('ceramic', onyx, vec(0, -0.036, -0.052), vec(0.064, 0.071, 0.14), turn(-0.19, 0), 1)
    .box('rubber', ink, vec(0, -0.097, -0.11), vec(0.107, 0.028, 0.141))
    .rod('metal', gilt, vec(0, -0.105, 0.029), vec(0, -0.01, 0.031), 0.028, 0.047, 6)
  return { upper, lower, boot }
}

export function swordForm() {
  const f = new Form()
  f.rod('metal', ink, vec(0, -0.18, 0), vec(0, 0.19, 0), 0.021, 0.024, 8)
  for (let j = 0; j < 6; j++) f.ring('gold', gilt, vec(0, j * 0.049 - 0.15, 0), 0.023, 0.006, flat, 10)
  f.box('gold', gold, vec(0, 0.16, 0), vec(0.34, 0.032, 0.045))
  f.loft(
    'metal',
    0xc5caff,
    [
      [0.166, 0.064, 0.019],
      [0.34, 0.054, 0.022],
      [1.2, 0.035, 0.021],
      [1.43, 0.002, 0.003],
    ],
    4,
  )
  for (const sign of [-1, 1]) {
    f.rod('light', 0xa395ff, vec(0.058 * sign, 0.21, 0), vec(0.035 * sign, 1.25, 0), 0.008, 0.002, 5)
    f.rod('gold', gold, vec(0.072 * sign, 0.15, 0), vec(0.168 * sign, 0.265, 0), 0.034, 0.003, 5)
  }
  f.rod('fire', 0x7872ff, vec(0, 0.2, 0.025), vec(0, 1.43, 0.005), 0.012, 0.002, 6)
  return f
}
function coat(side: number) {
  const f = new Form()
  f.loft(
    'ceramic',
    ivory,
    [
      [-0.52, 0.014, 0.014, 0.05 * side, 0.15],
      [-0.39, 0.084, 0.033, 0.026 * side, 0.116],
      [-0.22, 0.106, 0.046, 0.03 * side, 0.072],
      [-0.08, 0.096, 0.06, 0, 0.024],
      [0, 0.072, 0.04],
    ],
    10,
    (v, a, j) => {
      if (j === 1) v.y -= 0.095 * Math.cos(a) * side
    },
  )
  for (const s of [-1, 1]) {
    f.pipe(
      'gold',
      gilt,
      [
        vec(s * 0.061, -0.025, 0.042),
        vec(0.03 * side + s * 0.095, -0.24, 0.097),
        vec(0.026 * side + s * 0.081, -0.38 - 0.07 * side * s, 0.138),
        vec(0.05 * side, -0.518, 0.154),
      ],
      0.0054,
    )
  }
  return f
}
function body(m: Materials, alternate: boolean) {
  const root = new T.Group(),
    hips = new T.Group()
  root.name = alternate ? 'Ivory' : 'Ebon'
  root.add(hips)
  const torso = core(alternate).mesh(m)
  const helmet = head(alternate).mesh(m)
  helmet.position.y = 0.669
  hips.add(torso)
  torso.add(helmet)
  const sword = swordForm().mesh(m)
  const limbs = [-1, 1].map((s) => {
    const a = arm(alternate, s),
      l = leg(alternate, s)
    const upper = a.upper.mesh(m),
      fore = a.lower.mesh(m),
      palm = a.palm.mesh(m)
    torso.add(upper)
    upper.add(fore)
    fore.add(palm)
    upper.position.set(s * 0.214, 0.433, 0)
    upper.scale.set(0.82, 1, 0.85)
    fore.position.y = -0.307
    palm.position.y = -0.282
    const thigh = l.upper.mesh(m),
      shin = l.lower.mesh(m),
      foot = l.boot.mesh(m)
    hips.add(thigh)
    thigh.add(shin)
    shin.add(foot)
    thigh.position.set(s * 0.101, 0, 0)
    shin.position.y = -0.456
    foot.position.y = -0.443
    const tail = alternate ? coat(s).mesh(m) : new T.Group()
    tail.position.set(s * 0.114, 0.037, 0.082)
    hips.add(tail)
    if (s === 1) {
      palm.add(sword)
      sword.position.set(0.012, -0.061, 0)
    }
    return { s, upper, fore, palm, thigh, shin, foot, tail }
  })
  function pose(g: View) {
    const t = g.time
    const fly = ease(0, 9, g.velocity.length()),
      fast = ease(9, 19, g.velocity.length()),
      run = g.sword ? fly : 0
    const strafe = clamp(g.velocity.dot(g.right) / 9, -1, 1)
    const travel = clamp(g.velocity.dot(g.forward) / 10, -1, 1)
    const phase = t * (g.sword ? 10.6 : 3.7)
    const lift = g.sword ? 0 : 1
    const acting = g.pose?.art
    const slash = acting === 'slash' || acting === 'eclipse' || acting === 'moon' || acting === 'lunge'
    const f = g.pose ? g.pose.age / g.pose.duration : 0,
      swing = Math.sin(f * Math.PI)
    const thrust =
      acting === 'beam' ||
      acting === 'bolt' ||
      acting === 'ice' ||
      acting === 'water' ||
      acting === 'star' ||
      acting === 'hole' ||
      acting === 'fuse'
    const aiming = g.cast !== undefined || g.marker !== undefined
    const overhead =
      g.cast?.art === 'star' ||
      g.cast?.art === 'sky' ||
      acting === 'sky' ||
      acting === 'cleave' ||
      acting === 'shower' ||
      acting === 'swords'
    const crouch = g.sword ? 0.105 : 0
    const windup = aiming ? clamp((g.cast?.life ?? 1) * 5) : 0
    const twist = (g.combo % 2 === 0 ? 1 : -1) * (slash ? Math.sin((f - 0.15) * Math.PI * 1.7) : 0)
    const strike = thrust ? Math.sin(Math.PI * Math.min(1, f * 1.5)) * 0.35 + 0.65 * ease(1, 0.64, f) : 0
    root.position.copy(g.at)
    root.rotation.y = g.yaw
    hips.position.set(
      0,
      1.016 - crouch + Math.sin(phase * 2) * run * 0.04 + lift * 0.055 * Math.sin(t * 2.35) - 0.078 * swing,
      0,
    )
    hips.rotation.set(
      -0.24 * travel * lift - 0.4 * fast,
      0.14 * windup + 0.21 * twist,
      -0.17 * strafe,
      'YXZ',
    )
    torso.rotation.set(
      -0.09 * fly - 0.14 * run + 0.062 * windup + 0.035 * Math.sin(t * 2.4),
      0.32 * windup - 0.38 * strike + 0.97 * twist + (g.sword ? -0.47 : 0),
      -0.082 * strafe - 0.12 * twist,
      'YXZ',
    )
    helmet.rotation.set(
      g.pitch * 0.54 + 0.18 * travel + 0.23 * fast,
      -0.31 * windup - 0.31 * twist + (g.sword ? 0.32 : 0),
      0.035 * Math.sin(t * 2.2),
    )
    sword.visible = g.sword
    sword.rotation.set(-1.66 + 0.97 * twist, 0.12 - 0.95 * twist, -0.76 + 0.84 * twist, 'YXZ')
    for (const { s, upper, fore, palm, thigh, shin, foot, tail } of limbs) {
      const walk = s * Math.sin(phase)
      const rest = Math.sin(t * 2.21 + s)
      const step = walk * run
      thigh.rotation.set(
        0.14 +
          step * 0.67 +
          0.13 * rest * lift +
          s * 0.118 * lift +
          0.11 * fly * s +
          (g.sword ? 0.23 + s * 0.25 : 0) +
          0.18 * windup * s,
        0,
        s * (g.sword ? 0.23 : 0.038 + 0.068 * windup) + 0.13 * strafe,
      )
      shin.rotation.x =
        -0.28 - lift * (0.12 + 0.11 * rest) - 0.4 * fast - (g.sword ? 0.38 : 0) - 0.39 * Math.max(0, -step)
      foot.rotation.x = -0.46 * lift + 0.19 - 0.11 * walk
      let spread = 0.36 + 0.081 * rest + fly * 0.29 + fast * 0.14
      let shoulder = -0.13 - 0.18 * travel + 0.08 * rest - step * 0.49
      let elbow = 0.27 + 0.11 * fly
      if (g.sword) {
        spread = s === 1 ? 0.41 : 0.61
        shoulder = s === 1 ? 0.54 : 0.19
        elbow = s === 1 ? 0.65 : 0.5
        if (slash) {
          shoulder += s === 1 ? 1.32 * swing : -0.66 * swing
          spread += 0.34 * swing
          elbow -= 0.43 * swing
        }
      } else if (overhead) {
        const weight = aiming ? windup : ease(1, 0.53, f)
        shoulder += weight * (s > 0 ? 2.88 : 1.46)
        spread += 0.3 * weight
        elbow += 0.29 * weight
      } else if (aiming || thrust) {
        shoulder += s > 0 ? 0.69 * windup + 1.52 * strike : 1.07 * windup + 0.83 * strike
        elbow += s > 0 ? 1.28 * windup : 0.42 * windup + 0.27 * strike
        spread *= 1 - 0.67 * Math.max(windup, strike)
      } else if (acting) {
        shoulder += swing * 1.42
        spread += 0.67 * swing
        elbow += 0.34 * swing
      }
      upper.rotation.set(shoulder, s * (0.38 * windup + 0.16 * strike) - twist * 0.45, s * spread, 'YXZ')
      fore.rotation.set(elbow, 0, -s * (0.08 + windup * 0.24))
      palm.rotation.set(0.07 + 0.16 * strike, 0, s * 0.09)
      tail.rotation.set(
        -0.21 - 0.49 * fly - 0.14 * Math.cos(t * 3.6 + s) - 0.35 * fast,
        0,
        s * (0.105 + 0.09 * fly + 0.065 * Math.sin(t * 3)),
      )
    }
    return root
  }
  return { root, pose }
}
export function hero(scene: T.Scene, m: Materials) {
  const characters = [body(m, false), body(m, true)]
  for (const c of characters) scene.add(c.root)
  const seal = new Form()
  for (let i = 0; i < 30; i++) {
    const a = (i * TAU) / 30
    seal.box(
      'light',
      i % 5 === 0 ? lit : pupil,
      vec(Math.cos(a) * 0.46, 0, Math.sin(a) * 0.46),
      vec(i % 5 === 0 ? 0.084 : 0.027, 0.009, 0.013),
      turn(0, -a),
    )
  }
  seal.ring('light', 0x559ed3, vec(), 0.466, 0.003, flat, 64)
  const halo = seal.mesh(m, false)
  scene.add(halo)
  return (g: View) => {
    const i = g.alternate ? 1 : 0
    characters[1 - i].root.visible = false
    characters[i].pose(g).visible = true
    halo.position.copy(g.at).add(vec(0, 1.46 + Math.sin(g.time * 2.79) * 0.074, 0))
    halo.visible =
      !g.sword && (g.cast !== undefined || g.flight > 0 || g.velocity.length() > 7.1 || g.transition > 0)
    halo.rotation.set(0.15, g.time * 1.45, 0.013)
  }
}
