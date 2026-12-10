import { useEffect, useState } from 'react'
import state, { type InitState } from './state'
import { getListMusics } from '@/core/list'
import { LIST_IDS } from '@/config/constant'
import settingState from '@/store/setting/state'

export const useMyList = () => {
  const buildLists = (): InitState['allList'] => {
    const lists = [...state.allList]
    lists[0].name = global.i18n.t('list_name_default')
    lists[1].name = global.i18n.t('list_name_love')
    lists.splice(2, 0, {
      id: LIST_IDS.PLAY_LATER,
      name: global.i18n.t('list_name_play_later'),
    } as LX.List.UserListInfo)
    // 第131轮：已删除列表（固定入口，排在稍后播放之下、临时列表之上；
    // 点击不切列表，而是打开已删除列表管理弹窗——见 MyList/List.tsx）
    let insertIdx = 3
    if (settingState.setting['list.isShowDeletedList']) {
      lists.splice(insertIdx++, 0, {
        id: LIST_IDS.DELETED,
        name: global.i18n.t('list_name_deleted'),
      } as LX.List.UserListInfo)
    }
    // 第54轮：临时列表排序固定在「稍后播放」下面——
    // 之前 push 到末尾，位置随用户列表增删漂移
    if (state.tempListMeta.id) {
      lists.splice(insertIdx, 0, {
        id: LIST_IDS.TEMP,
        name: state.tempListMeta.name ?? global.i18n.t('list_name_temp'),
      } as LX.List.UserListInfo)
    }
    return lists
  }
  const [lists, setList] = useState(buildLists)

  useEffect(() => {
    const handleMylistUpdated = () => {
      setList(buildLists())
    }
    const handleTempPlayListChanged = () => {
      setList(buildLists())
    }
    const handleConfigUpdate = (keys: Array<keyof LX.AppSetting>) => {
      // 第131轮：已删除列表显示开关变化时也要重建
      if (!keys.includes('common.langId') && !keys.includes('list.isShowDeletedList')) return
      setList(buildLists())
    }
    global.state_event.on('mylistUpdated', handleMylistUpdated)
    global.state_event.on('playTempPlayListChanged', handleTempPlayListChanged)
    global.state_event.on('configUpdated', handleConfigUpdate)
    return () => {
      global.state_event.off('mylistUpdated', handleMylistUpdated)
      global.state_event.off('playTempPlayListChanged', handleTempPlayListChanged)
      global.state_event.off('configUpdated', handleConfigUpdate)
    }
  }, [])

  return lists
}

export const useActiveListId = () => {
  const [id, setId] = useState(state.activeListId)

  useEffect(() => {
    global.state_event.on('mylistToggled', setId)
    return () => {
      global.state_event.off('mylistToggled', setId)
    }
  }, [])

  return id
}


export const useMusicList = () => {
  const [list, setList] = useState<LX.List.ListMusics>([])

  useEffect(() => {
    const handleToggle = (activeListId: string) => {
      void getListMusics(activeListId).then((list) => {
        setList([...list])
      })
    }
    const handleChange = (ids: string[]) => {
      if (!ids.includes(state.activeListId)) return
      void getListMusics(state.activeListId).then((list) => {
        setList([...list])
      })
    }
    global.state_event.on('mylistToggled', handleToggle)
    global.app_event.on('myListMusicUpdate', handleChange)

    handleToggle(state.activeListId)

    return () => {
      global.state_event.off('mylistToggled', handleToggle)
      global.app_event.off('myListMusicUpdate', handleChange)
    }
  }, [])

  return list
}

export const useMusicExistsList = (list: LX.List.MyListInfo, musicInfo: LX.Music.MusicInfo) => {
  const [isExists, setExists] = useState(false)

  useEffect(() => {
    void getListMusics(list.id).then((musics) => {
      setExists(musics.some(s => s.id == musicInfo.id))
    })
  }, [list.id, musicInfo.id])

  return isExists
}

export const useListFetching = (listId: string) => {
  const [fetching, setFetching] = useState(!!state.fetchingListStatus[listId])

  useEffect(() => {
    let prevStatus = state.fetchingListStatus[listId]
    const handleUpdate = (status: InitState['fetchingListStatus']) => {
      let currentStatus = status[listId]
      if (currentStatus == null || prevStatus == status[listId]) return
      setFetching(prevStatus = currentStatus)
    }
    global.state_event.on('fetchingListStatusUpdated', handleUpdate)
    return () => {
      global.state_event.off('fetchingListStatusUpdated', handleUpdate)
    }
  }, [listId])

  return fetching
}

