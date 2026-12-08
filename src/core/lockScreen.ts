import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { LIST_IDS } from '@/config/constant'
import { collectMusic, uncollectMusic } from '@/core/player/player'
import { getListMusics, getListMusicSync } from '@/utils/listManage'
import {
  updateLockScreenState, setLockScreenEnabled,
  onLockScreenLove, onLockScreenSeek,
  type LockScreenState,
} from '@/utils/nativeModules/lockScreen'
import { NativeModules } from 'react-native'
import { log } from '@/utils/log'

// ===== 锁屏播放器状态同步（第64轮，方案B 1+2轮合并）=====
// 职责：
//  1. 把「当前歌曲 / 歌词 / 进度 / 播放状态 / 收藏态」推给原生单例；
//  2. 接收原生卡片按钮：收藏切换（写入/移出「我的收藏」）、进度拖动（seek）；
//  3. 上一首/下一首/播放暂停/停止由原生卡片直接走 RNTP 的显式 service action，
//     与通知栏按钮同一通道（已实测可靠），不在这里重复实现。
// 注意：歌词行用 JS 侧的歌词解析结果（playerState.musicInfo.lrc + 进度）而不是
// RNTP 的 lyric 元数据——后者是整首歌词，锁屏卡片只需要当前一行。

let isInited = false
let currentLyric = ''
let currentMusicId = ''
let lastPush: Partial<LockScreenState> = {}
let lastMetaKey = ''

/**
 * 第67轮：锁屏可见的载体是「系统媒体通知」（前三轮已实测：独立 Activity 与悬浮窗
 * 都被 ROM 拦在锁屏之外）。所以卡片的两行文字改为写进通知的元数据：
 *   第一行 title  =「歌名 - 歌手」
 *   第二行 artist = 当前歌词行（无歌词时回落到歌手名）
 * 第75轮：开关只管「这条通知在不在锁屏出现」，不再改通知内容——
 * 关掉后下拉通知仍是完整的歌名/歌词卡片，避免误伤通知栏。
 */
const syncNotificationMeta = () => {
  const mi = getPlayingMusicInfo()
  if (!mi || !mi.id) return
  const name = mi.name ?? ''
  const singer = mi.singer ?? ''
  const title = singer ? `${name} - ${singer}` : name
  const artist = currentLyric || singer
  const lrc = playerState.musicInfo.lrc ?? ''
  const duration = playerState.progress.maxPlayTime || 0
  const key = `${title}\u0000${artist}\u0000${lrc.length}\u0000${duration}`
  if (key === lastMetaKey) return
  lastMetaKey = key
  try {
    // 走原生新增的 updateLockScreenTitles：第一行文案 + 整首 LRC + 时长。
    // 歌词行与进度由原生每秒自算，锁屏时 JS 被冻结也不影响卡片刷新。
    NativeModules.TrackPlayerModule?.updateLockScreenTitles?.({
      title, artist, lrc, duration,
    })
  } catch (e) {
    log.warn(`[lockscreen] syncNotificationMeta: ${String(e)}`)
  }
}

/** 设置开关统一入口（第65轮）：开关变化时调用，控制原生是否监听锁屏 */
export const setLockScreenPlayerEnabled = (enabled: boolean): void => {
  setLockScreenEnabled(enabled)
  // 第67轮：不再调用 showLockScreen()——卡片属于锁屏，不应在前台弹出（用户反馈）。
  lastMetaKey = ''
  syncNotificationMeta()
}

const push = (patch: Partial<LockScreenState>) => {
  lastPush = { ...lastPush, ...patch }
  updateLockScreenState(lastPush)
}

/** 取当前播放歌曲（兼容带进度包装的下载结构） */
const getPlayingMusicInfo = (): LX.Music.MusicInfo | null => {
  const raw = playerState.playMusicInfo.musicInfo
  if (!raw) return null
  return ('progress' in raw ? raw.metadata.musicInfo : raw) as LX.Music.MusicInfo
}

const refreshLoved = () => {
  const mi = getPlayingMusicInfo()
  if (!mi) { push({ isLoved: false }); return }
  // getListMusicSync 只读内存缓存；首次用 getListMusics 从磁盘加载后再刷新
  const loveList = getListMusicSync(LIST_IDS.LOVE) as LX.Music.MusicInfo[]
  push({ isLoved: loveList.some(m => m.id == mi.id) })
}

