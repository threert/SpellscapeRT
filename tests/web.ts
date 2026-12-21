import { strict as assert } from 'node:assert'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, type Page } from 'playwright'
import { preview } from 'vite'
import { build } from 'esbuild'
import sharp from 'sharp'
import type { Game } from '../src/game/game.ts'
import type { Stage } from '../src/art/stage.ts'
import type { App } from '../src/ui/state.ts'

declare global {
  interface Window {
    g: Game
    s: Stage
    app: App
  }
}
const root = resolve(import.meta.dirname, '..')
const screenshots = join(root, 'output', 'web')
await mkdir(screenshots, { recursive: true })
const server = process.env.SPELLSCAPE_URL
  ? undefined
  : await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const base = process.env.SPELLSCAPE_URL || server!.resolvedUrls!.local[0]
const browser = await chromium.launch({
  headless: true,
  channel: process.env.BROWSER_CHANNEL || (existsSync(chromium.executablePath()) ? 'chromium' : 'chrome'),
  args: [
    '--enable-gpu',
    '--enable-unsafe-webgpu',
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
    '--disable-renderer-backgrounding',
  ],
})
const problems: string[] = []
function listen(page: Page) {
  page.on('pageerror', (e) => {
    console.error(e)
    problems.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      problems.push(m.text().slice(0, 200))
      console.error(m.text().slice(0, 200))
    }
  })
  page.setDefaultTimeout(25000)
}
async function shot(page: Page, name: string) {
  const image = await page.screenshot({ path: join(screenshots, name + '.png') })
  const result = await sharp(image).resize(128).stats()
  assert(
    result.channels.some((c) => c.stdev > 14),
    name + ' is empty',
  )
  console.log('✓ ' + name)
}
async function open(page: Page, query: string) {
  await page.goto(base + '?test=1&' + query)
  await page.locator('body[data-ready]').waitFor({ timeout: 60000 })
  await page.waitForFunction(() => window.s.renderer.info.render.drawCalls > 0)
  console.log(await page.evaluate(() => window.s.backend), page.viewportSize())
}
async function keyboard() {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1280, height: 720 } })
  listen(page)
  const press = (k: string) => page.keyboard.press(k),
    down = (k: string) => page.keyboard.down(k),
    up = (k: string) => page.keyboard.up(k)
  const click = (key: string) =>
    page
      .locator('[data-action="' + key + '"]:visible')
      .first()
      .click()
  const hold = async (k: string, ms = 180) => {
    await down(k)
    await page.waitForTimeout(ms)
    await up(k)
  }
  await open(page, 'intro=1')
  await shot(page, '01-opening')
  await click('lang-en')
  assert.equal(await page.locator('h1').textContent(), 'Spellscape')
  await press('F9')
  assert.equal(await page.locator('html').getAttribute('lang'), 'ja')
  await press('ArrowRight')
  await page.waitForFunction(() => window.s.current?.world === 2)
  await press('Enter')
  await page.waitForFunction(() => window.s.current?.world === 4)
  await press('F9')
  await click('next')
  await page.waitForFunction(() => window.g.time > 0.6)
  await shot(page, '02-orbit')
  await press('h')
  await down('Tab')
  await page.mouse.down({ button: 'right' })
  await page.locator('[data-skill="gates"]').waitFor()
  await shot(page, '03-chords')
  await page.mouse.up({ button: 'right' })
  await up('Tab')
  await press('h')
  await down('w')
  await page.waitForFunction(() => window.g.at.z < 11.5)
  await up('w')
  await press('l')
  await down('4')
  await page.waitForFunction(() => window.g.charge > 0.45)
  await shot(page, '04-charging')
  await up('4')
  await page.waitForFunction(() => window.g.effects.some((e) => e.art === 'hole' && e.age > 1.5))
  await shot(page, '05-hole')
  await press('l')
  await hold('x')
  await down('Tab')
  await down('2')
  await press('r')
  await up('2')
  await up('Tab')
  assert(await page.evaluate(() => window.g.atlas.seals.has(0)))
  await press('j')
  await shot(page, '06-atlas')
  await click('pin-1')
  await press('l')
  await press('y')
  assert.equal(await page.evaluate(() => window.g.enemies.length), 96)
  await hold('2', 375)
  await page.waitForFunction(() => window.g.kills > 0)
  await shot(page, '07-hunt')
  await press('y')
  await page.waitForFunction(() => window.g.reel.frames.length > 38)
  await press('p')
  await press('Space')
  await press('3')
  await press('-')
  assert.deepEqual(
    await page.evaluate(() => [window.g.reel.paused, window.g.reel.camera, window.g.reel.speed]),
    [true, 2, 0.5],
  )
  await shot(page, '08-replay')
  await click('camera')
  await click('speed')
  assert.deepEqual(await page.evaluate(() => [window.g.reel.camera, window.g.reel.speed]), [3, 0.25])
  await click('P')
  assert(!(await page.evaluate(() => window.g.reel.playing)))
  await press('l')
  await press('k')
  await page.mouse.click(640, 360)
  await page.waitForFunction(() => window.g.energy > 0)
  await shot(page, '09-sword')
  await page.evaluate(() => document.exitPointerLock?.())
  await press('k')
  await press('u')
  await press('o')
  await press(']')
  assert.deepEqual(await page.evaluate(() => [window.s.quality, window.s.scale]), [0, 0.6])
  await press('F6')
  await press('F6')
  await press('F7')
  await press('F7')
  await press('F7')
  for (let i = 1; i < 5; i++) {
    await press('t')
    await page.waitForFunction((w) => window.s.current?.world === w && window.g.clock > 0.65, i)
    await shot(page, 'realm-' + i)
    if (i === 2) {
      await down('Tab')
      await press('0')
      await up('Tab')
      await page.waitForFunction(() => window.g.isle && window.g.isle.age > 1.2)
      await down('Tab')
      await page.mouse.down({ button: 'right' })
      await press('Space')
      assert(await page.evaluate(() => !!window.g.pilot))
      await press('0')
      await page.mouse.up({ button: 'right' })
      await up('Tab')
      await page.waitForFunction(() => !window.g.isle)
    }
    if (i === 3) {
      await press('g')
      await click('tab-1')
      await page.locator('[data-channel=exposure]').fill('0.39')
      await click('store')
      await click('reset')
      assert.equal(await page.evaluate(() => window.s.grades[3].exposure), 0)
      await click('recall')
      assert.equal(await page.evaluate(() => window.s.grades[3].exposure), 0.39)
      await shot(page, '10-light')
      await press('g')
    }
  }
  await press('t')
  await press('Shift+h')
  assert.equal(await page.evaluate(() => window.app.prologue), 0)
  await press('Backspace')
  assert.equal(await page.evaluate(() => window.app.prologue), -1)
  assert.equal(await page.evaluate(() => window.app.audio.muted), false)
  await open(page, 'world=3')
  assert.deepEqual(
    await page.evaluate(() => [
      window.app.prologue,
      window.g.atlas.seals.has(0),
      window.s.grades[3].exposure,
    ]),
    [-1, true, 0.39],
  )
  await page.close()
}
async function touch() {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    locale: 'en-US',
  })
  listen(page)
  await open(page, 'touch=1&intro=1')
  await page.locator('[data-action=skip]').tap()
  await page.locator('#stick').waitFor()
  await shot(page, '11-touch')
  const tap = (key: string) =>
    page
      .locator('[data-action="' + key + '"]:visible')
      .first()
      .tap()
  await tap('cycle')
  await page.locator('[data-skill=tower]').tap()
  assert(await page.evaluate(() => window.g.objects.some((b) => b.kind === 'tower')))
  const box = await page.locator('#stick').boundingBox()
  assert(box)
  const cdp = await page.context().newCDPSession(page)
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x, y, id: 1 },
      { x: 290, y: 310, id: 2 },
    ],
  })
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { x, y: y - 36, id: 1 },
      { x: 350, y: 380, id: 2 },
    ],
  })
  await page.waitForFunction(() => window.g.at.z < 12 && Math.abs(window.g.yaw) > 0.03)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForFunction(() => window.g.moveY === 0)
  await page.setViewportSize({ width: 844, height: 390 })
  await tap('cycle')
  await shot(page, '12-landscape')
  await tap('H')
  await tap('J')
  await shot(page, '13-touch-book')
  await page.close()
}
async function reel() {
  const page = await browser.newPage({ viewport: { width: 1152, height: 648 } })
  listen(page)
  await open(page, 'intro=1&lang=zh')
  await page.locator('button[data-action=showcase]').click()
  await page.waitForFunction(
    () =>
      window.app.demo?.id === 'hole' && window.s.vfx.playing.has('hole') && window.app.demo.game.time > 2,
    undefined,
    { timeout: 60000 },
  )
  await page.keyboard.press('p')
  const paused = await page.evaluate(() => window.app.demo!.game.time)
  await shot(page, '16-reel')
  assert.equal(await page.evaluate(() => window.app.demo!.game.time), paused)
  await page.keyboard.press('m')
  await page.keyboard.press('n')
  await page.waitForFunction(() => {
    const bus = window.app.audio.mix
    return bus && bus.music.gain.value === 0 && bus.effects.gain.value === 0
  })
  await page.keyboard.press('m')
  await page.keyboard.press('n')
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction(
    () => window.app.demo?.id === 'qi' && window.s.vfx.playing.has('qi'),
    undefined,
    { timeout: 60000 },
  )
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.app.demo!.game.time < 1.2)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.app.active())
  assert.equal(await page.evaluate(() => window.g.cues.length), 0)
  assert.equal(await page.evaluate(() => window.app.audio.audible), true)
  await page.keyboard.press('Shift+j')
  assert.equal(await page.evaluate(() => window.app.demo?.id), 'hole')
  await page.keyboard.press('F3')
  assert(await page.evaluate(() => window.app.active()))
  await page.close()
}

