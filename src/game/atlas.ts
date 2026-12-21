import { words as w, type Words } from './catalog.ts'
import type { Vector3 } from 'three/webgpu'

// A discovery records one verb, a seal records an ordered series of successful
// interactions. Invalid targets and previews never emit a discovery.
export const verbs = {
  sculpt: w('塑地', 'Sculpt', '造形'),
  build: w('建造', 'Build', '建築'),
  bloom: w('化瓣', 'Bloom', '花化'),
  restore: w('复原', 'Restore', '復元'),
  ignite: w('烈火', 'Fire', '発火'),
  freeze: w('冰霜', 'Ice', '氷結'),
  grow: w('再生', 'Regrow', '再生'),
  river: w('开河', 'River', '開河'),
  water: w('水球', 'Orb', '水弾'),
  grab: w('抓取', 'Grab', '掴む'),
  throw: w('投掷', 'Throw', '投げる'),
  orbit: w('环绕', 'Orbit', '周回'),
  fuse: w('合并', 'Fuse', '集束'),
  lift: w('反重力', 'Lift', '浮遊'),
  stop: w('时停', 'Stop', '停止'),
  volley: w('齐射', 'Volley', '斉射'),
  echo: w('残影', 'Echo', '残像'),
  rewind: w('回溯', 'Rewind', '巻き戻し'),
  gate: w('开门', 'Gate', '開門'),
  redirect: w('改向', 'Bend', '偏向'),
  awaken: w('唤醒', 'Awaken', '覚醒'),
  command: w('指令', 'Order', '指令'),
  grove: w('造林', 'Grove', '植林'),
  frost: w('冰域', 'Frost', '氷結域'),
  gust: w('疾风', 'Gust', '突風'),
  bolt: w('落雷', 'Bolt', '落雷'),
  storm: w('绯暴天眼', 'Storm', '嵐'),
  isle: w('升岛', 'Isle', '浮島'),
  pilot: w('驾驶', 'Pilot', '操縦'),
  dive: w('坠落', 'Drop', '落下'),
  meteor: w('天灾', 'Meteor', '天災'),
}
export type Verb = keyof typeof verbs
type Signal =
  | Verb
  | 'resume'
  | 'pass'
  | 'walk'
  | 'link'
  | 'gateA'
  | 'iceRiver'
  | 'iceAsh'
  | 'store'
  | 'triple'
