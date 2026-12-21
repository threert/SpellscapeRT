import {
  art,
  primary,
  genesis,
  alternate,
  local,
  worlds,
  mainKeys,
  sideKeys,
  structures,
  tint,
  type Art,
  type Lang,
} from '../game/catalog.ts'
import type { Game } from '../game/game.ts'
import { schools, finale } from '../game/atlas.ts'
import { button, key, label, pad } from './pages.ts'
import { crest, icon } from './icon.ts'

export interface Controls {
  lang: Lang
  touch: boolean
  page: number
  deck: number
  tips: boolean
  guide: boolean
  pin: number
  stats: boolean
}
const hue = (name: Art, ice = false) => '#' + tint(name, ice).toString(16).padStart(6, '0')
function alias(k: string, lang: Lang) {
  const t = label(lang)
  return k === 'Space'
    ? t('空格', 'Space', '空白')
    : k === 'LMB'
      ? t('左', 'LMB', '左')
      : k === 'RMB'
        ? t('右', 'RMB', '右')
        : k
}
function slot(k: string, n: Art, layer: number, lang: Lang, ice = false) {
  const l = local(lang, art[n])
  const short = alias(k, lang)
  const hotkey = (layer ? (layer === 1 ? 'Tab + ' : 'Tab + ' + alias('RMB', lang) + ' + ') : '') + short
  return `<button class="slot" data-hold="${k}" data-layer="${layer}" data-skill="${n}" title="${hotkey} · ${l}" aria-label="${hotkey} · ${l}" style="--tint:${hue(n, ice)}">
  ${key(hotkey)}<i>${icon(n)}</i><span>${l}</span></button>`
}
const compact = (k: string, label: string) => button(k, key(k) + ' ' + label)
function guide(lang: Lang, touch: boolean) {
  const t = label(lang)
  const moves = [
    ['W A S D', t('移动 · 鼠标转向', 'Move · mouse to turn', '移動・マウスで視点')],
    ['Q / E', t('上升 / 下降', 'Ascend / descend', '上昇 / 下降')],
    ['Shift / C', t('冲刺 / 闪现', 'Sprint / blink', '加速 / 瞬間移動')],
    ['T / U', t('切换场景 / 角色', 'World / traveler', '世界 / 旅人の切替')],
    [t('鼠标左键', 'LMB', '左クリック'), t('普攻 · 连点连击', 'Pulse · chain hits', '攻撃・連打で連撃')],
    ['1 – 5', t('按住蓄力 · 松开发射', 'Hold to charge, release to cast', '長押しで溜め、離して放つ')],
    ['6 7 8 V B', t('轻按施放 · K 剑士', 'Tap to cast · K for sword', '押して発動・K 剣士')],
    ['R / F', t('左键确认 · 右键取消', 'Left to cast · right to cancel', '左で決定・右で取消')],
    ['Tab +', t('按住组合 · 加右键切换', 'Hold for creation · add RMB for more', '長押しで創造・右で切替')],
    [
      t('滚轮 / R', 'Wheel / R', 'ホイール / R'),
      t('调整大小 / 旋转建筑', 'Scale / turn a building', '大きさ / 建物の回転'),
    ],
  ]
  const touchMoves = [
    ['◎', t('左下移动 · 右侧滑动转向', 'Left stick · swipe to look', '左で移動・スワイプで視点')],
    ['▲ ▼', t('上升 / 下降', 'Ascend / descend', '上昇 / 下降')],
    ['1 – 5', t('按住蓄力 · 松开发射', 'Hold to charge, release to cast', '長押しで溜め、離して放つ')],
    ['R / F', t('点普攻确认 · 右键取消', 'Pulse to confirm · RMB cancels', '通常攻撃で決定・右で取消')],
    ['⇄', t('切换三套术式 · 箭头翻页', 'Change set · arrows to browse', '系統を選択・矢印で切替')],
  ]
  return `<section class="panel guide"><header>${crest}<h2>${t('初入术境', 'Field guide', '操作ガイド')}</h2>${button('H', '×', 'close')}</header>
    ${(touch ? touchMoves : moves).map(([k, s]) => `<div>${key(k)}${s}</div>`).join('')}
    <footer>${[
      ['J', t('图鉴', 'Atlas', '図鑑')],
      ['P', t('回放', 'Replay', '再生')],
      ['9', t('冰火', 'Fire / ice', '火・氷')],
      ['Y', t('机群', 'Drones', '群れ')],
      ['G', t('调色', 'Light', '調色')],
      ['L', t('复原', 'Reset', '復元')],
      ['M', t('音乐', 'Music', '音楽')],
      ['N', t('音效', 'Sound', '効果音')],
      ['F9', t('语言', 'Language', '言語')],
      ['F6', t('画质', 'Quality', '画質')],
      ['F7', t('精度', 'Scale', '解像度')],
      ['F4', t('性能', 'Stats', '性能')],
    ]
      .map(([k, l]) => compact(k, l))
      .join('')}</footer>
    ${button('tour', key('Shift + H') + ' ' + t('重看引导', 'Introduction', 'ガイド再生'), 'again')}
  </section>`
}
export function deck(g: Game, c: Controls) {
  const { lang, guide: open } = c,
    t = label(lang)
  if (g.sword)
    return `<div class="rack primary swordset">${[
      ['LMB', 'slash'],
      ['RMB', g.energy >= 1 ? 'eclipse' : 'moon'],
      ['Shift', 'lunge'],
      ['K', 'sword'],
    ]
      .map(([k, n]) => slot(k, n as Art, 0, lang))
      .join('')}</div>`
  const other = g.keys.has('RMB'),
    second = other ? alternate : genesis
  const holding = g.keys.has('Tab')
  const regular = mainKeys.map((k) => slot(k, primary[k], 0, lang, g.ice)).join('')
  const spells = sideKeys.filter((k) => k !== '0' || g.world === 2)
  const right = spells.filter((_, i) => open || holding || i < (g.world === 2 ? 9 : 8))
  const extra = right.map((k) => slot(k, second[k], other ? 2 : 1, lang)).join('')
  const switcher = button(
    '9',
    key('9') + ' ' + (g.ice ? t('冰', 'Ice', '氷') : t('火', 'Fire', '火')),
    'element',
  )
  return `<div class="rack primary ${holding ? 'dim' : ''}">${regular}${switcher}</div>
    <div class="rack secondary ${holding ? 'held' : ''} ${right.length > 9 ? 'more' : ''}">${extra}</div>`
}
export function navigation(g: Game, c: Controls) {
  const { lang } = c,
    t = label(lang)
  const system = [
    ['H', t('指南', 'Guide', 'ガイド')],
    ['J', t('图鉴', 'Atlas', '図鑑')],
    ['P', t('回放', 'Replay', '再生')],
  ]
  const manage = [
    ['C', t('闪现', 'Blink', '瞬移')],
    ['T', t('场景', 'Realm', '世界')],
    ['U', t('角色', 'Traveler', '旅人')],
  ]
  const world = `<span class="place"><i>${pad(g.world + 1)}</i> ${local(lang, worlds[g.world])}</span>`
  if (c.touch)
    return `<div class="touch-menu">${button('T', world)}${[...system, ['U', t('角色', 'Traveler', '旅人')]].map(([k, s]) => button(k, s)).join('')}</div>`
  return `<div class="lower"><div>${manage.map(([k, s]) => compact(k, s)).join('')}</div>
  <div>${system.map(([k, s]) => compact(k, s)).join('')}</div></div>
  <div class="realm">${world}<div>${compact('L', t('复原', 'Reset', '復元'))}${compact('Y', g.hunt ? t('遣散机群', 'Dismiss', '群れを解除') : t('召唤机群', 'Summon drones', '群れを召喚'))}</div></div>`
}
export function touchPad(g: Game, c: Controls) {
  const { lang, deck: i, page } = c,
    t = label(lang)
  const cards = i === 0 ? [...mainKeys, 'LMB', 'C'] : sideKeys
  const skill = [primary, genesis, alternate][i]
  const group = cards
    .slice(page * 6, page * 6 + 6)
    .map((k) => slot(k, skill[k], i, lang, g.ice))
    .join('')
  const title = [t('战斗', 'Combat', '戦闘'), t('造物', 'Create', '創造'), t('秘术', 'Arcane', '秘術')][i]
  const hold = (k: string, name: string) => `<button data-hold="${k}" class="touch-${k}">${name}</button>`
  const groupControls =
    button('cycle', '⇄ ' + title) +
    button('prevset', '‹') +
    '<span>' +
    (page + 1) +
    ' / 3</span>' +
    button('nextset', '›')
  return `<div id="stick"><i id="knob"></i></div><div class="rise">${hold('Q', '▲') + hold('E', '▼') + hold('Shift', '⇈')}</div>
   <div class="touch-deck">
    <div>${g.sword ? button('K', t('收剑', 'Sheathe', '納刀')) : groupControls}</div>
    <div class="thumbs">${g.sword ? slot('C', 'lunge', 0, lang) + slot('Space', 'moon', 0, lang) : group}</div>
   </div><div class="casting">${hold('RMB', g.sword ? icon(g.energy >= 1 ? 'eclipse' : 'moon') : t('右键', 'RMB', '右')) + hold('LMB', icon(g.sword ? 'slash' : 'bolt'))}</div>
   <div class="edit-tools">${button('minus', '−') + button('plus', '+') + button('R', '↻') + button('Escape', '×')}</div>`
}
export function notes(g: Game, c: Controls, locked: boolean) {
  const t = label(c.lang),
    l = c.lang
  const notes: string[] = []
  if (g.hunt || g.kills === 96)
    notes.push(
      `<b class="gold-text">${t('击破', 'Kills', '撃破')} ${g.kills} / 96</b> &nbsp; ${t('连击', 'Chain', '連撃')} × ${g.streak} &nbsp; ${t('最高', 'Best', '最高')} ${g.best}`,
    )
  if (g.stopped)
    notes.push(
      `${t('时停', 'Time frozen', '時間停止')} · ${g.stored} × ${local(l, art.volley)} &nbsp; ${key('Tab + 6')}`,
    )
  if (g.orbit.length) notes.push(`${local(l, art.orbit)} × ${g.orbit.length} &nbsp; ${key('Tab + R')}`)
  if (g.pilot) notes.push(local(l, art.pilot) + ' &nbsp; ' + key('Tab + RMB + 0'))
  const a = g.atlas
  if (a.clock > 0) notes.push(`${Math.ceil(a.clock)}s &nbsp; ${local(l, finale[a.stage][1])}`)
  if (c.pin >= 0) {
    const s = schools[c.pin],
      goal = s.steps[a.steps[c.pin]]
    notes.push(`${key('J')} ${local(l, s.title)} · ${a.seals.has(c.pin) ? '◆' : local(l, goal[1])}`)
  }
  if (c.tips && g.time < 11 && !c.guide && !g.cast && !g.marker && notes.length === 0) {
    const fly = c.touch
      ? t(
          '拖动转向 · 长按术式蓄力',
          'Swipe to look · hold a spell to charge',
          '視点をスワイプ・長押しで溜め',
        )
      : key('WASD') +
        ' ' +
        t('移动', 'Move', '移動') +
        ' &nbsp; ' +
        key('Q / E') +
        ' ' +
        t('升降', 'Fly', '上下') +
        ' &nbsp; ' +
        (locked
          ? key('Esc') + ' ' + t('释放鼠标', 'Release mouse', 'マウスを戻す')
          : t('点击画面控制视角', 'Click to look around', 'クリックで視点操作'))
    notes.push(fly)
  }
  return notes.map((s) => '<div>' + s + '</div>').join('')
}
export function casting(g: Game, c: Controls) {
  const { lang } = c,
    t = label(lang),
    name = g.active
  if (g.sword) {
    return `<strong>${icon('sword')} ${g.energy >= 1 ? local(lang, art.eclipse) : local(lang, art.sword)} &nbsp; ${Math.round(g.energy * 100)}% ${g.combo ? ' · × ' + g.combo : ''}</strong><meter min="0" max="1" value="${g.energy}"></meter>`
  }
  if (!name || (!g.cast && !g.marker)) return ''
  let hint = t('松开施放', 'Release to cast', '離して発動')
  if (g.marker) hint = t('左键确认 · 右键取消', 'Left to cast · right to cancel', '左で決定・右で取消')
  else if (g.cast?.body || structures.has(name))
    hint = t(
      '滚轮缩放 · R 旋转 · 松开确认',
      'Wheel to scale · R to rotate · Release',
      'ホイールで拡縮・R 回転・離して決定',
    )
  else if (name === 'sculpt')
    hint = t('右键下挖 · 滚轮缩放', 'RMB to dig · wheel for radius', '右で掘る・ホイールで拡縮')
  else if (g.cast?.water) hint = t('按空格结冰', 'Space to freeze', 'スペースで氷結')
  return `<strong style="color:${hue(name, g.ice)}">${icon(name)}${local(lang, art[name])}</strong> ${c.tips ? hint : ''}
   ${g.cast ? '<meter min="0" max="1" value="' + g.charge.toFixed(2) + '"></meter>' : ''}`
}
export function replay(g: Game, lang: Lang) {
  const r = g.reel,
    t = label(lang)
  return `<div class="replay-panel"><header><b>${t('精彩回放', 'Replay', 'リプレイ')}</b>
    ${button('Space', r.paused ? '▶' : 'Ⅱ')} ${button('speed', r.speed + '×')} ${button('camera', t('机位', 'Camera', '視点') + ' ' + (r.camera + 1))}
    ${button('P', key('P') + ' ' + t('返回现场', 'Live', '戻る'))}</header><meter id="playhead" min="0" max="${r.duration}" value="0"></meter></div>`
}
export { guide }
