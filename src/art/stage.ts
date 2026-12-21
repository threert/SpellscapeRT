import { frameSpell } from './framing.ts'
import { director, WorldPass } from '../fx/director.ts'
import { gradeOf } from './light.ts'
import { magic } from './magic.ts'
import { actors } from './actors.ts'
import { hero } from './hero.ts'
import * as T from 'three/webgpu'
import { uniform, uv, vec3, vec4, mix, dot } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { type View } from '../game/reel.ts'
import { clamp, ease, vec } from '../game/terrain.ts'
import { tint } from '../game/catalog.ts'
import { disposeTree, rgb } from './form.ts'
import { ground } from './ground.ts'
import { landmarks } from './landmarks.ts'
import { grain, materials, sky } from './weather.ts'

type RayStats = { active?: boolean; rasterReason?: string | null }
interface RayRenderer extends T.WebGPURenderer {
  rayTracingEnabled?: boolean
  rayTracing?: { enabled?: boolean; available?: boolean; stats?: RayStats; resetHistory?(): void }
  getHybridStats?: () => RayStats | null
}
export type Stage = Awaited<ReturnType<typeof stage>>
export function isTracing(renderer: RayRenderer) {
  const requested = renderer.rayTracingEnabled ?? renderer.rayTracing?.enabled
  return (
    !!requested &&
    (renderer.rayTracing?.available ??
      renderer.getHybridStats?.()?.rasterReason !== 'ray-query-unavailable')
  )
}
export async function stage(canvas: HTMLCanvasElement, webgl = false) {
  const renderer: RayRenderer = new T.WebGPURenderer({
    canvas,
    antialias: false,
    ...(webgl ? { forceWebGL: true } : {}),
  })
  await renderer.init()
  const native = 'rayTracingEnabled' in renderer || 'rayTracing' in renderer
  const camera = new T.PerspectiveCamera(55, innerWidth / innerHeight, 0.07, 380)
  camera.rotation.order = 'YXZ'
  renderer.setSize(innerWidth, innerHeight, false)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.94
  renderer.shadowMap.enabled = !isTracing(renderer)
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene(),
    tex = grain(),
    m = materials(tex)
  scene.name = 'SpellscapeRT'
  const vfx = director(renderer, camera, new URLSearchParams(location.search).get('vfx'))
  const pass3D = new WorldPass(T.PassNode.COLOR, scene, camera),
    // Limit outliers before a bright pixel is spread over every bloom level.
    beauty = pass3D.getTextureNode().clamp(0, 64)
  pass3D.after = vfx.draw
  const glow = bloom(beauty, 0.24, 0.37, 1.1)
  const vignette = uv().sub(0.5).length().pow(2.2).mul(0.82).oneMinus()
  const grade = uniform(new T.Color(1, 1, 1)),
    saturation = uniform(1.08),
    flash = uniform(0)
  const image = beauty.rgb.add(glow.rgb).mul(vignette).mul(grade)
  const gray = dot(image, vec3(0.2126, 0.7152, 0.0722))
  const film = mix(vec3(gray), image, saturation).add(vec3(0.53, 0.88, 1).mul(flash))
  const pipeline = new T.RenderPipeline(renderer, vec4(film, 1))
  const actor = hero(scene, m),
    drawMagic = magic(scene, camera)
  const flare = new T.PointLight(0xffdf9f, 0, 15)
  scene.add(flare)
  const focus = new T.PointLight(0x9feaff, 0, 19)
  scene.add(focus)
  function build(g: View) {
    const root = new T.Group()
    scene.add(root)
    const weather = sky(scene, g.world)
    if (quality < 2) weather.sunLight.shadow.mapSize.set(1024, 1024)
    const reflectionScale = native || quality === 0 ? 0 : quality === 1 ? 0.34 : 0.56
    const floor = ground(root, g.world, tex, m, reflectionScale)
    const update = landmarks(root, g.land, m),
      objects = actors(root, g.world, m)
    return {
      world: g.world,
      revision: g.revision,
      root,
      weather,
      floor,
      update,
      objects,
      dispose() {
        disposeTree(root)
        weather.dispose()
        floor.dispose()
      },
    }
  }
  let current: ReturnType<typeof build> | undefined
  let quality = 2,
    scale = 1
  function resize() {
    const w = Math.max(1, innerWidth),
      h = Math.max(1, innerHeight)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(Math.floor(w * scale), Math.floor(h * scale), false)
    renderer.rayTracing?.resetHistory?.()
  }
  function settings(q: number, s: number) {
    if (quality !== q) {
      current?.dispose()
      current = undefined
    }
    quality = q
    scale = s
    resize()
  }
  const defaults = gradeOf(),
    grades = Array.from({ length: 5 }, () => gradeOf())
  let compare = false
  function draw(g: View, prologue = -1, dimmed = false) {
    if (!current || current.world !== g.world) {
      current?.dispose()
      current = build(g)
      renderer.rayTracing?.resetHistory?.()
    }
    if (current.revision !== g.revision) {
      current.revision = g.revision
      current.floor.invalidate()
      renderer.rayTracing?.resetHistory?.()
    }
    const { floor, update, weather } = current
    const bounds = floor.update(g.land, g.clock)
    update(g.clock, g.trap, g.land, bounds)
    weather.update(g.at)
    renderer.shadowMap.enabled = quality > 0 && !isTracing(renderer)
    camera.position.copy(g.eye)
    camera.rotation.set(g.pitch, g.yaw, 0, 'YXZ')
    camera.fov = g.sword ? 60 : 55
    const pose = g.pose
    const progress = pose ? pose.age / pose.duration : 0
    const release = pose ? ease(1, 0.58, progress) : 0
    const charge = g.cast ? ease(0, 0.45, g.cast.life) : 0
    if (!frameSpell(g, camera, vfx.available) && (g.cast || pose)) {
      const skill = g.cast?.art ?? pose!.art
      const wide = [
        'cleave',
        'storm',
        'shower',
        'swords',
        'bloom',
        'sky',
        'blast',
        'thunder',
        'eclipse',
      ].includes(skill)
      const shoulder = ['beam', 'water', 'ice', 'hole', 'star', 'scan', 'grab', 'fuse'].includes(skill)
      if (shoulder || wide) {
        const strength = g.cast
          ? charge
          : release * (shoulder && pose?.power === 1 ? 1 : ease(0, 0.19, progress))
        const start = g.eye.clone().addScaledVector(g.direction, 16)
        const look = start.clone()
        if (wide) {
          camera.position.addScaledVector(g.forward, -2.4 * strength)
          camera.position.y += 0.85 * strength
          const height =
            skill === 'sky'
              ? 9
              : skill === 'cleave'
                ? 3.6
                : skill === 'storm' || skill === 'shower' || skill === 'swords'
                  ? 5
                  : 1.72
          look.y += height * strength
          camera.fov += 6 * strength
        } else {
          const side = g.cast ? 1.14 : 2.28
          camera.position
            .addScaledVector(g.right, side * strength)
            .addScaledVector(g.forward, (g.cast ? 1.26 : 0.65) * strength)
          camera.position.y -= 0.74 * strength
          if (skill === 'hole') look.y += 1.08 * strength
        }
        camera.lookAt(look)
      }
    }
    if (g.shake > 0.001) {
      camera.position.x += Math.sin(g.time * 86) * g.shake * 0.11
      camera.position.y += Math.sin(g.time * 99) * g.shake * 0.08
      camera.rotation.z = Math.cos(g.time * 71) * g.shake * 0.031
    }
    if (prologue >= 0) {
      const narrow = camera.aspect < 1.1
      const side = narrow ? 0 : Math.min(0.4, (prologue === 2 ? 0.126 : 0.185) * camera.aspect)
      const orbit = Math.sin(g.clock * 0.18)
      camera.fov = prologue === 2 ? 39 : 51
      if (prologue === 2) {
        camera.position.set(-0.9 + 0.14 * orbit, g.at.y + 1.58, g.at.z - 2.44)
        camera.lookAt(g.at.x, g.at.y + (narrow ? 1.05 : 1.22), g.at.z)
      } else if (prologue === 1) {
        camera.position.set(3 + orbit, 0.98, 19)
        camera.lookAt(1.2, 5, -28)
      } else {
        camera.position.set(-1.1 + orbit * 0.38, 2.35, 18.8 + 0.26 * orbit)
        camera.lookAt(1.1, narrow ? 1.32 : 3.18, -3)
      }
      camera.rotateY(Math.atan(side))
    }
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    flare.position.copy(g.hand).add(vec(0, 0.35, 0.32))
    flare.color.setHex(g.cast ? tint(g.cast.art, g.ice) : 0xffdf9f)
    flare.intensity = g.cast ? 7 + g.charge * 13 : g.sword ? 0.55 : 0.14
    const recent = g.effects.findLast((e) => e.age >= 0 && e.age < 1.3 && e.radius > 1.4)
    focus.intensity = 0
    if (recent) {
      focus.position.copy(recent.at)
      focus.position.y += 1.85
      focus.color.setHex(recent.color)
      focus.intensity =
        clamp(recent.radius * 12, 1, 150) * Math.max(0, 1 - recent.age / Math.min(1.3, recent.life))
    }
    const p = compare || prologue !== -1 ? defaults : grades[g.world]
    const playing = vfx.prepare(g, prologue === 0, quality)
    const fade = vfx.light(focus)
    const { air, sunLight, climate, hemi, daylight } = weather
    daylight.value = 1 - fade
    scene.environmentIntensity = (g.world === 1 ? 1.08 : 1.18) * (1 - 0.76 * fade)
    air.density = climate.density * p.fog
    air.color.setHex(climate.fog)
    air.color.r *= p.mistR
    air.color.g *= p.mistG
    air.color.b *= p.mistB
    air.color.multiplyScalar(1 - fade * 0.62)
    hemi.intensity = (g.world === 1 ? 0.95 : 1.28) * p.fill * (1 - 0.54 * fade)
    sunLight.intensity = climate.power * p.sun * (1 - fade) ** 1.5
    renderer.toneMappingExposure = (dimmed ? 0.28 : 0.94) * 2 ** p.exposure
    glow.strength.value = [0.15, 0.21, 0.24][quality] * p.glow * (1 + 0.32 * fade)
    const { earth, waterMaterial, streamMaterial, reflection, ripples } = floor
    earth.color.setRGB(p.landR, p.landG, p.landB)
    earth.normalScale.setScalar(0.65 * p.relief)
    earth.roughness = clamp((g.world === 3 ? 0.42 : 0.86) + (1 - p.wetness) * 0.41, 0.05, 1)
    m.rock.normalScale.setScalar(0.74 * p.relief)
    m.rock.color.setScalar(p.stone)
    m.leaf.color.setRGB(0.55 + 0.45 * p.moss, 0.25 + 0.75 * p.moss, 0.68 + 0.32 * p.moss)
    if (g.world === 3) floor.water.position.y = 0.031 + (p.puddles - 1) * 0.046
    reflection.value = (g.world === 0 ? 0.38 : g.world === 1 ? 0.5 : 0.42) * p.reflection
    ripples.value = 0.008 * p.ripples
    for (const water of [waterMaterial, streamMaterial]) {
      water.normalScale.set(0.085 * p.ripples, 0.14 * p.ripples)
      water.roughness = clamp(0.18 + fade * 0.148 + (1 - p.reflection) * 0.24, 0.05, 0.8)
    }
    saturation.value = (g.stopped ? 0.34 : g.cast?.art === 'scan' ? 0.16 : 1.09) * p.saturation
    grade.value.copy(g.stopped || g.cast?.art === 'scan' ? cool : neutral)
    grade.value.r *= 1 + 0.52 * p.temperature
    grade.value.b *= 1 - 0.47 * p.temperature
    flash.value = g.transition ** 3 * 0.54
    current.objects(g)
    actor(g)
    drawMagic(g, p, prologue === 0, playing)
    pipeline.render()
  }
  return {
    scene,
    camera,
    hdr: pass3D.renderTarget,
    renderer,
    vfx,
    draw,
    resize,
    settings,
    grades,
    compare(on: boolean) {
      compare = on
    },
    get native() {
      return native
    },
    get quality() {
      return quality
    },
    get scale() {
      return scale
    },
    get current() {
      return current
    },
    get backend() {
      if (isTracing(renderer))
        return (
          'ThreeRT · ' +
          (renderer.getHybridStats?.()?.active || renderer.rayTracing?.stats?.active ? 'RT' : 'Hybrid')
        )
      return native ? 'ThreeRT · Raster' : 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2'
    },
  }
}
const neutral = rgb(0xffffff),
  cool = rgb(0x89dcff)
