import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { FlatList, TouchableOpacity, View, Dimensions } from 'react-native'
import PagerView from 'react-native-pager-view'
import Popup, { type PopupType } from '@/components/common/Popup'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import Menu, { type Menus, type MenuType } from '@/components/common/Menu'
import LocatePlayingBtn from '@/components/common/LocatePlayingBtn'
import MusicAddModal, { type MusicAddModalType } from '@/components/MusicAddModal'
import MusicMultiAddModal, { type MusicMultiAddModalType } from '@/components/MusicMultiAddModal'
import { useTheme } from '@/store/theme/hook'
import { createStyle, toast } from '@/utils/tools'
import { LIST_IDS } from '@/config/constant'
import playerState from '@/store/player/state'
import listState from '@/store/list/state'
import { getListMusicSync, getListMusics } from '@/utils/listManage'
import { setActiveList } from '@/core/list'
import { addTempPlayList } from '@/core/player/tempPlayList'
import {
  handlePlay as playListFromAction,
  handlePlayLater as playLaterFromAction,
  handleShare,
  handleShowMusicSourceDetail,
} from '@/screens/Home/Views/Mylist/MusicList/listAction'

const PANEL_HEIGHT = Math.round(Dimensions.get('window').height * 0.70)

export interface PlayQueuePopupType {
  show: () => void
}

type TabId = 'playing' | 'audition' | 'mylist'

const TABS: Array<{ id: TabId, label: string }> = [
  { id: 'playing', label: '正在播放' },
  { id: 'audition', label: '已试听列表' },
  { id: 'mylist', label: '我的列表' },
]

/** 第五功能键图标：三条横线 + 右下播放箭头（对齐参考图） */
export const QueueIcon = ({ color, size = 22 }: { color: string, size?: number }) => {
  const w = size
  const barH = Math.max(2, Math.round(size * 0.1))
  return (
    <View style={{ width: w, height: w * 0.9, justifyContent: 'center', gap: Math.round(size * 0.16) }}>
      <View style={{ width: w, height: barH, borderRadius: barH / 2, backgroundColor: color }} />
      <View style={{ width: w, height: barH, borderRadius: barH / 2, backgroundColor: color }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <View style={{ width: w * 0.58, height: barH, borderRadius: barH / 2, backgroundColor: color }} />
        <View style={{
          width: 0, height: 0,
          borderLeftWidth: Math.round(size * 0.28),
          borderTopWidth: Math.round(size * 0.17),
          borderBottomWidth: Math.round(size * 0.17),
          borderTopColor: 'transparent',
          borderBottomColor: 'transparent',
          borderLeftColor: color,
        }} />
      </View>
    </View>
  )
}

const getListName = (id: string) => {
  switch (id) {
    case LIST_IDS.DEFAULT: return global.i18n.t('list_name_default')
    case LIST_IDS.LOVE: return global.i18n.t('list_name_love')
    case LIST_IDS.PLAY_LATER: return '待播列表'
    case LIST_IDS.TEMP: return global.i18n.t('list_name_temp')
    default: return listState.allList.find(l => l.id == id)?.name ?? ''
  }
}

interface MenuTarget {
  musicInfo: LX.Music.MusicInfo
  index: number
  listId: string
}

const SongRow = ({ item, index, active, multi, selected, onPress, onPlayLater, onAdd, onLongPress }: {
  item: LX.Music.MusicInfo, index: number, active: boolean, multi: boolean, selected: boolean,
  onPress: () => void, onPlayLater: () => void, onAdd: () => void, onLongPress: () => void
}) => {
  const theme = useTheme()
  return (
    <TouchableOpacity activeOpacity={0.7} style={{ ...styles.songRow, borderBottomColor: theme['c-border-background'] }} onPress={onPress} onLongPress={onLongPress}>
      <View style={styles.songIndex}>
        {multi
          ? (
            <View style={{ ...styles.checkCircle, borderColor: selected ? theme['c-primary'] : theme['c-font-label'], backgroundColor: selected ? theme['c-primary'] : 'transparent' }}>
              {selected ? <View style={styles.checkDot} /> : null}
            </View>
          )
          : active
            ? <Icon name="volume-higt" size={14} color={theme['c-primary']} />
            : <Text size={12} color={theme['c-font-label']}>{index + 1}</Text>}
      </View>
      <View style={styles.songInfo}>
        <Text size={14} numberOfLines={1} color={active ? theme['c-primary'] : theme['c-font']}>{item.name}</Text>
        <Text size={11} numberOfLines={1} color={theme['c-font-label']}>{item.singer}</Text>
      </View>
      {multi
        ? null
        : (
          <>
            {/* 行尾操作：稍后播放 / 添加到列表 / 播放 */}
            <TouchableOpacity style={styles.rowBtn} activeOpacity={0.6} onPress={onPlayLater}>
              <Icon name="music_time" size={15} color={theme['c-font-label']} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.rowBtn} activeOpacity={0.6} onPress={onAdd}>
              <Icon name="add-music" size={15} color={theme['c-font-label']} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.rowBtn} activeOpacity={0.6} onPress={onPress}>
              <Icon name="play-outline" size={14} color={theme['c-font-label']} />
            </TouchableOpacity>
          </>
        )}
    </TouchableOpacity>
  )
}

