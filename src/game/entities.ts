import type { Vector3 } from 'three/webgpu'
import { TAU, random, vec, type Terrain } from './terrain.ts'
import type { Art } from './catalog.ts'

export type Shape =
  | 'rock'
  | 'tower'
  | 'bridge'
  | 'temple'
  | 'tree'
  | 'sentinel'
  | 'drone'
  | 'dummy'
  | 'titan'
  | 'car'
  | 'chunk'
  | 'block'
  | 'isle'
export type State =
  | 'rest'
  | 'flight'
  | 'held'
  | 'orbit'
  | 'air'
  | 'gone'
  | 'petals'
  | 'walk'
  | 'pilot'
  | 'fall'
export type Body = {
  id: number
  kind: Shape
  state: State
  at: Vector3
  origin: Vector3
  v: Vector3
  yaw: number
  scale: number
  baseScale: number
  hp: number
  maxHp: number
  age: number
  timer: number
  fire: number
  cold: number
  gateDelay: number
  target?: Vector3
  born: boolean
  was?: Shape
  hit: number
  order: number
  elite: boolean
}
export type Gate = { at: Vector3; dir: Vector3; age: number; world?: number }
export type Shot = {
  id: number
  origin?: Art
  art: Art
  at: Vector3
  v: Vector3
  initial: Vector3
  age: number
  life: number
  r: number
  potency: number
  color: number
  damage: number
  target?: number
  enemy: boolean
  gateDelay: number
}
export type Effect = {
  id: number
  origin?: Art
  art:
    | Art
    | 'warp'
    | 'impact'
    | 'shatter'
    | 'circle'
    | 'sparks'
    | 'wake'
    | 'glow'
    | 'trail'
    | 'heal'
    | 'fizzle'
  at: Vector3
  to: Vector3
  radius: number
  color: number
  age: number
  life: number
  delay: number
}
export type Casting = {
  art: Art
  key: string
  life: number
  scale: number
  turn: number
  body?: Body
  dig: boolean
  water: boolean
}
export type Pose = {
  art: Art
  duration: number
  age: number
  target: Vector3
  from: Vector3
  power: number
}
export function radius(b: Body) {
  return (
    b.scale *
    {
      rock: 1,
      tower: 1.5,
      bridge: 2.1,
      temple: 2,
      tree: 1.2,
      sentinel: 1,
      drone: 0.58,
      dummy: 0.65,
      titan: 1.25,
      car: 1.65,
      chunk: 0.34,
      block: 0.6,
      isle: 5.5,
    }[b.kind]
  )
}
export function height(b: Body) {
  return (
    b.scale *
    {
      rock: 1.55,
      tower: 8,
      bridge: 2.9,
      temple: 5,
      tree: 5.4,
      sentinel: 2,
      drone: 1.25,
      dummy: 1.8,
      titan: 5,
      car: 1.55,
      chunk: 0.6,
      block: 1,
      isle: 1.8,
    }[b.kind]
  )
}
export const center = (b: Body) => b.at.clone().add(vec(0, height(b) * 0.5, 0))
export const isBuilding = (b: Body) => b.kind === 'temple' || b.kind === 'tower' || b.kind === 'bridge'
export const visible = (b: Body) => b.state !== 'gone' && b.state !== 'petals'
export const portable = (b: Body) =>
  visible(b) && !['drone', 'sentinel', 'dummy', 'isle', 'titan'].includes(b.kind)
export function makeBody(id: number, kind: Shape, at: Vector3, scale: number, born: boolean): Body {
  const maxHp =
    kind === 'drone'
      ? 1
      : kind === 'sentinel'
        ? 4
        : kind === 'titan'
          ? 9
          : kind === 'dummy'
            ? 5
            : kind === 'rock' && scale < 2
              ? 2
              : 4
  return {
    id,
    kind,
    at: at.clone(),
    origin: at.clone(),
    scale,
    baseScale: scale,
    born,
    state: 'rest',
    yaw: 0,
    v: vec(),
    hp: maxHp,
    maxHp,
    age: 0,
    timer: 0,
    fire: 0,
    cold: 0,
    gateDelay: 0,
    hit: 0,
    order: 0,
    elite: false,
  }
}
export function populate(land: Terrain, spawn: (kind: Shape, at: Vector3, scale: number) => Body) {
  const world = land.world,
    rand = random(432 + world)
  for (let i = 0; i < 58; i++) {
    const x = (i % 2 ? 1 : -1) * ((world === 1 ? 6.7 : 4.8) + rand() * (world === 3 ? 5.4 : 21))
    const z = 22 - rand() * 63
    const rock = spawn(
      'rock',
      land.surface(x, z),
      0.4 + rand() ** 2 * (world === 1 ? (z > 1 ? 1.52 : 3.35) : world === 3 ? 0.75 : 1.9),
    )
    rock.yaw = rand() * TAU
  }
  for (const [x, z, s] of [
    [-3.7, 4, 1.25],
    [4.2, 1, 1.02],
    [-2, -6, 0.85],
    [2.4, -10, 1.65],
    [-5.3, -14, 1.3],
  ]) {
    spawn('rock', land.surface(x, z), s)
  }
  if (world === 3) {
    for (let i = 0; i < 12; i++) {
      const car = spawn('car', land.surface((i % 2 ? 1 : -1) * (4.5 + rand() * 1.5), 9 - i * 5), 0.9)
      car.yaw = rand() * 0.53 - 0.28 + Math.PI * (i % 2)
      if (i < 2 || i === 7) car.fire = 1e6
    }
  }
  if (world === 2) {
    for (let i = 0; i < 5; i++) {
      const giant = spawn('titan', land.surface((i - 2.2) * 10, -22 - rand() * 13), 2.05 + rand() * 0.8)
      giant.yaw = i * 0.86
    }
  }
  if (world < 3)
    for (let i = 0; i < (world === 2 ? 9 : 15); i++) {
      const a = i * 2.4,
        r = 4 + rand() * 12
      const p = i === 0 ? vec(0, 1.35, -7) : vec(Math.sin(a) * r, rand() * 5 + 1, -12 + Math.cos(a) * r)
      if (world === 2) p.y += 10
      const s = spawn('sentinel', p, i === 0 ? 1 : i % 5 === 0 ? 1.8 : 0.65 + rand() * 0.48)
      s.yaw = rand() * TAU
    }
}
