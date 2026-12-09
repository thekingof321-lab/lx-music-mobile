import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Image, ScrollView, TouchableOpacity, View, Dimensions } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import Slider from '@/components/common/Slider'
import { createStyle, toast } from '@/utils/tools'
import { formatPlayTime } from '@/utils/common'
import { searchMv, getMvPlayUrl, type MVItem } from '@/core/mv'
import MVPlayerView from '@/components/MVPlayerView'
import { suspendMusicForMV, resumeMusicAfterMV } from '@/core/mvPlayer'
import { useWindowSize } from '@/utils/hooks'
import { lockPortrait, unlockOrientation } from '@/plugins/orientation'
import { log } from '@/utils/log'
import { usePullClose } from '@/utils/hooks/usePullClose'

export interface MVViewType {
  search: (text: string) => void
  /** 关闭 MV 播放器（页面离开/卸载兜底：停止 MV 并恢复歌曲） */
  stop: () => void
}

/** 模块级缓存（第48轮）：切换搜索类型/页面时 MVView 会被卸载，
 *  此前结果直接丢失必须重新搜索。现在缓存关键词+结果+播放状态，
 *  重新挂载时恢复——与其它搜索类型（歌单/歌手等）行为一致。 */
const resultCache: {
  keyword: string
  list: MVItem[]
  playing: { item: MVItem, url: string } | null
} = { keyword: '', list: [], playing: null }

const WIN_W = Dimensions.get('window').width

