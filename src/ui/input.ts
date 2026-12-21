import type { App } from './state.ts'
import type { Stage } from '../art/stage.ts'

function code(e: KeyboardEvent) {
  if (e.code?.startsWith('Key')) return e.code.slice(3)
  if (e.code?.startsWith('Digit')) return e.code.slice(5)
  if (e.code?.startsWith('Shift')) return 'Shift'
  if (e.code === 'Minus') return '-'
  if (e.code === 'Equal') return '='
  if (e.code === 'Backspace') return 'Escape'
  if (e.code === 'NumpadEnter') return 'Enter'
  if (e.code) return e.code
  return e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key
}
type Drag = { x: number; y: number; key: string }
export function input(app: App, s: Stage, canvas: HTMLCanvasElement) {
  const { g, audio } = app
  const fingers = new Map<number, Drag>()
  const mouse = new Set<number>()
  let captured = false
  const reset = () => {
    mouse.clear()
    fingers.clear()
    app.release()
    const knob = document.getElementById('knob')
    if (knob) knob.style.transform = ''
  }
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return
    const k = code(e)
    if (
      !/^([-0-9A-Z=]|Arrow(Left|Right|Down|Up)|F[1234679]|Escape|Space|Tab|Enter|Shift|BracketRight)$/.test(
        k,
      )
    )
      return
    e.preventDefault()
    if (e.repeat) return
    audio.unlock()
    app.action(k, e.shiftKey)
  })
  addEventListener('keyup', (e) => {
    const k = code(e)
    if (k === 'Tab') e.preventDefault()
    g.up(k)
  })
  document.addEventListener('contextmenu', (e) => {
    e.preventDefault()
    if ((e.target as Element)?.matches?.('input[data-channel]'))
      app.grade(e.target as HTMLInputElement, true)
  })
  document.addEventListener('input', (e) => app.grade(e.target as HTMLInputElement))
  document.addEventListener('click', (e) => {
    const button = (e.target as Element)?.closest?.('button[data-action]')
    const k = button?.getAttribute('data-action')
    if (!k || k === 'compare') return
    audio.unlock()
    app.action(k)
    g.up(k)
    ;(button as HTMLElement).blur?.()
  })
  document.addEventListener('pointerlockchange', () => {
    captured = document.pointerLockElement === canvas
    app.lock(captured)
    if (!captured) {
      g.resetInput()
      mouse.clear()
    }
  })
  // Real mouse buttons can be chorded. Pointer events alone miss the second
  // button in a chord, so canvas mouse presses have their own path.
  addEventListener('mousedown', (e) => {
    if (!app.active() || (e.button !== 0 && e.button !== 2)) return
    if (e.button === 0 && e.target !== canvas && !captured) return
    e.preventDefault()
    audio.unlock()
    if (!captured && !app.c.touch && canvas.requestPointerLock && !app.panel && e.button === 0) {
      try {
        void Promise.resolve(canvas.requestPointerLock()).catch(() => {})
      } catch {
        /* Drag is always available. */
      }
    }
    mouse.add(e.button)
    g.down(e.button === 0 ? 'LMB' : 'RMB')
  })
  addEventListener('mouseup', (e) => {
    if (mouse.delete(e.button)) g.up(e.button === 0 ? 'LMB' : 'RMB')
  })
  addEventListener('mousemove', (e) => {
    if (!app.active() || (!captured && !mouse.size)) return
    if (Number.isFinite(e.movementX) && Number.isFinite(e.movementY)) g.look(e.movementX, e.movementY)
  })
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!app.active()) return
      e.preventDefault()
      g.wheel(e.deltaY * (e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 300 : 1))
    },
    { passive: false },
  )
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const target = e.target as Element
    const el = target?.closest?.('button,#stick')
    let k = el?.getAttribute('data-hold') || ''
    if (el?.getAttribute('data-action') === 'compare') k = 'compare'
    if (el?.id === 'stick') k = 'stick'
    if (!k && target === canvas && e.pointerType !== 'mouse') k = 'aim'
    if (!k || (!app.active() && k !== 'compare')) return
    e.preventDefault()
    audio.unlock()
    const drag = { key: k, x: e.clientX, y: e.clientY }
    fingers.set(e.pointerId, drag)
    if (k === 'stick') {
      const rect = el!.getBoundingClientRect()
      drag.x = rect.x + rect.width * 0.5
      drag.y = rect.y + rect.height * 0.5
      move(e)
    } else if (k === 'compare') s.compare(true)
    else if (k !== 'aim') app.hold(k, Number(el?.getAttribute('data-layer') || 0))
    try {
      ;(el ?? canvas).setPointerCapture(e.pointerId)
    } catch {
      /* document listens for release */
    }
  })
  function move(e: PointerEvent) {
    const drag = fingers.get(e.pointerId)
    if (!drag) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (drag.key === 'stick') {
      const r = Math.max(
        20,
        (document.getElementById('stick')?.getBoundingClientRect().width || 116) * 0.32,
      )
      const d = Math.max(Math.hypot(dx, dy), r)
      g.moveX = dx / d
      g.moveY = -dy / d
      const knob = document.getElementById('knob')
      if (knob) knob.style.transform = `translate(${(dx * r) / d}px,${(dy * r) / d}px)`
    }
    if (drag.key === 'aim' && app.active()) {
      const ratio = 1030 / Math.max(440, innerHeight)
      g.look(dx * ratio, dy * ratio)
      drag.x = e.clientX
      drag.y = e.clientY
    }
  }
  function up(e: PointerEvent) {
    const drag = fingers.get(e.pointerId)
    if (!drag) return
    fingers.delete(e.pointerId)
    if (drag.key === 'stick') {
      g.moveX = g.moveY = 0
      const knob = document.getElementById('knob')
      if (knob) knob.style.transform = ''
    } else if (drag.key === 'compare') s.compare(false)
    else if (drag.key !== 'aim') {
      if (e.type === 'pointercancel' && g.cast?.key === drag.key) g.cancel()
      g.up(drag.key)
    }
  }
  document.addEventListener('pointermove', move)
  document.addEventListener('pointerup', up)
  document.addEventListener('pointercancel', up)
  addEventListener('resize', s.resize)
  addEventListener('blur', () => {
    reset()
    audio.suspend()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      reset()
      audio.suspend()
    }
  })
}
