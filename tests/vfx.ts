// Read actual floating point scene buffers before tone mapping. A few invalid
// fragments can destroy the entire bloom pyramid while normal DOM tests pass.
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { preview } from 'vite'
import { chromium } from 'playwright'
import { effects, type Spell } from '../src/game/cues.ts'
import { takes } from '../src/game/showcase.ts'

const beats: Record<Spell, number[]> = {
  hole: [0.88, 2.2, 4.26, 6.74],
  qi: [1.21, 1.88, 2.56],
  rift: [1.14, 3.21, 4.75],
  ex: [0.79, 1.2, 2.23],
  court: [0.95, 2.7, 4.4],
  bloom: [0.55, 1.8, 3.78],
  blade: [1.32, 1.95, 2.64],
  scan: [1.42, 2.29, 3.11],
  thunder: [0.75, 1.51, 2.31],
  eye: [1.03, 2.3, 4.05],
  field: [1.77, 3.11, 4.04],
  blast: [0.52, 1.6, 2.5],
  sword: [0.5, 2.93, 3.32, 4.06],
}
const root = resolve(import.meta.dirname, '..', 'output', 'checks')
const server = process.env.SPELLSCAPE_URL
  ? undefined
  : await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const base = process.env.SPELLSCAPE_URL || server!.resolvedUrls!.local[0]
const browser = await chromium.launch({
  headless: true,
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: [
    '--enable-gpu',
    '--enable-unsafe-webgpu',
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
    '--disable-renderer-backgrounding',
  ],
})
try {
  for (const gl of process.argv.includes('--full') ? [false] : [false, true]) {
    const label = gl ? 'webgl' : 'webgpu'
    const path = join(root, label)
    await mkdir(path, { recursive: true })
    const page = await browser.newPage({ viewport: { width: 1120, height: 630 } })
    const failures: string[] = []
    page.on('pageerror', (e) => failures.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') failures.push(m.text().slice(0, 330))
    })
    await page.addInitScript(() => {
      if (!window.GPUAdapter) return
      const proto = GPUAdapter.prototype
      const make = proto.requestDevice
      proto.requestDevice = async function (...args) {
        const device = await make.apply(this, args)
        device.addEventListener('uncapturederror', (e) => console.error(e.error.message.slice(0, 300)))
        return device
      }
    })
    await page.goto(base + '?test=1&showcase=hole&lang=zh' + (gl ? '&gl=1' : ''))
    await page.locator('body[data-ready]').waitFor({ timeout: 60000 })
    const backend = await page.evaluate(async () => {
      await window.s.renderer.setAnimationLoop(null)
      return window.s.backend
    })
    assert.equal(backend, gl ? 'WebGL 2' : 'WebGPU')
    let count = 0
    for (const take of takes) {
      const id = effects[take.art]
      if (gl && !['qi', 'hole', 'blade', 'field', 'thunder'].includes(id)) continue
      await page.evaluate(
        async ({ key, id }) => {
          const { s, app } = window
          app.action(key)
          await s.vfx.preload(id)
        },
        { key: take.key, id },
      )
      let draws = 0
      for (const [i, t] of beats[id].entries()) {
        const result = await page.evaluate(async (time) => {
          const { app, s } = window
          const d = app.demo!
          while (d.game.time < time - 1e-6) d.tick(Math.min(time - d.game.time, 1 / 60))
          await new Promise(requestAnimationFrame)
          app.render(0)
          const { width, height } = s.hdr
          const data = await s.renderer.readRenderTargetPixelsAsync(s.hdr, 0, 0, width, height)
          let invalid = 0,
            luminous = 0
          assertFormat()
          function assertFormat() {
            if (!(data instanceof Uint16Array || data instanceof Float32Array))
              throw Error('Expected HDR buffer')
          }
          const half = data instanceof Uint16Array
          for (let i = 0; i < data.length; i++) {
            if (i % 4 === 3) continue
            const x = data[i]
            if (half ? (x & 0x7c00) === 0x7c00 : !Number.isFinite(x)) invalid++
            if (x > (half ? 0x3c00 : 1)) luminous++
          }
          return {
            errors: [...s.vfx.errors],
            invalid,
            luminous,
            active: [...s.vfx.playing.keys()],
            loaded: s.vfx.loaded.size,
          }
        }, t)
        assert.deepEqual(result.errors, [], id + ' pack error ' + JSON.stringify(result.errors))
        assert(result.active.includes(id), id + ' inactive at ' + t)
        assert.equal(result.invalid, 0, id + ' invalid HDR at ' + t)
        assert(result.loaded <= 6)
        draws += result.luminous
        await page.screenshot({ path: join(path, id + i + '.jpg'), quality: 92 })
        assert.deepEqual(failures, [])
        count++
      }
      assert(draws > 100, id + ' too dark')
      console.log(backend, id, beats[id].length, 'frames')
    }
    // Four casts force evictions on Low (three slots). Compare the exact
    // same scene after each rotation. Stop before the demo preloads another
    // cast so it can't change the cache while we measure it.
    const rotations = await page.evaluate(async () => {
      const { s, app } = window
      await Promise.all(s.vfx.requests.values())
      s.settings(0, s.scale)
      const samples = []
      const checks = [
        ['4', 2.6],
        ['B', 2.32],
        ['1', 1.6],
        ['3', 1.94],
      ] as const
      for (let i = 0; i < 3; i++) {
        for (const [key, time] of checks) {
          app.action(key)
          const d = app.demo!
          await s.vfx.preload(d.id)
          while (d.game.time < time - 1e-6) d.tick(Math.min(time - d.game.time, 1 / 60))
          app.render(0)
          await new Promise(requestAnimationFrame)
          if (!s.vfx.playing.has(d.id) || s.vfx.errors.size || s.vfx.loaded.size > 3)
            throw Error('Bad cache rotation for ' + d.id)
        }
        const { textures, texturesSize, geometries, uniformBuffers } = s.renderer.info.memory
        samples.push({ textures, texturesSize, geometries, uniformBuffers })
      }
      return samples
    })
    assert.deepEqual(rotations[2], rotations[1], 'GPU resource counts changed after repeated casts')
    console.log(backend, 'stable after eviction', rotations[2])
    await page.close()
    assert.deepEqual(failures, [])
    console.log(count + ' frames verified in ' + label)
  }
} finally {
  await browser.close()
  await server?.close()
}
