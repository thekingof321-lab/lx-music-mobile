import { NativeModules } from 'react-native'

// 系统媒体音量桥（第53轮）：原生 VolumeControl 模块，直接读写
// Android STREAM_MUSIC 系统媒体音量（0-100）。
// 此前 SettingVolume 走 RNTP setVolume（应用内相对音量），系统音量不满时
// 拉满条也只有一半响度，用户反馈「没控制音量」。

const mod = NativeModules.VolumeControl as {
  getVolume: () => Promise<number>
  setVolume: (volume: number) => void
} | undefined

export const getSystemVolume = async (): Promise<number> => {
  if (!mod) return 100
  try {
    return await mod.getVolume()
  } catch {
    return 100
  }
}

export const setSystemVolume = (volume: number) => {
  if (!mod) return
  try {
    mod.setVolume(Math.max(0, Math.min(100, Math.round(volume))))
  } catch { /* ignore */ }
}
