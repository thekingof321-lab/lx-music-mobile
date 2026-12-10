import { memo, useEffect, useRef } from 'react'
import { View, TouchableOpacity, FlatList, DeviceEventEmitter, type NativeScrollEvent, type NativeSyntheticEvent, type FlatListProps } from 'react-native'

import { Icon } from '@/components/common/Icon'

import { useTheme } from '@/store/theme/hook'
import { useActiveListId, useListFetching, useMyList } from '@/store/list/hook'
import { usePlayMusicInfo } from '@/store/player/hook'
import { createStyle } from '@/utils/tools'
import { LIST_SCROLL_POSITION_KEY, LIST_IDS, isUserListId } from '@/config/constant'
import { getListPosition, saveListPosition } from '@/utils/data'
import { setActiveList } from '@/core/list'
import Text from '@/components/common/Text'
import { type Position } from './ListMenu'
import { scaleSizeH } from '@/utils/pixelRatio'
import Loading from '@/components/common/Loading'

type FlatListType = FlatListProps<LX.List.MyListInfo>

const ITEM_HEIGHT = scaleSizeH(40)

const ListItem = memo(({ item, index, activeId, onPress, onShowMenu, multi = false, selected = false }: {
  onPress: (item: LX.List.MyListInfo) => void
  index: number
  activeId: string
  item: LX.List.MyListInfo
  onShowMenu: (item: LX.List.MyListInfo, index: number, position: { x: number, y: number, w: number, h: number }) => void
  multi?: boolean
  selected?: boolean
}) => {
  const theme = useTheme()
  const moreButtonRef = useRef<TouchableOpacity>(null)
  const fetching = useListFetching(item.id)
  const playMusicInfo = usePlayMusicInfo()

  const active = activeId == item.id
  // 该列表当前有歌曲在播放
  // 播放稍后播放队列歌曲时，箭头指向稍后播放列表而非歌曲来源列表
  const playing = playMusicInfo?.isTempPlay ? item.id == LIST_IDS.PLAY_LATER : playMusicInfo?.listId == item.id

  const handleShowMenu = () => {
    if (moreButtonRef.current?.measure) {
      moreButtonRef.current.measure((fx, fy, width, height, px, py) => {
        // console.log(fx, fy, width, height, px, py)
        onShowMenu(item, index, { x: Math.ceil(px), y: Math.ceil(py), w: Math.ceil(width), h: Math.ceil(height) })
      })
    }
  }

  const handlePress = () => {
    onPress(item)
  }

  return (
    <View style={{ ...styles.listItem, height: ITEM_HEIGHT }}>
      {
        multi
          ? <View style={[styles.checkCircle, { borderColor: selected ? theme['c-primary'] : theme['c-500'], backgroundColor: selected ? theme['c-primary'] : 'transparent' }]}>
              {selected ? <View style={styles.checkDot} /> : null}
            </View>
          : fetching
            ? <Loading color={active ? theme['c-primary-font'] : theme['c-font']} style={styles.loading} />
            : null
      }
      <TouchableOpacity style={styles.listName} onPress={handlePress}>
        <View style={styles.nameRow}>
          <Text
            numberOfLines={1}
            style={[active ? { ...styles.pill, borderWidth: 1, borderColor: theme['c-primary'], backgroundColor: theme['c-primary-background-active'] } : null, styles.nameText]}
            color={active ? theme['c-primary-font-active'] : theme['c-font']}
          >{item.name}</Text>
          {
            playing
              ? <Icon name="play-outline" size={13} color={theme['c-primary']} style={styles.playingIcon} />
              : null
          }
        </View>
      </TouchableOpacity>
      {
        // 第131轮：稍后播放与已删除列表无右键菜单（已删除列表不可选择移除）
        multi || item.id == 'play_later' || item.id == LIST_IDS.DELETED
          ? <View style={styles.listMoreBtn} />
          : <TouchableOpacity onPress={handleShowMenu} ref={moreButtonRef} style={styles.listMoreBtn}>
              <Icon name="dots-vertical" color={theme['c-350']} size={12} />
            </TouchableOpacity>
      }
    </View>
  )
}, (prevProps, nextProps) => {
  return !!(prevProps.item === nextProps.item &&
    prevProps.index === nextProps.index &&
    prevProps.item.name == nextProps.item.name &&
    prevProps.multi == nextProps.multi &&
    prevProps.selected == nextProps.selected &&
    prevProps.activeId != nextProps.item.id &&
    nextProps.activeId != nextProps.item.id
  )
})


