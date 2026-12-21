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
const takes = [72, 141, 151, 150, 138, 111, 126, 117]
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

async function simulate([take, f, n]: number[]) {
  const { g, app } = window
  window.frameIndex = n
  const start = (world: number, alt = false, zoom = 4.8, pitch = -0.15, yaw = 0) => {
    g.load(world, false)
    g.alternate = alt
    g.zoom = zoom
    g.pitch = pitch
    g.yaw = yaw
    g.updateAim()
  }
  const hold = (chord: string, at: number, length = 1) => {
    const keys = chord.split('+')
    if (f === at) for (const k of keys) g.down(k)
    if (f === at + length) for (const k of keys.reverse()) g.up(k)
  }
  switch (take) {
    case 1:
      if (f === 0) {
        app.action('skip')
        start(0, false, 4.95, -0.14, 0.14)
      }
      if (f < 47) g.look(1.2, 0)
      hold('W', 3, 16)
      hold('Y', 22)
      hold('2', 32, 38)
      if (f === 64) app.action('F1')
      hold('D', 83, 16)
      if (f >= 84) g.look(-0.82, 0.05)
      hold('1', 88, 25)
      break
    case 2:
      if (f === 0) start(1, false, 4.7, -0.12, -0.09)
      if (f < 36) g.look(-1, 0)
      hold('4', 8, 41)
      hold('A', 86, 51)
      if (f >= 86) g.look(1.65, -0.21)
      break
    case 3:
      if (f === 0) start(2, true, 5.4, -0.125, -0.12)
      hold('X', 6, 28)
      hold('Tab+2', 39, 24)
      if (f === 43) g.wheel(-300)
      hold('R', 50)
      hold('Q', 57, 30)
      hold('A', 65, 61)
      if (f >= 64) g.look(1.7, 0.95)
      hold('Tab+B', 79)
      hold('Tab+8', 109)
      break
    case 4:
      if (f === 0) start(2, true, 5.7, -0.13)
      hold('Tab+0', 6)
      if (f >= 9 && f < 45) g.look(0, -2.6)
      hold('Tab+RMB+Space', 47)
      if (f >= 47 && f < 84) g.look(-1, 6.9)
      hold('W', 48, 42)
      hold('Tab+RMB+0', 89)
      break
    case 5:
      if (f === 0) start(4, true, 4.4, -0.19, -0.2)
      hold('K', 1)
      if (f < 90) g.look(-1.67, 0)
      hold('LMB', 10, 43)
      hold('Space', 56, 1)
      hold('C', 69, 1)
      hold('RMB', 77, 1)
      break
    case 6:
      if (f === 0) start(3, false, 5.7, -0.11, 0.12)
      if (f < 40) g.look(1.18, 0)
      hold('V', 15)
      hold('Q', 42, 26)
      hold('D', 54, 15)
      if (f >= 53) g.look(-0.68, 0.67)
      break
    case 7:
      if (f === 0) start(4, false, 5.1, -0.14, -0.3)
      hold('Tab+LMB', 4)
      hold('Tab+LMB', 7)
      hold('W', 10, 105)
      hold('Q', 27, 48)
      hold('Shift', 38, 51)
      if (f < 88) g.look(-1.83, 0.32)
      break
  }
  app.render(1 / 30)
  // A WebGPU submission and a browser presentation are separate operations.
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
        await page.evaluate(simulate, [i, f, n])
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
    assert(encoded.max > 0.02, 'Missing soundtrack')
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
      `volume=1.72,alimiter=limit=0.91:level=false,afade=t=out:st=${duration - 1.7}:d=1.7`,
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
