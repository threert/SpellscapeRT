// Record actual frames from the browser build. The simulation and the sound
// scheduler use the frame number, so a slow readback never changes a shot.
import { chromium } from 'playwright'
import { preview } from 'vite'
import { existsSync } from 'node:fs'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import sharp from 'sharp'
import { strict as assert } from 'node:assert'

const root = resolve(import.meta.dirname, '..')
const folder = join(root, 'output', 'film')
const rate = 30,
  hz = 48000
// Single uninterrupted 32-bar performance, cut on multiples of half a bar.
// Key, trim in seconds, frames at 30 fps. Use the playable reel's controls.
const plan: [string, number, number][] = [
  ['', 0, 75],
  ['6', 0.56, 75],
  ['1', 0.7, 75],
  ['3', 1.06, 75],
  ['2', 0.51, 100],
  ['5', 0.65, 125],
  ['B', 0.52, 125],
  ['F', 0.075, 75],
  ['R', 0.11, 125],
  ['7', 0.075, 175],
  ['8', 0.23, 125],
  ['V', 0.58, 125],
  ['4', 0.61, 200],
  ['K', 0.055, 125],
]
const takes = plan.map((t) => t[2])
const total = takes.reduce((a, b) => a + b)
const board = process.argv.includes('--board')
const encode = process.argv.includes('--encode')
const lang = process.env.FILM_LANG || 'zh'
const width = board ? 768 : 1920,
  height = (width * 9) / 16
const framePath = (n: number) => join(folder, String(n).padStart(5, '0') + '.jpg')
const sound = join(folder, 'score.f32')
await mkdir(folder, { recursive: true })

declare global {
  interface Window {
    score: OfflineAudioContext
    frameIndex: number
  }
}

async function simulate({ key, trim, f, n }: { key: string; trim: number; f: number; n: number }) {
  const { app, s } = window
  window.frameIndex = n
  if (!f) {
    if (key) {
      if (!app.demo) {
        app.action('showcase')
        app.action('F1')
      }
      app.action(key)
      const demo = app.demo!
      await s.vfx.preload(demo.id)
      while (demo.game.time < trim - 1e-6) demo.tick(Math.min(1 / 60, trim - demo.game.time))
    } else await s.vfx.preload('hole')
    if (s.vfx.errors.size) throw Error(JSON.stringify([...s.vfx.errors]))
    await new Promise(requestAnimationFrame)
  }
  app.render(1 / 30)
  if (app.audio.muted || s.vfx.errors.size) throw Error('Render or sound failure at frame ' + n)
  await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))
}
async function shoot() {
  const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
  const browser = await chromium.launch({
    headless: true,
    channel: process.env.BROWSER_CHANNEL || (existsSync(chromium.executablePath()) ? 'chromium' : 'chrome'),
    args: [
      '--enable-gpu',
      '--enable-unsafe-webgpu',
      '--ignore-gpu-blocklist',
      '--disable-renderer-backgrounding',
    ],
  })
  const page = await browser.newPage({
    viewport: { width, height },
    locale: lang === 'zh' ? 'zh-CN' : 'en-US',
  })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  try {
    await page.goto(server.resolvedUrls!.local[0] + '?intro=1&test=1&lang=' + lang)
    await page.locator('body[data-ready]').waitFor({ timeout: 60000 })
    await page.evaluate(
      async ({ total, hz, rate }) => {
        await window.s.renderer.setAnimationLoop(null)
        // OfflineAudioContext schedules the very same oscillators and percussion
        // as normal play. Advance its scheduling clock in lockstep with the game.
        window.score = new OfflineAudioContext(2, (total * hz) / rate, hz)
        window.frameIndex = 0
        Object.defineProperties(window.score, {
          currentTime: { get: () => window.frameIndex / rate },
          state: { value: 'running' },
        })
        Object.defineProperty(window, 'AudioContext', {
          value: function () {
            return window.score
          },
        })
        window.app.audio.unlock()
        if (!window.app.audio.mix) throw Error('Audio graph is unavailable')
      },
      { total, hz, rate },
    )
    const cells: { input: Buffer; left: number; top: number }[] = []
    let n = 0
    for (const [i, length] of takes.entries()) {
      for (let f = 0; f < length; f++, n++) {
        await page.evaluate(simulate, { key: plan[i][0], trim: plan[i][1], f, n })
        if (board && ![0.07, 0.27, 0.5, 0.7, 0.9].some((t) => f === Math.floor(t * length))) continue
        const image = await page.screenshot({ type: 'jpeg', quality: 95, timeout: 30000 })
        if (board) {
          cells.push({
            input: await sharp(image).resize(254, 143).toBuffer(),
            left: (cells.length % 5) * 256,
            top: i * 145,
          })
        } else await writeFile(framePath(n), image)
        if (errors.length) throw Error(errors[0])
      }
      console.log('Take ' + (i + 1) + ' / ' + takes.length + ' at ' + (n / rate).toFixed(1) + ' seconds')
    }
    if (board) {
      await sharp({
        create: { width: 1280, height: takes.length * 145, channels: 3, background: '#10151c' },
      })
        .composite(cells)
        .jpeg({ quality: 91 })
        .toFile(join(folder, 'board.jpg'))
    }
    const encoded = await page.evaluate(async () => {
      const music = await window.score.startRendering()
      const left = music.getChannelData(0),
        right = music.getChannelData(1)
      const frames = new Float32Array(music.length * 2)
      let max = 0
      for (let i = 0; i < music.length; i++) {
        frames[2 * i] = left[i]
        frames[2 * i + 1] = right[i]
        max = Math.max(max, Math.abs(left[i]))
      }
      const data = new Uint8Array(frames.buffer)
      let text = ''
      for (let i = 0; i < data.length; i += 16384)
        text += String.fromCharCode(...data.subarray(i, i + 16384))
      return { data: btoa(text), max }
    })
    assert(encoded.max > 0.15 && encoded.max < 1, 'Missing or clipped soundtrack · ' + encoded.max)
    console.log('Audio peak ' + encoded.max.toFixed(3))
    await writeFile(board ? join(folder, 'board.f32') : sound, Buffer.from(encoded.data, 'base64'))
  } finally {
    await browser.close()
    await server.close()
  }
}
if (!encode) await shoot()
if (!board) {
  const duration = total / rate
  const out = join(root, 'output', 'SpellscapeRT.mp4')
  const audio = await readFile(sound)
  assert.equal(audio.length, ((total * hz) / rate) * 8)
  execFileSync(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-y',
      '-framerate',
      String(rate),
      '-i',
      join(folder, '%05d.jpg'),
      '-f',
      'f32le',
      '-ar',
      String(hz),
      '-ac',
      '2',
      '-i',
      sound,
      '-frames:v',
      String(total),
      '-vf',
      `scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,fade=in:d=0.35,fade=out:st=${duration - 0.85}:d=0.85`,
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '18',
      '-maxrate',
      '8500k',
      '-bufsize',
      '17000k',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-af',
      `volume=1.03,alimiter=limit=0.91:level=false,afade=t=out:st=${duration - 1.7}:d=1.7`,
      '-movflags',
      '+faststart',
      '-metadata',
      'title=SpellscapeRT · 术境',
      out,
    ],
    { stdio: 'inherit' },
  )
  const previewFile = join(root, 'output', 'preview.mp4')
  execFileSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      out,
      '-vf',
      'scale=1280:720',
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '21',
      '-maxrate',
      '3200k',
      '-bufsize',
      '6400k',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      previewFile,
    ],
    { stdio: 'inherit' },
  )
  console.log(out, previewFile)
}
