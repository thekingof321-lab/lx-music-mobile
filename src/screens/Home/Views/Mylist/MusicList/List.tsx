import { playList, playTempPlayListIndex } from '@/core/player/player'
import { LIST_IDS } from '@/config/constant'
import { useMemo, useRef, useState, useEffect, forwardRef, useImperativeHandle } from 'react'
import { FlatList, type NativeScrollEvent, type NativeSyntheticEvent, type FlatListProps } from 'react-native'

import listState from '@/store/list/state'
import playerState from '@/store/player/state'
import { getListPosition, getListPrevSelectId, saveListPosition } from '@/utils/data'
// import { useMusicList } from '@/store/list/hook'
import { getListMusics, setActiveList } from '@/core/list'
import ListItem, { ITEM_HEIGHT } from './ListItem'
import { createStyle, getRowInfo } from '@/utils/tools'
import { usePlayInfo, usePlayMusicInfo } from '@/store/player/hook'
import type { Position } from './ListMenu'
import type { SelectMode } from './MultipleModeBar'
import { useActiveListId } from '@/store/list/hook'
import { useSettingValue } from '@/store/setting/hook'
import { useSwipeToHome } from '@/core/swipeHome'

type FlatListType = FlatListProps<LX.Music.MusicInfo>

export interface ListProps {
  onShowMenu: (musicInfo: LX.Music.MusicInfo, index: number, position: Position, center?: boolean) => void
  onMuiltSelectMode: () => void
  onSelectAll: (isAll: boolean) => void
  onLocateIndexChanged?: (index: number) => void
  /** 正反序切换状态回调（第48轮，供按钮显示激活态） */
  onReverseChanged?: (reversed: boolean) => void
}
export interface ListType {
  setIsMultiSelectMode: (isMultiSelectMode: boolean) => void
  setSelectMode: (mode: SelectMode) => void
  selectAll: (isAll: boolean) => void
  selectIndex: (index: number) => void
  getSelectedList: () => LX.List.ListMusics
  scrollToInfo: (info: LX.Music.MusicInfo) => void
  scrollToTop: () => void
  scrollToLocate: () => void
  /** 切换正反序显示（第一变倒数第一，仅视图，不改列表存储顺序） */
  toggleReverse: () => void
}

const usePlayIndex = (currentList: LX.List.ListMusics) => {
  const activeListId = useActiveListId()
  const playMusicInfo = usePlayMusicInfo()
  const playInfo = usePlayInfo()

  return useMemo(() => {
    // 正在播放稍后播放队列歌曲：仅在稍后播放视图显示标志，其它列表不显示
    if (playMusicInfo.isTempPlay) {
      if (activeListId == LIST_IDS.PLAY_LATER && playMusicInfo.musicInfo) {
        return currentList.findIndex(m => m.id == playMusicInfo.musicInfo!.id)
      }
      return -1
    }
    return playMusicInfo.listId == activeListId ? playInfo.playIndex : -1
  }, [activeListId, playInfo.playIndex, playMusicInfo, currentList])
}


