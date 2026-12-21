// Render the game's own Web Audio graph, including dynamics, in a headless
// browser. The Windows SDK preview can play this loop without Web Audio.
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { strict as assert } from 'node:assert'
import { join, resolve } from 'node:path'
import { bars, stepTime, stepsPerBar } from '../src/ui/score.ts'
import { tails } from '../src/ui/foley.ts'
import type { Cue } from '../src/game/game.ts'
import type * as mixer from '../src/ui/audio.ts'

declare global {
  interface Window {
    scoreTools: typeof mixer
  }
}

const root = resolve(import.meta.dirname, '..')
const out = join(root, 'output', 'audio')
const hz = 48000
const length = Math.round(hz * bars * stepsPerBar * stepTime)
const offset = Math.round(hz * 0.018)
await mkdir(out, { recursive: true })
const script = await build({
  entryPoints: [join(root, 'src/ui/audio.ts')],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'scoreTools',
  target: 'es2022',
})
const browser = await chromium.launch({ headless: true, channel: 'chrome' })
try {
  const page = await browser.newPage()
  await page.addScriptTag({ content: script.outputFiles[0].text })
  async function render(name: string, frames: number, skill?: Cue['skill']) {
    const take = await page.evaluate(
      async ({ hz, frames, offset, skill }) => {
        const audio = new OfflineAudioContext(2, frames + offset, hz)
        const bus = window.scoreTools.createMix(audio)
        if (skill) bus.cue({ skill, power: 1 })
        else bus.theme.schedule({ world: 0, action: 1, stopped: false }, frames / hz)
        const data = await audio.startRendering()
        const left = data.getChannelData(0),
          right = data.getChannelData(1)
        const packed = new Int16Array(2 * frames)
        let peak = 0,
          energy = 0,
          delta = 0
        const channel = (x: number) => {
          peak = Math.max(peak, Math.abs(x))
          energy += x * x
          return Math.max(-32767, Math.min(32767, Math.round(x * 32767)))
        }
        for (let i = 0; i < frames; i++) {
          const k = i + offset
          packed[2 * i] = channel(left[k])
          packed[2 * i + 1] = channel(right[k])
          delta += (left[k] - right[k]) ** 2
        }
        const bytes = new Uint8Array(packed.buffer)
        const chunks = []
        for (let i = 0; i < bytes.length; i += 12288)
          chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 12288))))
        return { peak, rms: Math.sqrt(energy / (2 * frames)), stereo: Math.sqrt(delta / frames), chunks }
      },
      { hz, frames, offset: skill ? 0 : offset, skill },
    )
    console.log(
      name,
      'peak',
      take.peak.toFixed(3),
      'RMS',
      take.rms.toFixed(3),
      'stereo',
      take.stereo.toFixed(3),
    )
    assert(take.peak < 1 && take.peak > 0.04, 'Signal out of range for ' + name)
    if (!skill) assert(take.rms > 0.05 && take.stereo > 0.012, 'Music layer missing')
    const pcm = Buffer.from(take.chunks.join(''), 'base64')
    assert.equal(pcm.length, frames * 4)
    const file = join(out, name + '.wav')
    execFileSync(
      'ffmpeg',
      ['-loglevel', 'error', '-y', '-f', 's16le', '-ac', '2', '-ar', String(hz), '-i', '-', file],
      { input: pcm },
    )
    return file
  }
  const theme = await render('Fallen-Orbit', length)
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-i',
    theme,
    '-b:a',
    '224k',
    '-metadata',
    'title=Fallen Orbit',
    '-metadata',
    'artist=ThreeRT · SpellscapeRT',
    join(out, 'Fallen-Orbit.mp3'),
  ])
  if (process.argv.includes('--effects')) {
    for (const [key, seconds] of Object.entries(tails))
      await render(key, Math.round(hz * seconds), key as Cue['skill'])
    await writeFile(join(out, 'cues.txt'), Object.keys(tails).join('\n') + '\n')
  }
} finally {
  await browser.close()
}
