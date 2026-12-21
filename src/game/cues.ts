import type { Vector3 } from 'three/webgpu'
import type { Art } from './catalog.ts'
import type { Game, Accent } from './game.ts'
import type { Shot } from './entities.ts'

// Each entry records a release, not a series of draw calls. Keeping the
// coordinates in the simulation makes pause, replay and arbitrary seeks agree.
export const effects = {
  beam: 'qi',
  scan: 'scan',
  star: 'blade',
  hole: 'hole',
  sky: 'rift',
  thunder: 'thunder',
  lightning: 'thunder',
  meteor: 'rift',
  blast: 'blast',
  cleave: 'ex',
  swords: 'court',
  bloom: 'bloom',
  storm: 'eye',
  shower: 'field',
  slash: 'sword',
  lunge: 'sword',
  moon: 'sword',
  eclipse: 'sword',
} as const
export type Move = keyof typeof effects
export type Spell = (typeof effects)[Move]
export const isMove = (art: string): art is Move => Object.hasOwn(effects, art)

export interface CastCue {
  id: number
  art: Move
  time: number
  power: number
  source: Vector3
  hand: Vector3
  forward: Vector3
  target: Vector3
  ice: boolean
  combo: number
  missile?: number
  impact?: number
}

function accent(g: Game, id: number, after: number, sound: Accent) {
  g.later(after, () => {
    if (g.cues.some((c) => c.id === id)) g.play(sound)
  })
}

export function release(g: Game, art: Art, target: Vector3, power: number) {
  if (!isMove(art)) return
  const shot = art === 'hole' || art === 'star' ? g.shots.at(-1) : undefined
  const cue: CastCue = {
    id: ++g.serial,
    art,
    time: g.clock,
    power,
    source: g.at.clone(),
    hand: g.hand.clone(),
    forward: g.forward.clone(),
    target: target.clone(),
    ice: g.ice,
    combo: g.combo,
    missile: shot?.art === art ? shot.id : undefined,
  }
  // The newest play of a skill owns its detailed layers. All projectiles and
  // fields still live independently in the simulation, including older shots.
  g.cues = g.cues.filter((c) => effects[c.art] !== effects[art]).slice(-6)
  g.cues.push(cue)
  // These accents follow simulation time. They wait through a time stop and
  // disappear with the spell if it is replaced or the world is reset.
  switch (art) {
    case 'sky':
    case 'meteor':
      accent(g, cue.id, 0.87, 'rupture')
      break
    case 'swords':
      accent(g, cue.id, 3.34, 'draw')
      accent(g, cue.id, 4.11, 'swordfall')
      break
    case 'cleave':
      accent(g, cue.id, 0.81, 'rupture')
      break
    case 'eclipse':
      accent(g, cue.id, 0.73, 'thrust')
      break
    case 'blast':
      accent(g, cue.id, 0.71, 'rupture')
      break
    case 'bloom':
      accent(g, cue.id, 2.91, 'flourish')
      break
    case 'shower':
      accent(g, cue.id, 3.44, 'swordfall')
      break
  }
}
export function arrive(g: Game, shot: Shot, at: Vector3) {
  const index = g.cues.findIndex((c) => c.missile === shot.id)
  if (index < 0) return
  const c = g.cues[index]
  if (c.art === 'star') accent(g, c.id, 0.92, 'thrust')
  if (c.art === 'hole') {
    accent(g, c.id, 3.68, 'draw')
    accent(g, c.id, 4.48, 'collapse')
  }
  // Do not mutate a cue that may still belong to an earlier replay frame.
  g.cues[index] = { ...c, target: at.clone(), impact: g.clock - c.time }
}
