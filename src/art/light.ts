import { words as w } from '../game/catalog.ts'
import { clamp } from '../game/terrain.ts'

export const panels = [
  w('大气', 'Air', '大気'),
  w('光影与色彩', 'Lighting', '光と色'),
  w('地面与积水', 'Ground', '地面と水'),
]
// A control's minimum and maximum describe a supported material range.
// Inputs loaded from a different version are clamped to the same range.
export const controls = {
  fog: [0, w('远雾密度', 'Fog density', '霧の濃さ'), 0, 2.5, 1],
  drift: [0, w('流动地雾', 'Ground mist', '地霧'), 0, 2.75, 1],
  depth: [0, w('雾层高度', 'Mist height', '霧の高さ'), 0.1, 3, 1],
  turbulence: [0, w('雾团起伏', 'Mist drift', '霧の揺らぎ'), 0, 2, 1],
  mistR: [0, w('雾色 · 红', 'Fog red', '霧・赤'), 0, 2.5, 1],
  mistG: [0, w('雾色 · 绿', 'Fog green', '霧・緑'), 0, 2.5, 1],
  mistB: [0, w('雾色 · 蓝', 'Fog blue', '霧・青'), 0, 2.5, 1],
  fill: [0, w('环境光', 'Ambient light', '環境光'), 0, 3, 1],
  exposure: [1, w('曝光', 'Exposure', '露出'), -2, 2, 0],
  sun: [1, w('日光强度', 'Sunlight', '太陽光'), 0, 3, 1],
  temperature: [1, w('色温', 'Warmth', '色温度'), -1, 1, 0],
  stone: [1, w('岩壁亮度', 'Stone', '岩壁の明るさ'), 0.2, 2, 1],
  moss: [1, w('植被浓度', 'Foliage', '草の色'), 0, 2, 1],
  saturation: [1, w('饱和度', 'Saturation', '彩度'), 0, 2, 1],
  glow: [1, w('辉光', 'Bloom', '光彩'), 0, 2.5, 1],
  landR: [2, w('地面 · 红', 'Ground red', '地面・赤'), 0, 2.5, 1],
  landG: [2, w('地面 · 绿', 'Ground green', '地面・緑'), 0, 2.5, 1],
  landB: [2, w('地面 · 蓝', 'Ground blue', '地面・青'), 0, 2.5, 1],
  relief: [2, w('岩石起伏', 'Relief', '凹凸'), 0, 3, 1],
  wetness: [2, w('地面湿度', 'Wetness', '湿度'), 0, 2, 1],
  puddles: [2, w('积水面积', 'Puddles', '水たまり'), 0, 2, 1],
  reflection: [2, w('水面反射', 'Reflection', '水面反射'), 0, 2, 1],
  ripples: [2, w('水面波纹', 'Ripples', 'さざ波'), 0, 3, 1],
} as const
export type Channel = keyof typeof controls
export type Grade = Record<Channel, number>
export const channels = Object.keys(controls) as Channel[]
export function gradeOf(saved?: Partial<Grade>) {
  const grade = {} as Grade
  for (const key of channels) {
    const [, , min, max, initial] = controls[key]
    const value = saved?.[key]
    grade[key] = typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : initial
  }
  return grade
}
