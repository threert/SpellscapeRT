import * as T from 'three/webgpu'
import { reflector, screenUV, texture, uv, uniform, vec2 } from 'three/tsl'
import { surfaceGrid } from './surface.ts'
import { random, TAU, vec, type Terrain } from '../game/terrain.ts'
import { Form, Instances, flat, turn, xform, rgb, type Materials } from './form.ts'
import { climates, type Grain } from './weather.ts'

// Strips of water follow the edited bed. Water never writes the land mesh,
// so a cut can be undone without retaining any hidden geometry or colliders.
export function ground(
  root: T.Group,
  world: number,
  tex: Grain,
  materials: Materials,
  reflectionScale: number,
) {
  const planar = reflectionScale > 0
  const climate = climates[world]
  const grid = surfaceGrid(world)
  const earth = new T.MeshStandardMaterial({
    vertexColors: true,
    map: tex.albedo,
    normalMap: tex.normal,
    normalScale: new T.Vector2(0.65, 0.65),
    metalness: world === 3 ? 0.29 : 0.07,
    roughness: world === 3 ? 0.42 : 0.86,
  })
  const land = new T.Mesh(grid.mesh, earth)
  land.name = 'Editable basin'
  land.receiveShadow = true
  root.add(land)
  const ocean = new T.PlaneGeometry(460, 460)
  const waterMaterial = new T.MeshStandardNodeMaterial({
    color: climate.water,
    metalness: planar ? 0.16 : 0.63,
    roughness: 0.18,
    normalMap: tex.wave,
    normalScale: new T.Vector2(0.055, 0.105),
  })
  const water = new T.Mesh(ocean, waterMaterial)
  water.name = 'Tidal flats'
  water.rotation.x = -Math.PI / 2
  water.position.y = world === 3 ? 0.031 : 0
  water.receiveShadow = true
  root.add(water)
  const phase = uniform(0)
  const mirror = planar ? reflector({ resolutionScale: reflectionScale, bounces: false }) : null
  const reflection = uniform(world === 0 ? 0.38 : world === 1 ? 0.5 : 0.42)
  const ripples = uniform(0.008)
  if (mirror) {
    water.add(mirror.target)
    const bump = texture(tex.wave, uv().mul(vec2(38, 81)).add(vec2(phase, 0)))
    mirror.uvNode = screenUV.flipX().add(bump.xy.sub(0.5).mul(ripples))
    waterMaterial.emissiveNode = mirror.rgb.mul(reflection)
  }
  tex.wave.repeat.set(45, 96)
  const streamMaterial = new T.MeshStandardMaterial({
    color: climate.water,
    roughness: 0.17,
    metalness: 0.61,
    normalMap: tex.wave,
    normalScale: new T.Vector2(0.14, 0.19),
  })
  const streamForm = new Form().add(
    new T.CircleGeometry(1, 36),
    'glass',
    0xffffff,
    vec(),
    vec(1, 1, 1),
    flat,
  )
  const lakes = new Instances(root, streamForm, { ...materials, glass: streamMaterial }, 800, false)
  const plate = new Form()
  plate.add(new T.CircleGeometry(1, 36), 'ice', 0x8cdde9, vec(), vec(1, 1, 1), flat)
  const frozen = new Instances(root, plate, materials, 480, false)
  const crystal = new Form()
    .rod('ice', 0xcbfbff, vec(), vec(0, 1, 0), 0.19, 0.001, 5)
    .rod('light', 0x669dbc, vec(), vec(0.02, 0.86, 0.012), 0.032, 0.002, 4)
  const icicles = new Instances(root, crystal, materials, 1400, false)
  const blade = new Form()
    .rod('leaf', 0x63a35e, vec(), vec(0, 0.32, 0.06), 0.026, 0.006, 3)
    .sphere('light', 0xff83ae, vec(0, 0.29, 0.05), vec(0.085, 0.05, 0.08), undefined, 0)
  const flowers = new Instances(root, blade, materials, 3300, false)
  const mark = new Form().add(new T.CircleGeometry(1, 24), 'soil', 0x33262c, vec(), vec(1, 1, 1), flat)
  const scorched = new Instances(root, mark, materials, 110, false)
  let version = -1,
    surface = -1
  function update(terrain: Terrain, time: number) {
    phase.value = time * 0.014
    tex.wave.offset.set(0.012 * time, 0.018 * time)
    const dirty = version !== terrain.revision
    const bounds = dirty ? grid.update(terrain) : undefined
    version = terrain.revision
    if (surface === terrain.surfaceRevision && !dirty) return
    surface = terrain.surfaceRevision
    for (const e of terrain.edits) {
      if (e.kind !== 'river') continue
      for (let i = 0; i <= e.length; i += 0.9) {
        const at = e.at.clone().addScaledVector(e.axis, i)
        at.y = e.water + 0.002 + i * 0.0001
        lakes.put(xform(at, turn(), vec(e.width, 1, e.width)))
      }
    }
    for (const patch of terrain.patches) {
      const { kind, radius: r, at } = patch
      const rnd = random(Math.floor(at.x * 2653 + at.z * 134))
      const centre = terrain.surface(at.x, at.z)
      centre.y += 0.039
      const scale = vec(r, 1, r)
      if (kind === 'ice') {
        frozen.put(xform(centre, turn(), scale))
        for (let i = 0; i < Math.ceil(r * 10); i++) {
          const a = rnd() * TAU,
            d = (0.5 + 0.5 * rnd()) * r,
            s = (0.1 + rnd() ** 2) * Math.min(1.9, r * 0.25)
          const p = terrain.surface(at.x + d * Math.sin(a), at.z + d * Math.cos(a))
          icicles.put(xform(p, turn(rnd() * 0.8 - 0.4, a, rnd() * 0.7 - 0.35), vec(s, s, s)))
        }
      } else if (kind === 'flowers' || kind === 'meadow') {
        for (let i = 0; i < r * 125; i++) {
          const a = rnd() * TAU,
            d = Math.sqrt(rnd()) * r,
            s = 0.33 + rnd() * 0.78
          const p = terrain.surface(at.x + d * Math.sin(a), at.z + d * Math.cos(a))
          flowers.put(
            xform(p, turn(0, a, rnd() * 0.8 - 0.4), vec(s, s, s)),
            kind === 'flowers' ? pink : green,
          )
        }
      } else if (kind === 'puddle') lakes.put(xform(centre, turn(), scale))
      else if (kind === 'ash') scorched.put(xform(centre, turn(), scale))
    }
    for (const batch of [lakes, frozen, icicles, flowers, scorched]) batch.finish()
    return bounds
  }
  return {
    update,
    earth,
    water,
    waterMaterial,
    streamMaterial,
    reflection,
    ripples,
    invalidate() {
      version = surface = -1
    },
    dispose() {
      earth.dispose()
      waterMaterial.dispose()
      streamMaterial.dispose()
      mirror?.reflector.dispose()
    },
  }
}
const pink = rgb(0xffcede),
  green = rgb(0xcafa47)
