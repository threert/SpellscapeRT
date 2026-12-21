// Regenerate the checked-in effects solely from the public ThreeRT downloads.
// No token or checkout of the author's workspace is used.
import { createHash } from 'node:crypto'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { gzipSync, gunzipSync } from 'node:zlib'
import { strict as assert } from 'node:assert'
import { zipSync, unzipSync } from 'fflate'
import { build } from 'esbuild'
import sharp from 'sharp'
import catalog from '../vendor/vfx/sources.json' with { type: 'json' }

const root = resolve(import.meta.dirname, '..')
const cache = resolve(process.env.VFX_ARCHIVES || join(root, '.cache/vfx'))
const out = join(root, 'vendor/vfx')
const assets = join(root, 'src/assets/vfx')
const stamp = new Date(2000, 0, 1)
const trim = (p) => p.slice(p.indexOf('/') + 1)
const checksum = (bytes) => createHash('sha256').update(bytes).digest('hex')
const work = process.argv.slice(2)
await Promise.all([cache, out, assets].map((d) => mkdir(d, { recursive: true })))

async function download({ slug, sha256 }) {
  const file = join(cache, slug + '.zip')
  let data
  try {
    data = await readFile(file)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
    const response = await fetch('https://assets.threert.dev/vfx/' + slug)
    if (!response.ok) throw Error(slug + ' ' + response.status)
    data = Buffer.from(await response.arrayBuffer())
    assert.equal(checksum(data), sha256)
    await writeFile(file, data)
  }
  assert.equal(
    checksum(data),
    sha256,
    slug + ' has changed. Review the new source before updating the manifest.',
  )
  return Object.fromEntries(
    Object.entries(unzipSync(data)).map(([p, b]) => {
      assert(p.startsWith(slug + '/') && !p.includes('..'))
      return [trim(p), Buffer.from(b)]
    }),
  )
}

// Store only the spatial tracks used by the effects. The real game provides
// its own camera, character, targets, enemies, damage, world and audio.
function motion(files, id) {
  const path = 'assets/motion/' + id
  const meta = JSON.parse(files[path + '.json'])
  const positions = gunzipSync(files[path + '.bin.gz'])
  const frameData = new Float32Array(positions.buffer, positions.byteOffset, positions.length / 4)
  const rows = JSON.parse(gunzipSync(files[path + '.marks.gz']))
  const names = ['Hips', 'Head', 'RightHand', 'LeftHand', 'RightForeArm', 'LeftForeArm', 'Spine02']
  const picks = names.map((name) => meta.bones.indexOf(name) * 10 + 12)
  const tracks = new Map()
  const entries = []
  const times = []
  const vectors = []
  const add = (x, y, z) => vectors.push(x, y, z)
  for (const [index, row] of rows.entries()) {
    times.push(row.t)
    for (const p of [row.hero, row.forward, row.aim]) add(...p)
    for (const n of picks) {
      const j = meta.span * index + n
      add(frameData[j], frameData[j + 1], frameData[j + 2])
    }
    let count = 0
    for (const [name, p] of Object.entries(row.marks)) {
      if (/^(drone|dF|dU)\d+$/.test(name)) continue
      if (!tracks.has(name)) tracks.set(name, tracks.size)
      entries.push(tracks.get(name))
      count++
      add(...p)
    }
    entries.splice(entries.length - count, 0, count)
  }
  // Structure of arrays, grouped by dimension for better deflate ratios.
  return {
    'channels.json': Buffer.from(JSON.stringify({ names, marks: [...tracks.keys()] })),
    times: Buffer.from(new Float32Array(times).buffer),
    channels: Buffer.from(new Uint16Array(entries).buffer),
    positions: Buffer.from(new Float32Array(vectors).buffer),
  }
}
async function pixels(bytes, max = 512) {
  const { data, info } = await sharp(bytes)
    .resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true })
    .ensureAlpha()
    .toColourspace('srgb')
    .flip()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const header = Buffer.alloc(8)
  header.writeUInt32LE(info.width)
  header.writeUInt32LE(info.height, 4)
  assert.equal(data.length, info.width * info.height * 4)
  return Buffer.concat([header, data])
}
// A single gzip stream lets browsers decompress off the render thread.
function store(blocks) {
  return gzipSync(zipSync(blocks, { level: 0, mtime: stamp }), { level: 7 })
}
async function pack(files, id) {
  const blocks = motion(files, id)
  if (catalog.some((x) => x.id === id + 'Lite')) {
    await writeFile(join(assets, id + 'Lite.bin'), store(blocks))
  }
  for (const [p, buf] of Object.entries(files)) {
    if (!p.startsWith('assets/') || p.startsWith('assets/motion/')) continue
    const path = trim(p)
    if (id === 'hole' && /Starfall(Jet|Grain)|RawStone/.test(path)) continue
    if (id === 'sword' && /Post.bin|Bark.jpg|Grain.png|Finish.png/.test(path)) continue
    if (id === 'field' && /BHRock|VesperNoise|SwirlBed/.test(path)) continue
    if (id === 'ex' && path === 'fx/ex/atlas.bin') {
      // Avoid requiring createImageBitmap or a canvas inside a native host.
      let at = 33064 + 384 * 384 * 4
      const pieces = [buf.subarray(0, at)]
      for (let i = 0; i < 15; i++) {
        const n = buf.readUInt32LE(at)
        at += 4
        const data = n ? await pixels(buf.subarray(at, at + n)) : Buffer.alloc(0)
        const size = Buffer.alloc(4)
        size.writeUInt32LE(data.length)
        pieces.push(size, data)
        at += n
      }
      pieces.push(buf.subarray((at + 3) & ~3))
      blocks[path] = Buffer.concat(pieces)
    } else if (/\.(png|jpg)$/.test(path)) {
      const atlas = /particles|\/fx\.png|\/sky\.png/.test(path)
      blocks[path] = await pixels(buf, atlas ? 1024 : 512)
    } else {
      blocks[path] = buf[0] === 31 && buf[1] === 139 ? gunzipSync(buf) : buf
    }
  }
  const data = store(blocks)
  await writeFile(join(assets, id + '.bin'), data)
  console.log(id, Object.keys(blocks).length, 'streams', data.length, 'bytes', checksum(data).slice(0, 12))
}

