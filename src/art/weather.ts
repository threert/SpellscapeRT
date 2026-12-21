import * as T from 'three/webgpu'
import { equirectUV, positionWorldDirection, smoothstep, texture, uniform, vec4 } from 'three/tsl'
import { TAU, clamp, ease, random, vec } from '../game/terrain.ts'
import { rgb } from './form.ts'

export const climates = [
  // Light comes from the gap in the orbital wreckage, to camera right.
  {
    top: 0x33233b,
    horizon: 0xffb56f,
    cloud: 0x522e38,
    fog: 0xcc825f,
    density: 0.0098,
    dir: vec(0.13, 0.059, -1),
    sky: 0xffd39e,
    sun: 0xffcc96,
    power: 4.9,
    soil: 0xab5536,
    rock: 0x994331,
    water: 0x562c29,
    fill: 0x8da5d6,
    ground: 0x904831,
  },
  {
    top: 0x090d20,
    horizon: 0x97afca,
    cloud: 0x172939,
    fog: 0x6184a0,
    density: 0.012,
    dir: vec(-0.07, 0.14, -1),
    sky: 0xa0d6ff,
    sun: 0xd0eaff,
    power: 2.85,
    soil: 0x304056,
    rock: 0x354050,
    water: 0x182838,
    fill: 0x658ec5,
    ground: 0x292938,
  },
  {
    top: 0x175487,
    horizon: 0xffedc8,
    cloud: 0x6a8499,
    fog: 0xa2beb7,
    density: 0.01,
    dir: vec(0.39, 0.33, -1),
    sky: 0xffebbc,
    sun: 0xffe6b5,
    power: 3.7,
    soil: 0x69823f,
    rock: 0x848579,
    water: 0x1d6976,
    fill: 0xb6dcff,
    ground: 0x807547,
  },
  {
    top: 0x1a364c,
    horizon: 0xadceda,
    cloud: 0x42566a,
    fog: 0x84aabd,
    density: 0.025,
    dir: vec(-0.27, 0.42, -1),
    sky: 0xd4f1f9,
    sun: 0xffefd6,
    power: 2.85,
    soil: 0x333f49,
    rock: 0x52504e,
    water: 0x1b2e39,
    fill: 0xa2bddf,
    ground: 0x435052,
  },
  {
    top: 0x2b545e,
    horizon: 0xfff6da,
    cloud: 0x4b736f,
    fog: 0xa0c5bd,
    density: 0.015,
    dir: vec(-0.14, 0.095, -1),
    sky: 0xffecaf,
    sun: 0xffdea5,
    power: 4.15,
    soil: 0x505039,
    rock: 0x395351,
    water: 0x154a50,
    fill: 0xa9d9df,
    ground: 0x35463a,
  },
]
export type Climate = (typeof climates)[number]
const rng = random(37)
const noiseTable = Float32Array.from({ length: 65536 }, () => rng())
export function noise(x: number, y: number, wrap = 256) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    mask = wrap - 1
  let dx = x - ix,
    dy = y - iy
  dx *= dx * (3 - 2 * dx)
  dy *= dy * (3 - 2 * dy)
  const x0 = ix & mask,
    x1 = (ix + 1) & mask,
    y0 = (iy & mask) * 256,
    y1 = ((iy + 1) & mask) * 256
  return (
    (noiseTable[y0 + x0] * (1 - dx) + noiseTable[y0 + x1] * dx) * (1 - dy) +
    (noiseTable[y1 + x0] * (1 - dx) + noiseTable[y1 + x1] * dx) * dy
  )
}
function clouds(x: number, y: number) {
  let v = 0,
    a = 0.48
  for (let i = 0; i < 8; i++) {
    v += noise(x, y) * a
    a *= 0.55
    const t = x
    x = x * 1.67 - y * 1.12 + 100
    y = y * 1.67 + t * 1.12 + 31
  }
  return v
}
function map(data: Uint8Array, width: number, height: number, mips: boolean) {
  const tex = new T.DataTexture(data, width, height)
  tex.wrapT = tex.wrapS = T.RepeatWrapping
  tex.minFilter = mips ? T.LinearMipmapLinearFilter : T.LinearFilter
  tex.magFilter = T.LinearFilter
  tex.generateMipmaps = mips
  tex.needsUpdate = true
  return tex
}
export function grain() {
  const n = 256,
    data = new Uint8Array(n * n * 4),
    normal = new Uint8Array(n * n * 4),
    wave = new Uint8Array(n * n * 4)
  const h = new Float32Array(n * n)
  for (let i = 0; i < n * n; i++) {
    const u = (i % n) / n,
      v = Math.floor(i / n) / n
    let f = 0,
      a = 0.47
    for (let k = 4; k <= 256; k *= 2) {
      f += noise(k * u, k * v, k) * a
      a *= 0.71
    }
    const c = clamp(0.72 + (f - 0.74) * 0.82 + (rng() - 0.5) * 0.215, 0.16, 1)
    h[i] = f + (rng() - 0.5) * 0.07
    for (let j = 0; j < 3; j++) data[4 * i + j] = Math.round(255 * c)
    data[4 * i + 3] = 255
  }
  function at(x: number, y: number) {
    return h[(x & 255) + (y & 255) * 256]
  }
  for (let i = 0; i < n * n; i++) {
    const x = i % n,
      y = Math.floor(i / n)
    const dx = at(x - 1, y) - at(x + 1, y),
      dy = at(x, y - 1) - at(x, y + 1)
    const a = vec(dx * 5.3, dy * 5.3, 1).normalize(),
      b = vec(dx * 0.7, (at(x, y - 4) - at(x, y + 4)) * 1.1, 1).normalize()
    for (const [output, v] of [
      [normal, a],
      [wave, b],
    ] as const) {
      output[4 * i] = 128 + v.x * 127
      output[4 * i + 1] = 128 + v.y * 127
      output[4 * i + 2] = 128 + v.z * 127
      output[4 * i + 3] = 255
    }
  }
  return { albedo: map(data, n, n, true), normal: map(normal, n, n, true), wave: map(wave, n, n, true) }
}
export type Grain = ReturnType<typeof grain>
export function materials(tex: Grain) {
  const basic = (power: number) =>
    new T.MeshBasicMaterial({ vertexColors: true, color: rgb(0xffffff, power), side: T.DoubleSide })
  const std = (
    roughness: number,
    metalness: number,
    scale = 0,
    props: T.MeshStandardMaterialParameters = {},
  ) =>
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness,
      metalness,
      ...(scale
        ? { map: tex.albedo, normalMap: tex.normal, normalScale: new T.Vector2(scale, scale) }
        : {}),
      ...props,
    })
  return {
    rock: std(0.81, 0.03, 0.74),
    stone: std(0.68, 0.12, 0.33),
    soil: std(0.95, 0.01, 0.62),
    rubber: std(0.62, 0.06),
    ceramic: std(0.32, 0.28),
    metal: std(0.29, 0.72),
    silk: std(0.53, 0.18),
    skin: std(0.64, 0.02),
    gold: std(0.24, 0.83),
    leaf: std(0.82, 0.01, 0, { side: T.DoubleSide }),
    chalk: std(0.77, 0.1, 0, { side: T.DoubleSide }),
    light: basic(4.3),
    fire: basic(8),
    glass: std(0.14, 0.59, 0, { transparent: true, opacity: 0.48, depthWrite: false, side: T.DoubleSide }),
    ice: std(0.2, 0.44, 0.14, { emissive: 0x104969, emissiveIntensity: 0.64 }),
  }
}
// One procedural radiance field feeds the visible sky, metal and water.
// The small probe is stopped down to preserve the low sun on LDR textures.
const lighting = new Map<number, { sky: Uint8Array; probe: Uint8Array }>()
export function sky(scene: T.Scene, index: number) {
  const climate = climates[index],
    dir = climate.dir.clone().normalize()
  const step = 2,
    w = 256 * step,
    h = 128 * step
  const previous = lighting.get(index)
  const sky = previous?.sky ?? new Uint8Array(w * h * 4),
    probe = previous?.probe ?? new Uint8Array(256 * 128 * 4)
  const zenith = rgb(climate.top),
    haze = rgb(climate.horizon),
    cloud = rgb(climate.cloud),
    sun = rgb(climate.sky)
  const col = rgb(0),
    mid = rgb(0),
    scatter = rgb(0)
  const rand = random(index + 73)
  const dark = index === 1,
    city = index === 3
  const settings = uniform(dir),
    disc = uniform(rgb(climate.sun, dark ? 5 : 18))
  if (!previous)
    for (let j = 0; j < h; j++) {
      const elev = (j / h - 0.5) * Math.PI,
        y = Math.sin(elev),
        radius = Math.cos(elev)
      for (let i = 0; i < w; i++) {
        const a = (i / w - 0.5) * TAU,
          x = Math.cos(a) * radius,
          z = Math.sin(a) * radius
        const mu = clamp(x * dir.x + y * dir.y + z * dir.z)
        if (y < -0.015) {
          col.copy(haze).lerp(rgbGround[index], 1 - Math.exp(14 * y))
        } else {
          const s = 3.15 / (Math.max(0, y) + 0.22)
          const u = x * s + 23 + index * 9,
            v = z * s * 0.94 + 63
          const billow = clouds(u, v),
            wisps = noise(u * 11, v * 19)
          const cover = ease(city ? 0.29 : 0.37, 0.78, billow + 0.027 * wisps) * ease(-0.1, 0.14, y)
          const rim = clamp((billow - 0.34) * 2.1)
          const exposure = (1 - cover * 0.8) * (1 - 0.56 * rim)
          col.copy(zenith).lerp(haze, Math.exp(-Math.max(0, y) * (dark ? 7.8 : 4.9)))
          mid
            .copy(cloud)
            .multiplyScalar(0.63 + billow * 0.31)
            .lerp(haze, 0.45 * exposure)
          col.lerp(mid, cover)
          col.add(
            scatter
              .copy(sun)
              .multiplyScalar(
                (0.43 * mu ** 9 + 1.16 * mu ** 63 + 2.7 * mu ** 430 + 4.2 * mu ** 1900) *
                  (0.17 + exposure * 1.45) *
                  (dark ? 0.5 : 1),
              ),
          )
          if ((index === 1 || index === 0) && rand() < 0.0026 && y > 0.06) col.addScalar(rand() ** 4 * 0.86)
        }
        const offset = 4 * (i + j * w)
        // Store square-root radiance for more precision in the storm clouds.
        sky[offset] = clamp(Math.sqrt(col.r / 7)) * 255
        sky[offset + 1] = clamp(Math.sqrt(col.g / 7)) * 255
        sky[offset + 2] = clamp(Math.sqrt(col.b / 7)) * 255
        sky[offset + 3] = 255
        if (i % step === 0 && j % step === 0) {
          const k = (4 * (i + j * 256)) / step
          probe[k] = clamp(col.r) * 255
          probe[k + 1] = clamp(col.g) * 255
          probe[k + 2] = clamp(col.b) * 255
          probe[k + 3] = 255
        }
      }
    }
  lighting.set(index, { sky, probe })
  const backdrop = map(sky, w, h, false)
  // Reuse the renderer’s filtered environment target across the five worlds.
  // Replacing the texture also creates a new PMREM generator and scratch cube.
  const env = scene.environment instanceof T.DataTexture ? scene.environment : map(probe, 256, 128, false)
  if (env.image.data !== probe) {
    env.image.data = probe
    env.needsUpdate = true
    env.needsPMREMUpdate = true
  }
  env.mapping = T.EquirectangularReflectionMapping
  env.name = 'Horizon · ' + index
  backdrop.name = 'Cloud layer · ' + index
  scene.environment = env
  scene.environmentIntensity = dark ? 1.08 : 1.18
  const direction = positionWorldDirection.normalize()
  const cloudMap = texture(backdrop, equirectUV(direction)).rgb
  const sunRadius = dark ? 0.049 : 0.024
  const sunDisk = smoothstep(
    sunRadius * 0.94,
    sunRadius * 1.04,
    direction.sub(settings).length(),
  ).oneMinus()
  const daylight = uniform(1)
  scene.backgroundNode = vec4(cloudMap.mul(cloudMap).mul(7).add(disc.mul(sunDisk)).mul(daylight), 1)
  const air = new T.FogExp2(climate.fog, climate.density)
  scene.fog = air
  scene.userData.threeRTFogScattering = { albedo: 0.54, anisotropy: 0.32 }
  const hemi = new T.HemisphereLight(climate.fill, climate.ground, dark ? 0.95 : 1.28)
  const sunLight = new T.DirectionalLight(climate.sun, climate.power)
  sunLight.castShadow = true
  sunLight.shadow.mapSize.set(2048, 2048)
  sunLight.shadow.normalBias = 0.045
  sunLight.shadow.bias = -0.00035
  sunLight.shadow.radius = 2
  Object.assign(sunLight.shadow.camera, { top: 33, right: 33, left: -33, bottom: -33, near: 0.5, far: 153 })
  sunLight.shadow.camera.updateProjectionMatrix()
  sunLight.userData.angularDiameter = 1.2
  const bounce = new T.DirectionalLight(climate.fill, 0.84)
  bounce.position.set(-4, 5, 5)
  scene.add(hemi, sunLight, sunLight.target, bounce)
  const key = dir.clone()
  key.y = Math.max(0.39, key.y)
  key.normalize()
  return {
    air,
    sunLight,
    daylight,
    hemi,
    climate,
    update(p: T.Vector3) {
      sunLight.target.position.set(Math.round(p.x * 0.25) * 4, 0, Math.round(p.z * 0.25) * 4)
      sunLight.position.copy(sunLight.target.position).addScaledVector(key, 73)
    },
    dispose() {
      scene.remove(hemi, sunLight, sunLight.target, bounce)
      sunLight.dispose()
      backdrop.dispose()
    },
  }
}
const rgbGround = climates.map((c) => rgb(c.ground, 0.49))
