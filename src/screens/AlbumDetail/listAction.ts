import { createList, overwriteListMusics, setTempList, setActiveList } from '@/core/list'
import { playList } from '@/core/player/player'
import { LIST_IDS } from '@/config/constant'
import listState from '@/store/list/state'
import { confirmDialog, toMD5, toast } from '@/utils/tools'

export const handlePlay = async(listId: string, list: LX.Music.MusicInfoOnline[], index = 0, name?: string) => {
  await setTempList(listId, [...list], name)
  // 专辑/歌手播放后，我的列表默认切换到临时列表展示
  void setActiveList(LIST_IDS.TEMP)
  void playList(LIST_IDS.TEMP, index)
}

/**
 * 收藏专辑/歌手歌曲为用户歌单
 * @param listId 来源列表 id（如 kg__album__448358）
 * @param name 新建歌单名（专辑：专辑名 歌手名；歌手：歌手名）
 * @param list 当前页面已加载的歌曲
 */
export const handleCollect = async(listId: string, name: string, list: LX.Music.MusicInfoOnline[]) => {
  const targetList = listState.userList.find(l => l.sourceListId == listId)
  if (targetList) {
    const confirm = await confirmDialog({
      message: global.i18n.t('duplicate_list_tip', { name: targetList.name }),
      cancelButtonText: global.i18n.t('list_import_part_button_cancel'),
      confirmButtonText: global.i18n.t('confirm_button_text'),
    })
    if (!confirm) return
    // 已收藏过：覆盖列表里的歌曲
    void overwriteListMusics(targetList.id, [...list])
    toast(global.i18n.t('collect_success'))
    return
  }

  await createList({
    name,
    id: `kg_${toMD5(listId)}`,
    list: [...list],
    source: 'kg',
    sourceListId: listId,
  })
  toast(global.i18n.t('collect_success'))
}