function adapt(id, file, text) {
  // On some WebGPU backends fast cosine undershoots -1. A negative
  // fractional power in a few pixels spreads through the bloom mip chain.
  if (file === 'quasar.ts')
    text = text.replace(
      'pow(0.5 + 0.5 * cos(armPhase * 6.2831853), _ArmSharp)',
      'pow(max(.000001,0.5 + 0.5 * cos(armPhase * 6.2831853)), _ArmSharp)',
    )
  if (file === 'shared/cosmic/common.ts') {
    // Both cosmic casts read depth from our single HDR pass. Three creates a
    // private copy for that target. A cast evicted before its first draw still
    // points at the shared default, which belongs to the renderer.
    const clear = '    this.held.clear()'
    assert(text.includes(clear) && text.includes('depth = viewportDepthTexture()'))
    text = text.replace(
      clear,
      clear + '\n    if (this.depth.value !== this.depth.defaultFramebuffer) this.depth.value.dispose()',
    )
  }
  if (file === 'optics.ts' && id === 'qi') {
    // Change only incident light, never the scene sampled by the lens.
    text = text
      .replace('colors:mat4x4f) -> vec4f', 'colors:mat4x4f,cold:f32) -> vec4f')
      .replace('    let toPalm=', '    let base=c;\n    let toPalm=')
      .replace(
        'return vec4f(c,1.);\n}',
        'let glow=c-base;\n    return vec4f(base+mix(glow,glow.bgr,cold),1.);\n}',
      )
      .replace('      h.state.colors,', '      h.state.colors,h.state.ice,')
      .replace('    m.fragmentNode = frag', '    m.userData.screenPass=true\n    m.fragmentNode = frag')
  }
  if (file === 'index.ts' && id === 'sword') {
    // Keep our playable characters and enemies, omit the gallery's targets.
    text = text.replace('() => practice(h),', '')
  }
  if (file === 'index.ts' && id === 'thunderLite') {
    text =
      "import { stormCloud as plasma } from '../../src/fx/cloud.ts'\n" +
      text.replace(
        /const lib = wgsl\([\s\S]*?const cloud = new T\.MeshBasicNodeMaterial/,
        'const cloud = new T.MeshBasicNodeMaterial',
      )
  }
  if (file === 'assetUrl.ts')
    return 'export const assetUrl = (name:string)=>' + JSON.stringify(id + '/') + ' + name'
  if (file === 'stage/track.ts') {
    return `export { fetchAsset as fetchFile, binary as gunzip } from '../../src/fx/media.ts'`
  }
  if (file === 'stage/frontier/geometry.ts')
    text = text.replace(
      /const data = await \(native[\s\S]*?\.arrayBuffer\(\)/,
      'const data = await r.arrayBuffer()',
    )
  if (file === 'geometry.ts' && id === 'ex') {
    text = text.replace(
      /const source = new Blob[\s\S]*?tex.flipY = false/,
      `
      const tex = atlas[name] = makeTexture(new Uint8Array(bytes,offset+4,n))
      offset += n+4`,
    )
  }
  if (file === 'lens.ts' && id === 'sword') {
    text = text
      .replace(
        /const canvas = document[\s\S]*?const F =/,
        `const w=256, h=96, buf={data:new Uint8ClampedArray(w*h*4)}
    const F =`,
      )
      .replace(
        /ctx.putImageData[\s\S]*?new T\.CanvasTexture\(canvas\)/,
        `const grain=new T.DataTexture(new Uint8Array(buf.data.buffer),w,h)
      grain.needsUpdate=true
      grain.magFilter=T.LinearFilter`,
      )
  }
  if (id === 'blade' && file === 'data.ts')
    text = text.replace(
      /const packed = new Uint8Array\(binary\)[\s\S]*?const length =/,
      'const data = binary\n  const length =',
    )
  if (id === 'rift' && file === 'shared.ts')
    text = text.replace(
      /const bytes =\s+new Uint8Array\(payload\)[\s\S]*?: payload/,
      'const bytes = payload',
    )
  text = text
    .replaceAll("from './runtime.js'", "from '@threert/vfx/webgpu'")
    .replaceAll('new T.TextureLoader()', 'new PackLoader()')
  if (text.includes('assetUrl(') && !/import \{ assetUrl \}/.test(text))
    text = "import { assetUrl } from './assetUrl.ts'\n" + text
  return `import { fetchAsset as fetch, PackLoader, makeTexture } from '../../src/fx/media.ts'\n` + text
}

async function code(files, item) {
  const { id, slug } = item
  const result = await build({
    bundle: true,
    format: 'esm',
    target: 'es2022',
    write: false,
    charset: 'utf8',
    treeShaking: true,
    entryPoints: ['index.ts'],
    banner: {
      js: `// ThreeRT VFX · ${item.name} · https://vfx.threert.dev/${slug}\n// Adapted by scripts/import-vfx.mjs using the public source pack listed in sources.json.`,
    },
    plugins: [
      {
        name: 'gallery',
        setup(api) {
          api.onResolve({ filter: /.*/ }, (args) => {
            if (
              args.path.startsWith('three/') ||
              args.path.startsWith('@threert/') ||
              args.path.endsWith('src/fx/media.ts') ||
              args.path.endsWith('src/fx/cloud.ts')
            )
              return { path: args.path, external: true }
            const path = resolve('/' + args.importer, '..', args.path).slice(1)
            if (!(path in files)) throw Error(slug + ' missing import ' + path)
            return { path, namespace: 'gallery' }
          })
          api.onLoad({ filter: /.*/, namespace: 'gallery' }, (args) => ({
            contents: adapt(id, args.path, files[args.path].toString()),
            loader: 'ts',
          }))
        },
      },
    ],
  })
  await writeFile(join(out, id + '.js'), result.outputFiles[0].contents)
}
for (const item of catalog) {
  if (work.length && !work.includes(item.id)) continue
  const files = await download(item)
  await code(files, item)
  if (!item.id.endsWith('Lite') && !process.env.VFX_CODE_ONLY) await pack(files, item.id)
}
await writeFile(
  join(out, 'index.js'),
  catalog.map(({ id }) => `export * as ${id} from './${id}.js'`).join('\n') + '\n',
)
