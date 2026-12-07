import { NativeModules } from 'react-native'
import settingState from '@/store/setting/state'
import { updateSetting } from '@/core/common'
import { toast } from '@/utils/tools'

export type EffectBand = {
  index: number
  freq: number
  min: number
  max: number
  level: number
}

type SoundEffectNative = {
  getBands: () => Promise<EffectBand[]>
  apply: (options: Record<string, unknown>) => Promise<boolean>
  reset: () => Promise<boolean>
}

const native = (NativeModules as Record<string, SoundEffectNative | undefined>).SoundEffectModule

/**
 * 均衡器预设曲线：按 10 段标准预设组织，单位 dB。
 * 幅度按桌面版 ±12dB 的思路放大（旧版 ±5dB 听感不明显），
 * 设备实际 5 段或 10 段会自动线性采样映射。
 */
const EQ_PRESETS: Record<string, number[]> = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  pop: [3, 5, 6, 4, 0, -2, -3, -3, -2, 0],
  dance: [6, 7, 4, 0, -1, 1, 3, 5, 5, 3],
  rock: [7, 5, 2, -2, -4, 1, 4, 7, 7, 6],
  classical: [5, 4, 1, 0, 0, 0, 2, 4, 5, 5],
  vocal: [-3, -2, 0, 3, 7, 7, 4, 1, -1, -3],
  slow: [3, 2, 0, -1, -2, -1, 1, 2, 3, 2],
  electronic: [7, 6, 3, 0, -2, 3, 5, 7, 5, 3],
  bass: [9, 8, 6, 3, 0, -2, -4, -4, -4, -4],
  soft: [-2, 0, 2, 3, 3, 2, 0, -2, -3, -4],
}

export const EQ_PRESET_NAMES = Object.keys(EQ_PRESETS)
export const EQ_PRESET_LABELS: Record<string, string> = {
  flat: '原声',
  pop: '流行',
  dance: '舞曲',
  rock: '摇滚',
  classical: '古典',
  vocal: '人声',
  slow: '慢歌',
  electronic: '电子乐',
  bass: '重低音',
  soft: '柔和',
}

/** Android PresetReverb 系统预设（aux 效果，已 attach 到 ExoPlayer）。
 *  对齐桌面版：每个环境自带默认的环境音效增益(wet)与原始音频增益(loud)，
 *  选中环境时两个滑条自动同步（wet 越大混响越明显，loud 随之轻微压低干声）。 */
export const REVERB_PRESETS: Array<{ label: string, wet: number, loud: number }> = [
  { label: '关闭', wet: 0, loud: 100 },
  { label: '小房间', wet: 55, loud: 100 },
  { label: '房间', wet: 65, loud: 98 },
  { label: '大厅', wet: 75, loud: 95 },
  { label: '音乐厅', wet: 85, loud: 92 },
  { label: '大音乐厅', wet: 95, loud: 90 },
  { label: '金属板', wet: 90, loud: 88 },
]

export const getSoundEffectBands = async(): Promise<EffectBand[]> => {
  if (!native?.getBands) return []
  try {
    return await native.getBands()
  } catch {
    return []
  }
}

const parseLevels = (): number[] => {
  try {
    const value = JSON.parse(settingState.setting['player.soundEffect.eqLevels'] || '[]')
    return Array.isArray(value) ? value.map(v => Number(v) || 0) : []
  } catch {
    return []
  }
}

/** 生成与当前设备频段数匹配的电平数组（单位 mB） */
export const buildEqLevels = (bands: number, preset: string, customLevels: number[] = parseLevels()): number[] => {
  const curve = EQ_PRESETS[preset] ?? EQ_PRESETS.flat
  const custom = customLevels.length ? customLevels : null
  if (bands <= 1) return [Math.round((custom ? custom[0] : curve[0]) * 100)]
  return Array.from({ length: bands }, (_, i) => {
    const pos = Math.round(i * (curve.length - 1) / (bands - 1))
    const db = custom && i < custom.length ? custom[i] : curve[pos]
    return Math.round(db * 100)
  })
}

/** 取某个预设在指定频段数下的 dB 曲线（供 UI 选预设时同步自定义拖条） */
export const getPresetLevels = (bands: number, preset: string): number[] =>
  buildEqLevels(bands, preset, []).map(v => v / 100)

let lastApplyTime = 0
let lastApplyError = ''

/** 把当前设置应用到播放器。同一秒内重复调用会跳过，避免播放事件刷屏 */
export const applySoundEffect = async(force = false): Promise<boolean> => {
  if (!native?.apply) return false
  const now = Date.now()
  if (!force && now - lastApplyTime < 1000) return false
  lastApplyTime = now
  const setting = settingState.setting
  const enabled = setting['player.soundEffect.enabled']
  if (!enabled) {
    try { await native.reset() } catch {}
    return false
  }
  const bands = await getSoundEffectBands()
  const levels = buildEqLevels(bands.length, setting['player.soundEffect.preset'], parseLevels())
  try {
    return await native.apply({
      enabled: true,
      eqLevels: levels,
      reverb: setting['player.soundEffect.reverb'],
      reverbWet: setting['player.soundEffect.reverbWet'],
      bass: setting['player.soundEffect.bass'],
      virtual: setting['player.soundEffect.virtual'],
      virtualSpeed: setting['player.soundEffect.virtualSpeed'],
      loudness: setting['player.soundEffect.loudness'],
      pitch: setting['player.soundEffect.pitch'],
    })
  } catch (error) {
    lastApplyError = (error as Error)?.message || ''
    return false
  }
}

export type SoundEffectPatch = {
  preset?: string
  reverb?: number
  reverbWet?: number
  bass?: number
  virtual?: number
  virtualSpeed?: number
  loudness?: number
  pitch?: number
  eqLevels?: number[]
  enabled?: boolean
}

const patchKeys: Record<keyof SoundEffectPatch, string> = {
  preset: 'player.soundEffect.preset',
  reverb: 'player.soundEffect.reverb',
  reverbWet: 'player.soundEffect.reverbWet',
  bass: 'player.soundEffect.bass',
  virtual: 'player.soundEffect.virtual',
  virtualSpeed: 'player.soundEffect.virtualSpeed',
  loudness: 'player.soundEffect.loudness',
  pitch: 'player.soundEffect.pitch',
  eqLevels: 'player.soundEffect.eqLevels',
  enabled: 'player.soundEffect.enabled',
}

/** 更新设置并立即生效 */
export const updateSoundEffect = async(patch: SoundEffectPatch): Promise<void> => {
  const setting: Record<string, unknown> = {}
  for (const key of Object.keys(patch) as Array<keyof SoundEffectPatch>) {
    const value = patch[key]
    if (value === undefined) continue
    setting[patchKeys[key]] = key == 'eqLevels' ? JSON.stringify(value) : value
  }
  updateSetting(setting as Parameters<typeof updateSetting>[0])
  lastApplyTime = 0
  const ok = await applySoundEffect(true)
  if (!ok && setting['player.soundEffect.enabled'] !== false) {
    const detail = lastApplyError ? `：${lastApplyError}` : ''
    toast(global.i18n.t('sound_effect_apply_failed') + detail)
  }
}
