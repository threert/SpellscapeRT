import type * as T from 'three/webgpu'
import type { AuthoredEffect } from '@threert/vfx/webgpu'
import type { Sample } from '../../src/fx/media.ts'

export type Frame = Sample & { camera: T.PerspectiveCamera; source: boolean }
export interface Track {
  id: string
  root: T.Group
  scene: T.Scene
  camera: T.PerspectiveCamera
  renderer: T.WebGPURenderer
  duration: number
  release: number
  samples: Sample[]
  at(t: number): Sample
  state: Record<string, unknown>
  params: Record<string, number>
  seed: number
}
export type Skill = { draw(frame: Frame): void; dispose(): void }
export type Cast = {
  parameters: ReadonlyArray<{ id: string; value: number }>
  create(host: Track): Promise<Skill>
}
type Live = {
  playback: 'player'
  create(host: Track): AuthoredEffect
}
export const eye: Cast,
  hole: Cast,
  blast: Cast,
  qi: Cast,
  field: Cast,
  court: Cast,
  bloom: Cast,
  scan: Cast,
  rift: Cast,
  ex: Cast,
  blade: Cast,
  sword: Cast,
  thunder: Cast
export const holeLite: Live, thunderLite: Live, qiLite: Live, bladeLite: Live
export const fieldLite: {
  playback: 'frame'
  create(host: Track): { object: T.Object3D; update(frame: { time: number }): void; dispose(): void }
}
