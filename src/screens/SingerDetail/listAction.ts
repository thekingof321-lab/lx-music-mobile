import { setTempList, setActiveList } from '@/core/list'
import { playList } from '@/core/player/player'
import { LIST_IDS } from '@/config/constant'

export const handlePlay = async(listId: string, list: LX.Music.MusicInfoOnline[], index = 0, name?: string) => {
  await setTempList(listId, [...list], name)
  // 专辑/歌手播放后，我的列表默认切换到临时列表展示
  void setActiveList(LIST_IDS.TEMP)
  void playList(LIST_IDS.TEMP, index)
}