type Step = [Signal, Words]
export interface School {
  name: Words
  title: Words
  spells: Verb[]
  steps: Step[]
}
export const schools: School[] = [
  {
    name: w('地形', 'Terrain', '地形'),
    title: w('立石为城', 'Stone city', '石の城'),
    spells: ['sculpt', 'build'],
    steps: [
      ['sculpt', w('X 抬地', 'X raise', 'X 隆起')],
      ['build', w('18m 内建造 · Tab 2', 'Tab 2 within 18m', '18m 以内に Tab 2')],
    ],
  },
  {
    name: w('花瓣', 'Petals', '花弁'),
    title: w('花落归尘', 'Full bloom', '花の帰還'),
    spells: ['bloom', 'restore'],
    steps: [
      ['bloom', w('8 命中造物', '8 bloom an object', '8 花化')],
      ['restore', w('Tab Z 复原', 'Tab Z restore it', 'Tab Z 復元')],
    ],
  },
  {
    name: w('元素', 'Elements', '元素'),
    title: w('灰烬新芽', 'From ash', '灰からの芽'),
    spells: ['ignite', 'freeze', 'grow'],
    steps: [
      ['ignite', w('Tab 1 点火', 'Tab 1 ignite', 'Tab 1 発火')],
      ['iceAsh', w('5m 内结冰', 'Freeze within 5m', '5m 以内で氷結')],
      ['grow', w('原地生长', 'Regrow here', '同じ場所で再生')],
    ],
  },
  {
    name: w('水流', 'Water', '水流'),
    title: w('一河琉璃', 'Glass river', '瑠璃の川'),
    spells: ['river', 'water'],
    steps: [
      ['river', w('Z 开河', 'Z carve', 'Z 開河')],
      ['iceRiver', w('Tab + 右 + 1 冻河', 'Tab + RMB + 1 freeze', 'Tab + 右 + 1 氷結')],
    ],
  },
  {
    name: w('引力', 'Gravity', '重力'),
    title: w('群星为弓', 'Stellar bow', '星の弓'),
    spells: ['grab', 'throw', 'orbit', 'fuse', 'lift'],
    steps: [
      ['grab', w('Tab 4 抓取', 'Tab 4 grab', 'Tab 4 掴む')],
      ['throw', w('松开投掷', 'Release', '投げる')],
      ['triple', w('Tab 5 聚星 ×3', 'Tab 5 orbit 3+', 'Tab 5 周回 ×3')],
      ['fuse', w('合并发射', 'Fuse', '集束')],
    ],
  },
  {
    name: w('时间', 'Time', '時間'),
    title: w('一瞬千刃', 'Frozen blades', '一瞬千刃'),
    spells: ['stop', 'volley', 'echo', 'rewind'],
    steps: [
      ['stop', w('Tab 6 时停', 'Tab 6 freeze', 'Tab 6 時停')],
      ['store', w('蓄 3 次齐射', 'Store 3 volleys', '斉射を3回')],
      ['resume', w('恢复时间', 'Resume', '再開')],
    ],
  },
  {
    name: w('空间', 'Space', '空間'),
    title: w('咫尺天涯', 'Fold space', '空間の扉'),
    spells: ['gate', 'redirect'],
    steps: [
      ['gateA', w('Tab + 右 + 7 设门', 'Tab + RMB + 7', 'Tab + 右 + 7')],
      ['link', w('异地连门', 'Link elsewhere', '別の場所に門')],
      ['pass', w('穿过双门', 'Pass through', '通過')],
    ],
  },
  {
    name: w('生命', 'Life', '生命'),
    title: w('巨像远征', 'Marching giants', '巨像の行進'),
    spells: ['awaken', 'command', 'grove'],
    steps: [
      ['awaken', w('Tab 8 唤醒', 'Tab 8 awaken', 'Tab 8 覚醒')],
      ['command', w('远处下令', 'Give an order', '遠くへ指令')],
      ['walk', w('巨像迈步', 'Walk', '歩く')],
    ],
  },
  {
    name: w('天气', 'Weather', '天候'),
    title: w('风暴之眼', 'Storm eye', '嵐の目'),
    spells: ['frost', 'gust', 'bolt', 'storm'],
    steps: [
      ['frost', w('空格 冰域', 'Space frost', 'スペース 氷域')],
      ['gust', w('Tab + 右 + V 阵风', 'Tab + RMB + V', 'Tab + 右 + V')],
      ['storm', w('V 绯暴天眼', 'V storm', 'V 嵐')],
    ],
  },
  {
    name: w('浮空', 'Sky', '天空'),
    title: w('天外飞山', 'Sky mountain', '天外飛山'),
    spells: ['isle', 'pilot', 'dive', 'meteor'],
    steps: [
      ['isle', w('青岚谷 Tab 0', 'Vale Tab 0', '谷 Tab 0')],
      ['pilot', w('接管驾驶', 'Pilot', '操縦')],
      ['dive', w('指定坠落点', 'Drop', '落下')],
    ],
  },
]
export const finale: Step[] = [
  ['sculpt', w('青岚谷塑地', 'Sculpt in the Vale', '谷で隆起')],
  ['build', w('建造', 'Build', '建築')],
  ['river', w('冲流开河', 'Cut a river', '開河')],
  ['iceRiver', w('冻结河水', 'Freeze the river', '川を凍結')],
  ['grove', w('种树林', 'Plant a grove', '植林')],
  ['awaken', w('唤醒巨像', 'Awaken stone', '巨像を起こす')],
  ['storm', w('召唤绯暴天眼', 'Call a storm', '嵐を呼ぶ')],
]
export const finaleTitle = w('创世终章', 'Genesis', '創世の終章')
export const ranks = [
  w('寻迹者', 'Seeker', '探求者'),
  w('织境师', 'Weaver', '織り手'),
  w('造物师', 'Shaper', '造物師'),
  w('执天者', 'Skykeeper', '天の主'),
  w('创世者', 'Worldmaker', '創世者'),
]
export type Progress = { verbs: Verb[]; seals: number[]; bonus: number }
export class Atlas {
  seen = new Set<Verb>()
  seals = new Set<number>()
  steps = schools.map(() => 0)
  marks = new Map<number, Vector3>()
  bonus = 0
  link = 0
  clock = 0
  stage = 0
  expired = false
  changed = 0
  constructor(progress?: Partial<Progress>) {
    if (Array.isArray(progress?.verbs))
      for (const v of progress.verbs) if (Object.hasOwn(verbs, v)) this.seen.add(v)
    if (Array.isArray(progress?.seals))
      for (const s of progress.seals) if (Number.isInteger(s) && s >= 0 && s <= 10) this.seals.add(s)
    if (Number.isInteger(progress?.bonus)) this.bonus = Math.min(45, Math.max(0, progress!.bonus!))
  }
  get discoveries() {
    return schools.filter((s) => s.spells.some((v) => this.seen.has(v))).length
  }
  get rank() {
    return ranks[
      this.seals.has(10)
        ? 4
        : this.seals.size >= 8
          ? 3
          : this.seals.size >= 4
            ? 2
            : this.discoveries >= 3
              ? 1
              : 0
    ]
  }
  get unlocked() {
    return this.discoveries === 10 && schools.every((_, i) => this.seals.has(i))
  }
  get save(): Progress {
    return { verbs: [...this.seen], seals: [...this.seals], bonus: this.bonus }
  }
  resetRun() {
    this.steps.fill(0)
    this.marks.clear()
    this.clock = 0
    this.stage = 0
    this.expired = false
  }
  tick(dt: number) {
    this.link = Math.max(0, this.link - dt)
    if (this.clock > 0 && (this.clock = Math.max(0, this.clock - dt)) === 0) {
      this.stage = 0
      this.expired = true
    }
  }
  record(signal: Signal, at: Vector3, world: number): Words | undefined {
    let notice: Words | undefined
    if (Object.hasOwn(verbs, signal) && !this.seen.has(signal as Verb)) {
      this.seen.add(signal as Verb)
      this.changed++
      notice = verbs[signal as Verb]
    }
    if (this.unlocked && !this.seals.has(10) && world === 2 && finale[this.stage]?.[0] === signal) {
      if (this.stage === 0) {
        this.expired = false
        this.clock = 60 + this.bonus
      }
      if (++this.stage === finale.length) {
        this.seals.add(10)
        this.changed++
        this.clock = 0
        return finaleTitle
      }
    }
    for (let i = 0; i < schools.length; i++) {
      const school = schools[i]
      if (this.seals.has(i)) continue
      const first = signal === school.steps[0][0]
      if (first) {
        this.marks.set(i, at.clone())
        this.steps[i] = 0
      }
      if (school.steps[this.steps[i]][0] !== signal) continue
      const mark = this.marks.get(i)
      if (!first && mark) {
        const distance = Math.hypot(mark.x - at.x, mark.z - at.z)
        if ((i === 0 && distance > 18) || (i === 1 && distance > 2) || (i === 2 && distance > 5)) continue
      }
      if (++this.steps[i] === school.steps.length) {
        if (this.link > 0) this.bonus = Math.min(45, this.bonus + 5)
        this.link = 90
        this.seals.add(i)
        this.changed++
        notice = school.title
      }
    }
    return notice
  }
}
