import type { Vector3 } from 'three/webgpu'
import {
  alternate,
  art,
  chargeable,
  genesis,
  palette,
  primary,
  structures,
  tint,
  words as w,
  worlds,
  type Art,
  type Words,
} from './catalog.ts'
import { Atlas, type Progress } from './atlas.ts'
import {
  center,
  height,
  makeBody,
  populate,
  radius,
  visible,
  type Body,
  type Casting,
  type Effect,
  type Gate,
  type Pose,
  type Shape,
  type Shot,
} from './entities.ts'
import { clamp, distance, random, Terrain, vec } from './terrain.ts'
import { beginHold, cast, interrupt, releaseHold, updateHold } from './spells.ts'
import { moveActors, moveShots, movePlayer, swarm, updateFields } from './physics.ts'
import { release, type CastCue } from './cues.ts'
import { Reel } from './reel.ts'

export type Toast = { text: Words; time: number; gold: boolean }
export type Accent = 'collapse' | 'swordfall' | 'flourish' | 'rupture' | 'draw' | 'thrust'
export type Cue = { skill: Effect['art'] | Accent; power: number }
export const playerHeight = 1.94
export class Game {
  world = 0
  revision = 0
  time = 0
  clock = 0
  serial = 0
  atlas: Atlas
  land = new Terrain(0)
  objects: Body[] = []
  gates: Gate[] = []
  waygate?: Gate
  cues: CastCue[] = []
  effects: Effect[] = []
  shots: Shot[] = []
  sounds: Cue[] = []
  planned: { due: number; run: () => void }[] = []
  at = vec()
  velocity = vec()
  yaw = 0
  pitch = -0.15
  zoom = 4.6
  moveX = 0
  moveY = 0
  alternate = false
  ice = false
  cast?: Casting
  pose?: Pose
  marker?: 'blast' | 'thunder'
  keys = new Set<string>()
  target = vec()
  hand = vec()
  cursor = vec()
  direction = vec(0, 0, -1)
  eye = vec()
  right = vec(1, 0, 0)
  forward = vec(0, 0, -1)
  sword = false
  energy = 0
  combo = 0
  comboTimer = 0
  beat = 0
  stopped = false
  stored = 0
  frozenAt = vec()
  redirect = 0
  gateDelay = 0
  flight = 0
  shake = 0
  transition = 0
  trap = true
  hunt = false
  kills = 0
  streak = 0
  best = 0
  streakTimer = 0
  hits = 0
  elites = 0
  autoFire = false
  shotTimer = 0
  blinkTimer = 0
  barrier = 0
  pilot?: Body
  trailTimer = 0
  toast?: Toast
  guide?: Words
  rng = random(203)
  reel = new Reel()
  constructor(progress?: Partial<Progress>) {
    this.atlas = new Atlas(progress)
    this.load(0, false)
  }
  get orbit() {
    return this.objects.filter((b) => b.state === 'orbit')
  }
  get isle() {
    return this.objects.find((b) => b.kind === 'isle' && visible(b))
  }
  get enemies() {
    return this.objects.filter((b) => b.kind === 'drone' && visible(b))
  }
  get busy() {
    return !!(this.pose && this.pose.age < this.pose.duration * 0.72)
  }
  get charge() {
    return this.cast ? clamp(this.cast.life / 1.28) : 0
  }
  get active() {
    return this.cast?.art ?? this.marker ?? this.pose?.art
  }
  get aim() {
    return this.marker || (this.cast && structures.has(this.cast.art)) ? this.target : this.cursor
  }
  message(text: Words, time = 2.2, gold = false) {
    this.toast = { text, time, gold }
  }
  mark(signal: Parameters<Atlas['record']>[0], at = this.target) {
    const seals = this.atlas.seals.size
    const notice = this.atlas.record(signal, at, this.world)
    if (notice && this.atlas.seals.size > seals) {
      this.message(notice, 3.4, true)
      this.play('heal', 1.5)
      this.fx('heal', this.at, 2, palette.gold, 1.5)
    } else if (notice && !this.toast?.gold) this.message(notice, 1.35)
  }
  load(index: number, transition = true) {
    this.revision++
    this.world = (index + worlds.length) % worlds.length
    this.resetInput()
    this.land = new Terrain(this.world)
    this.at.copy(this.land.surface(0, 13))
    this.at.y += 0.52
    this.yaw = 0
    this.pitch = -0.15
    this.velocity.setScalar(0)
    this.marker = this.cast = this.pilot = this.waygate = this.pose = this.toast = this.guide = undefined
    this.planned = []
    this.objects = []
    this.cues = []
    this.effects = []
    this.shots = []
    this.sounds = []
    this.gates = []
    this.sword = this.hunt = this.stopped = false
    this.gateDelay =
      this.redirect =
      this.flight =
      this.shake =
      this.stored =
      this.energy =
      this.combo =
      this.beat =
      this.comboTimer =
        0
    this.shotTimer =
      this.blinkTimer =
      this.streak =
      this.best =
      this.hits =
      this.kills =
      this.elites =
      this.streakTimer =
      this.barrier =
        0
    this.trap = this.world !== 4
    this.serial = 0
    this.trailTimer = 0
    this.clock = 0
    this.transition = transition ? 1 : 0
    this.rng = random(235 + this.world)
    this.atlas.resetRun()
    this.reel.clear()
    populate(this.land, (kind, p, s) => this.spawn(kind, p, s, false))
    this.updateAim()
    if (transition) {
      this.message(worlds[this.world], 2.5)
      this.play('warp', 1.2)
      this.fx('warp', this.at, 20, palette.blue, 1.15)
    }
  }
  spawn(kind: Shape, p: Vector3, s = 1, born = true) {
    const b = makeBody(++this.serial, kind, p, s, born)
    this.objects.push(b)
    return b
  }
  remove(b: Body) {
    const i = this.objects.indexOf(b)
    if (i >= 0) this.objects.splice(i, 1)
  }
  fx(art: Effect['art'], at: Vector3, radius: number, color: number, life: number, to = at, delay = 0) {
    const effect: Effect = {
      id: ++this.serial,
      art,
      at: at.clone(),
      to: to.clone(),
      radius,
      color,
      age: -delay,
      life,
      delay,
    }
    if (this.effects.length >= 240) this.effects.shift()
    this.effects.push(effect)
    return effect
  }
  play(skill: Cue['skill'], power = 1) {
    if (this.sounds.length < 20) this.sounds.push({ skill, power })
  }
  later(seconds: number, run: () => void) {
    if (this.planned.length < 350) this.planned.push({ due: this.clock + seconds, run })
  }
  animate(skill: Art, duration: number, target = this.target, power = 1) {
    this.pose = { art: skill, age: 0, duration, from: this.at.clone(), target: target.clone(), power }
    release(this, skill, target, power)
    this.play(skill, power)
  }
  projectile(
    art: Art,
    from: Vector3,
    to: Vector3,
    speed: number,
    r: number,
    damage: number,
    target?: Body,
    enemy = false,
  ) {
    const v = to.clone().sub(from).normalize().multiplyScalar(speed)
    const shot: Shot = {
      id: ++this.serial,
      art,
      at: from.clone(),
      v,
      initial: from.clone(),
      age: 0,
      life: 4.2,
      r,
      potency: 1,
      damage,
      target: target?.id,
      enemy,
      gateDelay: 0,
      color: enemy ? palette.red : tint(art, this.ice),
    }
    if (this.shots.length >= 200) this.shots.shift()
    this.shots.push(shot)
    return shot
  }
  look(dx: number, dy: number) {
    this.yaw -= dx * 0.0025
    this.pitch = clamp(this.pitch - dy * 0.00235, -1.22, 1.16)
    this.updateAim()
  }
  updateAim() {
    this.forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
    this.right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
    this.direction.copy(this.forward).multiplyScalar(Math.cos(this.pitch))
    this.direction.y = Math.sin(this.pitch)
    this.eye.copy(this.at).addScaledVector(this.direction, -this.zoom)
    this.eye.y += this.sword ? 1.52 : 2.26
    this.eye.y = Math.max(this.eye.y, this.land.floor(this.eye.x, this.eye.z) + 0.32)
    this.target.copy(this.land.ray(this.eye, this.direction, 55))
    if (distance(this.at, this.target) < 2.1)
      this.target.copy(
        this.land.surface(this.at.x + this.forward.x * 2.25, this.at.z + this.forward.z * 2.25),
      )
    this.hand.copy(this.at).addScaledVector(this.forward, 0.57).addScaledVector(this.right, 0.28)
    this.hand.y += 1.36
    this.cursor
      .copy(this.eye)
      .addScaledVector(this.direction, Math.min(85, this.target.distanceTo(this.eye)))
    if (this.pitch >= 0) this.cursor.copy(this.eye).addScaledVector(this.direction, 68)
    else this.cursor.copy(this.target)
    const aimed = this.pick(
      (b) => visible(b) && b.state !== 'held' && b.state !== 'orbit' && b.kind !== 'isle',
      0.27,
      78,
      false,
    )
    if (aimed) this.cursor.copy(center(aimed))
  }
  // Test the camera ray against a stack of spheres for tall constructs. A
  // narrow cone assists the cursor without grabbing something behind the pilot.
  pick(accept: (b: Body) => boolean, assist = 0.75, limit = 40, nearGround = true) {
    let best: Body | undefined,
      score = Infinity
    for (const b of this.objects) {
      if (!accept(b)) continue
      const point = center(b),
        len = point.distanceTo(this.eye)
      const r = radius(b)
      if (len > limit + this.zoom + r) continue
      const dx = point.x - this.eye.x,
        dz = point.z - this.eye.z
      const d = dx * this.forward.x + dz * this.forward.z
      if (d < this.zoom + 0.3) continue
      const h = Math.abs(dx * this.right.x + dz * this.right.z)
      const v = Math.max(
        0,
        Math.abs(point.y - this.eye.y - d * Math.tan(this.pitch)) - Math.max(0, height(b) / 2 - r),
      )
      const miss = Math.hypot(h, v) / (r + assist * (1 + d * 0.045))
      const proximity = nearGround ? distance(b.at, this.target) / (r + assist * 3) : Infinity
      const rank = Math.min(miss, proximity)
      if (rank < 1 && rank + d * 0.015 < score) {
        score = rank + d * 0.015
        best = b
      }
    }
    return best
  }
  bindings() {
    return this.keys.has('Tab') ? (this.keys.has('RMB') ? alternate : genesis) : primary
  }
  down(key: string) {
    if (this.keys.has(key)) return
    this.keys.add(key)
    if (key === 'LMB') this.autoFire = false
    if (key === 'T') {
      this.load(this.world + 1)
      return
    }
    if (key === 'L') {
      this.load(this.world)
      this.message(w('场景已复原', 'World restored', '世界を復元'))
      return
    }
    if (key === 'U') {
      if (this.busy || this.cast) {
        this.message(w('动作结束后可切换', 'Finish the action first', '動作中は切り替えできません'))
        return
      }
      this.alternate = !this.alternate
      this.fx('heal', this.at, 1.5, palette.gold, 0.88)
      this.play('warp')
      return
    }
    if (key === 'Y') {
      swarm(this, !this.hunt)
      return
    }
    if (key === '9') {
      this.ice = !this.ice
      this.play('freeze', 0.6)
      return
    }
    if (key === 'Escape') {
      this.cancel()
      return
    }
    if (this.marker) {
      const skill = this.marker
      if (key === 'RMB' || primary[key] === skill) {
        this.marker = undefined
        return
      }
      if (key === 'LMB') {
        this.marker = undefined
        cast(this, skill)
        return
      }
    }
    if (this.cast) {
      if (key === 'R' && (structures.has(this.cast.art) || this.cast.body)) {
        this.cast.turn += Math.PI / 6
        return
      }
      if (key === 'Space' && this.cast.water) {
        this.cast.art = 'ice'
        return
      }
      if (key === 'RMB' && this.cast.art === 'sculpt') this.cast.dig = true
      return
    }
    if (key === 'K' && !this.keys.has('Tab')) {
      this.toggleSword()
      return
    }
    if (this.sword) {
      if (key === 'LMB') this.autoFire = true
      if (key === 'LMB' || key === 'RMB' || key === 'Shift' || key === 'C' || key === 'Space') {
        cast(
          this,
          key === 'RMB'
            ? this.energy >= 1
              ? 'eclipse'
              : 'moon'
            : key === 'LMB'
              ? 'slash'
              : key === 'Space'
                ? 'moon'
                : 'lunge',
        )
      }
      return
    }
    const skill = this.bindings()[key]
    if (!skill || !Object.hasOwn(art, skill)) return
    if (skill === 'bolt') this.autoFire = true
    if (skill === 'blink') {
      cast(this, skill)
      return
    }
    if (skill === 'blast' || skill === 'thunder') {
      this.marker = skill
      this.play('circle', 0.5)
      return
    }
    if (chargeable.has(skill)) beginHold(this, skill, key)
    else cast(this, skill)
  }
  up(key: string) {
    this.keys.delete(key)
    if (key === 'LMB') this.autoFire = false
    if (key === 'RMB' && this.cast?.art === 'sculpt') this.cast.dig = false
    if (this.cast?.key === key) {
      const c = this.cast
      this.cast = undefined
      releaseHold(this, c)
    }
  }
  press(key: string) {
    this.down(key)
    this.up(key)
  }
  wheel(amount: number) {
    const factor = Math.exp(-amount * 0.0012)
    if (this.cast) this.cast.scale = clamp(this.cast.scale * factor, 0.45, 2.55)
    else this.zoom = clamp(this.zoom / factor, 3.4, 13)
    this.updateAim()
  }
  leaveIsle() {
    if (!this.pilot) return
    const isle = this.pilot
    this.pilot = undefined
    isle.state = 'rest'
    isle.origin.copy(isle.at)
    isle.origin.y -= 9
  }
  toggleSword() {
    // Ground combat and steering have mutually exclusive movement rules.
    this.leaveIsle()
    this.sword = !this.sword
    this.marker = undefined
    this.pose = undefined
    this.energy = this.combo = 0
    this.fx('circle', this.at, 3, palette.lilac, 0.65)
    this.play('sword')
    this.objects = this.objects.filter((b) => b.kind !== 'dummy')
    if (this.sword) {
      const watchers = this.objects.filter((b) => b.kind === 'sentinel' && visible(b))
      if (watchers.length || this.hunt)
        this.message(
          w('监视者已降落 · 挥剑迎击', 'Watchers landing · strike now', '監視者が着地・剣で迎撃'),
        )
      for (let i = -1; i <= 1; i++) {
        const p = this.at
          .clone()
          .addScaledVector(this.forward, 3.35)
          .addScaledVector(this.right, i * 2.5)
        this.spawn('dummy', this.land.surface(p.x, p.z)).yaw = this.yaw
      }
    }
  }
  cancel() {
    if (this.cast) interrupt(this.cast)
    this.cast = this.marker = undefined
  }
  resetInput() {
    this.keys.clear()
    this.autoFire = false
    this.moveX = this.moveY = 0
    this.cancel()
  }
  tick(seconds: number) {
    let left = clamp(seconds, 0, 0.25)
    while (left > 1e-6) {
      const dt = Math.min(left, 1 / 60)
      this.step(dt)
      left -= dt
    }
  }
  private step(dt: number) {
    this.time += dt
    const worldDt = this.stopped ? 0 : dt
    this.clock += worldDt
    while (this.cues.length && this.clock - this.cues[0].time > 13) this.cues.shift()
    this.atlas.tick(dt)
    this.transition = Math.max(0, this.transition - dt)
    this.shake *= Math.exp(-dt * 7.4)
    this.shotTimer -= dt
    this.blinkTimer -= dt
    this.gateDelay -= dt
    this.barrier -= dt
    this.redirect -= dt
    this.streakTimer -= dt
    this.comboTimer -= dt
    this.beat -= dt
    if (this.comboTimer <= 0) this.combo = 0
    if (this.streakTimer <= 0) this.streak = 0
    if (this.toast && (this.toast.time -= dt) <= 0) this.toast = undefined
    if (this.pose && (this.pose.age += dt) > this.pose.duration) this.pose = undefined
    for (const f of this.planned.filter((f) => f.due <= this.clock)) {
      const idx = this.planned.indexOf(f)
      if (idx >= 0) {
        this.planned.splice(idx, 1)
        f.run()
      }
    }
    movePlayer(this, dt)
    this.updateAim()
    if (this.cast) {
      this.cast.life += dt
      updateHold(this, this.cast, dt)
    } else if (
      this.autoFire &&
      this.keys.has('LMB') &&
      !this.keys.has('Tab') &&
      !this.marker &&
      this.shotTimer <= 0
    )
      cast(this, this.sword ? 'slash' : 'bolt')
    this.land.tick(worldDt)
    moveActors(this, worldDt, dt)
    moveShots(this, worldDt)
    updateFields(this, dt)
    for (const gate of this.gates) gate.age += dt
    if (this.waygate) this.waygate.age += dt
    this.reel.record(this, dt)
  }
}
