import { Game } from './game.ts'
import { effects, type Move } from './cues.ts'
import { ease } from './terrain.ts'

type Take = {
  art: Move
  key: string
  world: number
  hold: number
  seconds: number
  yaw: number
  pitch: number
  drift: number
  alternate?: boolean
}
// All poses, hits, field lifetimes and lighting come from the game. Only
// starting positions, input times and the small follow-pan are scripted.
export const takes: Take[] = [
  { art: 'hole', key: '4', world: 1, hold: 1.31, seconds: 8.24, yaw: 0.18, pitch: -0.15, drift: 0.18 },
  { art: 'beam', key: '1', world: 0, hold: 1.41, seconds: 3.94, yaw: -0.18, pitch: -0.095, drift: -0.14 },
  {
    art: 'sky',
    key: '5',
    world: 4,
    hold: 1.28,
    seconds: 6.34,
    yaw: 0.14,
    pitch: -0.15,
    drift: 0.11,
    alternate: true,
  },
  { art: 'cleave', key: '6', world: 0, hold: 0, seconds: 4.16, yaw: -0.1, pitch: -0.15, drift: -0.18 },
  {
    art: 'swords',
    key: '7',
    world: 1,
    hold: 0,
    seconds: 6.35,
    yaw: 0.23,
    pitch: -0.15,
    drift: -0.18,
    alternate: true,
  },
  {
    art: 'bloom',
    key: '8',
    world: 2,
    hold: 0,
    seconds: 5.65,
    yaw: 0.13,
    pitch: -0.134,
    drift: 0.19,
    alternate: true,
  },
  { art: 'star', key: '3', world: 3, hold: 1.41, seconds: 4.62, yaw: 0.08, pitch: -0.158, drift: -0.14 },
  {
    art: 'scan',
    key: '2',
    world: 4,
    hold: 1.55,
    seconds: 4.36,
    yaw: -0.08,
    pitch: -0.16,
    drift: -0.14,
    alternate: true,
  },
  { art: 'thunder', key: 'F', world: 3, hold: 0, seconds: 3.7, yaw: -0.37, pitch: -0.128, drift: 0.12 },
  { art: 'storm', key: 'V', world: 0, hold: 0, seconds: 6.61, yaw: 0.1, pitch: -0.141, drift: 0.17 },
  {
    art: 'shower',
    key: 'B',
    world: 1,
    hold: 0,
    seconds: 5.88,
    yaw: 0.32,
    pitch: -0.163,
    drift: 0.18,
    alternate: true,
  },
  { art: 'blast', key: 'R', world: 2, hold: 0, seconds: 5.27, yaw: -0.24, pitch: -0.15, drift: 0.16 },
  {
    art: 'eclipse',
    key: 'K',
    world: 1,
    hold: 0,
    seconds: 4.93,
    yaw: 0.32,
    pitch: -0.13,
    drift: 0.1,
    alternate: true,
  },
]
export class Showcase {
  game = new Game()
  index = 0
  paused = false
  private entered = false
  private released = false
  get take() {
    return takes[this.index]
  }
  get id() {
    return effects[this.take.art]
  }
  select(index: number) {
    this.index = (index + takes.length) % takes.length
    this.entered = this.released = this.paused = false
    const shot = this.take,
      g = this.game
    g.load(shot.world, false)
    g.time = 0
    g.yaw = shot.yaw
    g.pitch = shot.pitch
    g.zoom = 4.57
    g.alternate = !!shot.alternate
    g.trap = false
    if (shot.art !== 'scan') {
      g.objects = g.objects.filter((b) => b.kind !== 'drone' && b.kind !== 'sentinel')
    }
    g.updateAim()
    if (shot.art === 'scan') g.press('Y')
    if (shot.art === 'eclipse') g.press('K')
  }
  // Begin with the asset ready, even if the initial download was slow.
  tick(dt: number) {
    if (this.paused) return
    const g = this.game,
      s = this.take,
      t = g.time
    if (t >= 0.16 && !this.entered) {
      this.entered = true
      if (s.art === 'eclipse') g.press('LMB')
      else if (s.hold) g.down(s.key)
      else {
        g.press(s.key)
        if (s.art === 'thunder' || s.art === 'blast') g.press('LMB')
      }
    }
    if (s.art === 'eclipse') {
      for (const at of [0.62, 1.08, 1.54]) {
        if (t < at && t + dt >= at) g.press('LMB')
      }
      if (t < 2.19 && t + dt >= 2.19) {
        g.energy = 1
        g.press('RMB')
      }
    } else if (this.entered && s.hold && t >= 0.16 + s.hold && !this.released) {
      this.released = true
      g.up(s.key)
    }
    const move = ease(0.16 + s.hold, s.seconds - 0.15, t)
    g.yaw = s.yaw + s.drift * move
    g.tick(dt)
  }
}
