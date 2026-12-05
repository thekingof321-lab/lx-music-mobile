import { NativeModules, PermissionsAndroid, Platform } from 'react-native'
import { search } from '@/core/search/music'
import type { Source } from '@/store/search/music/state'

export interface RecognizedSong {
  name: string
  artist: string
  album: string
}

const NativeRecognition = NativeModules.RecognitionModule as {
  recognize: () => Promise<RecognizedSong[]>
  isRecording: () => Promise<boolean>
} | undefined

/**
 * 请求麦克风权限（仅 Android 需要）
 */
export const requestRecordPermission = async(): Promise<boolean> => {
  if (Platform.OS !== 'android') return true
  try {
    const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
      title: '听音识歌',
      message: '识歌需要访问麦克风录几秒钟的环境音，录音仅用于识别，用完即弃。',
      buttonNeutral: '稍后再说',
      buttonNegative: '取消',
      buttonPositive: '允许',
    })
    return granted === PermissionsAndroid.RESULTS.GRANTED
  } catch {
    return false
  }
}

/**
 * 调用原生录音并识别，返回候选的 {name, artist} 列表。
 * 原生侧：录音 6 秒 -> 网易云音频指纹 -> 公开 match 接口。免费，无 token。
 */
export const recognizeSong = async(): Promise<RecognizedSong[]> => {
  if (!NativeRecognition) throw new Error('识歌模块不可用，请重新安装 APK')
  const ok = await requestRecordPermission()
  if (!ok) throw new Error('没有麦克风权限，无法识歌')
  const result = await NativeRecognition.recognize()
  if (!Array.isArray(result)) return []
  return result
    .filter(item => item && item.name)
    .map(item => ({ name: item.name, artist: item.artist || '', album: item.album || '' }))
}

/**
 * 把识别候选（歌名/歌手）通过多源搜索转成可播放的 MusicInfo。
 * 逐个关键词搜索，合并去重，最多返回 limit 首。
 */
export const resolveCandidates = async(
  songs: RecognizedSong[],
  source: Source,
  limit = 30,
): Promise<LX.Music.MusicInfoOnline[]> => {
  const result: LX.Music.MusicInfoOnline[] = []
  const seen = new Set<string>()
  for (const song of songs.slice(0, 8)) {
    const keyword = song.artist ? `${song.name} ${song.artist}` : song.name
    try {
      const list = await search(keyword, 1, source)
      for (const musicInfo of list) {
        const key = `${musicInfo.name}__${musicInfo.singer}`
        if (seen.has(key)) continue
        seen.add(key)
        result.push(musicInfo)
        if (result.length >= limit) break
      }
    } catch (error) {
      console.log('recognition search failed', keyword, error)
    }
    if (result.length >= limit) break
  }
  return result
}
