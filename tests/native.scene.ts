// Headless renderer tour for the SDK. The same simulation, renderer and HUD
// as the game, with reproducible inputs and a fixed 30 Hz simulation clock.
import { stage } from '../src/art/stage.ts'
import { app } from '../src/ui/state.ts'
import { input } from '../src/ui/input.ts'

const canvas = document.querySelector('canvas')!
const stage3d = await stage(canvas)
const client = app(stage3d, new URLSearchParams('play=1&touch=0'))
input(client, stage3d, canvas)
const g = client.g
// Use the desktop host's input bridge as well as app-level actions so
// event translation and button chords are exercised on both operating systems.
declare const __native: {
  sys: {
    key(code: string, key: string, down: number, repeat: number, modifiers: number): void
    pointer(
      type: string,
      x: number,
      y: number,
      button: number,
      buttons: number,
      dx: number,
      dy: number,
      modifiers: number,
    ): void
  }
}
let frame = 0
const press = (code: string) => {
  client.action(code)
  g.up(code)
}
function check(value: unknown, message: string) {
  if (!value) throw Error('ThreeRT test failed · ' + message)
}
await stage3d.renderer.setAnimationLoop(() => {
  const index = Math.floor(frame / 90)
  const step = frame % 90
  if (step === 0 && index > 0 && index < 5) press('T')
  if (step === 1) check(g.world === index, 'world ' + index)
  if (index === 0) {
    if (step === 2) {
      __native.sys.key('KeyY', 'y', 1, 0, 0)
      __native.sys.key('KeyY', 'y', 0, 0, 0)
    }
    if (step === 3) check(g.enemies.length === 96, 'swarm')
    if (step === 8) g.down('2')
    if (step === 29) g.up('2')
    if (step === 64) {
      check(g.kills, 'seeker')
      __native.sys.key('KeyD', 'd', 1, 0, 0)
      __native.sys.pointer('pointerdown', 720, 405, 2, 2, 0, 0, 0)
      __native.sys.pointer('pointermove', 741, 405, -1, 2, 21, 0, 0)
      check(g.keys.has('RMB') && g.yaw < 0, 'mouse drag')
      __native.sys.pointer('pointerup', 741, 405, 2, 0, 0, 0, 0)
    }
    if (step === 72) {
      __native.sys.key('KeyD', 'd', 0, 0, 0)
      check(g.at.x > 0.3 && !g.keys.has('D') && !g.keys.has('RMB'), 'keyboard and mouse release')
    }
  } else if (index === 1) {
    if (step === 1) g.down('4')
    if (step === 18) g.up('4')
    if (step === 77)
      check(
        g.effects.some((e) => e.art === 'hole'),
        'implosion',
      )
  } else if (index === 2) {
    if (step === 1) press('U')
    if (step === 3) {
      g.down('Tab')
      press('0')
      g.up('Tab')
    }
    if (step === 47) {
      g.down('Tab')
      g.down('RMB')
      press('Space')
      check(g.pilot, 'floating island')
    }
    if (step === 53) {
      press('0')
      g.up('RMB')
      g.up('Tab')
    }
  } else if (index === 3) {
    if (step === 4) g.down('X')
    if (step === 15) g.up('X')
    if (step === 23) {
      g.down('Tab')
      press('2')
      g.up('Tab')
    }
    if (step === 25)
      check(
        g.objects.some((b) => b.kind === 'tower'),
        'construction',
      )
    if (step === 57) press('V')
  } else if (index === 4) {
    if (step === 5) {
      press('K')
      press('LMB')
    }
    if (step === 30) check(g.energy > 0, 'sword')
    if (step === 32) press('P')
    if (step === 56) check(g.reel.playing, 'replay')
    if (step === 68) press('P')
  }
  client.render(1 / 30)
  if (step === 89)
    console.log('Spellscape frame: ' + frame + ' world: ' + g.world + ' backend: ' + stage3d.backend)
  if (frame === 449) console.log('Spellscape native tour complete')
  frame++
})
