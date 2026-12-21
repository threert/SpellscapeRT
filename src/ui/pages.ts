import { finale, finaleTitle, schools, verbs, type Atlas } from '../game/atlas.ts'
import { local, worlds, type Lang, type Words } from '../game/catalog.ts'
import { channels, controls, panels, type Grade } from '../art/light.ts'
import { crest } from './icon.ts'

export const label = (lang: Lang) => (zh: string, en: string, ja: string) => local(lang, [zh, en, ja])
export const pad = (n: number) => String(n).padStart(2, '0')
let host = false
export function useNativeKeys(enabled: boolean) {
  host = enabled
}
function hint(value: string) {
  const bindings: Record<string, string> = { Esc: '⌫', F6: 'O', F7: ']', F9: 'I' }
  return host ? (bindings[value] ?? value) : value
}
export const key = (value: string) => `<kbd>${hint(value)}</kbd>`
export function button(action: string, content: string, css = '', hint = '') {
  return `<button type="button" class="${css}" data-action="${action}"${hint ? ' title="' + hint + '"' : ''}>${content}</button>`
}
export function languages(lang: Lang) {
  return (['zh', 'en', 'ja'] as const)
    .map((l, i) => button('lang-' + l, ['简中', 'EN', '日本語'][i], lang === l ? 'active' : ''))
    .join('')
}
export function opening(lang: Lang, i: number, touch: boolean) {
  const t = label(lang)
  const topic = [
    t('术 境', 'Spellscape', '術 境'),
    t('五重世界', 'Five realms', '五つの世界'),
    t('双生旅者', 'Two travelers', '二人の旅人'),
  ][i]
  const copy = [
    t(
      '这是一个可以随意施法的沙盒。撕裂大地，唤醒巨像，或把飞来的陨石定在空中。被击碎的物体会自行复原。',
      'Carve a river, wake a giant, or stop a falling star in midair. Try every spell you find. Shattered objects piece themselves back together.',
      '大地を裂き、巨像を起こし、流れ星を空に留めよう。魔法はすべて自由に使えます。壊れたものはやがて元に戻ります。',
    ),
    t(
      '从坠环盆地到青岚谷，穿越五个各有机关的世界。在谷底升起一座浮岛，接管它，飞越石桥。',
      'Travel from the red sands of Fallen Orbit to the Verdant Vale. In the Vale, lift an island from the riverbed and fly it over the aqueduct.',
      '墜環盆地から青嵐の谷まで、五つの世界を巡ります。谷底から島を浮かべ、石の水道橋を飛び越えてみよう。',
    ),
    t(
      '随时切换旅者，保留位置和全部能力。试试按住 4 蓄力，瞄准石块，松手放出第一枚黑洞。',
      'Switch travelers without losing your position or spells. For your first cast, hold 4, aim at a group of rocks and release a black hole.',
      '旅人を替えても、現在地と術はそのままです。まずは 4 を長押しし、岩を狙って離し、ブラックホールを放とう。',
    ),
  ][i]
  const hint = [
    t('查看操作指南', 'Open the controls', '操作ガイド'),
    t('切换场景', 'Change realms', '世界の切り替え'),
    t('切换角色', 'Switch travelers', '旅人の切り替え'),
  ][i]
  const next = i === 2 ? t('进入术境', 'Enter Spellscape', '旅を始める') : t('下一页', 'Continue', '次へ')
  return `<section class="opening page-${i}">
    <header><div class="studio">${crest}<span>THREERT &nbsp; / &nbsp; SPELLSCAPE</span></div>
      <div class="links">${host ? '' : '<a class="launch" href="threert://github.com/threert/SpellscapeRT">' + t('用 ThreeRT 打开', 'Open in ThreeRT', 'ThreeRT で開く') + ' ↗</a>'}<nav class="langs">${languages(lang)}</nav></div></header>
    <article>
      <div class="eyebrow"><i></i>${['SPELLSCAPE &nbsp; RT', 'THE REALMS', 'THE TRAVELERS'][i]}</div>
      <h1 class="${lang === 'en' ? 'latin' : ''}">${topic}</h1>
      <div class="filigree"><span></span></div>
      <p>${copy}</p>
      <div class="learn">${key(['H', 'T', 'U'][i])} ${hint}${i === 0 ? button('showcase', '▷ &nbsp;' + t('特效演示', 'Spell reel', '術式演武'), 'reel-link') : ''}</div>
      <div class="advance">${
        button('next', next + (touch ? '' : key('Enter')) + '<b>⟶</b>', 'gold') +
        (i === 2 ? '' : button('skip', t('跳过', 'Skip', 'スキップ') + (touch ? '' : key('Esc')), 'skip'))
      }</div>
    </article>
    <footer>${button('back', '←', 'turn-page')}
      <strong>0${i + 1}</strong><div class="dots">${[0, 1, 2].map((j) => button('page-' + j, '<i></i>', i === j ? 'lit' : '')).join('')}</div>03
      ${button('next', '→', 'turn-page')}
      <span>${touch ? '' : key('Shift + H') + ' ' + t('重看引导', 'Revisit the guide', 'ガイド再生')}</span>
    </footer>
  </section>`
}

