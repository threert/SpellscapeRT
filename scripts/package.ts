// Build the files consumed by the ThreeRT v1 package loader. Native shells
// already own the renderer and TSL registry. Bundling a second copy would
// give the scene a different set of constructors from the host's renderer.
import { build } from 'esbuild'
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile, readdir, copyFile, cp, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import project from '../threert.json' with { type: 'json' }

const root = resolve(import.meta.dirname, '..')
const out = join(root, '.threert', 'package')
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')
const header = ['name', 'id', 'version', 'build', 'input', 'renderer', 'resolution', 'hybrid'] as const
async function files(dir: string, prefix = '') {
  const entries: Record<string, { bytes: number; sha256: string }> = {}
  for (const child of (await readdir(dir, { withFileTypes: true })).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    const path = join(dir, child.name),
      key = prefix + child.name
    if (key === 'files.json') continue
    if (child.isDirectory()) Object.assign(entries, await files(path, key + '/'))
    else if (child.isFile()) {
      const data = await readFile(path)
      entries[key] = { bytes: data.length, sha256: hash(data) }
    } else throw new Error('Unsupported asset ' + key)
  }
  return entries
}
async function bundle() {
  await rm(out, { recursive: true, force: true })
  await mkdir(out, { recursive: true })
  const meta = await build({
    absWorkingDir: root,
    entryPoints: [project.entry],
    outfile: join(out, 'game.js'),
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    bundle: true,
    metafile: true,
    plugins: [
      {
        name: 'host-renderer',
        setup(api) {
          api.onResolve({ filter: /^three(\/(webgpu|tsl))?$/ }, ({ path }) => ({
            namespace: 'host',
            path: path === 'three/tsl' ? 'TSL' : 'THREE',
          }))
          api.onLoad({ filter: /.*/, namespace: 'host' }, ({ path }) => ({
            contents: `module.exports = globalThis.${path}`,
          }))
        },
      },
    ],
  })
  assert(
    Object.values(meta.metafile.outputs).every((o) => o.imports.length === 0),
    'Native modules must be self-contained',
  )
  assert(
    !Object.keys(meta.metafile.inputs).some((path) => path.includes('three/build/')),
    'Duplicate renderer',
  )
  await copyFile(join(root, project.html), join(out, 'index.html'))
  await cp(join(root, project.assets), join(out, 'assets'), { recursive: true })
  const index = await files(out)
  const code = await readFile(join(out, 'game.js'), 'utf8')
  const manifest = {
    format: 1,
    ...Object.fromEntries(header.map((key) => [key, project[key]])),
    entry: 'game.js',
    html: 'index.html',
    modules: { 'game.js': { sha256: index['game.js'].sha256, length: code.length, edits: [] } },
    files: index,
  }
  await writeFile(join(out, 'files.json'), JSON.stringify(manifest, null, 2) + '\n')
}
async function verify() {
  const plan = JSON.parse(await readFile(join(out, 'files.json'), 'utf8'))
  for (const key of header) assert.deepEqual(plan[key], project[key])
  assert.equal(plan.format, 1)
  assert.equal(plan.entry, 'game.js')
  assert.equal(plan.html, 'index.html')
  assert.deepEqual(plan.files, await files(out))
  const code = await readFile(join(out, plan.entry), 'utf8')
  assert(code.includes('globalThis.THREE') && code.includes('globalThis.TSL'))
  assert.deepEqual(plan.modules[plan.entry], {
    sha256: plan.files[plan.entry].sha256,
    length: code.length,
    edits: [],
  })
  console.log(
    'ThreeRT package verified · ' +
      Object.keys(plan.files).length +
      ' files · ' +
      plan.files[plan.entry].bytes +
      ' bytes of code',
  )
}
// The regular site separates the JS for caching. An optional single HTML
// file embeds the same module so a desktop browser can also open it offline.
async function standalone(site: string) {
  const page = await readFile(join(site, 'index.html'), 'utf8')
  const scripts = [
    ...page.matchAll(/<script\s+type="module"[^>]*\bsrc="\.\/(assets\/[\w.-]+\.js)"[^>]*><\/script>/g),
  ]
  assert.equal(scripts.length, 1, 'Expected a single Vite module')
  const [tag, path] = scripts[0]
  const code = await readFile(join(site, path), 'utf8')
  const license = await readFile(join(root, 'LICENSE'), 'utf8')
  const notice = await readFile(join(root, 'src/assets/credits.txt'), 'utf8')
  const inline = code.replace(/<\/script/gi, (match) => match.replace('/', '\\/'))
  const folderOfPacks = join(out, 'assets/vfx')
  const streams: string[] = []
  for (const name of (await readdir(folderOfPacks)).sort()) {
    assert(/^[a-zA-Z]+\.bin$/.test(name))
    const bytes = await readFile(join(folderOfPacks, name))
    streams.push(
      '<script type="application/octet-stream" id="vfx-' +
        name.slice(0, -4) +
        '">' +
        bytes.toString('base64') +
        '</script>',
    )
  }
  const file = page
    .replace(tag, () => '<script type="module">\n' + inline + '\n</script>')
    .replace('</body>', () => streams.join('\n') + '\n</body>')
  const folder = join(root, 'output')
  await mkdir(folder, { recursive: true })
  await writeFile(
    join(folder, 'SpellscapeRT.html'),
    file + '\n<!--\n' + license + '\n' + notice + '\n-->\n',
  )
}
if (!process.argv.includes('--verify')) await bundle()
await verify()
if (process.argv.includes('--site')) {
  const site = join(root, 'dist')
  await standalone(site)
  await cp(out, join(site, 'threert/v1'), { recursive: true })
  for (const name of ['LICENSE', 'threert.json']) await copyFile(join(root, name), join(site, name))
  await mkdir(join(site, 'docs'), { recursive: true })
  await copyFile(join(root, project.poster), join(site, project.poster))
  await copyFile(join(root, 'src/assets/credits.txt'), join(site, 'THIRD_PARTY.txt'))
  await writeFile(join(site, '.nojekyll'), '')
}
