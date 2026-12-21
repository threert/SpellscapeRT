import { expand } from './desktop-data.ts'
import { spawnSync } from 'node:child_process'
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import project from '../threert.json' with { type: 'json' }

const [target = 'play', ...extra] = process.argv.slice(2)
const root = resolve(import.meta.dirname, '..')
const sdk = resolve(process.env.THREERT_DIR || join(root, '../ThreeRT'))
const cli = join(sdk, 'cli/threert.ts')
const desktop = join(
  root,
  target === 'effects' ? '.threert/effects' : target === 'tour' ? '.threert/tour' : '.threert/desktop',
)
const exe = join(desktop, process.platform === 'win32' ? 'threert-hybrid.exe' : 'threert-hybrid')
const out = join(root, '.threert/package')
function run(file: string, args: string[]) {
  const result = spawnSync(file, args, { cwd: root, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) throw Error('ThreeRT exited with ' + (result.status ?? result.signal))
}
if (!existsSync(cli)) throw Error('Set THREERT_DIR to the ThreeRT SDK checkout. See README.md.')
if (target === 'package') {
  run(process.execPath, [cli, 'package', '--project', root])
  const plan = JSON.parse(readFileSync(join(out, 'files.json'), 'utf-8'))
  for (const key of ['id', 'version', 'build', 'renderer', 'hybrid', 'resolution'] as const)
    assert.deepEqual(plan[key], project[key])
  for (const [name, meta] of Object.entries(plan.files) as [string, { sha256: string; bytes: number }][]) {
    const bytes = readFileSync(join(out, name))
    assert.equal(bytes.length, meta.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), meta.sha256)
  }
  assert.equal(plan.modules[plan.entry].length, readFileSync(join(out, plan.entry), 'utf8').length)
  console.log('Verified all ' + Object.keys(plan.files).length + ' package files.')
} else if (['desktop', 'play', 'capture', 'tour', 'effects'].includes(target)) {
  run(process.execPath, [
    cli,
    'build',
    'desktop',
    '--renderer',
    'hybrid',
    '--project',
    root,
    '--html',
    project.html,
    '--bundler',
    'esbuild',
    '--out',
    desktop,
    ...(target === 'effects'
      ? ['--entry', 'tests/effects.scene.ts']
      : target === 'tour'
        ? ['--entry', 'tests/native.scene.ts']
        : target === 'desktop'
          ? extra
          : []),
  ])
  expand(desktop)
  if (target === 'effects') {
    const folder = join(root, 'output', 'vfx')
    mkdirSync(folder, { recursive: true })
    const sample = readFileSync(join(desktop, 'sample.js'), 'utf8')
    const ids = [
      'hole',
      'qi',
      'blade',
      'scan',
      'rift',
      'ex',
      'court',
      'bloom',
      'blast',
      'thunder',
      'eye',
      'field',
      'sword',
    ]
    const failed = []
    for (const id of extra.length ? extra : ids) {
      assert(ids.includes(id), 'Unknown VFX ' + id)
      const file = join(desktop, 'check.js')
      writeFileSync(file, 'globalThis.__spell=' + JSON.stringify(id) + ';\n' + sample)
      const result = spawnSync(
        exe,
        [
          '--script',
          file,
          '--size',
          '1280x720@1',
          '--frames',
          '8',
          '--shot',
          join(folder, id + '.png'),
          '--timeout',
          '180',
        ],
        {
          cwd: desktop,
          encoding: 'utf8',
          maxBuffer: 8 * 1024 ** 2,
          env: { ...process.env, THREERT_STORAGE_DIR: join(desktop, 'test-state') },
        },
      )
      const output = result.stdout + '\n' + result.stderr
      writeFileSync(join(folder, id + '.log'), output)
      const status = output.split('\n').find((s) => s.includes('Spellscape VFX ' + id + ' ready'))
      if (
        !status ||
        result.error ||
        result.status !== 0 ||
        /validation error|uncaptured error/i.test(output)
      ) {
        failed.push(id)
        console.error('Failed ' + id + ' · ' + output.slice(-410))
      } else console.log(status)
    }
    assert.deepEqual(failed, [], 'Check the renderer logs in output/vfx')
  }
  if (target === 'tour') {
    const res = spawnSync(
      exe,
      ['--offscreen-bench', '--size', '1440x810@1', '--frames', '450', '--timeout', '420', ...extra],
      {
        cwd: root,
        encoding: 'utf8',
        env: { ...process.env, THREERT_STORAGE_DIR: join(desktop, 'test-state') },
      },
    )
    const output = res.stdout + '\n' + res.stderr
    mkdirSync(join(root, 'output'), { recursive: true })
    const file = join(root, 'output/tour.log')
    writeFileSync(file, output)
    console.log(
      output
        .split('\n')
        .filter((s) => s.includes('Spellscape') || s.includes('[hybrid]'))
        .join('\n'),
    )
    assert(
      !res.error && res.status === 0 && output.includes('Spellscape native tour complete'),
      'See ' + file + '\n' + output.slice(-900),
    )
    const result = output.match(/\[offscreen-us\] (\[.+\])/)
    if (result) {
      const frames = JSON.parse(result[1]) as number[]
      for (let i = 0; i < 5; i++) {
        const span = frames.slice(i * 90 + 10, i * 90 + 90).sort((a, b) => a - b)
        console.log(
          'World ' +
            (i + 1) +
            ' · median ' +
            (span[40] / 1000).toFixed(1) +
            'ms · p95 ' +
            (span[75] / 1000).toFixed(1) +
            'ms',
        )
      }
    }
  }
  if (target === 'play') run(exe, ['--window', '--live', '--size', '1440x810@1', ...extra])
  if (target === 'capture') {
    mkdirSync(join(root, 'output'), { recursive: true })
    run(exe, [
      '--shot',
      join(root, 'output/threert.png'),
      '--size',
      '1280x720@1',
      '--frames',
      '12',
      '--timeout',
      '420',
      ...extra,
    ])
  }
} else throw Error('Expected desktop, play, package, tour, effects or capture')