const ListRow = ({ name, count, onPress }: { name: string, count: number, onPress: () => void }) => {
  const theme = useTheme()
  return (
    <TouchableOpacity activeOpacity={0.7} style={{ ...styles.songRow, borderBottomColor: theme['c-border-background'] }} onPress={onPress}>
      <View style={styles.songIndex}><Icon name="list-order" size={16} color={theme['c-font-label']} /></View>
      <View style={styles.songInfo}>
        <Text size={14} numberOfLines={1} color={theme['c-font']}>{name}</Text>
        <Text size={11} color={theme['c-font-label']}>{`${count} 首`}</Text>
      </View>
      <Icon name="chevron-right" size={14} color={theme['c-font-label']} />
    </TouchableOpacity>
  )
}

export default forwardRef<PlayQueuePopupType>((_, ref) => {
  const theme = useTheme()
  const popupRef = useRef<PopupType>(null)
  const [visible, setVisible] = useState(false)
  const [tab, setTab] = useState<TabId>('playing')
  const [tick, setTick] = useState(0)
  const [subListId, setSubListId] = useState<string | null>(null)
  // 异步加载的歌曲数据缓存：修复「我的列表」计数全 0（getListMusicSync 只读内存缓存，
  // 从未打开过的列表缓存为空，必须走 getListMusics 异步从磁盘加载）
  const [songsMap, setSongsMap] = useState<Map<string, LX.Music.MusicInfo[]>>(new Map())
  const pagerRef = useRef<PagerView>(null)
  const playingListRef = useRef<FlatList<LX.Music.MusicInfo>>(null)
  const auditionListRef = useRef<FlatList<LX.Music.MusicInfo>>(null)
  const subListRef = useRef<FlatList<LX.Music.MusicInfo>>(null)
  const menuRef = useRef<MenuType>(null)
  const menuTargetRef = useRef<MenuTarget | null>(null)
  const musicAddRef = useRef<MusicAddModalType>(null)
  const musicMultiAddRef = useRef<MusicMultiAddModalType>(null)

  // ===== 多选 =====
  const [multi, setMulti] = useState(false)
  const [rangeMode, setRangeMode] = useState(false)
  const rangeStartRef = useRef<number | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  const currentMusicId = playerState.playMusicInfo.musicInfo?.id ?? ''
  const playingListId = playerState.playInfo.playerListId ?? ''
  const myLists = listState.allList
  // 「正在播放」页签逻辑（第45轮修正）：默认显示正在播放的列表（哪个列表在播放就显示哪个）；
  // 当待播列表有歌时，优先显示待播列表
  const tempSongs = playerState.tempPlayList.map(p => p.musicInfo) as LX.Music.MusicInfo[]
  const playingTabShowTemp = tempSongs.length > 0

  const loadList = (id: string) => {
    if (!id) return
    void getListMusics(id).then(list => {
      setSongsMap(prev => {
        const next = new Map(prev)
        next.set(id, list)
        return next
      })
    })
  }

  useImperativeHandle(ref, () => ({
    show() {
      setTab('playing')
      setSubListId(null)
      setTick(v => v + 1)
      exitMulti()
      if (visible) popupRef.current?.setVisible(true)
      else {
        setVisible(true)
        requestAnimationFrame(() => popupRef.current?.setVisible(true))
      }
    },
  }))

  // 打开/切页/刷新事件时异步加载对应列表数据
  useEffect(() => {
    if (!visible) return
    const refresh = () => setTick(v => v + 1)
    global.state_event.on('playInfoChanged', refresh)
    global.state_event.on('mylistUpdated', refresh)
    global.state_event.on('mylistToggled', refresh)
    global.state_event.on('playTempPlayListChanged', refresh)
    global.app_event.on('myListMusicUpdate', refresh)
    global.app_event.on('musicToggled', refresh)
    return () => {
      global.state_event.off('playInfoChanged', refresh)
      global.state_event.off('mylistUpdated', refresh)
      global.state_event.off('mylistToggled', refresh)
      global.state_event.off('playTempPlayListChanged', refresh)
      global.app_event.off('myListMusicUpdate', refresh)
      global.app_event.off('musicToggled', refresh)
    }
  }, [visible])

  useEffect(() => {
    if (!visible) return
    if (tab == 'audition') loadList(LIST_IDS.DEFAULT)
    else if (tab == 'mylist' && subListId) loadList(subListId)
    else if (tab == 'mylist') {
      // 「我的列表」总览：把每个列表的歌曲都拉进缓存以显示真实数量
      for (const l of myLists) {
        if (!songsMap.has(l.id)) loadList(l.id)
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, tab, subListId, playingListId, tick])

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  void tick

  const getSongs = (id: string): LX.Music.MusicInfo[] => {
    if (!id) return []
    return songsMap.get(id) ?? (getListMusicSync(id) as LX.Music.MusicInfo[])
  }

  const exitMulti = () => {
    setMulti(false)
    setRangeMode(false)
    rangeStartRef.current = null
    setSelectedIds(new Set())
  }

  // 区间选择（第45轮）：点第一首标记起点，点最后一首自动选中中间整段
  const handleRangeTap = (index: number) => {
    if (rangeStartRef.current == null) {
      rangeStartRef.current = index
      const m = songs[index]
      setSelectedIds(new Set(m ? [m.id] : []))
      toast('已选起点，再点最后一首自动选中间')
    } else {
      const start = Math.min(rangeStartRef.current, index)
      const end = Math.max(rangeStartRef.current, index)
      setSelectedIds(new Set(songs.slice(start, end + 1).map(m => m.id)))
      rangeStartRef.current = null
    }
  }

  const switchTab = (id: TabId) => {
    setTab(id)
    setSubListId(null)
    exitMulti()
  }

  const playingTabId = playingTabShowTemp ? LIST_IDS.PLAY_LATER : playingListId
  const title = tab == 'playing'
    ? (playingTabShowTemp ? '待播列表' : getListName(playingListId))
    : tab == 'audition'
      ? '已试听列表'
      : subListId
        ? getListName(subListId)
        : ''

  const tabListId = tab == 'playing'
    ? playingTabId
    : tab == 'audition'
      ? LIST_IDS.DEFAULT
      : (subListId ?? '')

  const songs = tab == 'playing'
    ? (playingTabShowTemp ? tempSongs : (getSongs(playingListId) as LX.Music.MusicInfo[]))
    : (tabListId ? getSongs(tabListId) : [])

  const handlePlay = (id: string, index: number) => {
    void playListFromAction(id, index)
    popupRef.current?.setVisible(false)
  }

  const handleLocate = (flatRef: React.RefObject<FlatList<LX.Music.MusicInfo>>, list: LX.Music.MusicInfo[]) => {
    const idx = list.findIndex(m => m.id == currentMusicId)
    if (idx < 0) return
    try {
      flatRef.current?.scrollToIndex({ index: idx, viewPosition: 0, animated: true })
    } catch {}
  }

  const locateActive = songs.length > 0 && songs.some(m => m.id == currentMusicId)

  // ===== 多选操作 =====
  const toggleSelected = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const getSelectedMusics = (): LX.Music.MusicInfo[] => songs.filter(m => selectedIds.has(m.id))

  const handleSelectAll = () => setSelectedIds(new Set(songs.map(m => m.id)))

  const handleBatchPlayLater = () => {
    const list = getSelectedMusics()
    if (!list.length) return
    addTempPlayList(list.map(m => ({ listId: tabListId, musicInfo: m, isTempPlay: true })))
    toast(`已加入待播列表，共 ${list.length} 首`)
    exitMulti()
  }

  const handleBatchAdd = () => {
    const list = getSelectedMusics()
    if (!list.length) return
    void musicMultiAddRef.current?.show({ selectedList: list, listId: tabListId, isMove: false })
    exitMulti()
  }

  // ===== 长按菜单 =====
  const showMenu = (musicInfo: LX.Music.MusicInfo, index: number, listId: string) => {
    menuTargetRef.current = { musicInfo, index, listId }
    const menus: Menus = multi
      ? [
          { action: 'multiPlayLater', label: `稍后播放（已选 ${selectedIds.size} 首）` },
          { action: 'multiAdd', label: `添加到（已选 ${selectedIds.size} 首）` },
        ]
      : [
          { action: 'play', label: global.i18n.t('play') },
          { action: 'playLater', label: global.i18n.t('play_later') },
          { action: 'add', label: global.i18n.t('add_to') },
          { action: 'share', label: global.i18n.t('share_title_music') },
          { action: 'detail', label: global.i18n.t('music_source_detail') },
        ]
    setMenuState(menus)
  }
  const [menuState, setMenuState] = useState<Menus>([])
  useEffect(() => {
    if (menuState.length) {
      requestAnimationFrame(() => menuRef.current?.showCenter({ x: 0, y: 0, w: 0, h: 0 }))
    }
  }, [menuState])

  const handleMenuPress = ({ action }: { action: string, label: string, disabled?: boolean }) => {
    const info = menuTargetRef.current
    setMenuState([])
    if (!info) return
    switch (action) {
      case 'play':
        handlePlay(info.listId, info.index)
        break
      case 'playLater':
        playLaterFromAction(info.listId, info.musicInfo, [], () => {})
        break
      case 'add':
        void musicAddRef.current?.show({ musicInfo: info.musicInfo, listId: info.listId, isMove: false })
        break
      case 'share':
        handleShare(info.musicInfo)
        break
      case 'detail':
        void handleShowMusicSourceDetail(info.musicInfo)
        break
      case 'multiPlayLater':
        handleBatchPlayLater()
        break
      case 'multiAdd':
        handleBatchAdd()
        break
    }
  }

  const renderSongList = (listId: string, flatRef: React.RefObject<FlatList<LX.Music.MusicInfo>>, isTemp: boolean) => {
    const list = isTemp ? tempSongs : getSongs(listId)
    return (
      <>
        <View style={styles.listTitleRow}>
          <Text size={12} color={theme['c-font-label']} numberOfLines={1} style={styles.listTitle}>{`${title}${list.length ? ` · ${list.length} 首` : ''}`}</Text>
          <TouchableOpacity activeOpacity={0.7} style={{ ...styles.multiBtn, borderWidth: 1.5, borderColor: multi ? theme['c-primary'] : theme['c-500'], borderRadius: 6 }} onPress={() => { if (multi) exitMulti(); else setMulti(true) }}>
            <Text size={13} color={multi ? theme['c-primary'] : theme['c-font-label']}>{multi ? '退出多选' : '多选'}</Text>
          </TouchableOpacity>
          <LocatePlayingBtn active={list.length > 0 && list.some(m => m.id == currentMusicId)} onPress={() => handleLocate(flatRef, list)} />
        </View>
        <View style={styles.content}>
          <FlatList
            ref={flatRef}
            data={list}
            extraData={multi ? selectedIds : null}
            keyExtractor={(item, i) => `${item.id}_${i}`}
            renderItem={({ item, index }) => (
              <SongRow item={item} index={index} active={!multi && !playingTabShowTemp && item.id == currentMusicId && tab == 'playing'}
                multi={multi} selected={multi && selectedIds.has(item.id)}
                onPress={() => {
                  if (multi) {
                    if (rangeMode) handleRangeTap(index)
                    else toggleSelected(item.id)
                  }
                  else handlePlay(listId, index)
                }}
                onPlayLater={() => playLaterFromAction(listId, item, [], () => {})}
                onAdd={() => { void musicAddRef.current?.show({ musicInfo: item, listId, isMove: false }) }}
                onLongPress={() => showMenu(item, index, listId)} />
            )}
            ListEmptyComponent={<Text size={13} color={theme['c-font-label']} style={styles.empty}>{tab == 'playing' && playingTabShowTemp ? '待播列表为空，可通过歌曲菜单或行尾按钮「稍后播放」添加' : '列表为空'}</Text>}
          />
        </View>
      </>
    )
  }

  return visible
    ? (
      <Popup ref={popupRef} title="播放列表" position="bottom" onPullClose={() => popupRef.current?.setVisible(false)}>
        <View style={{ ...styles.panel, backgroundColor: theme['c-content-background'] }}>
          {/* 页签：支持左右滑动切换（PagerView） */}
          <View style={styles.tabs}>
            {TABS.map((t, i) => (
              <TouchableOpacity key={t.id} activeOpacity={0.7} style={styles.tabItem}
                onPress={() => { switchTab(t.id); pagerRef.current?.setPage(i) }}>
                <Text size={14} color={tab == t.id ? theme['c-primary'] : theme['c-font-label']} style={tab == t.id ? styles.tabTextActive : null}>{t.label}</Text>
                <View style={{ ...styles.tabUnderline, backgroundColor: tab == t.id ? theme['c-primary'] : 'transparent' }} />
              </TouchableOpacity>
            ))}
          </View>

          <PagerView
            ref={pagerRef}
            style={styles.pager}
            initialPage={0}
            onPageSelected={e => {
              const next = TABS[e.nativeEvent.position]?.id
              if (next && next != tab) switchTab(next)
            }}
          >
            {/* 正在播放：默认显示正在播放的列表；待播列表有歌时优先显示待播列表 */}
            <View key="playing" collapsable={false}>
              {renderSongList(playingTabId, playingListRef, playingTabShowTemp)}
            </View>
            {/* 已试听列表 */}
            <View key="audition" collapsable={false}>
              {renderSongList(LIST_IDS.DEFAULT, auditionListRef, false)}
            </View>
            {/* 我的列表 */}
            <View key="mylist" collapsable={false}>
              {subListId
                ? renderSongList(subListId, subListRef, false)
                : (
                  <>
                    <Text size={11} color={theme['c-font-label']} style={styles.listHint}>选择一个列表查看歌曲</Text>
                    <View style={styles.content}>
                      <FlatList
                        data={myLists}
                        keyExtractor={(item, i) => `${item.id}_${i}`}
                        renderItem={({ item }) => (
                          <ListRow name={getListName(item.id)} count={getSongs(item.id).length}
                            onPress={() => { setSubListId(item.id); exitMulti(); setActiveList(item.id) }} />
                        )}
                        ListEmptyComponent={<Text size={13} color={theme['c-font-label']} style={styles.empty}>暂无列表</Text>}
                      />
                    </View>
                  </>
                )}
            </View>
          </PagerView>

          {/* 底部：多选操作条 / 收起面板 */}
          {multi
            ? (
              <View style={styles.footer}>
                <TouchableOpacity activeOpacity={0.7} style={styles.footerBtn} onPress={() => {
                  setRangeMode(v => {
                    if (v) rangeStartRef.current = null
                    else toast('点击第一首和最后一首，中间自动选中')
                    return !v
                  })
                }}>
                  <Text size={12} color={rangeMode ? theme['c-primary'] : theme['c-font-label']} style={rangeMode ? styles.footerBtnText : null}>区间</Text>
                </TouchableOpacity>
                <TouchableOpacity activeOpacity={0.7} style={styles.footerBtn} onPress={handleSelectAll}>
                  <Text size={12} color={theme['c-font-label']}>全选</Text>
                </TouchableOpacity>
                <TouchableOpacity activeOpacity={0.7} style={styles.footerBtn} onPress={exitMulti}>
                  <Text size={12} color={theme['c-font-label']}>取消</Text>
                </TouchableOpacity>
                <TouchableOpacity activeOpacity={0.7} style={styles.footerBtn} onPress={handleBatchPlayLater}>
                  <Text size={12} color={theme['c-primary']} style={styles.footerBtnText}>{`稍后播放${selectedIds.size ? `(${selectedIds.size})` : ''}`}</Text>
                </TouchableOpacity>
                <TouchableOpacity activeOpacity={0.7} style={styles.footerBtn} onPress={handleBatchAdd}>
                  <Text size={12} color={theme['c-primary']} style={styles.footerBtnText}>{`添加到${selectedIds.size ? `(${selectedIds.size})` : ''}`}</Text>
                </TouchableOpacity>
              </View>
            )
            : (
              <View style={styles.footer}>
                <TouchableOpacity activeOpacity={0.7} style={styles.footerBtn} onPress={() => popupRef.current?.setVisible(false)}>
                  <Icon name="chevron-left" size={16} color={theme['c-font-label']} />
                  <Text size={12} color={theme['c-font-label']}>收起面板</Text>
                </TouchableOpacity>
              </View>
            )}
        </View>

        {/* 长按歌曲菜单 */}
        {menuState.length
          ? <Menu ref={menuRef} menus={menuState} onPress={handleMenuPress} />
          : null}
        <MusicAddModal ref={musicAddRef} onAdded={() => setTick(v => v + 1)} />
        <MusicMultiAddModal ref={musicMultiAddRef} onAdded={() => setTick(v => v + 1)} />
      </Popup>
      )
    : null
})

const styles = createStyle({
  panel: {
    height: PANEL_HEIGHT,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 12,
  },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(128,128,128,0.2)',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
  },
  tabTextActive: {
    fontWeight: '600',
    fontSize: 15,
  },
  tabUnderline: {
    width: 28,
    height: 3,
    borderRadius: 2,
    marginTop: 6,
  },
  pager: {
    flex: 1,
  },
  listTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    gap: 8,
  },
  multiBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  listHint: {
    paddingVertical: 8,
  },
  listTitle: {
    flex: 1,
  },
  content: {
    flex: 1,
    minHeight: 0,
  },
  songRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    borderBottomWidth: 1,
  },
  songIndex: {
    width: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#fff',
  },
  songInfo: {
    flex: 1,
    paddingHorizontal: 6,
    gap: 3,
  },
  rowBtn: {
    width: 34,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    textAlign: 'center',
    marginTop: 40,
  },
  footer: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: 'rgba(128,128,128,0.2)',
    paddingTop: 10,
    marginTop: 6,
  },
  footerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  footerBtnText: {
    fontWeight: '600',
  },
})