export default forwardRef<MVViewType, { initialKeyword?: string, onPullBack?: () => void }>((props, ref) => {
  const theme = useTheme()
  const [searchText, setSearchText] = useState(resultCache.keyword)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [list, setList] = useState<MVItem[]>(resultCache.list)
  const [playing, setPlaying] = useState<{ item: MVItem, url: string } | null>(resultCache.playing)
  const [resolving, setResolving] = useState(false)
  // 播放控制
  const [paused, setPaused] = useState(false)
  const [seekMs, setSeekMs] = useState(-1)
  const [progress, setProgress] = useState({ position: 0, duration: 0 })
  // 第53轮：预览尺寸改用 useWindowSize hook（旋转时组件重渲染取新窗口尺寸）
  const winSize = useWindowSize()
  // 视频真实宽高比（第49轮）：原生 prepared 后上报，预览容器按真实比例显示，
  // 不再固定 16:9——比例不符的画面由原生 letterbox 居中，不会拉伸变形
  const [videoRatio, setVideoRatio] = useState<number | null>(null)
  const slidingRef = useRef(false)
  const searchSeqRef = useRef(0)
  // MV 页下滑返回：通道1=播放列表同款原生 drag（滚到顶反弹触发），通道2=包装层兜底
  // （空白页/内容少时原生 drag 不触发，由包装层接管）。仅独立 MVPlayer 屏传 onPullBack。
  const pullBackRef = useRef<() => void>(() => {})
  pullBackRef.current = props.onPullBack ?? (() => {})
  const { panHandlers: listPanHandlers, setScrollY: setListScrollY, dragHandlers: listDragHandlers } = usePullClose(() => pullBackRef.current())
  // 事件回调里读取最新状态的 ref（歌曲开始播放 → 自动暂停 MV）
  const playingRef = useRef(playing)
  playingRef.current = playing
  const pausedRef = useRef(paused)
  pausedRef.current = paused

  // 第54轮：MV 页锁定竖屏（用户要求：MV 页不允许自动旋转，
  // 竖屏下播放条永远不会超出屏幕），离开 MV 视图恢复跟随系统
  useEffect(() => {
    lockPortrait()
    log.info('[mv] MV视图挂载 锁定竖屏')
    return () => {
      unlockOrientation()
      log.info('[mv] MV视图卸载 解锁方向')
    }
  }, [])

  const doSearch = useCallback(async(text: string) => {
    const keyword = text.trim()
    if (!keyword) return
    const seq = ++searchSeqRef.current
    setSearchText(keyword)
    resultCache.keyword = keyword
    setLoading(true)
    setError('')
    try {
      const result = await searchMv(keyword)
      if (searchSeqRef.current != seq) return
      setList(result)
      resultCache.list = result
      if (!result.length) setError('没有找到相关视频')
    } catch (err) {
      if (searchSeqRef.current != seq) return
      setList([])
      setError(`搜索失败：${(err as Error).message ?? err}`)
    } finally {
      if (searchSeqRef.current == seq) setLoading(false)
    }
  }, [])

  /** 关闭 MV 播放器：移除播放器 UI + 停止声音 + 恢复被暂停的歌曲（缓存里的结果保留） */
  const closePlayer = useCallback(() => {
    setPlaying(null)
    playingRef.current = null
    resultCache.playing = null
    setPaused(false)
    setSeekMs(-1)
    setProgress({ position: 0, duration: 0 })
    resumeMusicAfterMV()
    log.info('[mv] 关闭MV 恢复歌曲')
  }, [])

  const handlePlay = useCallback(async(item: MVItem) => {
    if (resolving) return
    setResolving(true)
    log.info(`[mv] 请求播放地址: ${item.title}`)
    try {
      const url = await getMvPlayUrl(item.bvid)
      // 歌曲互斥：无条件暂停歌曲
      suspendMusicForMV()
      const next = { item, url }
      setPlaying(next)
      playingRef.current = next
      resultCache.playing = next
      setPaused(false)
      setSeekMs(-1)
      setProgress({ position: 0, duration: 0 })
      setVideoRatio(null)
      log.info('[mv] MV开始播放')
    } catch (err) {
      log.info(`[mv] MV播放失败: ${(err as Error).message ?? err}`)
      toast(`MV 播放失败：${(err as Error).message ?? err}`)
    } finally {
      setResolving(false)
    }
  }, [resolving])

  useImperativeHandle(ref, () => ({
    search: (text: string) => { void doSearch(text) },
    stop: () => { closePlayer() },
  }), [doSearch, closePlayer])

  // 详情页入口：带关键词进入时自动搜索
  useEffect(() => {
    if (props.initialKeyword) void doSearch(props.initialKeyword)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.initialKeyword])

  // 切换首页 tab（搜索 → 刷歌等）= 离开 MV 界面 → 关闭 MV 并恢复歌曲
  useEffect(() => {
    const handleNavIdUpdate = (id: string) => {
      if (id != 'nav_search') closePlayer()
    }
    global.state_event.on('navActiveIdUpdated', handleNavIdUpdate)
    return () => {
      global.state_event.off('navActiveIdUpdated', handleNavIdUpdate)
    }
  }, [closePlayer])

  // 歌曲开始播放 → MV 自动暂停（第48轮：点开歌曲播放/详情页时 MV 不与其同响）。
  // 监听全局 play 事件；不自动恢复，用户手动点 MV 播放键继续。
  useEffect(() => {
    const pauseOnMusicPlay = () => {
      if (playingRef.current && !pausedRef.current) setPaused(true)
    }
    global.app_event.on('play', pauseOnMusicPlay)
    return () => {
      global.app_event.off('play', pauseOnMusicPlay)
    }
  }, [])

  // 卸载（切搜索类型等）：保留缓存（结果+播放状态），不清歌、不恢复歌曲——
  // 原生层在最后一个视图移除时自动暂停 MV，重新挂载后从进度继续
  useEffect(() => () => {
    searchSeqRef.current++
  }, [])

  const handleVideoSize = useCallback((e: { nativeEvent: { width: number, height: number } }) => {
    const { width, height } = e.nativeEvent
    if (width > 0 && height > 0) setVideoRatio(width / height)
  }, [])

  const handleTogglePlay = useCallback(() => {
    setPaused(p => !p)
  }, [])

  // 拖动完成：Slider 值域即毫秒
  const handleSlidingComplete = useCallback((value: number) => {
    slidingRef.current = false
    const ms = Math.round(value)
    setSeekMs(ms)
    setProgress(p => ({ ...p, position: ms }))
  }, [])

  const onProgress = useCallback((e: { nativeEvent: { position: number, duration: number } }) => {
    if (slidingRef.current) return
    const { position, duration } = e.nativeEvent
    setProgress(p => (duration > 0 || p.duration == 0) ? { position, duration: duration || p.duration } : p)
  }, [])

  /** 播放器（第54轮）：只保留预览模式——播放条后的「全屏」按钮已按用户要求移除
   *  （全屏方案的旋转适配问题反复修不好，用户拍板「不要全屏了」），
   *  原 fullscreen Modal 及其常驻挂载一并删除。视频尺寸仍由原生 letterbox
   *  自适应，页面已锁定竖屏，播放条不会再超出屏幕。 */
  const renderPreviewPlayer = () => {
    if (!playing) return null
    const ratio = videoRatio ?? 16 / 9
    let w = winSize.width
    let h = w / ratio
    const maxH = winSize.height * 0.45
    if (h > maxH) {
      h = maxH
      w = h * ratio
    }
    return (
      <>
        <View style={{ ...styles.playingInfo, backgroundColor: theme['c-primary-background-active'] }}>
          <View style={styles.playingTexts}>
            <Text size={12} numberOfLines={1} color={theme['c-font']}>{playing.item.title}</Text>
            <Text size={11} numberOfLines={1} color={theme['c-font-label']}>{`${playing.item.author} · ${playing.item.duration}`}</Text>
          </View>
          <TouchableOpacity style={styles.closeBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} onPress={closePlayer}>
            <Icon name="close" size={14} color={theme['c-font-label']} />
          </TouchableOpacity>
        </View>
        <View style={styles.playerBox}>
          <MVPlayerView
            url={playing.url}
            paused={paused}
            seekMs={seekMs}
            onMVProgress={onProgress}
            onMVVideoSize={handleVideoSize}
            style={{ width: Math.round(w), height: Math.round(h), backgroundColor: '#000' }}
          />
          <View style={{ ...styles.controls, backgroundColor: theme['c-primary-background-active'] }}>
            <Text size={10} color={theme['c-font-label']} style={styles.timeText}>{formatPlayTime(Math.round(progress.position / 1000))}</Text>
            <Slider
              value={Math.min(progress.position, Math.max(progress.duration, 1))}
              minimumValue={0}
              maximumValue={Math.max(progress.duration, 1)}
              onSlidingStart={() => { slidingRef.current = true }}
              onSlidingComplete={handleSlidingComplete}
            />
            <Text size={10} color={theme['c-font-label']} style={styles.timeText}>{formatPlayTime(Math.round(progress.duration / 1000))}</Text>
            <TouchableOpacity style={styles.playToggle} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} onPress={handleTogglePlay}>
              <Icon name={paused ? 'play' : 'pause'} size={18} color={theme['c-font']} />
            </TouchableOpacity>
          </View>
        </View>
      </>
    )
  }

  return (
    <View style={{ ...styles.container, position: 'relative' }}>
      {/* 播放器区域：预览模式（第54轮起无全屏模式） */}
      {renderPreviewPlayer()}
      {/* 搜索结果列表：滚到顶/内容少时下滑返回（独立 MV 页）。
          panHandlers 必须绑在包裹 View 上——ScrollView 会覆盖 spread 的 panHandlers，
          直接绑在 ScrollView 上整组失效（第111轮根因）。 */}
      <View style={styles.listWrap} {...listPanHandlers}>
        <ScrollView style={styles.list} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 96 }}
          onScroll={e => setListScrollY(e.nativeEvent.contentOffset.y)}
          scrollEventThrottle={16}
          {...listDragHandlers}>
        {
          loading
            ? <Text size={13} color={theme['c-font-label']} style={styles.tip}>搜索中…</Text>
            : error
              ? <Text size={13} color={theme['c-font-label']} style={styles.tip}>{error}</Text>
              : !list.length
                ? <Text size={13} color={theme['c-font-label']} style={styles.tip}>{searchText ? '没有找到相关视频' : '输入歌名或歌名 歌手，搜索 B站 MV'}</Text>
                : list.map((item, index) => (
                  <TouchableOpacity
                    key={`${item.bvid}_${index}`}
                    style={{ ...styles.row, borderBottomColor: theme['c-border-background'], backgroundColor: playing?.item.bvid == item.bvid ? theme['c-primary-background-active'] : 'transparent' }}
                    activeOpacity={0.7}
                    onPress={() => { void handlePlay(item) }}
                  >
                    <Image source={{ uri: item.pic }} style={styles.thumb} />
                    <View style={styles.rowInfo}>
                      <Text size={13} numberOfLines={2} color={theme['c-font']}>{item.title}</Text>
                      <Text size={11} numberOfLines={1} color={theme['c-font-label']}>{`${item.author} · ${item.duration}`}</Text>
                    </View>
                    <Icon name="play-outline" size={16} color={theme['c-primary']} />
                  </TouchableOpacity>
                ))
        }
        {resolving ? <Text size={12} color={theme['c-font-label']} style={styles.tip}>正在获取播放地址…</Text> : null}
        </ScrollView>
      </View>

      {/* 底部返回按钮（第48轮）：关闭 MV 并恢复歌曲；列表加了底部留白，内容不会被按钮挡住。
          第112轮：用户确认不调透明底，恢复不透明背景 */}
      {playing
        ? (
          <TouchableOpacity style={{ ...styles.backBar, backgroundColor: theme['c-primary-background-active'], borderColor: theme['c-border-background'] }} activeOpacity={0.7} onPress={closePlayer}>
            <Icon name="chevron-left" size={15} color={theme['c-font']} />
            <Text size={13} color={theme['c-font']}>返回</Text>
          </TouchableOpacity>
        )
        : null}
    </View>
  )
})

const styles = createStyle({
  container: {
    flex: 1,
  },
  playerBox: {
    // 普通模式的播放器容器（视频 + 控制条纵向排列）
  },
  player: {
    width: '100%',
    aspectRatio: 16 / 9,
  },
  // 播放中的标题行
  playingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    gap: 8,
  },
  playingTexts: {
    flex: 1,
    gap: 2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingBottom: 2,
    gap: 8,
  },
  playToggle: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeText: {
    minWidth: 34,
    textAlign: 'center',
  },
  backBar: {
    position: 'absolute',
    right: 14,
    bottom: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
    zIndex: 3,
    elevation: 3,
  },
  listWrap: {
    flex: 1,
  },
  list: {
    flex: 1,
  },
  tip: {
    textAlign: 'center',
    marginTop: 40,
    paddingHorizontal: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  thumb: {
    width: WIN_W * 0.3 > 160 ? 160 : WIN_W * 0.3,
    height: WIN_W * 0.3 > 160 ? 100 : WIN_W * 0.3 * 0.625,
    borderRadius: 6,
    backgroundColor: 'rgba(128,128,128,0.15)',
  },
  rowInfo: {
    flex: 1,
    gap: 4,
  },
})
