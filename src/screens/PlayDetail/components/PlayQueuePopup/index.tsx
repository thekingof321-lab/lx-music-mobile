import { forwardRef, memo, useEffect, useImperativeHandle, useMemo, useRef, useState, type ComponentType } from 'react'
import { Animated, FlatList, PanResponder, TouchableOpacity, View, Dimensions, StyleSheet } from 'react-native'
import Popup, { type PopupType } from '@/components/common/Popup'
import ViewPopup from '@/components/common/ViewPopup'
import { detailPopups } from '../../popupRegistry'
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
import { playNext, playPrev } from '@/core/player/player'
import {
  handlePlay as playListFromAction,
  handlePlayLater as playLaterFromAction,
  handleRemove as removeMusicFromAction,
  handleShare,
  handleShowMusicSourceDetail,
} from '@/screens/Home/Views/Mylist/MusicList/listAction'

const PANEL_HEIGHT = Math.round(Dimensions.get('window').height * 0.70)
/** 行高设计值。注意：真实渲染高度要经 getRowH() 取（会被 createStyle 缩放） */
const ROW_H_DESIGN = 56
// ===== 第58轮：定位偏移「越往后越大」的真凶 =====
// 行样式写的是 height: 56，但 createStyle -> trasformeStyle 会把 height 交给
// scaleSizeH() 按屏幕/字体比例缩放（1080x2400 机型上 56 -> 约 53.67dp）。
// 而 getItemLayout / 定位偏移一直用未缩放的 56，于是每一行都多算约 2.3dp，
// 误差按行号线性累积：第 7 首差 0.3 行（几乎看不出），第 20 首差 0.8 行（被挡半首），
// 第 88 首差近 3.8 行（目标直接滚出屏幕）——完全对上用户实测。
// 现在统一从样式里取「真实行高」，getItemLayout 与定位都用它，误差归零。
let rowHCache = 0
const getRowH = (): number => {
  if (!rowHCache) {
    const h = StyleSheet.flatten(styles.songRow)?.height
    rowHCache = typeof h == 'number' && h > 0 ? h : ROW_H_DESIGN
  }
  return rowHCache
}
/**
 * 定位时目标歌上方保留几行。
 * 第59轮：用户实测「定位后总落在可视区倒数第 3 首」，要求再往上 3 行、
 * 落到「倒数第 6 位」。可视区约 7 行时，上方留 1 行 = 目标在第 2 行 = 倒数第 6。
 * 说明：scrollToIndex 的 viewOffset 就是「目标距视口顶部的像素」，所以这里
 * 填 1 行即可，与行高缩放无关（行高由 getRowH() 取真实值）。
 */
const LOCATE_TOP_ROWS = 1

export interface PlayQueuePopupType {
  show: () => void
  /** 第60轮：关闭弹窗（供注册表 hideAll 调用） */
  hide: () => void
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

// 第47轮：React.memo 包裹。大列表（900+ 首）在面板任意 state 变化时整表重渲染是卡顿主因之一
const SongRow = memo(({ item, index, active, multi, selected, onPress, onPlayLater, onAdd, onRemove, onLongPress }: {
  item: LX.Music.MusicInfo, index: number, active: boolean, multi: boolean, selected: boolean,
  onPress: () => void, onPlayLater: () => void, onAdd: () => void, onRemove: () => void, onLongPress: () => void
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
            {/* 行尾操作：稍后播放 / 添加到列表 / 移除（第51轮：播放键改为移除键，点行本身仍是播放） */}
            <TouchableOpacity style={styles.rowBtn} activeOpacity={0.6} onPress={onPlayLater}>
              <Icon name="music_time" size={15} color={theme['c-font-label']} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.rowBtn} activeOpacity={0.6} onPress={onAdd}>
              <Icon name="add-music" size={15} color={theme['c-font-label']} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.rowBtn} activeOpacity={0.6} onPress={onRemove}>
              <Icon name="remove" size={15} color={theme['c-font-label']} />
            </TouchableOpacity>
          </>
        )}
    </TouchableOpacity>
  )
})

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

