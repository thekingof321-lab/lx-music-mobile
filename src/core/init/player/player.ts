import { addPlayedList, clearPlayedList } from '@/core/player/playedList'
import { pause, playNext } from '@/core/player/player'
import { setStatusText, setIsPlay } from '@/core/player/playStatus'
// import { resetPlayerMusicInfo } from '@/core/player/playInfo'
import { setStop } from '@/plugins/player'
import { delayUpdateMusicInfo } from '@/plugins/player/playList'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { updateListMusicPosition } from '@/core/list'
import { getListMusicSync } from '@/utils/listManage'
import { LIST_IDS } from '@/config/constant'


export default async(setting: LX.AppSetting) => {
  const setPlayStatus = () => {
    setIsPlay(true)
    movePlayedToTop()
  }

  // 已试听列表按最近播放排序（第50轮规则修正）：
  // - 在已试听列表【内】播放的歌曲不改变位置（否则播完一首另一首顶到第 1，
  //   无限循环互相顶位）；
  // - 仅【其它列表】播放的歌曲才顶到已试听列表第 1 位（最近播放优先）。
  // lastMovedId：暂停后恢复播放会再次触发 play 事件，同一首歌只移动一次。
  let lastMovedId = ''
  const movePlayedToTop = () => {
    const playInfo = playerState.playInfo
    const musicInfo = playerState.playMusicInfo.musicInfo
    if (!musicInfo || playInfo.playerListId == LIST_IDS.DEFAULT || playerState.playMusicInfo.isTempPlay) return
    if (musicInfo.id == lastMovedId) return
    const list = getListMusicSync(LIST_IDS.DEFAULT) as LX.Music.MusicInfo[] | undefined
    if (!list?.length) return
    const idx = list.findIndex(m => m.id == musicInfo.id)
    if (idx <= 0) return // 不在列表里 / 已经在第 1 位
    lastMovedId = musicInfo.id
    void updateListMusicPosition(LIST_IDS.DEFAULT, 0, [musicInfo.id])
  }
  const setPauseStatus = () => {
    setIsPlay(false)
    if (global.lx.isPlayedStop) void pause()
  }

  const handleEnded = () => {
    // setTimeout(() => {
    if (global.lx.isPlayedStop) {
      setStatusText(global.i18n.t('player__end'))
      return
    }
    // resetPlayerMusicInfo()
    // global.app_event.stop()
    global.app_event.setProgress(0)
    setStatusText(global.i18n.t('player__end'))
    void playNext(true)
    // })
  }

  const setStopStatus = () => {
    setIsPlay(false)
    setStatusText('')
    void setStop()
  }

  const updatePic = () => {
    if (!settingState.setting['player.isShowNotificationImage']) return
    if (playerState.playMusicInfo.musicInfo && playerState.musicInfo.pic) {
      delayUpdateMusicInfo(playerState.musicInfo)
    }
  }

  const handleConfigUpdated: typeof global.state_event.configUpdated = (keys, settings) => {
    if (keys.includes('player.togglePlayMethod')) {
      const newValue = settings['player.togglePlayMethod']
      if (playerState.playedList.length) clearPlayedList()
      const playMusicInfo = playerState.playMusicInfo
      if (newValue == 'random' && playMusicInfo.musicInfo && !playMusicInfo.isTempPlay) addPlayedList({ ...(playMusicInfo as LX.Player.PlayMusicInfo) })
    }
  }


  global.app_event.on('play', setPlayStatus)
  global.app_event.on('pause', setPauseStatus)
  global.app_event.on('error', setPauseStatus)
  global.app_event.on('stop', setStopStatus)
  global.app_event.on('playerEnded', handleEnded)
  global.app_event.on('picUpdated', updatePic)
  global.state_event.on('configUpdated', handleConfigUpdated)
}
