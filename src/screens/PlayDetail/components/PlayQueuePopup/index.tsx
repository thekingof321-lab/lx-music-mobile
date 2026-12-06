import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { FlatList, ScrollView, TouchableOpacity, View, Dimensions } from 'react-native'
import Popup, { type PopupType } from '@/components/common/Popup'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'
import { LIST_IDS } from '@/config/constant'
import playerState from '@/store/player/state'
import listState from '@/store/list/state'
import { getListMusicSync } from '@/utils/listManage'
import { playList } from '@/core/player/player'
import { setActiveList } from '@/core/list'

// Popup 的 bottom 容器 maxHeight 为 78%，还要留出标题栏高度，故面板取 70% 屏高
const PANEL_HEIGHT = Math.round(Dimensions.get('window').height * 0.70)

export interface PlayQueuePopupType {
  show: () => void
}

type TabId = 'playing' | 'audition' | 'mylist'

const TABS: Array<{ id: TabId, label: string }> = [
  { id: 'playing', label: '正在播放' },
  { id: 'audition', label: '试听列表' },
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

const SongRow = ({ item, index, active, onPress }: {
  item: LX.Music.MusicInfo, index: number, active: boolean, onPress: () => void
}) => {
  const theme = useTheme()
  return (
    <TouchableOpacity activeOpacity={0.7} style={{ ...styles.songRow, borderBottomColor: theme['c-border-background'] }} onPress={onPress}>
      <View style={styles.songIndex}>
        {active
          ? <Icon name="volume-higt" size={14} color={theme['c-primary']} />
          : <Text size={12} color={theme['c-font-label']}>{index + 1}</Text>}
      </View>
      <View style={styles.songInfo}>
        <Text size={14} numberOfLines={1} color={active ? theme['c-primary'] : theme['c-font']}>{item.name}</Text>
        <Text size={11} numberOfLines={1} color={theme['c-font-label']}>{item.singer}</Text>
      </View>
      <Icon name="play-outline" size={14} color={theme['c-font-label']} />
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

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  void tick
  const playingListId = playerState.playInfo.playerListId ?? ''
  const currentMusicId = playerState.playMusicInfo.musicInfo?.id ?? ''

  let listId = ''
  let title = ''
  if (tab == 'playing') { listId = playingListId; title = getListName(playingListId) || '当前播放列表' }
  else if (tab == 'audition') { listId = LIST_IDS.DEFAULT; title = '试听列表（已试听）' }
  else if (subListId) { listId = subListId; title = getListName(subListId) }

  const songs: LX.Music.MusicInfo[] = listId ? getListMusicSync(listId) as LX.Music.MusicInfo[] : []
  const myLists = listState.allList

  const handlePlay = (id: string, index: number) => {
    void playList(id, index)
    popupRef.current?.setVisible(false)
  }

  return visible
    ? (
      <Popup ref={popupRef} title="播放列表" position="bottom">
        <View style={{ ...styles.panel, backgroundColor: theme['c-content-background'] }}>
          {/* 页签 */}
          <View style={styles.tabs}>
            {TABS.map(t => (
              <TouchableOpacity key={t.id} activeOpacity={0.7} style={styles.tabItem} onPress={() => { setTab(t.id); setSubListId(null) }}>
                <Text size={14} color={tab == t.id ? theme['c-primary'] : theme['c-font-label']} style={tab == t.id ? styles.tabTextActive : null}>{t.label}</Text>
                <View style={{ ...styles.tabUnderline, backgroundColor: tab == t.id ? theme['c-primary'] : 'transparent' }} />
              </TouchableOpacity>
            ))}
          </View>

          {/* 当前列表标题 */}
          {tab == 'mylist' && !subListId
            ? <Text size={11} color={theme['c-font-label']} style={styles.listHint}>选择一个列表查看歌曲</Text>
            : (
              <View style={styles.listTitleRow}>
                {tab == 'mylist' && subListId
                  ? <TouchableOpacity activeOpacity={0.7} onPress={() => setSubListId(null)} style={styles.backBtn}>
                      <Icon name="chevron-left" size={16} color={theme['c-primary']} />
                    </TouchableOpacity>
                  : null}
                <Text size={12} color={theme['c-font-label']} numberOfLines={1} style={styles.listTitle}>{`${title}${songs.length ? ` · ${songs.length} 首` : ''}`}</Text>
              </View>
            )}

          {/* 列表内容 */}
          <View style={styles.content}>
            {tab == 'mylist' && !subListId
              ? (
                <FlatList
                  data={myLists}
                  keyExtractor={(item, i) => `${item.id}_${i}`}
                  renderItem={({ item }) => (
                    <ListRow name={getListName(item.id)} count={getListMusicSync(item.id).length}
                      onPress={() => { setSubListId(item.id); setActiveList(item.id) }} />
                  )}
                  ListEmptyComponent={<Text size={13} color={theme['c-font-label']} style={styles.empty}>暂无列表</Text>}
                />
              )
              : (
                <FlatList
                  data={songs}
                  keyExtractor={(item, i) => `${item.id}_${i}`}
                  renderItem={({ item, index }) => (
                    <SongRow item={item} index={index} active={item.id == currentMusicId && tab == 'playing'}
                      onPress={() => handlePlay(listId, index)} />
                  )}
                  ListEmptyComponent={<Text size={13} color={theme['c-font-label']} style={styles.empty}>列表为空</Text>}
                />
              )}
          </View>

          {/* 底部操作：面板本就叠在播放页上，收起即回到播放页 */}
          <View style={styles.footer}>
            <TouchableOpacity activeOpacity={0.7} style={styles.footerBtn} onPress={() => popupRef.current?.setVisible(false)}>
              <Icon name="chevron-left" size={16} color={theme['c-font-label']} />
              <Text size={12} color={theme['c-font-label']}>收起面板</Text>
            </TouchableOpacity>
          </View>
        </View>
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
  listTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  listHint: {
    paddingVertical: 8,
  },
  backBtn: {
    paddingRight: 8,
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