const refreshMusicInfo = () => {
  const mi = getPlayingMusicInfo()
  if (!mi) {
    push({ hasTrack: false, title: '', artist: '', artwork: '', lyric: '', isLoved: false })
    return
  }
  const artwork = playerState.musicInfo.pic ?? ''
  // 切歌时先清掉上一首的歌词行，等 lyricUpdated 推新歌词再填
  if (mi.id != currentMusicId) {
    currentMusicId = mi.id
    currentLyric = ''
    push({ lyric: '' })
  }
  push({
    hasTrack: true,
    title: mi.name ?? '',
    artist: mi.singer ?? '',
    artwork: artwork.startsWith('http') ? artwork : '',
  })
  refreshLoved()
  syncNotificationMeta()
}

/** 从 LRC 原文按秒数找当前行（只取主歌词，不含翻译/音译） */
const findLyricLine = (lrc: string, positionSec: number): string => {
  if (!lrc) return ''
  const lines = lrc.split(/\r\n|\n|\r/)
  let bestTime = -1
  let bestText = ''
  for (const line of lines) {
    const m = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/.exec(line.trim())
    if (!m) continue
    const t = Number(m[1]) * 60 + Number(m[2])
    if (t > positionSec) break
    if (t >= bestTime) {
      bestTime = t
      bestText = line.replace(/^\[[^\]]+\]/g, '').trim()
    }
  }
  return bestText
}

const refreshProgress = () => {
  const pos = playerState.progress.nowPlayTime || 0
  const dur = playerState.progress.maxPlayTime || 0
  push({ position: pos, duration: dur })
  const lrc = playerState.musicInfo.lrc ?? ''
  if (lrc) {
    const line = findLyricLine(lrc, pos)
    if (line != currentLyric) {
      currentLyric = line
      push({ lyric: line })
      // 第67轮：通知第二行跟着歌词走
      syncNotificationMeta()
    }
  }
}

const handleLove = () => {
  const mi = getPlayingMusicInfo()
  if (!mi) return
  const loveList = getListMusicSync(LIST_IDS.LOVE) as LX.Music.MusicInfo[]
  const isLoved = loveList.some(m => m.id == mi.id)
  if (isLoved) {
    uncollectMusic()
    log.info('[lockscreen] 取消收藏')
  } else {
    collectMusic()
    log.info('[lockscreen] 收藏到我的收藏')
  }
  // list_event 会触发 refreshLoved；这里补一次即时反馈
  setTimeout(refreshLoved, 120)
}

const handleSeek = (position: number) => {
  global.app_event.setProgress(position)
  push({ position })
}

export default () => {
  if (isInited) return
  isInited = true
  log.info('[lockscreen] init')

  // 读取设置开关（第65轮）；默认值为 true
  const lockScreenEnabled = settingState.setting['common.lockScreenPlayer'] !== false
  setLockScreenEnabled(lockScreenEnabled)

  // 首次状态
  refreshMusicInfo()
  refreshProgress()
  push({ isPlaying: playerState.isPlay })

  global.state_event.on('playerMusicInfoChanged', () => {
    // 第75轮：切歌强制重推。第67轮加的去重键可能在冷启动时把一次失败的推送
    // 记成「已同步」，后续同歌同词就永远不再重推，卡片因此丢歌手和歌词。
    lastMetaKey = ''
    refreshMusicInfo()
  })
  global.state_event.on('playStateChanged', (state) => {
    push({ isPlaying: state })
    // 第67轮：不再在前台弹出卡片，只同步通知正文
    syncNotificationMeta()
  })
  global.state_event.on('playProgressChanged', refreshProgress)
  global.list_event.on('list_music_add', async(listId) => {
    if (listId == LIST_IDS.LOVE) refreshLoved()
  })
  global.list_event.on('list_music_remove', async(listId) => {
    if (listId == LIST_IDS.LOVE) refreshLoved()
  })

  // 歌词加载完成：强制把整首 LRC 推给原生（原生自己按进度滚行）
  global.app_event.on('lyricUpdated', () => {
    lastMetaKey = ''
    refreshProgress()
    syncNotificationMeta()
  })

  // 收藏列表可能还没从磁盘加载，异步补一次
  void getListMusics(LIST_IDS.LOVE).then(refreshLoved)

  onLockScreenLove(handleLove)
  onLockScreenSeek(handleSeek)
}
