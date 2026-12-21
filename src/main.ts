import { stage } from './art/stage.ts'
import { app } from './ui/state.ts'
import { input } from './ui/input.ts'

async function start() {
  const canvas = document.querySelector('canvas')!
  const query = new URLSearchParams(location.search)
  const s = await stage(canvas, query.get('gl') === '1')
  const game = app(s, query)
  input(game, s, canvas)
  if (query.get('test') === '1') Object.assign(window, { g: game.g, s, app: game })
  let last = 0,
    ready = false,
    failed = false
  await s.renderer.setAnimationLoop(() => {
    if (failed) return
    try {
      const now = performance.now()
      const dt = last ? (now - last) / 1000 : 0
      last = now
      game.render(Math.min(0.25, dt))
      if (!ready) {
        ready = true
        document.getElementById('loading')!.hidden = true
        document.body.setAttribute('data-ready', 'true')
      }
    } catch (e) {
      failed = true
      failure(e)
    }
  })
}
function failure(e: unknown) {
  console.error(e)
  const el = document.getElementById('loading')!
  el.hidden = false
  el.textContent = 'SpellscapeRT · ' + String(e).slice(0, 250)
  if (!location.search.includes('gl=1')) {
    const fallback = document.createElement('a')
    fallback.href = '?gl=1'
    fallback.textContent = '尝试 WebGL 2 · Try WebGL 2'
    el.appendChild(fallback)
  }
}
await start().catch(failure)
