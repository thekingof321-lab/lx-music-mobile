import { LIST_IDS } from '@/config/constant'
import listAction from '@/store/list/action'
import listState from '@/store/list/state'
import settingState from '@/store/setting/state'
import { fixNewMusicInfoQuality } from '@/utils'
import { saveListPrevSelectId } from '@/utils/data'
import { getData, saveData } from '@/plugins/storage'
import { autoSaveTempList } from '@/core/deletedList'
import type { InitState } from '@/store/list/state'

/**
 * 临时列表元信息持久化（第67轮）：
 * tempListMeta 原本只存内存，关闭软件重开后丢失，导致「临时-123」变回「临时列表」。
 * 存到 AsyncStorage，启动时 restoreTempListMeta 恢复。
 */
const TEMP_LIST_META_KEY = 'temp_list_meta'
const TEMP_NAME_PREFIX = '临时-'

const normalizeTempName = (name?: string): string | undefined => {
  if (!name) return name
  // 避免重复加前缀（如歌单本身就叫「临时-xxx」）
  return name.startsWith(TEMP_NAME_PREFIX) ? name : TEMP_NAME_PREFIX + name
}

/**
 * 覆盖全部列表数据
 * @param data
 */
export const overwriteListFull = async(data: LX.List.ListActionDataOverwrite) => {
  await global.list_event.list_data_overwrite(data)
}


/**
 * 添加用户列表
 */
export const createUserList = async(position: number, listInfos: LX.List.UserListInfo[]) => {
  await global.list_event.list_create(position, listInfos)
}

/**
 * 移除用户列表及列表内歌曲
 */
export const removeUserList = async(ids: string[]) => {
  await global.list_event.list_remove(ids)
}

/**
 * 更新用户列表
 */
export const updateUserList = async(listInfos: LX.List.UserListInfo[]) => {
  await global.list_event.list_update(listInfos)
}

/**
 * 批量移动用户列表位置
 */
export const updateUserListPosition = async(position: number, ids: string[]) => {
  await global.list_event.list_update_position(position, ids)
}


/**
 * 批量添加歌曲到列表
 */
export const addListMusics = async(id: string, musicInfos: LX.Music.MusicInfo[], addMusicLocationType: LX.AddMusicLocationType) => {
  await global.list_event.list_music_add(id, musicInfos, addMusicLocationType)
}

/**
 * 跨列表批量移动歌曲
 */
export const moveListMusics = async(fromId: string, toId: string, musicInfos: LX.Music.MusicInfo[], addMusicLocationType: LX.AddMusicLocationType) => {
  await global.list_event.list_music_move(fromId, toId, musicInfos, addMusicLocationType)
}

/**
 * 批量删除列表内歌曲
 */
export const removeListMusics = async(listId: string, ids: string[]) => {
  await global.list_event.list_music_remove(listId, ids)
}

/**
 * 批量更新列表内歌曲
 */
export const updateListMusics = async(infos: Array<{ id: string, musicInfo: LX.Music.MusicInfo }>) => {
  await global.list_event.list_music_update(infos)
}

/**
 * 批量移动列表内歌曲的位置
 */
export const updateListMusicPosition = async(listId: string, position: number, ids: string[]) => {
  await global.list_event.list_music_update_position(listId, position, ids)
}

/**
 * 覆盖列表内的歌曲
 */
export const overwriteListMusics = async(listId: string, musicInfos: LX.Music.MusicInfo[]) => {
  await global.list_event.list_music_overwrite(listId, musicInfos)
}

/**
 * 覆盖列表内的歌曲
 */
export const clearListMusics = async(ids: string[]) => {
  await global.list_event.list_music_clear(ids)
}

/**
 * 覆盖单个列表
 * @param listInfo
 * @param musics
 */
export const overwriteList = async(listInfoFull: LX.List.MyDefaultListInfoFull | LX.List.MyLoveListInfoFull | LX.List.UserListInfoFull) => {
  let userListInfo
  switch (listInfoFull.id) {
    case LIST_IDS.DEFAULT:
    case LIST_IDS.LOVE:
      break

    default:
      userListInfo = listInfoFull as LX.List.UserListInfo
      await updateUserList([
        {
          name: userListInfo.name,
          id: userListInfo.id,
          source: userListInfo.source,
          sourceListId: userListInfo.sourceListId,
          locationUpdateTime: userListInfo.locationUpdateTime,
        },
      ])
      break
  }
  await overwriteListMusics(listInfoFull.id, listInfoFull.list.map(m => fixNewMusicInfoQuality(m)))
}
/**
 * 覆盖单个列表
 * @param listInfo
 * @param musics
 */
export const createList = async({ name, id = `userlist_${Date.now()}`, list = [], source, sourceListId, position = -1 }: {
  name?: string
  id?: string
  list?: LX.Music.MusicInfo[]
  source?: LX.OnlineSource
  sourceListId?: string
  position?: number
}) => {
  // 第131轮：未显式指定位置时跟随「添加列表时的位置」设置
  // （top=排在5个固定列表之下最前；bottom=排在现有列表末尾）
  const targetPosition = position < 0
    ? (settingState.setting['list.addListPositionType'] == 'top' ? 0 : listState.userList.length)
    : position
  await createUserList(targetPosition, [
    {
      id,
      name: name ?? 'list',
      source,
      sourceListId,
      locationUpdateTime: position < 0 ? null : Date.now(),
    },
  ])
  if (list) await addListMusics(id, list, settingState.setting['list.addMusicLocationType'])
}

/**
 * 设置当前激活的歌曲列表
 * @param id
 */
export const setActiveList = (id: string) => {
  if (listState.activeListId == id) return
  listAction.setActiveList(id)
  saveListPrevSelectId(id)
}

/**
 * 设置歌曲列表
 */
export const setUserList = (lists: LX.List.UserListInfo[]) => {
  listAction.setUserLists(lists)
}

/**
 * 设置临时列表内歌曲
 * @param id
 * @param list
 */
export const setTempList = async(id: string, list: LX.Music.MusicInfoOnline[], name?: string) => {
  await overwriteListMusics(LIST_IDS.TEMP, list)
  // 没传名字的调用（如深链二次刷新）：若还是同一个临时列表，沿用已有名字，
  // 避免把「临时-123」覆盖成「临时列表」。
  const prev = listState.tempListMeta
  const finalName = name ? normalizeTempName(name) : (prev.id == id ? prev.name : undefined)
  const meta = { id, name: finalName }
  listAction.setTempListMeta(meta)
  void saveData(TEMP_LIST_META_KEY, meta).catch(() => {})
  // 第131轮：临时列表自动保存（刷歌/排行榜/歌单/识歌产生 临时-**** →
  // 按设置自动存为用户列表并做数量上限管理；手动「保存到我的列表」按钮
  // 走的是去前缀逻辑，与此处命名不同——这是用户明确要求的行为差异）
  if (finalName) void autoSaveTempList(finalName, list as LX.Music.MusicInfo[]).catch(() => {})
}

/** 启动时恢复临时列表元信息，保证重启后仍显示「临时-原名」 */
export const restoreTempListMeta = async() => {
  try {
    const meta = await getData<InitState['tempListMeta']>(TEMP_LIST_META_KEY)
    if (meta?.id) listAction.setTempListMeta(meta)
  } catch {}
}


export const setFetchingListStatus = (id: string, status: boolean) => {
  listAction.setFetchingListStatus(id, status)
}


export { getUserLists, getListMusics } from '@/utils/listManage'

