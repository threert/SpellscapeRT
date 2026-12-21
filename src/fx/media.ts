import * as T from 'three/webgpu'
import { gunzipSync, strFromU8, unzipSync } from 'fflate'
import manifest from '../../vendor/vfx/sources.json' with { type: 'json' }

export const sources = manifest.filter((item) => !item.id.endsWith('Lite'))
declare const __SPELLSCAPE_ASSETS__: string
const prefix = typeof __SPELLSCAPE_ASSETS__ === 'string' ? __SPELLSCAPE_ASSETS__ : ''
export const fileOf = (id: string) => prefix + 'assets/vfx/' + id + '.bin'
export type Sample = {
  t: number
  hero: T.Vector3
  aim: T.Vector3
  forward: T.Vector3
  bones: Record<string, T.Vector3>
  marks: Record<string, T.Vector3>
}
type Streams = Record<string, Uint8Array>
const opened = new Map<string, { refs: number; data: Streams }>()

// The same archive is read from the site, the native package or an embedded
// script element. Never replace the application's fetch or Three.js loaders.
async function load(id: string) {
  const node = typeof document === 'undefined' ? null : document.getElementById('vfx-' + id)
  if (node) {
    const raw = node.textContent || ''
    const codec = Uint8Array as Uint8ArrayConstructor & { fromBase64?: (text: string) => Uint8Array }
    if (codec.fromBase64) return codec.fromBase64(raw)
    const bytes = atob(raw)
    const array = new Uint8Array(bytes.length)
    for (let i = 0; i < bytes.length; i++) array[i] = bytes.charCodeAt(i)
    return array
  }
  const response = await fetch(fileOf(id))
  if (!response.ok) throw Error('VFX ' + id + ' · HTTP ' + response.status)
  return new Uint8Array(await response.arrayBuffer())
}
export async function decode(bytes: Uint8Array) {
  // The desktop SDK build stores the inner archive on disk. Streaming gzip
  // handles site downloads, embedded offline packs and full ThreeRT hosts.
  if (bytes[0] === 31 && bytes[1] === 139) {
    if (typeof DecompressionStream !== 'undefined') {
      const source = new Response(exact(bytes)).body!
      const plain = source.pipeThrough(new DecompressionStream('gzip'))
      bytes = new Uint8Array(await new Response(plain).arrayBuffer())
    } else bytes = gunzipSync(bytes)
  }
  return unzipSync(bytes)
}
function data(path: string) {
  const cut = path.indexOf('/')
  const item = opened.get(path.slice(0, cut))?.data[path.slice(cut + 1)]
  if (!item) throw Error('Unknown VFX resource ' + path)
  return item
}
function exact(bytes: Uint8Array): ArrayBuffer {
  return bytes.byteLength === bytes.buffer.byteLength ? (bytes.buffer as ArrayBuffer) : bytes.slice().buffer
}
export async function binary(path: string) {
  return exact(data(path))
}
export async function fetchAsset(path: string) {
  const bytes = data(path)
  return {
    ok: true,
    status: 200,
    arrayBuffer: async () => exact(bytes),
    json: async () => JSON.parse(strFromU8(bytes)),
  }
}
export function makeTexture(bytes: Uint8Array) {
  const info = new DataView(bytes.buffer, bytes.byteOffset, 8)
  const width = info.getUint32(0, true),
    height = info.getUint32(4, true)
  if (width * height * 4 + 8 !== bytes.byteLength) throw Error('Invalid VFX texture')
  const map = new T.DataTexture(bytes.subarray(8), width, height)
  map.flipY = false
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}
export class PackLoader {
  async loadAsync(path: string) {
    return makeTexture(data(path))
  }
}
export function readSamples(streams: Streams) {
  const { names, marks }: { names: string[]; marks: string[] } = JSON.parse(
    strFromU8(streams['channels.json']),
  )
  const times = new Float32Array(exact(streams.times))
  const channels = new Uint16Array(exact(streams.channels))
  const positions = new Float32Array(exact(streams.positions))
  let index = 0,
    value = 0
  const v = () => {
    const p = new T.Vector3().fromArray(positions, value)
    value += 3
    return p
  }
  const samples = Array.from(times, (t) => {
    const s: Sample = { t, hero: v(), forward: v(), aim: v(), bones: {}, marks: {} }
    for (const name of names) s.bones[name] = v()
    const count = channels[index++]
    for (let i = 0; i < count; i++) s.marks[marks[channels[index++]]] = v()
    return s
  })
  if (index !== channels.length || value !== positions.length || !samples.length)
    throw Error('Invalid VFX track')
  function at(t: number) {
    let a = 0,
      b = samples.length - 1
    while (b - a > 1) {
      const m = (a + b) >>> 1
      if (samples[m].t <= t) a = m
      else b = m
    }
    return t - samples[a].t <= samples[b].t - t ? samples[a] : samples[b]
  }
  return { samples, at }
}
export async function withTrack<R>(
  id: string,
  create: (track: ReturnType<typeof readSamples>) => Promise<R>,
) {
  let pack = opened.get(id)
  if (!pack) {
    const decoded = await decode(await load(id))
    pack = opened.get(id) ?? { refs: 0, data: decoded }
    opened.set(id, pack)
  }
  pack.refs++
  try {
    return await create(readSamples(pack.data))
  } finally {
    if (!--pack.refs) opened.delete(id)
  }
}