async function offline() {
  const file = join(root, 'output', 'SpellscapeRT.html')
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 960, height: 540 },
    locale: 'ja-JP',
  })
  listen(page)
  const requests: string[] = []
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url())
  })
  await page.goto(pathToFileURL(file).href + '?test=1&play=1')
  await page.locator('body[data-ready]').waitFor({ timeout: 60000 })
  await page.keyboard.press('t')
  await page.waitForFunction(() => window.g.world === 1 && window.g.clock > 0.9)
  await page.keyboard.press('7')
  await page.waitForFunction(() => window.g.shots.length > 0)
  assert.equal(await page.evaluate(() => window.app.c.lang), 'ja')
  await page.evaluate(() => window.s.vfx.preload('hole'))
  assert.deepEqual(await page.evaluate(() => [...window.s.vfx.errors]), [])
  assert(await page.evaluate(() => window.s.vfx.loaded.has('hole')))
  assert.deepEqual(requests, [])
  await shot(page, '15-offline')
  await page.close()
}

async function packaged() {
  // The native package must also boot with the stock r187 API. Supply the
  // host globals and load exactly the bytes from files.json, without Vite.
  const host = await build({
    stdin: {
      contents:
        "import * as THREE from 'three/webgpu';import * as TSL from 'three/tsl';Object.assign(window,{THREE,TSL})",
      resolveDir: root,
    },
    write: false,
    bundle: true,
    minify: true,
    target: 'es2022',
  })
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  listen(page)
  const packageBase = base + 'threert/v1/'
  const plan = await (await page.request.get(packageBase + 'files.json')).json()
  assert.equal(plan.id, 'app.threert.spellscape')
  const files = new Map<string, Buffer>()
  for (const [name, info] of Object.entries(plan.files) as [string, { sha256: string; bytes: number }][]) {
    assert(
      ['game.js', 'index.html', 'assets/credits.txt'].includes(name) ||
        /^assets\/vfx\/[a-zA-Z]+\.bin$/.test(name),
    )
    const res = await page.request.get(packageBase + name)
    assert(res.ok(), name + ' missing')
    const bytes = await res.body()
    assert.equal(info.sha256, createHash('sha256').update(bytes).digest('hex'))
    assert.equal(info.bytes, bytes.length)
    files.set(name, bytes)
  }
  assert.equal([...files.keys()].filter((k) => k.endsWith('.bin')).length, 18)
  const html = files.get('index.html')!.toString('utf8')
  assert.equal(plan.modules['game.js'].length, files.get('game.js')!.toString('utf8').length)
  await page.route(packageBase + 'index.html*', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: html.replace(
        '</body>',
        '<script src="./host.js"></script><script type="module" src="./game.js"></script></body>',
      ),
    }),
  )
  await page.route(packageBase + 'host.js', (r) =>
    r.fulfill({ contentType: 'application/javascript', body: Buffer.from(host.outputFiles[0].contents) }),
  )
  await page.goto(packageBase + 'index.html?play=1&gl=1&test=1')
  await page.locator('body[data-ready]').waitFor({ timeout: 60000 })
  assert.equal(await page.evaluate(() => window.s.backend), 'WebGL 2')
  await page.evaluate(() => window.s.vfx.preload('qi'))
  await page.keyboard.down('1')
  await page.waitForFunction(() => window.s.vfx.playing.get('qi')?.holding && window.g.charge > 0.53)
  await page.keyboard.up('1')
  await shot(page, '14-package-webgl')
  await page.close()
}
try {
  await keyboard()
  await touch()
  await reel()
  await packaged()
  if (!process.env.SPELLSCAPE_URL) await offline()
  assert.deepEqual(problems, [])
  console.log('Keyboard, pointer chords, touch, persistence and package OK')
} finally {
  await browser.close()
  await server?.close()
}
