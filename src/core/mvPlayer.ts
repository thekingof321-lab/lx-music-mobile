import { pause, play } from '@/core/player/player'
import playerState from '@/store/player/state'

// MV 与歌曲互斥（第46轮）：点 MV 播放时自动暂停歌曲；MV 关闭后恢复播放。
// 记录「打开 MV 前歌曲是否在播」，恢复时只在之前确实在播的情况下恢复。

let wasPlayingBeforeMV = false

/** 开始播 MV 前调用：歌曲在播则暂停并记录状态 */
export const suspendMusicForMV = () => {
  if (playerState.isPlay) {
    wasPlayingBeforeMV = true
    void pause()
  }
}

/** MV 关闭后调用：之前因播 MV 暂停的歌曲恢复播放 */
export const resumeMusicAfterMV = () => {
  if (wasPlayingBeforeMV) {
    wasPlayingBeforeMV = false
    play()
  }
}
