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

// 预设曲线按 10 个归一化频段给出（单位 dB），设备实际 5/10 段会自动采样映射
const EQ_PRESETS: Record<string, number[]> = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  pop: [2, 3, 5, 3, 0, -1, -2, -2, -1, 0],
  rock: [4, 3, 1, -1, -2, 1, 3, 4, 4, 3],
  classical: [3, 2, 0, 0, 0, 0, 1, 2, 3, 3],
  vocal: [-2, -1, 0, 2, 4, 4, 2, 0, -1, -2],
  bass: [5, 5, 4, 2, 0, -1, -2, -2, -2, -2],
  electronic: [4, 3, 2, 0, -1, 2, 3, 4, 3, 2],
  soft: [-1, 0, 1, 2, 2, 1, 0, -1, -2, -2],
}

export const EQ_PRESET_NAMES = Object.keys(EQ_PRESETS)

export const REVERB_NAMES = ['关闭', '小房间', '房间', '大厅', '音乐厅', '大音乐厅', '金属板']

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
  // 带上用户自定义 EQ 电平：拖过滑条后以自定义为准（切预设时会清空 eqLevels 走预设曲线）
  const levels = buildEqLevels(bands.length, setting['player.soundEffect.preset'], parseLevels())
  try {
    return await native.apply({
      enabled: true,
      eqLevels: levels,
      reverb: setting['player.soundEffect.reverb'],
      bass: setting['player.soundEffect.bass'],
      virtual: setting['player.soundEffect.virtual'],
      loudness: setting['player.soundEffect.loudness'],
    })
  } catch (error) {
    // 原生会把失败原因（audio session 未就绪 / 设备不支持等）放在 message 里，供上层提示
    lastApplyError = (error as Error)?.message || ''
    return false
  }
}

export type SoundEffectPatch = {
  preset?: string
  reverb?: number
  bass?: number
  virtual?: number
  loudness?: number
  eqLevels?: number[]
  enabled?: boolean
}

/** 更新设置并立即生效 */
export const updateSoundEffect = async(patch: SoundEffectPatch): Promise<void> => {
  const setting: Record<string, unknown> = {}
  if (patch.enabled !== undefined) setting['player.soundEffect.enabled'] = patch.enabled
  if (patch.preset !== undefined) setting['player.soundEffect.preset'] = patch.preset
  if (patch.reverb !== undefined) setting['player.soundEffect.reverb'] = patch.reverb
  if (patch.bass !== undefined) setting['player.soundEffect.bass'] = patch.bass
  if (patch.virtual !== undefined) setting['player.soundEffect.virtual'] = patch.virtual
  if (patch.loudness !== undefined) setting['player.soundEffect.loudness'] = patch.loudness
  if (patch.eqLevels !== undefined) setting['player.soundEffect.eqLevels'] = JSON.stringify(patch.eqLevels)
  updateSetting(setting as Parameters<typeof updateSetting>[0])
  lastApplyTime = 0
  const ok = await applySoundEffect(true)
  // 应用失败多半是播放器未就绪或设备不支持该效果，明确提示而不是无声无息
  if (!ok && setting['player.soundEffect.enabled'] !== false) {
    const detail = lastApplyError ? `：${lastApplyError}` : ''
    toast(global.i18n.t('sound_effect_apply_failed') + detail)
  }
}
