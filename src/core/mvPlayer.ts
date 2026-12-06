import { pause, play } from '@/core/player/player'
import playerState from '@/store/player/state'

// MV 与歌曲互斥（第46轮引入，第47轮修正）：
// 点 MV 播放时歌曲必须暂停（第47轮起无条件 pause，不再依赖 isPlay 判断——
// 此前基于 isPlay 的判断在某些场景失效，导致歌曲与 MV 同时出声）；
// MV 关闭/离开 MV 界面时，之前在播的歌曲恢复播放。

let wasPlayingBeforeMV = false

/** 开始播 MV 前调用：无条件暂停歌曲，并记录之前是否在播 */
export const suspendMusicForMV = () => {
  wasPlayingBeforeMV = playerState.isPlay
  void pause()
}

/** MV 关闭后调用：之前因播 MV 暂停的歌曲恢复播放 */
export const resumeMusicAfterMV = () => {
  if (wasPlayingBeforeMV) {
    wasPlayingBeforeMV = false
    play()
  }
}