export default ({ onShowMenu, multi = false, selectedIds, onToggle }: {
  onShowMenu: (info: { listInfo: LX.List.MyListInfo, index: number }, position: Position) => void
  multi?: boolean
  selectedIds?: Set<string>
  onToggle?: (id: string, index: number) => void
}) => {
  const flatListRef = useRef<FlatList>(null)
  const allList = useMyList()
  const activeListId = useActiveListId()

  const handleToggleList = (item: LX.List.MyListInfo) => {
    // 第134轮：多选态下点击=选中/取消该列表（固定列表不参与多选）
    if (multi) {
      if (isUserListId(item.id)) onToggle?.(item.id, allList.indexOf(item))
      return
    }
    // 第131轮：已删除列表是虚拟入口——打开管理弹窗，不切换活动列表
    if (item.id == LIST_IDS.DELETED) {
      DeviceEventEmitter.emit('mylist_show_deleted_lists')
      return
    }
    // setVisiblePanel(false)
    global.app_event.changeLoveListVisible(false)
    requestAnimationFrame(() => {
      setActiveList(item.id)
    })
  }


  const handleScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    void saveListPosition(LIST_SCROLL_POSITION_KEY, nativeEvent.contentOffset.y)
  }

  const showMenu = (listInfo: LX.List.MyListInfo, index: number, position: Position) => {
    onShowMenu({ listInfo, index }, position)
  }

  useEffect(() => {
    void getListPosition(LIST_SCROLL_POSITION_KEY).then((offset) => {
      flatListRef.current?.scrollToOffset({ offset, animated: false })
    })
  }, [])

  const renderItem: FlatListType['renderItem'] = ({ item, index }) => (
    <ListItem
      key={item.id}
      item={item}
      index={index}
      activeId={activeListId}
      onPress={handleToggleList}
      onShowMenu={showMenu}
      multi={multi && isUserListId(item.id)}
      selected={!!selectedIds?.has(item.id)}
    />
  )
  const getkey: FlatListType['keyExtractor'] = item => item.id
  const getItemLayout: FlatListType['getItemLayout'] = (data, index) => {
    return { length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index }
  }

  return (
    <FlatList
      ref={flatListRef}
      onScroll={handleScroll}
      style={styles.container}
      data={allList}
      showsVerticalScrollIndicator={false}
      maxToRenderPerBatch={9}
      // updateCellsBatchingPeriod={80}
      windowSize={9}
      removeClippedSubviews={true}
      initialNumToRender={18}
      renderItem={renderItem}
      keyExtractor={getkey}
      // extraData={activeIndex}
      getItemLayout={getItemLayout}
    />
  )
}


const styles = createStyle({
  container: {
    flexShrink: 1,
    flexGrow: 0,
  },
  // listContainer: {
  //   // borderBottomWidth: BorderWidths.normal2,
  // },

  listItem: {
    height: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 5,
    paddingLeft: 5,
    // borderBottomWidth: BorderWidths.normal,
  },
  pill: {
    alignSelf: 'flex-start',
    textAlign: 'center',
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 13,
    overflow: 'hidden',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
  },
  nameText: {
    flexShrink: 1,
  },
  loading: {
    marginLeft: 5,
  },
  playingIcon: {
    marginLeft: 6,
  },
  listName: {
    height: '100%',
    // height: 46,
    // paddingTop: 12,
    // paddingBottom: 12,
    justifyContent: 'center',
    flexGrow: 1,
    flexShrink: 1,
    paddingLeft: 5,
    // backgroundColor: 'rgba(0,0,0,0.1)',
  },
  // listNameText: {
  //   // height: 46,
  //   fontSize: 14,
  // },
  checkCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  checkDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#fff',
  },
  listMoreBtn: {
    height: '100%',
    width: 36,
    // height: 46,
    // paddingTop: 12,
    // paddingBottom: 12,
    justifyContent: 'center',
    alignItems: 'center',
    // backgroundColor: 'rgba(0,0,0,0.1)',
  },
})

