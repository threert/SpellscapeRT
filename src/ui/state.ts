import { langs, local, type Lang, type Words, words as w } from '../game/catalog.ts'
import { Showcase, takes } from '../game/showcase.ts'
import { effects } from '../game/cues.ts'
import { controls as showcaseControls } from './showcase.ts'
import { Game } from '../game/game.ts'
import { clamp } from '../game/terrain.ts'
import type { Progress } from '../game/atlas.ts'
import type { Stage } from '../art/stage.ts'
import { controls, gradeOf, type Channel, type Grade } from '../art/light.ts'
import { Audio } from './audio.ts'
import { book, gradePanel, label, opening, useNativeKeys } from './pages.ts'
import { casting, deck, guide, navigation, notes, replay, touchPad, type Controls } from './hud.ts'

type Prefs = {
  introduced: boolean
  lang: Lang
  quality: number
  scale: number
  music: boolean
  effects: boolean
  tips: boolean
}
const scales = [0.6, 0.75, 0.85, 1]
const quality = [w('轻量', 'Low', '軽量'), w('标准', 'Standard', '標準'), w('精细', 'High', '高品質')]
const root = 'spellscape.rt.v1.'
function save(key: string, data: unknown) {
  try {
    localStorage.setItem(root + key, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
function read<T>(key: string): Partial<T> {
  try {
    return JSON.parse(localStorage.getItem(root + key) || '{}') || {}
  } catch {
    return {}
  }
}
const byId = (id: string) => document.getElementById(id)!
const panels = ['H', 'J', 'G']
export function app(s: Stage, params: URLSearchParams) {
  useNativeKeys(s.native)
  const settings = read<Prefs>('prefs')
  const g = new Game(read<Progress>('atlas'))
  const requestedWorld = Number(params.get('world'))
  if (Number.isInteger(requestedWorld) && requestedWorld > 0 && requestedWorld < 5)
    g.load(requestedWorld, false)
  const audio = new Audio()
  audio.effects = settings.effects !== false
  audio.music = settings.music !== false
  const language = String(params.get('lang') || settings.lang || navigator.language || 'en')
  const c: Controls = {
    lang: langs.find((l) => language.startsWith(l)) || 'en',
    touch:
      params.get('touch') === '1' ||
      (params.get('touch') !== '0' && matchMedia('(pointer: coarse)').matches),
    guide: false,
    page: 0,
    deck: 0,
    tips: settings.tips !== false,
    stats: false,
    pin: -1,
  }
  const preset = quality[settings.quality!] ? settings.quality! : c.touch ? 0 : 2
  const scale = scales.includes(settings.scale!) ? settings.scale! : c.touch ? 0.75 : 1
  s.settings(preset, scale)
  for (let i = 0; i < s.grades.length; i++) s.grades[i] = gradeOf(read<Grade>('light.' + i))
  let prologue = -1,
    panel = '',
    tab = 0,
    hidden = false,
    visited = !!settings.introduced,
    locked = false
  let scene: Game | undefined
  let demo: Showcase | undefined
  let captions = true
  let frames = 0,
    elapsed = 0,
    fps = 0
  let progress = g.atlas.changed
  const cache = new Map<string, string>()
  const put = (id: string, html: string) => {
    if (cache.get(id) === html) return
    const el = byId(id)
    el.innerHTML = html
    cache.set(id, html)
    // ThreeRT measures press listeners for desktop and touch hit testing.
    if (s.native)
      for (const node of el.querySelectorAll('button,input,#stick'))
        node.addEventListener('pointerdown', track)
  }
  function track() {}
  function prefs() {
    save('prefs', {
      introduced: visited,
      lang: c.lang,
      quality: s.quality,
      scale: s.scale,
      music: audio.music,
      effects: audio.effects,
      tips: c.tips,
    })
  }
  function release() {
    g.resetInput()
    if (document.pointerLockElement) document.exitPointerLock?.()
    s.compare(false)
  }
  function overlay(value = '') {
    release()
    panel = value
    if (value) hidden = false
    c.guide = value === 'H'
    if (value === 'G') tab = 0
    page()
  }
  function page() {
    const l = c.lang
    document.documentElement.lang = l
    put(
      'modal',
      demo
        ? demoHUD(demo)
        : prologue >= 0
          ? opening(l, prologue, c.touch)
          : panel === 'J'
            ? book(l, g.atlas, c.pin)
            : panel === 'G'
              ? gradePanel(l, g.world, s.grades[g.world], tab)
              : panel === 'H'
                ? guide(l, c.touch)
                : '',
    )
  }
  function demoHUD(d: Showcase) {
    if (!captions) return ''
    const ready = !!s.vfx.loaded.get(d.id)
    const skip = !s.vfx.available(d.id) || s.vfx.errors.has(d.id)
    return showcaseControls(c.lang, d, ready || skip, skip, audio.audible)
  }
  function show(index: number) {
    if (!demo) {
      g.reel.stop()
      overlay()
      demo = new Showcase()
      captions = true
      prologue = -1
    }
    demo.select(index)
    scene = demo.game
    void s.vfx.preload(demo.id)
    page()
  }
  function tour(i: number) {
    demo = undefined
    overlay()
    if (i >= 3) {
      visited = true
      prologue = -1
      scene = undefined
      prefs()
      g.transition = 0.45
      g.play('warp')
    } else {
      prologue = (i + 3) % 3
      scene = new Game()
      scene.load([1, 2, 4][prologue], false)
      scene.trap = false
      scene.alternate = prologue === 2
      scene.objects = scene.objects.filter((b) =>
        prologue === 1 ? b.kind === 'titan' : b.kind === 'rock' && Math.abs(b.at.x) > 9,
      )
      if (prologue === 1) {
        scene.at.x = 2
        scene.at.y = scene.land.floor(2, 13) + 0.5
      }
      if (prologue === 2) {
        scene.at.y = 1.2
        scene.yaw = 0.13
      }
      scene.updateAim()
    }
    page()
  }
  const requested = params.get('showcase')
  if (requested)
    show(
      Math.max(
        0,
        takes.findIndex((t) => effects[t.art] === requested),
      ),
    )
  else if (params.get('intro') === '1' || (!visited && params.get('play') !== '1')) tour(0)
  else page()
  function languageSet(lang: Lang) {
    c.lang = lang
    prefs()
    page()
  }
  function grade(input: HTMLInputElement, reset = false) {
    const k = input.getAttribute('data-channel') as Channel
    if (!Object.hasOwn(controls, k)) return
    const [, , min, max, initial] = controls[k]
    const v = reset ? initial : clamp(Number(input.value), min, max)
    if (Number.isFinite(v)) {
      if (reset) input.value = String(v)
      s.grades[g.world][k] = v
      byId('value-' + k).textContent = v.toFixed(2)
    }
  }
  function action(k: string, shift = false) {
    const t = label(c.lang)
    if (k === 'I') k = 'F9'
    if (k === 'O') k = 'F6'
    if (k === 'BracketRight') k = 'F7'
    const token = k.split('-')[1],
      n = Number(token)
    if (k.startsWith('lang-')) {
      languageSet(token as Lang)
      return
    }
    if (k === 'F9') {
      languageSet(langs[(langs.indexOf(c.lang) + 1) % langs.length])
      return
    }
    if (k === 'showcase' || k === 'F3' || (k === 'J' && shift)) {
      if (demo) tour(3)
      else show(0)
      return
    }
    if (demo) {
      if (k === 'skip' || k === 'Escape' || k === 'Enter') tour(3)
      else if (k === 'back' || k === 'ArrowLeft') show(demo.index - 1)
      else if (k === 'next' || k === 'ArrowRight') show(demo.index + 1)
      else if (k === 'recast' || k === 'Space') show(demo.index)
      else if (k === 'pause' || k === 'P') demo.paused = !demo.paused
      else if (k === 'F1') captions = !captions
      else if (k === 'M' || k === 'N' || k === 'demoSound' || k === 'demoMute') {
        if (k === 'N') audio.effects = !audio.effects
        else audio.music = k === 'M' ? !audio.music : k === 'demoSound'
        prefs()
      } else {
        const hit = takes.findIndex((t) => t.key === k)
        if (hit >= 0) show(hit)
      }
      return
    }
    if (prologue >= 0) {
      if (k === 'next' || k === 'Enter' || k === 'ArrowRight') tour(prologue + 1)
      else if (k === 'back' || k === 'ArrowLeft') tour(prologue - 1)
      else if (k === 'skip' || k === 'Escape') tour(3)
      else if (k.startsWith('page-')) tour(n)
      return
    }
    if (k === 'F4') {
      c.stats = !c.stats
      return
    }
    if (k === 'F1') {
      hidden = !hidden
      if (panel) overlay()
      return
    }
    if (k === 'F2') {
      c.tips = !c.tips
      prefs()
      return
    }
    if ((k === 'M' && !g.reel.playing) || k === 'N') {
      if (k === 'M') audio.music = !audio.music
      else audio.effects = !audio.effects
      const on = k === 'M' ? audio.music : audio.effects
      const word = k === 'M' ? w('音乐', 'Music', '音楽') : w('音效', 'Sound', '効果音')
      const value = on ? w('开', 'On', 'オン') : w('关', 'Off', 'オフ')
      g.message(word.map((x, i) => x + ' · ' + value[i]) as unknown as Words)
      prefs()
      return
    }
    if (k === 'F6' || k === 'F7') {
      if (k === 'F6') {
        s.settings((s.quality + 1) % 3, s.scale)
        g.message(quality[s.quality])
      } else {
        s.settings(s.quality, scales[(scales.indexOf(s.scale) + 1) % scales.length])
        const val = Math.round(s.scale * 100) + '%'
        g.message(w('渲染精度 ' + val, 'Scale ' + val, '解像度 ' + val))
      }
      prefs()
      return
    }
    const r = g.reel
    if (r.playing) {
      if (k === 'P' || k === 'Escape') r.stop()
      else if (k === 'Space') r.paused = !r.paused
      else if (k === 'R') {
        r.paused = false
        r.position = 0
      } else if (k === 'B') r.dimmed = !r.dimmed
      else if (k === 'M') r.trails = !r.trails
      else if (k === 'H') hidden = !hidden
      else if (k === '-' || k === '=') r.speed = clamp(r.speed * (k === '-' ? 0.5 : 2), 0.125, 2)
      else if (/^[1-4]$/.test(k)) r.camera = Number(k) - 1
      else if (k === 'camera' || k === 'C') r.camera = (r.camera + 1) % 4
      else if (k === 'speed' || k === 'S')
        r.speed = ({ 1: 0.5, 0.5: 0.25, 0.25: 2, 2: 1 } as Record<number, number>)[r.speed] ?? 1
      else if (k === 'ArrowLeft' || k === 'ArrowRight')
        r.position = clamp(r.position + (k === 'ArrowLeft' ? -1 : 1), 0, r.duration - 0.001)
      return
    }
    if (k === 'Escape') {
      if (panel) overlay()
      else {
        g.cancel()
        if (document.pointerLockElement) document.exitPointerLock?.()
      }
      return
    }
    if (k === 'tour' || (shift && k === 'H')) {
      tour(0)
      return
    }
    if (k === 'P') {
      overlay()
      if (!r.start()) g.message(w('先施放几个法术', 'Try a spell first', 'まず術を試そう'))
      return
    }
    if (panels.includes(k)) {
      overlay(panel === k ? '' : k)
      return
    }
    if (panel === 'J') {
      if (k.startsWith('pin-')) {
        c.pin = n === c.pin ? -1 : n
        overlay()
      } else if (k === 'ArrowUp' || k === 'ArrowDown') {
        c.pin = (c.pin + (k === 'ArrowDown' ? 1 : 9)) % 10
        page()
      } else if (k === 'Enter') overlay()
      return
    }
    if (panel === 'G') {
      const light = 'light.' + g.world
      if (k === 'store') {
        byId('notice').textContent = save(light, s.grades[g.world])
          ? t('已保存', 'Saved', '保存しました')
          : t('无法保存', 'Storage unavailable', '保存できません')
        return
      }
      if (k === 'reset') s.grades[g.world] = gradeOf()
      else if (k === 'recall') s.grades[g.world] = gradeOf(read<Grade>(light))
      else if (k.startsWith('tab-')) tab = n
      else return
      cache.delete('modal')
      page()
      return
    }
    if (k === 'cycle') {
      c.deck = (c.deck + 1) % 3
      c.page = 0
      return
    }
    if (k === 'prevset' || k === 'nextset') {
      c.page = (c.page + (k === 'nextset' ? 1 : 2)) % 3
      return
    }
    if (k === 'plus' || k === 'minus') {
      g.wheel(k === 'plus' ? -180 : 180)
      return
    }
    if (panel === 'H' && ['T', 'L', 'Y', 'U'].includes(k)) overlay()
    g.down(k)
  }
  function hold(k: string, layer: number) {
    if (!active()) return
    const tab = g.keys.has('Tab'),
      right = g.keys.has('RMB')
    if (layer) g.keys.add('Tab')
    if (layer === 2) g.keys.add('RMB')
    g.down(k)
    if (layer && !tab) g.keys.delete('Tab')
    if (layer === 2 && !right) g.keys.delete('RMB')
  }
  function active() {
    return !demo && prologue < 0 && !g.reel.playing && panel !== 'J' && panel !== 'G'
  }
  let lastDeck = '',
    lastNav = '',
    oldActive = ''
  function hud() {
    const tape = g.reel.playing
    const enabled = !demo && prologue < 0 && !tape && !hidden && panel !== 'J'
    const hud = byId('hud'),
      strip = byId('replay')
    if (hud.hidden === enabled) hud.hidden = !enabled
    const style = [
      c.touch ? 'touch' : 'desktop',
      panel === 'H' ? 'reading' : '',
      panel === 'G' ? 'grading' : '',
      g.cast ? 'editing' : '',
    ].join(' ')
    if (hud.className !== style) hud.className = style
    if (strip.hidden !== (!tape || hidden)) strip.hidden = !tape || hidden
    if (tape && !hidden) {
      put('replay', replay(g, c.lang))
      const head = byId('playhead') as HTMLMeterElement
      if (head) head.value = g.reel.position
    }
    if (!enabled) return
    const identity = [
      c.lang,
      c.touch,
      c.guide,
      c.deck,
      c.page,
      g.world,
      g.ice,
      g.sword,
      g.energy >= 1,
      g.keys.has('Tab'),
      g.keys.has('RMB'),
    ].join()
    if (identity !== lastDeck) {
      put('skills', c.touch ? touchPad(g, c) : deck(g, c))
      lastDeck = identity
      oldActive = '?'
    }
    const labelKey = [c.lang, c.touch, c.tips, g.world, g.hunt].join()
    if (labelKey !== lastNav) {
      put('navigation', c.tips || c.touch ? navigation(g, c) : '')
      lastNav = labelKey
    }
    const skill = g.active || ''
    if (skill !== oldActive) {
      for (const slot of document.querySelectorAll('.slot'))
        slot.classList.toggle('using', slot.getAttribute('data-skill') === skill)
      oldActive = skill
    }
    put('readout', notes(g, c, locked))
    put('charge', casting(g, c))
    put(
      'toast',
      g.toast
        ? '<span class="' +
            (g.toast.gold ? 'gold-text' : '') +
            '">' +
            (g.toast.gold ? '✦ &nbsp; ' : '') +
            local(c.lang, g.toast.text) +
            '</span>'
        : '',
    )
  }
  function render(dt: number) {
    if (demo && !demo.paused && demo.game.time >= demo.take.seconds) show(demo.index + 1)
    const model = scene || g
    if (demo) {
      const id = demo.id
      if (s.vfx.loaded.has(id) || s.vfx.errors.has(id) || !s.vfx.available(id)) demo.tick(dt)
      else void s.vfx.preload(id)
      if (model.time > 0.45 * demo.take.seconds) {
        const next = takes[(demo.index + 1) % takes.length]
        void s.vfx.preload(effects[next.art])
      }
      put('modal', demoHUD(demo))
    } else if (scene) {
      scene.clock += dt
      scene.time += dt
    } else if (panel !== 'J' && panel !== 'G') g.tick(dt)
    audio.update(model, !!scene)
    if (progress !== g.atlas.changed) {
      progress = g.atlas.changed
      save('atlas', g.atlas.save)
    }
    s.draw(model.reel.frame || model, prologue, model.reel.dimmed)
    hud()
    frames++
    elapsed += dt
    if (elapsed > 0.45) {
      fps = Math.round(frames / elapsed)
      elapsed = frames = 0
    }
    put(
      'stats',
      c.stats
        ? `${s.backend} &nbsp; ${fps} FPS<br>${Math.round(innerWidth * s.scale)} × ${Math.round(innerHeight * s.scale)} · ${local(c.lang, quality[s.quality])}<br>${s.renderer.info.render.drawCalls} calls · ${Math.round(s.renderer.info.render.triangles / 1000)}k △`
        : '',
    )
  }
  return {
    g,
    c,
    action,
    hold,
    render,
    grade,
    active,
    release,
    audio,
    lock(value: boolean) {
      locked = value
    },
    get demo() {
      return demo
    },
    get prologue() {
      return prologue
    },
    get panel() {
      return panel
    },
  }
}
export type App = ReturnType<typeof app>
