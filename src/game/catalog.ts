// The simulation deals in actions. Keyboard chords, touch controls and the guide
// share this table, including skills whose meaning depends on the current realm.
export type Words = readonly [string, string, string]
export const words = (zh: string, en: string, ja: string): Words => [zh, en, ja]
export const langs = ['zh', 'en', 'ja'] as const
export type Lang = (typeof langs)[number]
export const local = (lang: Lang, s: Words) => s[langs.indexOf(lang)]
export const worlds = [
  words('坠环盆地', 'Fallen Orbit', '墜環盆地'),
  words('夜石阵', 'Obsidian Circle', '夜の石陣'),
  words('青岚谷', 'Verdant Vale', '青嵐の谷'),
  words('灰港', 'Greyhaven', '灰の港'),
  words('悬金渊', 'Aureole', '金環の淵'),
]
export const art = {
  bolt: words('普攻', 'Pulse', '通常攻撃'),
  beam: words('气功波', 'Chi beam', '気功波'),
  scan: words('信息弹', 'Seeker scan', '追尾弾'),
  star: words('手里剑', 'Shuriken', '手裏剣'),
  hole: words('黑洞', 'Black hole', 'ブラックホール'),
  sky: words('星陨', 'Skyfall', '星降り'),
  blast: words('爆裂魔法', 'Explosion', '爆裂魔法'),
  thunder: words('引雷', 'Thunder call', '招雷'),
  cleave: words('开天', 'Sky cleaver', '開天'),
  swords: words('剑阵', 'Sword rain', '剣陣'),
  bloom: words('花之弓', 'Bloom bow', '花の弓'),
  storm: words('绯暴天眼', 'Crimson eye', '紅の嵐'),
  shower: words('星陨潮', 'Starfall', '流星群'),
  sculpt: words('塑地', 'Sculpt', '造形'),
  river: words('开河', 'Cut river', '開河'),
  frost: words('冰域', 'Frost field', '氷結域'),
  sword: words('剑士', 'Sword stance', '剣士'),
  ignite: words('点火', 'Ignite', '発火'),
  tower: words('建塔', 'Tower', '塔'),
  water: words('水球', 'Water orb', '水弾'),
  grab: words('抓取', 'Grab', '掴む'),
  orbit: words('聚星', 'Orbit', '周回'),
  stop: words('时停', 'Stop time', '時間停止'),
  waygate: words('跨界门', 'World gate', '異界門'),
  awaken: words('唤醒', 'Awaken', '覚醒'),
  lift: words('升岛', 'Raise isle', '島を浮かす'),
  fireOne: words('逐颗发射', 'Fire one', '一発ずつ'),
  antigravity: words('反重力', 'Levitate', '浮遊'),
  grove: words('植林', 'Grove', '植林'),
  lightning: words('落雷', 'Bolt', '落雷'),
  rewind: words('局部回溯', 'Rewind', '巻き戻し'),
  restore: words('花瓣复原', 'Restore petals', '花弁復元'),
  meteor: words('召唤陨石', 'Meteor', '隕石'),
  redirect: words('改变弹道', 'Deflect', '偏向'),
  enchant: words('飞行附魔', 'Flight trail', '飛行属性'),
  freeze: words('冰冻', 'Freeze', '凍結'),
  bridge: words('架桥', 'Bridge', '架橋'),
  ice: words('冰球', 'Ice orb', '氷弾'),
  haul: words('抓整栋楼', 'Lift building', '建物を掴む'),
  fuse: words('合并发射', 'Fuse', '集束'),
  volley: words('连射飞刃', 'Volley', '斉射'),
  gates: words('双门', 'Gate pair', '双門'),
  command: words('指挥巨像', 'Command', '指令'),
  dive: words('砸落浮岛', 'Drop isle', '島を落とす'),
  undoBuild: words('撤销建造', 'Undo build', '建築を戻す'),
  press: words('重力下压', 'Gravity slam', '重力'),
  temple: words('建神殿', 'Temple', '神殿'),
  gust: words('阵风', 'Gust', '突風'),
  echo: words('召唤残影', 'Echo', '残像'),
  undoLand: words('撤销地形', 'Undo terrain', '地形を戻す'),
  pilot: words('驾驶浮岛', 'Pilot isle', '島の操縦'),
  swap: words('双门换物', 'Exchange', '位置交換'),
  release: words('解除巨像', 'Release golem', '巨像を戻す'),
  blink: words('闪现', 'Blink', '瞬間移動'),
  slash: words('连斩', 'Chain cut', '連撃'),
  lunge: words('冲闪', 'Dash cut', '瞬斬'),
  moon: words('挑月', 'Moonrise', '昇月'),
  eclipse: words('月蚀', 'Eclipse', '月蝕'),
}
export type Art = keyof typeof art
export const primary: Record<string, Art> = {
  '1': 'beam',
  '2': 'scan',
  '3': 'star',
  '4': 'hole',
  '5': 'sky',
  R: 'blast',
  F: 'thunder',
  '6': 'cleave',
  '7': 'swords',
  '8': 'bloom',
  V: 'storm',
  B: 'shower',
  X: 'sculpt',
  Z: 'river',
  Space: 'frost',
  K: 'sword',
  LMB: 'bolt',
  C: 'blink',
}
export const genesis: Record<string, Art> = {
  '1': 'ignite',
  '2': 'tower',
  '3': 'water',
  '4': 'grab',
  '5': 'orbit',
  '6': 'stop',
  '7': 'waygate',
  '8': 'awaken',
  '0': 'lift',
  R: 'fireOne',
  F: 'antigravity',
  B: 'grove',
  V: 'lightning',
  X: 'rewind',
  Z: 'restore',
  Space: 'meteor',
  K: 'redirect',
  LMB: 'enchant',
}
export const alternate: Record<string, Art> = {
  '1': 'freeze',
  '2': 'bridge',
  '3': 'ice',
  '4': 'haul',
  '5': 'fuse',
  '6': 'volley',
  '7': 'gates',
  '8': 'command',
  '0': 'dive',
  R: 'undoBuild',
  F: 'press',
  B: 'temple',
  V: 'gust',
  X: 'echo',
  Z: 'undoLand',
  Space: 'pilot',
  K: 'swap',
  LMB: 'release',
}
export const mainKeys = ['1', '2', '3', '4', '5', 'R', 'F', '6', '7', '8', 'V', 'B', 'X', 'Z', 'Space', 'K']
export const sideKeys = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '0',
  'R',
  'F',
  'B',
  'V',
  'X',
  'Z',
  'Space',
  'K',
  'LMB',
]
export const chargeable = new Set<Art>([
  'beam',
  'scan',
  'star',
  'hole',
  'sky',
  'sculpt',
  'grab',
  'haul',
  'bridge',
  'tower',
  'temple',
  'water',
  'ice',
])
export const structures = new Set<Art>(['bridge', 'tower', 'temple'])
export const palette = {
  amber: 0xffa049,
  blue: 0x68dfff,
  lilac: 0xba8bff,
  rose: 0xff7ac3,
  red: 0xff443e,
  jade: 0x7cffbf,
  gold: 0xffdc82,
  white: 0xe2f6ff,
}
export function tint(skill: Art, ice = false) {
  if (skill === 'beam') return ice ? palette.blue : palette.amber
  if (
    [
      'hole',
      'sky',
      'orbit',
      'grab',
      'haul',
      'fireOne',
      'fuse',
      'antigravity',
      'press',
      'eclipse',
      'moon',
      'slash',
      'lunge',
      'echo',
    ].includes(skill)
  )
    return palette.lilac
  if (['blast', 'ignite', 'shower', 'meteor', 'dive'].includes(skill)) return palette.amber
  if (['cleave', 'storm'].includes(skill)) return palette.red
  if (['bloom', 'restore'].includes(skill)) return palette.rose
  if (['grove', 'awaken', 'command', 'sculpt', 'lift', 'pilot', 'rewind'].includes(skill))
    return palette.jade
  if (structures.has(skill) || ['bolt', 'swords', 'gates', 'waygate', 'swap', 'stop'].includes(skill))
    return palette.gold
  return palette.blue
}