const List = forwardRef<ListType, ListProps>(({ onShowMenu, onMuiltSelectMode, onSelectAll, onLocateIndexChanged, onReverseChanged }, ref) => {
  // const t = useI18n()
  const flatListRef = useRef<FlatList>(null)
  // 第123轮：下滑返回主页（列表滚到顶继续下拉直达目标导航页）
  const { setScrollY, dragHandlers } = useSwipeToHome()
  const [currentList, setList] = useState<LX.List.ListMusics>([])
  // 正反序（第48轮）：倒序显示当前列表
  const [reversed, setReversed] = useState(false)
  const reversedRef = useRef(false)
  reversedRef.current = reversed
  const listFirstScrollRef = useRef(false)
  const isMultiSelectModeRef = useRef(false)
  const selectModeRef = useRef<SelectMode>('single')
  const prevSelectIndexRef = useRef(-1)
  const [selectedList, setSelectedList] = useState<LX.List.ListMusics>([])
  const selectedListRef = useRef<LX.List.ListMusics>([])
  const currentListIdRef = useRef('')
  const waitJumpListPositionRef = useRef(false)
  const rowInfo = useRef(getRowInfo())
  const isShowAlbumName = useSettingValue('list.isShowAlbumName')
  const isShowInterval = useSettingValue('list.isShowInterval')
  // console.log('render music list')

  useImperativeHandle(ref, () => ({
    setIsMultiSelectMode(isMultiSelectMode) {
      isMultiSelectModeRef.current = isMultiSelectMode
      if (!isMultiSelectMode) {
        prevSelectIndexRef.current = -1
        handleUpdateSelectedList([])
      }
    },
    setSelectMode(mode) {
      selectModeRef.current = mode
    },
    selectAll(isAll) {
      let list: LX.List.ListMusics
      if (isAll) {
        list = [...currentList]
      } else {
        list = []
      }
      selectedListRef.current = list
      setSelectedList(list)
    },
    selectIndex(index) {
      const item = currentList[index]
      if (!item) return
      prevSelectIndexRef.current = index
      handleUpdateSelectedList([item])
    },
    getSelectedList() {
      return selectedListRef.current
    },
    scrollToInfo(info) {
      void getListMusics(listState.activeListId).then((list) => {
        const index = list.findIndex(m => m.id == info.id)
        if (index < 0) return
        const displayIdx = reversedRef.current ? list.length - 1 - index : index
        // 第54轮：全局搜索「定位」改为置顶显示（viewPosition 0，原 0.3 偏下）
        flatListRef.current?.scrollToIndex({ index: Math.floor(displayIdx / (rowInfo.current.rowNum ?? 1)), viewPosition: 0, animated: true })
      })
    },
    scrollToTop() {
      flatListRef.current?.scrollToOffset({
        offset: 0,
        animated: true,
      })
    },
    scrollToLocate() {
      if (activeIndexRef.current < 0) return
      // 正反序时换算显示下标
      const displayIdx = reversedRef.current ? currentList.length - 1 - activeIndexRef.current : activeIndexRef.current
      requestAnimationFrame(() => {
        flatListRef.current?.scrollToIndex({ index: Math.floor(displayIdx / (rowInfo.current.rowNum ?? 1)), viewPosition: 0, animated: true })
      })
    },
    toggleReverse() {
      setReversed(v => {
        onReverseChanged?.(!v)
        return !v
      })
    },
  }))

  useEffect(() => {
    let isUpdateingList = true
    const updateList = (id: string) => {
      if (currentListIdRef.current == id) return
      isUpdateingList = true
      setList([])
      // 切换列表时恢复正序（第48轮）
      setReversed(false)
      onReverseChanged?.(false)
      currentListIdRef.current = id
      if (id == LIST_IDS.PLAY_LATER) { // 稍后播放列表数据来自播放队列
        requestAnimationFrame(() => {
          if (currentListIdRef.current != id) return
          selectedListRef.current = []
          setSelectedList([])
          setList(playerState.tempPlayList.map(item => item.musicInfo) as LX.List.ListMusics)
          isUpdateingList = false
          listFirstScrollRef.current = true
        })
        return
      }
      void Promise.all([getListMusics(id), getListPosition(id)]).then(([list, position]) => {
        requestAnimationFrame(() => {
          if (currentListIdRef.current != id) return
          selectedListRef.current = []
          setSelectedList([])
          setList([...list])
          requestAnimationFrame(() => {
            isUpdateingList = false
            listFirstScrollRef.current = true
            if (waitJumpListPositionRef.current) {
              waitJumpListPositionRef.current = false
              if (playerState.playMusicInfo.listId == id && playerState.playInfo.playIndex > -1) {
                try {
                  const displayIdx = reversedRef.current ? list.length - 1 - playerState.playInfo.playIndex : playerState.playInfo.playIndex
                  flatListRef.current?.scrollToIndex({ index: Math.floor(displayIdx / (rowInfo.current.rowNum ?? 1)), viewPosition: 0.3, animated: false })
                  return
                } catch {}
              }
            }
            flatListRef.current?.scrollToOffset({ offset: position, animated: false })
          })
        })
      })
    }
    const handleChange = (ids: string[]) => {
      if (!ids.includes(listState.activeListId)) return
      const id = listState.activeListId
      void getListMusics(id).then((list) => {
        if (currentListIdRef.current != id) return
        selectedListRef.current = []
        setSelectedList([])
        setList([...list])
      })
    }

    const handleJumpPosition = () => {
      requestAnimationFrame(() => {
        const listId = playerState.playMusicInfo.listId
        if (!listId) return
        if (listId != listState.activeListId) {
          setActiveList(listId)
          if (currentListIdRef.current != listId) waitJumpListPositionRef.current = true
          } else if (playerState.playInfo.playIndex > -1) {
            if (isUpdateingList) waitJumpListPositionRef.current = true
            else {
              try {
                const playIdx = playerState.playInfo.playIndex
                const displayIdx = reversedRef.current ? currentList.length - 1 - playIdx : playIdx
                flatListRef.current?.scrollToIndex({ index: Math.floor(displayIdx / (rowInfo.current.rowNum ?? 1)), viewPosition: 0.3, animated: true })
              } catch {}
            }
          }
      })
    }
    if (global.lx.jumpMyListPosition) {
      global.lx.jumpMyListPosition = false
      if (playerState.playMusicInfo.listId) {
        waitJumpListPositionRef.current = true
        updateList(playerState.playMusicInfo.listId)
      } else void getListPrevSelectId().then(updateList)
    } else void getListPrevSelectId().then(updateList)

    const handleTempPlayListChanged = () => {
      if (currentListIdRef.current != LIST_IDS.PLAY_LATER) return
      selectedListRef.current = []
      setSelectedList([])
      setList(playerState.tempPlayList.map(item => item.musicInfo) as LX.List.ListMusics)
    }

    global.state_event.on('mylistToggled', updateList)
    global.state_event.on('playTempPlayListChanged', handleTempPlayListChanged)
    global.app_event.on('myListMusicUpdate', handleChange)
    global.app_event.on('jumpListPosition', handleJumpPosition)

    return () => {
      global.state_event.off('mylistToggled', updateList)
      global.state_event.off('playTempPlayListChanged', handleTempPlayListChanged)
      global.app_event.off('myListMusicUpdate', handleChange)
      global.app_event.off('jumpListPosition', handleJumpPosition)
    }
  }, [])

  const activeIndex = usePlayIndex(currentList)
  const activeIndexRef = useRef(activeIndex)
  activeIndexRef.current = activeIndex
  useEffect(() => {
    onLocateIndexChanged?.(activeIndex)
  }, [activeIndex, onLocateIndexChanged])
  const handlePlay = (index: number) => {
    // 正反序显示时，显示下标换算回真实列表下标
    const realIndex = reversedRef.current ? currentList.length - 1 - index : index
    if (listState.activeListId == LIST_IDS.PLAY_LATER) {
      // 稍后播放列表：播放指定歌曲并把它从队列中移除
      void playTempPlayListIndex(realIndex)
      return
    }
    void playList(listState.activeListId, realIndex)
  }

  const handleUpdateSelectedList = (newList: LX.List.ListMusics) => {
    if (selectedListRef.current.length && newList.length == currentList.length) onSelectAll(true)
    else if (selectedListRef.current.length == currentList.length) onSelectAll(false)
    selectedListRef.current = newList
    setSelectedList(newList)
  }
  const handleSelect = (item: LX.Music.MusicInfo, pressIndex: number) => {
    let newList: LX.List.ListMusics
    if (selectModeRef.current == 'single') {
      prevSelectIndexRef.current = pressIndex
      const index = selectedListRef.current.indexOf(item)
      if (index < 0) {
        newList = [...selectedListRef.current, item]
      } else {
        newList = [...selectedListRef.current]
        newList.splice(index, 1)
      }
    } else {
      if (selectedListRef.current.length) {
        const prevIndex = prevSelectIndexRef.current
        const currentIndex = pressIndex
        if (prevIndex == currentIndex) {
          newList = []
        } else if (currentIndex > prevIndex) {
          newList = currentList.slice(prevIndex, currentIndex + 1)
        } else {
          newList = currentList.slice(currentIndex, prevIndex + 1)
          newList.reverse()
        }
      } else {
        newList = [item]
        prevSelectIndexRef.current = pressIndex
      }
    }

    handleUpdateSelectedList(newList)
  }

  const handlePress = (item: LX.Music.MusicInfo, index: number) => {
    // console.log(global.lx.homePagerIdle)
    requestAnimationFrame(() => {
      // console.log(global.lx.homePagerIdle)
      if (!global.lx.homePagerIdle) return
      if (isMultiSelectModeRef.current) {
        handleSelect(item, index)
      } else {
        handlePlay(index)
      }
    })
  }

  const handleLongPress = (item: LX.Music.MusicInfo, index: number) => {
    // 长按弹出歌曲菜单（屏幕居中显示）；多选状态下同样可长按唤出菜单
    onShowMenu(item, index, { x: 0, y: 0, w: 0, h: 0 }, true)
  }

  const handleScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    // 第123轮：上报置顶状态给下滑返回手势
    setScrollY(nativeEvent.contentOffset.y)
    if (listFirstScrollRef.current) {
      listFirstScrollRef.current = false
      return
    }
    void saveListPosition(listState.activeListId, nativeEvent.contentOffset.y)
  }


  const renderItem: FlatListType['renderItem'] = ({ item, index }) => (
    <ListItem
      item={item}
      index={index}
      activeIndex={activeIndex}
      onPress={handlePress}
      onLongPress={handleLongPress}
      onShowMenu={onShowMenu}
      selectedList={selectedList}
      rowInfo={rowInfo.current}
      isShowAlbumName={isShowAlbumName}
      isShowInterval={isShowInterval}
    />
  )
  const getkey: FlatListType['keyExtractor'] = (item, index) => {
    // 稍后播放队列可能包含重复歌曲，key 必须唯一，否则 FlatList 行渲染错乱（标志错乱/点击错位）
    return currentListIdRef.current == LIST_IDS.PLAY_LATER ? `${item.id}_${index}` : item.id
  }
  const getItemLayout: FlatListType['getItemLayout'] = (data, index) => {
    return { length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index }
  }

  // 显示列表（正反序视图切换，不改存储顺序）
  const displayList = useMemo(
    () => (reversed ? [...currentList].reverse() : currentList),
    [currentList, reversed],
  )

  return (
    <FlatList
      ref={flatListRef}
      onScroll={handleScroll}
      {...dragHandlers}
      style={styles.list}
      showsVerticalScrollIndicator={false}
      data={displayList}
      // 第129/130轮：回归秒达；minHeight 101% 让内容必超出可视区（可滚）——
      // 置顶下拉必有 overscroll 反弹 → 原生 drag 事件必触发
      contentContainerStyle={{ minHeight: '101%' }}
      maxToRenderPerBatch={4}
      numColumns={rowInfo.current.rowNum}
      horizontal={false}
      // updateCellsBatchingPeriod={80}
      windowSize={8}
      // 第54轮：removeClippedSubviews=true 是 Android scrollToIndex/scrollToOffset
      // 定位错位的著名元凶（播放列表弹窗第52轮已踩过一次）——全局搜索「定位」
      // 跳列表后位置不准就是它。定位准确性优先，性能影响很小。
      removeClippedSubviews={false}
      initialNumToRender={12}
      renderItem={renderItem}
      keyExtractor={getkey}
      extraData={activeIndex}
      getItemLayout={getItemLayout}
    />
  )
})

const styles = createStyle({
  container: {
    flex: 1,
  },
  list: {
    flexGrow: 1,
    flexShrink: 1,
  },
})

export default List