export function book(lang: Lang, a: Atlas, tracking: number) {
  const t = label(lang),
    l = (word: Words) => local(lang, word)
  const close = button('J', key('J') + ' ' + t('返回', 'Back', '戻る') + ' ×', 'close')
  const headings = [
    t('术式', 'School', '分類'),
    t('已尝试的技能', 'Discoveries', '使用した技'),
    t('神迹', 'Seals', '奇跡'),
    t('按顺序完成', 'Complete in order', '順番に達成'),
  ]
    .map((s) => '<span>' + s + '</span>')
    .join('')
  const rows = schools
    .map((s, i) => {
      const found = a.seals.has(i)
      const spell = s.spells
        .map((v) => `<span class="${a.seen.has(v) ? 'gold-text' : ''}">${l(verbs[v])}</span>`)
        .join(' ')
      const combo = s.steps
        .map(
          ([_, step], j) =>
            `<span class="${found || j < a.steps[i] ? 'done' : j === a.steps[i] ? 'now' : ''}">${l(step)}</span>`,
        )
        .join(' <i>›</i> ')
      return button(
        'pin-' + i,
        `<b><em>${pad(i + 1)}</em>${l(s.name)}</b><span class="spells">${spell}</span><b class="seal ${found ? 'gold-text' : ''}">${found ? '◆' : '◇'} &nbsp;${l(s.title)}</b><span class="steps">${combo}</span>`,
        'book-grid ' + (tracking === i ? 'tracked' : ''),
      )
    })
    .join('')
  const end = a.seals.has(10)
    ? t('已完成', 'Complete', '達成')
    : a.unlocked
      ? finale
          .map(([_, step], j) => `<span class="${j === a.stage ? 'now' : ''}">${l(step)}</span>`)
          .join(' › ')
      : t(
          '发现所有十类术式并完成十项挑战后开启',
          'Discover all ten schools and complete their challenges to unlock',
          'すべての分類と十種の奇跡を達成すると解放',
        )
  return `<div class="veil"><section class="panel book">
  <header>${crest}<h2>${t('技能图鉴', 'Spell atlas', '術の図鑑')}</h2><b class="gold-text">${l(a.rank)}</b>
    <span class="now">${t('发现', 'Schools', '発見')} ${a.discoveries} / 10</span>
    <span>${t('技能', 'Spells', '術')} ${a.seen.size} / 31</span>
    <span class="gold-text">${t('神迹', 'Seals', '奇跡')} ${a.seals.size} / 11</span>${close}</header>
    <div class="book-grid heads">${headings}</div>${rows}
    <div class="finale"><b>✧ &nbsp;${l(finaleTitle)}</b><span>${end}</span><b>60s + ${a.bonus}s</b></div>
    <p>${t('选择一行追踪目标。90 秒内连续完成挑战，终章永久加时 5 秒。', 'Select a row to track a seal. Earn another within 90s to add 5s to Genesis.', '行を選んで目標を追跡。90秒以内の連続達成で終章に5秒追加。')}</p>
  </section></div>`
}
export function gradePanel(lang: Lang, world: number, values: Grade, tab: number) {
  const t = label(lang)
  const sliders = channels
    .filter((k) => controls[k][0] === tab && (k !== 'puddles' || world === 3))
    .map((k) => {
      const [, name, min, max] = controls[k]
      return `<label class="slider"><span>${local(lang, name)}</span><input type="range" min="${min}" max="${max}" value="${values[k]}" step="0.01" data-channel="${k}"><output id="value-${k}">${values[k].toFixed(2)}</output></label>`
    })
  const options = [
    ['compare', t('按住对比', 'Hold to compare', '長押しで比較')],
    ['reset', t('默认', 'Reset', '初期化')],
    ['recall', t('载入', 'Load', '読込')],
    ['store', t('保存', 'Save', '保存')],
  ]
  return `<section class="panel grade"><header><h2>${local(lang, worlds[world])}</h2>${button('G', key('G') + ' ×', 'close')}</header>
    <nav>${panels.map((name, j) => button('tab-' + j, local(lang, name), tab === j ? 'selected' : '')).join('')}</nav>
    <div class="values">${sliders.join('')}</div>
    <footer>${options.map(([action, title]) => button(action, title, action === 'store' ? 'selected' : '')).join('')}</footer>
    <p id="notice">${t('右键恢复单项默认值。设置保存在本机。', 'Right-click a slider to reset it. Saved on this device.', '右クリックで項目をリセット。端末に保存。')}</p>
  </section>`
}
