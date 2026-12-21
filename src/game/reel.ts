import type { Game } from './game.ts'
import { Terrain } from './terrain.ts'
import { vec } from './terrain.ts'
import type { Body } from './entities.ts'

// A replay holds scene state rather than GPU readbacks. Only the short time
// window visible to the player is retained. The live simulation keeps running.
export function snapshot(g: Game) {
  const land = new Terrain(g.world)
  land.revision = g.land.revision
  land.surfaceRevision = g.land.surfaceRevision
  land.edits = g.land.edits.map((edit) => ({ ...edit }))
  land.patches = g.land.patches.map((p) => ({ ...p }))
  return {
    world: g.world,
    revision: g.revision,
    clock: g.clock,
    time: g.time,
    at: g.at.clone(),
    velocity: g.velocity.clone(),
    eye: g.eye.clone(),
    pitch: g.pitch,
    yaw: g.yaw,
    hand: g.hand.clone(),
    direction: g.direction.clone(),
    forward: g.forward.clone(),
    right: g.right.clone(),
    target: g.target.clone(),
    cursor: g.cursor.clone(),
    zoom: g.zoom,
    sword: g.sword,
    ice: g.ice,
    alternate: g.alternate,
    stopped: g.stopped,
    stored: g.stored,
    transition: g.transition,
    shake: g.shake,
    marker: g.marker,
    pose: g.pose ? { ...g.pose } : undefined,
    cast: g.cast ? { ...g.cast, body: undefined } : undefined,
    charge: g.charge,
    active: g.active,
    land,
    objects: g.objects.map((b) => ({ ...b, at: b.at.clone(), v: b.v.clone() })),
    shots: g.shots.map((s) => ({ ...s, at: s.at.clone(), v: s.v.clone() })),
    cues: [...g.cues],
    effects: g.effects.map((e) => ({ ...e })),
    flight: g.flight,
    trap: g.trap,
    barrier: g.barrier,
    redirect: g.redirect,
    gates: g.gates.map((g) => ({ ...g })),
    waygate: g.waygate ? { ...g.waygate } : undefined,
    energy: g.energy,
    combo: g.combo,
    pilot: g.pilot ? { ...g.pilot, at: g.pilot.at.clone() } : undefined,
    frozenAt: g.frozenAt.clone(),
    guide: g.guide,
  }
}
export type Frame = ReturnType<typeof snapshot>
export type View = Game | Frame
export class Reel {
  frames: Frame[] = []
  private tape: Frame[] = []
  private elapsed = 0
  position = 0
  speed = 1
  camera = 0
  dimmed = false
  trails = false
  paused = false
  get playing() {
    return this.tape.length > 0
  }
  get duration() {
    return this.playing ? this.tape[this.tape.length - 1].time - this.tape[0].time : 0
  }
  clear() {
    this.stop()
    this.frames = []
    this.elapsed = 0
  }
  stop() {
    this.tape = []
    this.position = 0
    this.speed = 1
    this.paused = this.dimmed = this.trails = false
    this.camera = 0
  }
  start() {
    if (this.frames.length < 8) return false
    this.tape = [...this.frames]
    this.position = 0
    return true
  }
  record(g: Game, dt: number) {
    this.elapsed += dt
    if (this.elapsed >= 1 / 18) {
      this.elapsed -= 1 / 18
      this.frames.push(snapshot(g))
      if (this.frames.length > 162) this.frames.shift()
    }
    if (this.playing && !this.paused) {
      this.position += dt * this.speed
      if (this.position >= this.duration) this.stop()
    }
  }
  get frame(): Frame | undefined {
    if (!this.playing) return undefined
    const i = Math.min(
      this.tape.length - 1,
      Math.floor((this.position / this.duration) * (this.tape.length - 1)),
    )
    const a = this.tape[i]
    const b = this.tape[i + 1]
    const t = b
      ? Math.min(1, Math.max(0, (this.position + aTime(this.tape) - a.time) / (b.time - a.time)))
      : 0
    const view = { ...a, at: a.at.clone(), eye: a.eye.clone() }
    if (b) {
      view.at.lerp(b.at, t)
      view.eye.lerp(b.eye, t)
      view.time += (b.time - a.time) * t
      view.clock += (b.clock - a.clock) * t
      view.yaw += (b.yaw - a.yaw) * t
      view.pitch += (b.pitch - a.pitch) * t
    }
    if (this.trails) {
      view.effects = [...view.effects]
      for (let j = Math.max(i - 12, 0); j < i; j++) {
        const previous = this.tape[j],
          next = this.tape[j + 1]
        const age = (i - j) / 18
        view.effects.push({
          id: -j - 1,
          art: 'trail',
          at: previous.hand,
          radius: 0.5,
          color: 0xffcb78,
          age,
          life: 0.86,
          delay: 0,
          to: next.hand,
        })
        for (const shot of previous.shots.slice(0, 20)) {
          const to = next.shots.find((s) => s.id === shot.id)
          if (to)
            view.effects.push({
              id: shot.id,
              art: 'trail',
              at: shot.at,
              radius: 0.38,
              color: shot.color,
              age,
              life: 0.81,
              delay: 0,
              to: to.at,
            })
        }
      }
    }
    if (this.camera) {
      const angle = [0, 0.91, Math.PI, 1.8 + this.position * 0.72][this.camera]
      view.yaw += angle
      view.pitch = this.camera === 3 ? -0.45 : -0.18
      view.eye.copy(view.at).add(vec(Math.sin(view.yaw) * 6, 2.8, Math.cos(view.yaw) * 6))
      if (this.camera === 3) view.eye.y += 2.4
    }
    return view
  }
  // Local time magic uses the live tape, even if a highlight is open.
  past(seconds: number) {
    const frame = this.frames[Math.max(0, this.frames.length - 1 - Math.round(seconds * 18))]
    return new Map<number, Body>(frame?.objects.map((b) => [b.id, b]))
  }
}
function aTime(tape: Frame[]) {
  return tape[0].time
}