export default forwardRef<PlayQueuePopupType, { viewMode?: boolean }>(({ viewMode = false }, ref) => {
  const theme = useTheme()
  const popupRef = useRef<PopupType>(null)
  const [visible, setVisible] = useState(false)
  const [tab, setTab] = useState<TabId>('playing')
  const [tick, setTick] = useState(0)
  const [subListId, setSubListId] = useState<string | null>(null)
  // 异步加载的歌曲数据缓存：修复「我的列表」计数全 0（getListMusicSync 只读内存缓存，
  // 从未打开过的列表缓存为空，必须走 getListMusics 异步从磁盘加载）
  const [songsMap, setSongsMap] = useState<Map<string, LX.Music.MusicInfo[]>>(new Map())
  const playingListRef = useRef<FlatList<LX.Music.MusicInfo>>(null)
  const auditionListRef = useRef<FlatList<LX.Music.MusicInfo>>(null)
  const subListRef = useRef<FlatList<LX.Music.MusicInfo>>(null)
  const menuRef = useRef<MenuType>(null)
  const menuTargetRef = useRef<MenuTarget | null>(null)
  const musicAddRef = useRef<MusicAddModalType>(null)
  const musicMultiAddRef = useRef<MusicMultiAddModalType>(null)

  // ===== 第86轮：列表顶部「下拉一次」收起面板（锁不因 terminate 解除）=====
  // 第87轮翻车根因：grant 后锁（scrollEnabled=false）还没渲染落地就被原生滚动组件
  // terminate，而 terminate 里立即解锁又把没落地的锁抵消掉——每次 claim 都被原生
  // 掐死，表现为「可滚动的歌单页全部失效」；「我的列表」总览页内容不满屏、原生
  // 根本不拦截，PanResponder 独占手势，所以反而能用。
  // 修法：terminate 不立即解锁（保留锁给下一次 claim 用），300ms 内没有新的 grant
  // 才兜底解锁；锁落地后原生不再拦截，claim→move→release 全链路稳定。
  // 收起判定与播放详情页下滑返回同款（用户指认「像这部分的下拉值就可以了」）：
  // 快速下滑（vy>0.5）或拉动超过屏高 12% 才收起。
  const listScrollYRef = useRef(0)
  const [dragLock, setDragLock] = useState(false)
  const dragLockGrantedRef = useRef(false)
  const dragLockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const setPullLock = (v: boolean) => {
    dragLockGrantedRef.current = v
    if (v && dragLockTimerRef.current) {
      clearTimeout(dragLockTimerRef.current)
      dragLockTimerRef.current = null
    }
    setDragLock(v)
  }
  const schedulePullUnlock = () => {
    if (dragLockTimerRef.current) clearTimeout(dragLockTimerRef.current)
    dragLockTimerRef.current = setTimeout(() => {
      if (!dragLockGrantedRef.current) setDragLock(false)
      dragLockTimerRef.current = null
    }, 300)
  }
  const resetPullState = () => {
    listScrollYRef.current = 0
    dragLockGrantedRef.current = false
    if (dragLockTimerRef.current) {
      clearTimeout(dragLockTimerRef.current)
      dragLockTimerRef.current = null
    }
    setDragLock(false)
  }
  const tryCloseByPull = (g: { dy: number, vy: number }) => {
    if (listScrollYRef.current > 1) return
    // 与播放详情页下滑返回同款手感：快速下滑，或拉过屏高 12%
    if (!(g.vy > 0.5 || g.dy > Dimensions.get('window').height * 0.12)) return
    popupRef.current?.setVisible(false)
  }
  const listPullPanResponder = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => {
      // 只在列表置顶时抢「向下拖拽」；内容不在顶部时把手势完全交给列表
      if (listScrollYRef.current > 1) return false
      return g.dy > 6 && g.dy > Math.abs(g.dx) * 1.2
    },
    onPanResponderGrant: () => { setPullLock(true) },
    onPanResponderRelease: (_, g) => {
      setPullLock(false)
      tryCloseByPull(g)
    },
    onPanResponderTerminate: () => {
      // 关键：不立即解锁！锁可能还没渲染落地，保留它让下一次 claim 稳定持有
      schedulePullUnlock()
    },
  })).current

  // ===== 多选 =====
  const [multi, setMulti] = useState(false)
  const [rangeMode, setRangeMode] = useState(false)
  const rangeStartRef = useRef<number | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // ===== 正反序（第48轮）：定位键左侧按钮，开启后当前页签列表倒序显示（第一变倒数第一） =====
  const [reversed, setReversed] = useState(false)

  const currentMusicId = playerState.playMusicInfo.musicInfo?.id ?? ''
  const playingListId = playerState.playInfo.playerListId ?? ''
  const myLists = listState.allList
  const tempSongs = useMemo(
    () => playerState.tempPlayList.map(p => p.musicInfo) as LX.Music.MusicInfo[],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tick],
  )
  // 「正在播放」页签逻辑（第47轮修正）：显示当前正在播放的这首歌所在的列表。
  // 当前歌在待播列表里（从待播开始播的）→ 显示待播列表；
  // 否则即使待播列表有歌，也继续显示当前歌所在列表——等这首歌播完、
  // 真正切到待播的下一首时，当前歌落在待播列表里，才会切过去显示待播列表。
  const playingTabShowTemp = tempSongs.length > 0 && tempSongs.some(m => m.id == currentMusicId)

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

  // 第61轮：注册移到 useEffect（useImperativeHandle 工厂在未传 ref 时不执行，
  // 导致 detailPopups.queue 永远是 null、播放列表按钮点了没反应）。
  // visible 走 ref 镜像，避免闭包读到 stale 值。
  const visibleRef = useRef(false)
  visibleRef.current = visible

  const queueHandleRef = useRef<PlayQueuePopupType | null>(null)
  if (!queueHandleRef.current) {
    queueHandleRef.current = {
      show() {
        locateTargetRef.current = null
        clearLocateTimers()
        resetPullState()
        // 第86轮：保留上次浏览状态（页签/子列表/正反序/多选）；pager 关闭时被卸载，
        // 重新挂载后需要同步回当前页签（文字/下划线/画面三者一致）
        pendingTabScrollRef.current = tabRef.current
        setTick(v => v + 1)
        if (visibleRef.current) {
          popupRef.current?.setVisible(true)
          syncPagerToTab(tabRef.current)
        } else {
          setVisible(true)
          requestAnimationFrame(() => {
            popupRef.current?.setVisible(true)
            // 第一时间尝试同步（pager 已挂载即可）；若布局未完成由 onLayout 兜底
            if (pagerRef.current) syncPagerToTab(tabRef.current)
          })
        }
      },
      hide() {
        resetPullState()
        popupRef.current?.setVisible(false)
      },
    }
  }
  const queueHandle = queueHandleRef.current

  useImperativeHandle(ref, () => queueHandle)

  useEffect(() => {
    detailPopups.queue = queueHandle
    return () => {
      if (detailPopups.queue == queueHandle) detailPopups.queue = null
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queueHandle])

  // 打开/切页/刷新事件时异步加载对应列表数据。
  // 第47轮：refresh 防抖 300ms——切歌时 playInfoChanged 等事件密集触发，
  // 每次 setTick 都整面板重渲染，是「返回键按了没反应 / 标签切换卡 2-3 秒」的主因
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (!visible) return
    const refresh = () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current)
      refreshTimerRef.current = setTimeout(() => setTick(v => v + 1), 300)
    }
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
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current)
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
  // （index 为当前显示顺序——开启正反序后是倒序列表的下标）
  const handleRangeTap = (index: number, displayList: LX.Music.MusicInfo[]) => {
    if (rangeStartRef.current == null) {
      rangeStartRef.current = index
      const m = displayList[index]
      setSelectedIds(new Set(m ? [m.id] : []))
      toast('已选起点，再点最后一首自动选中间')
    } else {
      const start = Math.min(rangeStartRef.current, index)
      const end = Math.max(rangeStartRef.current, index)
      setSelectedIds(new Set(displayList.slice(start, end + 1).map(m => m.id)))
      rangeStartRef.current = null
    }
  }

  const playingTabId = playingTabShowTemp ? LIST_IDS.PLAY_LATER : playingListId

  // ===== 每个页签的标题（滑动分页后三个页面可同时存在，标题按页独立计算） =====
  const getTitleFor = (pageTab: TabId) => {
    if (pageTab == 'playing') return playingTabShowTemp ? '待播列表' : getListName(playingListId)
    if (pageTab == 'audition') return '已试听列表'
    return subListId ? getListName(subListId) : ''
  }

  const tabListId = tab == 'playing'
    ? playingTabId
    : tab == 'audition'
      ? LIST_IDS.DEFAULT
      : (subListId ?? '')

  const songs = useMemo(() => {
    if (tab == 'playing') return playingTabShowTemp ? tempSongs : (getSongs(playingListId) as LX.Music.MusicInfo[])
    return tabListId ? getSongs(tabListId) : []
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, playingTabShowTemp, tempSongs, songsMap, playingListId, tabListId])

  const handlePlay = (id: string, index: number) => {
    // 第48轮：点歌播放后不收起弹窗（保持当前浏览状态）
    void playListFromAction(id, index)
  }

  // 第55轮：定位目标记忆——定位后切歌/列表刷新（playInfoChanged 等 300ms 防抖触发
  // setTick → loadList → setSongsMap）会让 FlatList 的 data 引用变化，滚动位置被
  // 重置回顶部，表现为「先跳到第4位，瞬间又滚回去被挡住」。记住目标歌，data 变化后
  // 在短时间内重新定位，彻底摆脱刷新竞态。
  const locateTargetRef = useRef<{
    flatRef: React.RefObject<FlatList<LX.Music.MusicInfo>>
    /** 定位时的列表快照，仅在拿不到 FlatList 实时 data 时兜底 */
    list: LX.Music.MusicInfo[]
    musicId: string
    expireAt: number
  } | null>(null)

  // ===== 第57/58/59轮：定位 =====
  // ① 索引从 FlatList 实时 data 里找（不用跨渲染快照）；
  // ② 用 scrollToIndex + viewOffset 相对定位：RN 的实现是
  //    offset = itemOffset - viewPosition*(visible-item) - viewOffset，
  //    viewPosition=0 时等价于「内容顶部对齐到 目标行 - viewOffset」，
  //    所以 viewOffset 就是目标行距视口顶部的距离（正数=目标更靠下，越小越靠上）。
  // ③ 行高必须用 getRowH() 的真实渲染高度，否则误差会随行号线性累积。
  const doLocate = (
    flatRef: React.RefObject<FlatList<LX.Music.MusicInfo>>,
    fallbackList: LX.Music.MusicInfo[],
    musicId: string,
    animated = false,
  ) => {
    const flat = flatRef.current
    if (!flat) return false
    // FlatList 的 props.data 就是当前真正渲染的数据
    const liveList = ((flat as unknown as { props?: { data?: LX.Music.MusicInfo[] } }).props?.data) ?? fallbackList
    const idx = liveList.findIndex(m => m.id == musicId)
    if (idx < 0) return false
    flat.scrollToIndex({ index: idx, viewPosition: 0, viewOffset: getRowH() * LOCATE_TOP_ROWS, animated })
    return true
  }

  const locateTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([])
  const clearLocateTimers = () => {
    locateTimersRef.current.forEach(clearTimeout)
    locateTimersRef.current = []
  }

  const handleLocate = (flatRef: React.RefObject<FlatList<LX.Music.MusicInfo>>, list: LX.Music.MusicInfo[]) => {
    const musicId = currentMusicId
    if (!musicId) return
    locateTargetRef.current = { flatRef, list, musicId, expireAt: Date.now() + 6000 }
    clearLocateTimers()
    doLocate(flatRef, list, musicId)
    // 数据刷新（300ms 防抖 → setTick → 异步 loadList → setSongsMap）会替换 data，
    // 多个时机补一次；都用实时 data + 相对定位，重复执行也不会跑偏。
    locateTimersRef.current = [160, 460, 900].map(delay => setTimeout(() => {
      const target = locateTargetRef.current
      if (!target || Date.now() > target.expireAt) return
      doLocate(target.flatRef, target.list, target.musicId)
    }, delay))
  }

  // 数据/正反序变化后，若仍在定位有效期内则再补一次（覆盖异步加载完成）
  useEffect(() => {
    const target = locateTargetRef.current
    if (!target) return
    if (Date.now() > target.expireAt) {
      locateTargetRef.current = null
      return
    }
    doLocate(target.flatRef, target.list, target.musicId)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songs, reversed])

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
    // 走 listAction 统一入口：内置「已在待播列表去重 + 提示」（第48轮）
    playLaterFromAction(tabListId, list[0], list, exitMulti)
  }

  const handleBatchAdd = () => {
    const list = getSelectedMusics()
    if (!list.length) return
    void musicMultiAddRef.current?.show({ selectedList: list, listId: tabListId, isMove: false })
    exitMulti()
  }

  // 第51轮：多选操作条「取消」改为「移除」——移除所选歌曲（走 listAction 统一入口，
  // 普通列表弹确认框，待播队列直接移除；确认后自动退出多选）
  const handleBatchRemove = () => {
    const list = getSelectedMusics()
    if (!list.length) {
      exitMulti()
      return
    }
    removeMusicFromAction(tabListId, list[0], list, exitMulti)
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
          // 第51轮：右键菜单增加移除（多首有确认弹窗，单首直接移除）
          { action: 'remove', label: '移除' },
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
      case 'remove':
        // 单首移除：走 listAction 统一入口（待播队列即时移除，普通列表直接删）
        removeMusicFromAction(info.listId, info.musicInfo, [], () => setTick(v => v + 1))
        break
      case 'multiPlayLater':
        handleBatchPlayLater()
        break
      case 'multiAdd':
        handleBatchAdd()
        break
    }
  }

  // 行内回调：renderItem 内联（memo SongRow 靠 props 稳定减少重渲染）

  // ===== 左右滑切换页签（第49轮：改回原生分页 ScrollView）=====
  // 历史：v1.9.31 前 PagerView（卡顿+标签不同步）→ v1.9.31 条件渲染+水平
  // PanResponder（同步但实测滑不动、无动画）。现在用原生横向 ScrollView+
  // pagingEnabled：滑动跟手、松手自动吸附有动画，标签在滚动结束时由同一个
  // state 驱动（不再失同步）；列表数据仍按页懒加载，未访问过的页不渲染，
  // 避免一次挂三个大列表造成卡顿（第47轮卡顿的根因是整表重渲染，现已用
  // memo SongRow + getItemLayout 缓解）。
  const tabRef = useRef<TabId>(tab)
  tabRef.current = tab
  const pagerRef = useRef<any>(null)
  // 列表可视区高度（第53轮定位居中用；三个页签共用同一高度）
  const listHeightRef = useRef(0)
  // 第50轮：标签下划线跟随内容滑动实时移动（scrollX 驱动），滑动中标签文字
  // 颜色在页号越过一半时瞬间切换——修复「内容切完了标签才慢半拍切换」
  const scrollX = useRef(new Animated.Value(0)).current
  const programmaticScrollRef = useRef(false)
  const programmaticTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [pagerW, setPagerW] = useState(() => Math.max(200, Dimensions.get('window').width - 32))
  // tabW = pagerW/3，下划线宽 28：translateX = scrollX/3 + (pagerW/6 - 14)
  const underlineX = useMemo(
    () => Animated.add(Animated.multiply(scrollX, 1 / 3), new Animated.Value((pagerW / 6) - 14)),
    [pagerW, scrollX],
  )
  const visitedRef = useRef<Set<TabId>>(new Set(['playing']))
  const [visitedTick, setVisitedTick] = useState(0)
  const markVisited = (id: TabId) => {
    if (!visitedRef.current.has(id)) {
      visitedRef.current.add(id)
      setVisitedTick(v => v + 1)
    }
  }

  // ===== 第86轮：重新唤起面板后把 pager 同步回当前页签 =====
  // pager 在面板关闭时被卸载、重挂载后归位到页 0；只改 tab state 会出现
  // 「标签亮着、画面却是正在播放」的不同步。挂载后 scroll_to 当前页签（无动画）
  // 并同步 scrollX（下划线位置由它驱动）。rAF 时机太早会被布局吞掉，
  // 所以 onLayout 里再兜底执行一次（pendingTabScrollRef 未清空即未完成）。
  const pendingTabScrollRef = useRef<TabId | null>(null)
  const syncPagerToTab = (id: TabId, width = pagerW) => {
    const idx = TABS.findIndex(t => t.id == id)
    if (idx <= 0 || width <= 0) {
      scrollX.setValue(0)
      pendingTabScrollRef.current = null
      return
    }
    programmaticScrollRef.current = true
    if (programmaticTimerRef.current) clearTimeout(programmaticTimerRef.current)
    programmaticTimerRef.current = setTimeout(() => { programmaticScrollRef.current = false }, 500)
    scrollX.setValue(idx * width)
    pagerRef.current?.scrollTo({ x: idx * width, animated: false })
    pendingTabScrollRef.current = null
  }

  const switchTab = (id: TabId, fromScroll = false) => {
    // 切页签：作废上一个页签的定位目标，避免定时器把新页签的列表滚到别处
    locateTargetRef.current = null
    clearLocateTimers()
    // 下拉手势的滚动位置按页签独立，切换后重置
    resetPullState()
    setTab(id)
    if (id != 'mylist') setSubListId(null)
    setReversed(false)
    exitMulti()
    markVisited(id)
    if (!fromScroll) {
      const idx = TABS.findIndex(t => t.id == id)
      if (idx >= 0) {
        // 点标签的程序化滚动：期间跳过 onScroll 的页号自动切换（避免途经页闪跳），
        // 下划线由 scrollX 驱动照常跟手动画
        programmaticScrollRef.current = true
        if (programmaticTimerRef.current) clearTimeout(programmaticTimerRef.current)
        programmaticTimerRef.current = setTimeout(() => { programmaticScrollRef.current = false }, 500)
        pagerRef.current?.scrollTo({ x: idx * pagerW, animated: true })
      }
    }
  }

  const handlePagerScroll = (e: { nativeEvent: { contentOffset: { x: number } } }) => {
    if (programmaticScrollRef.current || pagerW <= 0) return
    const idx = Math.max(0, Math.min(TABS.length - 1, Math.round(e.nativeEvent.contentOffset.x / pagerW)))
    const next = TABS[idx]
    if (next && next.id != tabRef.current) switchTab(next.id, true)
  }

  const handlePagerScrollEnd = (e: { nativeEvent: { contentOffset: { x: number } } }) => {
    if (pagerW <= 0) return
    const idx = Math.max(0, Math.min(TABS.length - 1, Math.round(e.nativeEvent.contentOffset.x / pagerW)))
    const next = TABS[idx]
    if (next && next.id != tabRef.current) switchTab(next.id, true)
  }

  // 列表 FlatList 通用性能参数：行高固定 56 → getItemLayout 免测量（900+ 首进入秒开），
  // 窗口化收敛降低内存与渲染压力。
  // 第52轮：去掉 removeClippedSubviews=true——它是 Android 上 scrollToIndex/
  // scrollToOffset 定位错位的著名元凶（裁剪子视图让滚动定位按旧布局计算，
  // 定位第 19 首却滚到第 22 首的位置），性能影响很小，定位准确性优先。
  const flatListProps = {
    keyExtractor: (item: LX.Music.MusicInfo, i: number) => `${item.id}_${i}`,
    getItemLayout: (_: unknown, i: number) => ({ length: getRowH(), offset: getRowH() * i, index: i }),
    initialNumToRender: 14,
    maxToRenderPerBatch: 14,
    windowSize: 9,
  } as const

  const renderSongList = (pageTab: TabId, listId: string, flatRef: React.RefObject<FlatList<LX.Music.MusicInfo>>, isTemp: boolean) => {
    const rawList = isTemp ? tempSongs : getSongs(listId)
    // 正反序：倒序显示（不改动实际列表存储顺序，仅视图）
    const list = reversed ? [...rawList].reverse() : rawList
    const pageTitle = getTitleFor(pageTab)
    return (
      <>
        <View style={styles.listTitleRow}>
          <Text size={12} color={theme['c-font-label']} numberOfLines={1} style={styles.listTitle}>{`${pageTitle}${list.length ? ` · ${list.length} 首` : ''}`}</Text>
          <TouchableOpacity activeOpacity={0.7} style={{ ...styles.multiBtn, borderWidth: 1.5, borderColor: multi ? theme['c-primary'] : theme['c-500'], borderRadius: 6 }} onPress={() => { if (multi) exitMulti(); else setMulti(true) }}>
            <Text size={13} color={multi ? theme['c-primary'] : theme['c-font-label']}>{multi ? '退出多选' : '多选'}</Text>
          </TouchableOpacity>
          {/* 正反序按钮（第48轮，定位键左侧） */}
          <TouchableOpacity activeOpacity={0.7} hitSlop={{ left: 6, right: 6 }} onPress={() => setReversed(v => !v)}>
            <Icon name="list-order" size={16} color={reversed ? theme['c-primary'] : theme['c-font-label']} style={reversed ? { transform: [{ rotate: '180deg' }] } : undefined} />
          </TouchableOpacity>
          <LocatePlayingBtn active={list.length > 0 && list.some(m => m.id == currentMusicId)} onPress={() => handleLocate(flatRef, list)} />
        </View>
        <View
          style={styles.content}
          onLayout={e => { listHeightRef.current = e.nativeEvent.layout.height }}
          {...listPullPanResponder.panHandlers}
        >
          <FlatList
            ref={flatRef}
            data={list}
            extraData={`${multi}_${selectedIds.size}_${rangeMode}_${reversed}_${visitedTick}`}
            onScroll={e => {
              // 只有当前可见页签的滚动位置参与「顶部下拉」判定
              if (pageTab == tabRef.current) listScrollYRef.current = e.nativeEvent.contentOffset.y
            }}
            scrollEnabled={!dragLock}
            scrollEventThrottle={16}
            {...flatListProps}
            renderItem={({ item, index }) => (
              <SongRow item={item} index={index}
                // 第47轮：高亮/喇叭标志只看「是不是当前正在播放的歌」，
                // 待播列表播放时同样有高亮+喇叭（修复待播在播无标志）
                active={!multi && item.id == currentMusicId && pageTab == 'playing'}
                multi={multi} selected={multi && selectedIds.has(item.id)}
                onPress={() => {
                  if (multi) {
                    if (rangeMode) handleRangeTap(index, list)
                    else toggleSelected(item.id)
                  } else {
                    // 倒序显示时换算回原始列表下标（播放/待播定位都按真实顺序）
                    handlePlay(listId, reversed ? rawList.length - 1 - index : index)
                  }
                }}
                onPlayLater={() => playLaterFromAction(listId, item, [], () => {})}
                onAdd={() => { void musicAddRef.current?.show({ musicInfo: item, listId, isMove: false }) }}
                onRemove={() => removeMusicFromAction(listId, item, [], () => setTick(v => v + 1))}
                onLongPress={() => showMenu(item, reversed ? rawList.length - 1 - index : index, listId)} />
            )}
            ListEmptyComponent={
              pageTab == 'playing' && playingTabShowTemp
                ? <Text size={13} color={theme['c-font-label']} style={styles.empty}>待播列表为空，可通过歌曲菜单或行尾按钮「稍后播放」添加</Text>
                : (listId && songsMap.has(listId)
                    ? <Text size={13} color={theme['c-font-label']} style={styles.empty}>列表为空</Text>
                    : <Text size={13} color={theme['c-font-label']} style={styles.empty}>加载中…</Text>)
            }
          />
        </View>
      </>
    )
  }

  /** 「我的列表」总览页 */
  const renderMyListOverview = () => (
    <>
      <Text size={11} color={theme['c-font-label']} style={styles.listHint}>选择一个列表查看歌曲</Text>
      <View style={styles.content} {...listPullPanResponder.panHandlers}>
        <FlatList
          data={myLists}
          keyExtractor={(item, i) => `${item.id}_${i}`}
          getItemLayout={(_: unknown, i: number) => ({ length: getRowH(), offset: getRowH() * i, index: i })}
          onScroll={e => {
            if (tabRef.current == 'mylist') listScrollYRef.current = e.nativeEvent.contentOffset.y
          }}
          scrollEnabled={!dragLock}
          scrollEventThrottle={16}
          windowSize={9}
          renderItem={({ item }) => (
            <ListRow name={getListName(item.id)} count={getSongs(item.id).length}
              onPress={() => { setSubListId(item.id); exitMulti(); setActiveList(item.id) }} />
          )}
          ListEmptyComponent={<Text size={13} color={theme['c-font-label']} style={styles.empty}>暂无列表</Text>}
        />
      </View>
    </>
  )

  /** 分页页签内容：未访问过的页懒加载（不渲染），避免一次挂三个大列表 */
  const renderPage = (id: TabId) => {
    const visited = visitedRef.current.has(id)
    return (
      <View key={id} style={{ width: pagerW }}>
        {!visited
          ? null
          : id == 'playing'
            ? renderSongList('playing', playingTabId, playingListRef, playingTabShowTemp)
            : id == 'audition'
              ? renderSongList('audition', LIST_IDS.DEFAULT, auditionListRef, false)
              : (subListId
                  ? renderSongList('mylist', subListId, subListRef, false)
                  : renderMyListOverview())}
      </View>
    )
  }

  // 第60轮：viewMode 时渲染 ViewPopup（零原生窗口）；否则保持 Popup（横屏）
  const PopupComp = (viewMode ? ViewPopup : Popup) as ComponentType<any>
  return visible
    ? (
      <PopupComp ref={popupRef} title="播放列表" position="bottom" onPullClose={() => popupRef.current?.setVisible(false)}>
        <View style={{ ...styles.panel, backgroundColor: theme['c-content-background'] }}>
          {/* 页签：下划线由 pager 的 scrollX 驱动跟手移动（第50轮） */}
          <View style={styles.tabs}>
            {TABS.map((t) => (
              <TouchableOpacity key={t.id} activeOpacity={0.7} style={styles.tabItem}
                onPress={() => switchTab(t.id)}>
                <Text size={14} color={tab == t.id ? theme['c-primary'] : theme['c-font-label']} style={tab == t.id ? styles.tabTextActive : null}>{t.label}</Text>
              </TouchableOpacity>
            ))}
            <Animated.View style={{ ...styles.tabUnderlineActive, backgroundColor: theme['c-primary'], transform: [{ translateX: underlineX }] }} />
          </View>

          {/* 内容区：横向分页 ScrollView（第49轮）——左右滑动跟手、松手吸附动画；
              下划线实时跟手，标签文字在页号越过一半时瞬间切换（第50轮） */}
          <Animated.ScrollView
            ref={pagerRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            style={styles.pager}
            onLayout={e => {
              const w = e.nativeEvent.layout.width
              if (w > 0) {
                if (Math.abs(w - pagerW) > 1) setPagerW(w)
                // 重新挂载后的兜底同步（rAF 里若已同步过，pending 已清空）
                if (pendingTabScrollRef.current) syncPagerToTab(pendingTabScrollRef.current, w)
              }
            }}
            onScroll={Animated.event(
              [{ nativeEvent: { contentOffset: { x: scrollX } } }],
              { useNativeDriver: true, listener: handlePagerScroll },
            )}
            scrollEventThrottle={16}
            onMomentumScrollEnd={handlePagerScrollEnd}
          >
            {TABS.map(t => renderPage(t.id))}
          </Animated.ScrollView>

          {/* 底部：多选操作条 / 上一首+收起面板+下一首 */}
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
                <TouchableOpacity activeOpacity={0.7} style={styles.footerBtn} onPress={handleBatchRemove}>
                  <Text size={12} color={theme['c-font-label']}>移除</Text>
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
                {/* 第47轮：收起面板两侧加上一首/下一首 */}
                <TouchableOpacity activeOpacity={0.6} style={styles.footerBtn} onPress={() => void playPrev()} hitSlop={{ left: 10, right: 10 }}>
                  <Icon name="prevMusic" size={16} color={theme['c-font-label']} />
                </TouchableOpacity>
                <TouchableOpacity activeOpacity={0.7} style={styles.footerBtn} hitSlop={{ top: 12, bottom: 14 }} onPress={() => popupRef.current?.setVisible(false)}>
                  <Icon name="chevron-right" size={14} color={theme['c-font-label']} style={{ transform: [{ rotate: '90deg' }] }} />
                  <Text size={12} color={theme['c-font-label']}>收起面板</Text>
                </TouchableOpacity>
                <TouchableOpacity activeOpacity={0.6} style={styles.footerBtn} onPress={() => void playNext()} hitSlop={{ left: 10, right: 10 }}>
                  <Icon name="nextMusic" size={16} color={theme['c-font-label']} />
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
      </PopupComp>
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
  tabUnderlineActive: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: 28,
    height: 3,
    borderRadius: 2,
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
    // 第81轮：对齐「更多功能」面板底部收起条的高度（更多功能 footerBar paddingTop10 + footerCollapse paddingVertical12）
    paddingTop: 10,
    marginTop: 2,
  },
  footerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    // 按钮整体高度约 44px，点击范围与更多功能面板一致
    paddingVertical: 12,
  },
  footerBtnText: {
    fontWeight: '600',
  },
})
