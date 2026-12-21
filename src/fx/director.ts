import * as T from 'three/webgpu'
import { frost, makeLight, illuminate, attenuation } from './lighting.ts'
import { uniform } from 'three/tsl'
import { defineEffect, createEffectPlayer, type EffectPlayer } from '@threert/vfx/webgpu'
import * as packs from '../../vendor/vfx/index.js'
import { sources, withTrack } from './media.ts'
import { collect, retarget, type Play } from './timeline.ts'
import type { View } from '../game/reel.ts'
import { effects, isMove, type Spell } from '../game/cues.ts'

const lite = {
  hole: packs.holeLite,
  qi: packs.qiLite,
  blade: packs.bladeLite,
  field: packs.fieldLite,
  thunder: packs.thunderLite,
}
const compact = (id: Spell) => (Object.hasOwn(lite, id) ? lite[id as keyof typeof lite] : undefined)

function uniforms() {
  return {
    fog: {
      bases: uniform(new T.Matrix4()),
      tile: uniform(new T.Vector4()),
      places: uniform(new T.Matrix4()),
      lights: uniform(new T.Matrix4()),
    },
    ice: uniform(0),
    time: uniform(0),
    charge: uniform(0),
    window: uniform(new T.Vector4()),
    slice: uniform(0),
    lamps: uniform(new T.Matrix4().multiplyScalar(0)),
    colors: uniform(new T.Matrix4().multiplyScalar(0)),
    target: uniform(new T.Vector3()),
    reflectivity: uniform(1),
    lightColor: uniform(new T.Vector3(1, 1, 1)),
  }
}
async function make(renderer: T.WebGPURenderer, id: Spell, simple: boolean) {
  const source = sources.find((s) => s.id === id)!
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(),
    root = new T.Group()
  scene.name = 'ThreeRT VFX · ' + source.name
  camera.layers.enable(2)
  camera.layers.enable(29)
  const state = uniforms()
  const art = packs[id]
  const params = Object.fromEntries(art.parameters.map((p) => [p.id, p.value]))
  const alt = simple ? compact(id) : undefined
  return withTrack(alt ? id + 'Lite' : id, async (track) => {
    const host = { ...track, ...source, params, camera, scene, root, renderer, state, seed: 73 }
    let frame: packs.Frame | undefined
    let player: EffectPlayer
    const options = { scene, camera, renderer }
    if (alt) {
      const def =
        alt.playback === 'frame'
          ? defineEffect({ duration: source.duration, create: () => alt.create(host) })
          : alt.create(host)
      player = await createEffectPlayer(def, options)
    } else {
      // Keep the authored renderer and drive it with our simulation clock.
      // This also makes reverse seeks and a frozen world deterministic.
      const skill = await art.create(host)
      player = await createEffectPlayer(
        defineEffect({
          duration: 'manual',
          create: () => ({
            object: root,
            update() {
              if (frame) skill.draw(frame)
            },
            dispose() {
              skill.dispose()
            },
          }),
        }),
        options,
      )
    }
    let handle = player.play({ seed: 73 })
    const ice = id === 'qi' ? state.ice : undefined
    if (ice) frost(scene, ice)
    const light = makeLight()
    let last = 0
    return {
      scene,
      camera,
      id,
      light,
      simple: !!alt,
      update(play: Play, eye: T.PerspectiveCamera) {
        frame = retarget(camera, eye, play, track.at)
        const t = frame.t
        state.time.value = frame.marks.game?.x ?? t
        state.target.value.copy(frame.aim)
        state.lightColor.value.set(1, 1, 1)
        if (alt && t < last - 1e-5) {
          handle.stop()
          handle = player.play({ seed: 73 })
          last = 0
        }
        if (ice) ice.value = Number(play.cue.ice)
        player.update(Math.max(0, t - last))
        light.update(state.lamps.value, state.colors.value, camera, eye, !!ice?.value)
        last = t
      },
      dispose() {
        return player.dispose()
      },
    }
  })
}
type Kit = Awaited<ReturnType<typeof make>>
export function director(renderer: T.WebGPURenderer, camera: T.PerspectiveCamera, mode: string | null) {
  const small = mode === 'lite' || !('isWebGPUBackend' in renderer.backend)
  const off = mode === 'off'
  const network = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } })
    .connection
  const conserve = network?.saveData || network?.effectiveType?.includes('2g')
  const idle: Spell[] = small
    ? ['hole', 'qi', 'blade', 'thunder', 'field']
    : ['qi', 'scan', 'blade', 'sword']
  let nextIdle = performance.now() + 960
  const loaded = new Map<Spell, Kit>()
  const requests = new Map<Spell, Promise<void>>()
  const errors = new Map<Spell, string>()
  const active: Kit[] = []
  const playing = new Map<Spell, Play>()
  const available = (id: Spell) => !off && (!small || !!compact(id))
  function failed(id: Spell, e: unknown) {
    errors.set(id, String(e))
    console.warn('ThreeRT VFX · ' + id, e)
    const old = loaded.get(id)
    loaded.delete(id)
    void old?.dispose().catch(console.warn)
  }
  let limit = 6
  function trim() {
    // Keep a small working set, even when the user visits all 13 effects.
    for (const [id, kit] of loaded) {
      if (loaded.size <= limit) break
      if (playing.has(id)) continue
      loaded.delete(id)
      void kit.dispose().catch(console.warn)
    }
  }
  async function preload(id: Spell) {
    if (!available(id) || errors.has(id) || loaded.has(id)) return
    const current = requests.get(id)
    if (current) return current
    const job = make(renderer, id, small)
      .then((kit) => {
        loaded.set(id, kit)
        trim()
      })
      .catch((e) => failed(id, e))
      .finally(() => requests.delete(id))
    requests.set(id, job)
    return job
  }
  function prepare(g: View, opening: boolean, quality: number) {
    limit = quality === 0 ? 3 : 6
    active.length = 0
    playing.clear()
    if (off) return
    if (g.marker && isMove(g.marker)) void preload(effects[g.marker])
    if (g.sword) void preload('sword')
    // Prepare common release effects during the title and quiet moments.
    // Never delay a cast, an in-progress download, or an explicit reel load.
    const now = performance.now()
    if (
      !conserve &&
      idle.length &&
      !requests.size &&
      now >= nextIdle &&
      quality > 0 &&
      (opening || (!g.cast && !g.cues.length && !g.marker && g.time > 1.5 && g.velocity.lengthSq() < 0.1))
    ) {
      nextIdle = now + 1350
      void preload(idle.shift()!)
    }
    const max = quality === 0 ? 2 : 3
    for (const play of collect(g, opening).slice(-max)) {
      const id = play.id
      const kit = loaded.get(id)
      if (!kit) {
        void preload(id)
        continue
      }
      try {
        kit.update(play, camera)
        loaded.delete(id)
        loaded.set(id, kit)
        active.push(kit)
        playing.set(id, play)
      } catch (e) {
        failed(id, e)
      }
    }
    trim()
    return playing
  }
  function draw(target: T.RenderTarget) {
    if (!active.length) return
    const saved = renderer.getRenderTarget(),
      clear = renderer.autoClear
    const mrt = renderer.getMRT()
    try {
      renderer.setMRT(null)
      renderer.setRenderTarget(target)
      renderer.autoClear = false
      for (const kit of active) {
        try {
          renderer.render(kit.scene, kit.camera)
        } catch (e) {
          failed(kit.id, e)
        }
      }
    } finally {
      renderer.autoClear = clear
      renderer.setRenderTarget(saved)
      renderer.setMRT(mrt)
    }
  }
  function light(focus: T.PointLight) {
    illuminate(
      focus,
      active.map((kit) => kit.light),
    )
    return attenuation(playing.values())
  }
  return { light, available, prepare, draw, preload, loaded, requests, errors, playing, small }
}

// All effects test against real terrain and character depth. They feed the same
// HDR color target before bloom, rather than sampling a finished LDR picture.
export class WorldPass extends T.PassNode {
  after?: (target: T.RenderTarget) => void
  override updateBefore(frame: T.NodeFrame) {
    const result = super.updateBefore(frame)
    this.after?.(this.renderTarget)
    return result
  }
}
