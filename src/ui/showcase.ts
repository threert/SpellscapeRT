import { art, local, type Lang } from '../game/catalog.ts'
import { takes, type Showcase } from '../game/showcase.ts'
import { button, key, label, pad } from './pages.ts'

export function controls(lang: Lang, demo: Showcase, ready: boolean, lite: boolean, canHear: boolean) {
  const t = label(lang)
  const name = local(lang, art[demo.take.art])
  const indicator = ready
    ? lite
      ? 'SPELLSCAPE RT'
      : 'THREERT VFX'
    : t('正在载入', 'LOADING', '読み込み中')
  const again = t('重播', 'Replay', 'もう一度')
  const audio = canHear ? t('音乐已开', 'Music on', '音楽オン') : t('开启音乐', 'Play music', '音楽を再生')
  const enter = t('进入游戏', 'Play', 'プレイ')
  const pause = demo.paused ? t('继续', 'Resume', '再開') : t('暂停', 'Pause', '一時停止')
  return `<section class="showcase">
    <header><div><small>${indicator} &nbsp; / &nbsp; ${pad(demo.index + 1)} &nbsp; · &nbsp; ${takes.length}</small>
      <h2>${name} ${key(demo.take.key)}</h2></div>
      <div class="showcase-actions">${button(canHear ? 'demoMute' : 'demoSound', '♫ &nbsp;' + audio, 'sound')}
        ${button('skip', enter + ' &nbsp; ↗', 'enter')}</div>
    </header>
    <div class="showcase-bar">${button('back', '←', 'arrow', t('上一个', 'Previous', '前へ'))}
      ${button('recast', '↺ &nbsp;' + again, '', again)}
      ${button('pause', pause, '', pause)}
      ${button('next', '→', 'arrow', t('下一个', 'Next', '次へ'))}</div>
  </section>`
}
