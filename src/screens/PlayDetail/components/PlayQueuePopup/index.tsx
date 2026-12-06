import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { FlatList, TouchableOpacity, View, Dimensions } from 'react-native'
import PagerView from 'react-native-pager-view'
import Popup, { type PopupType, usePopupScroll } from '@/components/common/Popup'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import Menu, { type Menus, type MenuType } from '@/components/common/Menu'
import LocatePlayingBtn from '@/components/common/LocatePlayingBtn'
import MusicAddModal, { type MusicAddModalType } from '@/components/MusicAddModal'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'
import { LIST_IDS } from '@/config/constant'
import playerState from '@/store/player/state'
import listState from '@/store/list/state'
import { getListMusicSync, getListMusics } from '@/utils/listManage'
import { playList } from '@/core/player/player'
import { setActiveList } from '@/core/list'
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
    case LIST_IDS.PLAY_LATER: return global.i18n.t('list_name_play_later')
    case LIST_IDS.TEMP: return global.i18n.t('list_name_temp')
    default: return listState.allList.find(l => l.id == id)?.name ?? ''
  }
}

interface MenuTarget {
  musicInfo: LX.Music.MusicInfo
  index: number
  listId: string
}

const SongRow = ({ item, index, active, onPress, onPlayLater, onAdd, onLongPress }: {
  item: LX.Music.MusicInfo, index: number, active: boolean,
  onPress: () => void, onPlayLater: () => void, onAdd: () => void, onLongPress: () => void
}) => {
  const theme = useTheme()
  return (
    <TouchableOpacity activeOpacity={0.7} style={{ ...styles.songRow, borderBottomColor: theme['c-border-background'] }} onPress={onPress} onLongPress={onLongPress}>
      <View style={styles.songIndex}>
        {active
          ? <Icon name="volume-higt" size={14} color={theme['c-primary']} />
          : <Text size={12} color={theme['c-font-label']}>{index + 1}</Text>}
      </View>
      <View style={styles.songInfo}>
        <Text size={14} numberOfLines={1} color={active ? theme['c-primary'] : theme['c-font']}>{item.name}</Text>
        <Text size={11} numberOfLines={1} color={theme['c-font-label']}>{item.singer}</Text>
      </View>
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
  const sc = usePopupScroll()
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

  const currentMusicId = playerState.playMusicInfo.musicInfo?.id ?? ''
  const playingListId = playerState.playInfo.playerListId ?? ''
  const myLists = listState.allList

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
    global.app_event.on('myListMusicUpdate', refresh)
    global.app_event.on('musicToggled', refresh)
    return () => {
      global.state_event.off('playInfoChanged', refresh)
      global.state_event.off('mylistUpdated', refresh)
      global.state_event.off('mylistToggled', refresh)
      global.app_event.off('myListMusicUpdate', refresh)
      global.app_event.off('musicToggled', refresh)
    }
  }, [visible])

  useEffect(() => {
    if (!visible) return
    if (tab == 'playing' && playingListId) loadList(playingListId)
    else if (tab == 'audition') loadList(LIST_IDS.DEFAULT)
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

  const title = tab == 'playing'
    ? (getListName(playingListId) || '当前播放列表')
    : tab == 'audition'
      ? '已试听列表'
      : subListId
        ? getListName(subListId)
        : ''

  const tabListId = tab == 'playing'
    ? playingListId
    : tab == 'audition'
      ? LIST_IDS.DEFAULT
      : (subListId ?? '')

  const songs = tabListId ? getSongs(tabListId) : []

  const handlePlay = (id: string, index: number) => {
    void playList(id, index)
    popupRef.current?.setVisible(false)
  }

  const handlePlayLater = (id: string, musicInfo: LX.Music.MusicInfo) => {
    const target = id || playingListId
    playLaterFromAction(target, musicInfo, [], () => {})
  }

  const handleLocate = (flatRef: React.RefObject<FlatList<LX.Music.MusicInfo>>, list: LX.Music.MusicInfo[]) => {
    const idx = list.findIndex(m => m.id == currentMusicId)
    if (idx < 0) return
    try {
      flatRef.current?.scrollToIndex({ index: idx, viewPosition: 0, animated: true })
    } catch {}
  }

  const locateActive = songs.length > 0 && songs.some(m => m.id == currentMusicId)

  // ===== 长按菜单 =====
  const showMenu = (musicInfo: LX.Music.MusicInfo, index: number, listId: string) => {
    menuTargetRef.current = { musicInfo, index, listId }
    const menus: Menus = [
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
        handlePlayLater(info.listId, info.musicInfo)
        break
      case 'add':
        musicAddRef.current?.show({ musicInfo: info.musicInfo, listId: info.listId, isMove: false })
        break
      case 'share':
        handleShare(info.musicInfo)
        break
      case 'detail':
        void handleShowMusicSourceDetail(info.musicInfo)
        break
    }
  }

  const renderSongList = (listId: string, flatRef: React.RefObject<FlatList<LX.Music.MusicInfo>>) => {
    const list = getSongs(listId)
    return (
      <>
        <View style={styles.listTitleRow}>
          <Text size={12} color={theme['c-font-label']} numberOfLines={1} style={styles.listTitle}>{`${title}${list.length ? ` · ${list.length} 首` : ''}`}</Text>
          <LocatePlayingBtn active={list.length > 0 && list.some(m => m.id == currentMusicId)} onPress={() => handleLocate(flatRef, list)} />
        </View>
        <View style={styles.content}>
          <FlatList
            ref={flatRef}
            data={list}
            keyExtractor={(item, i) => `${item.id}_${i}`}
            scrollEnabled={sc.enabled}
            onScroll={sc.onScroll}
            onMomentumScrollEnd={sc.onScroll}
            renderItem={({ item, index }) => (
              <SongRow item={item} index={index} active={item.id == currentMusicId && tab == 'playing'}
                onPress={() => handlePlay(listId, index)}
                onPlayLater={() => handlePlayLater(listId, item)}
                onAdd={() => { void musicAddRef.current?.show({ musicInfo: item, listId, isMove: false }) }}
                onLongPress={() => showMenu(item, index, listId)} />
            )}
            ListEmptyComponent={<Text size={13} color={theme['c-font-label']} style={styles.empty}>列表为空</Text>}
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
                onPress={() => { setTab(t.id); setSubListId(null); pagerRef.current?.setPage(i) }}>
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
              if (next && next != tab) {
                setTab(next)
                setSubListId(null)
              }
            }}
          >
            {/* 正在播放 */}
            <View key="playing" collapsable={false}>
              {renderSongList(playingListId || '', playingListRef)}
            </View>
            {/* 已试听列表 */}
            <View key="audition" collapsable={false}>
              {renderSongList(LIST_IDS.DEFAULT, auditionListRef)}
            </View>
            {/* 我的列表 */}
            <View key="mylist" collapsable={false}>
              {subListId
                ? renderSongList(subListId, subListRef)
                : (
                  <>
                    <Text size={11} color={theme['c-font-label']} style={styles.listHint}>选择一个列表查看歌曲，列表置顶后可下拉关闭</Text>
                    <View style={styles.content}>
                      <FlatList
                        data={myLists}
                        keyExtractor={(item, i) => `${item.id}_${i}`}
                        scrollEnabled={sc.enabled}
                        onScroll={sc.onScroll}
                        onMomentumScrollEnd={sc.onScroll}
                        renderItem={({ item }) => (
                          <ListRow name={getListName(item.id)} count={getSongs(item.id).length}
                            onPress={() => { setSubListId(item.id); setActiveList(item.id) }} />
                        )}
                        ListEmptyComponent={<Text size={13} color={theme['c-font-label']} style={styles.empty}>暂无列表</Text>}
                      />
                    </View>
                  </>
                )}
            </View>
          </PagerView>

          {/* 底部操作：面板本就叠在播放页上，收起即回到播放页 */}
          <View style={styles.footer}>
            <TouchableOpacity activeOpacity={0.7} style={styles.footerBtn} onPress={() => popupRef.current?.setVisible(false)}>
              <Icon name="chevron-left" size={16} color={theme['c-font-label']} />
              <Text size={12} color={theme['c-font-label']}>收起面板</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 长按歌曲菜单 */}
        {menuState.length
          ? <Menu ref={menuRef} menus={menuState} onPress={handleMenuPress} />
          : null}
        <MusicAddModal ref={musicAddRef} onAdded={() => setTick(v => v + 1)} />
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
})
