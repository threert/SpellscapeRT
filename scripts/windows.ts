// Assemble a local Windows preview from a separately installed ThreeRT SDK.
// Runtime binaries and render caches stay out of the public release.
import { cp, copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { strict as assert } from 'node:assert'

const root = resolve(import.meta.dirname, '..')
const src = join(root, '.threert', 'desktop')
const win = join(root, '.threert', 'windows')
const audio = join(root, 'output', 'audio')
const app = join(win, 'app')
const stage = process.argv.includes('--stage')
assert(process.platform === 'win32' || stage, 'Run on Windows with the desktop SDK')
await mkdir(join(app, '_assets'), { recursive: true })
await mkdir(join(win, 'audio'), { recursive: true })
await cp(join(root, 'scripts/windows'), win, { recursive: true })
const sample = await readFile(join(src, 'sample.js'), 'utf8')
await writeFile(join(app, 'sample.js'), 'globalThis.__spellDesktopAudio=true;\n' + sample)
for (const file of await readdir(audio)) {
  if (file.endsWith('.wav') || file === 'cues.txt')
    await copyFile(join(audio, file), join(win, 'audio', file))
}
for (const f of await readdir(src)) {
  if (f === 'hud.js' || f === 'runtime.js' || (!stage && /\.(dll|exe|txt|ico|dat)$/i.test(f)))
    await copyFile(join(src, f), join(app, f))
}
// The file table is written by the SDK. Only copy current assets.
const files = new Set(
  [...sample.matchAll(/"[^"]*?assets\/[^"]+"\s*:\s*\[\s*"([a-f0-9]{64})"/g)].map((m) => m[1]),
)
assert(files.size > 0, 'Missing ThreeRT file table')
const raw = JSON.parse(await readFile(join(src, 'vfx-files.json'), 'utf8')) as Record<string, string>
const hashes = new Set(Object.values(raw))
for (const file of files) {
  if (!stage || !hashes.has(file)) await copyFile(join(src, '_assets', file), join(app, '_assets', file))
}
if (stage) {
  await copyFile(join(src, 'vfx-files.json'), join(win, 'vfx-files.json'))
} else {
  execFileSync('cmd.exe', ['/d', '/c', 'Build.cmd'], { cwd: win, stdio: 'inherit' })
}
console.log('Windows preview directory · ' + win)
