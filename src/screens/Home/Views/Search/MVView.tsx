import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Image, ScrollView, StyleSheet, TouchableOpacity, View, Dimensions } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import Slider from '@/components/common/Slider'
import { createStyle, toast } from '@/utils/tools'
import { formatPlayTime } from '@/utils/common'
import { searchMv, getMvPlayUrl, type MVItem } from '@/core/mv'
import MVPlayerView from '@/components/MVPlayerView'
import { suspendMusicForMV, resumeMusicAfterMV } from '@/core/mvPlayer'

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

export default forwardRef<MVViewType, { initialKeyword?: string, onFullscreenChange?: (fs: boolean) => void }>((props, ref) => {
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
  const [fullscreen, setFullscreen] = useState(false)
  // 第50轮：窗口尺寸实时状态（旋转屏时更新）。预览画面高度封顶——横屏时若
  // 按宽度 × aspectRatio 计算，画面高度会超过屏幕，溢出盖住列表和通知栏；
  // 转回竖屏后也要即时恢复（此前残留横屏尺寸的根因之一）
  const [winSize, setWinSize] = useState(() => Dimensions.get('window'))
  useEffect(() => {
    const sub = Dimensions.addEventListener('change', ({ window }) => { setWinSize(window) })
    return () => sub.remove()
  }, [])
  // 视频真实宽高比（第49轮）：原生 prepared 后上报，预览容器按真实比例显示，
  // 不再固定 16:9——比例不符的画面由原生 letterbox 居中，不会拉伸变形
  const [videoRatio, setVideoRatio] = useState<number | null>(null)
  const slidingRef = useRef(false)
  const searchSeqRef = useRef(0)
  // 事件回调里读取最新状态的 ref（歌曲开始播放 → 自动暂停 MV）
  const playingRef = useRef(playing)
  playingRef.current = playing
  const pausedRef = useRef(paused)
  pausedRef.current = paused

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
    setFullscreen(false)
    setPlaying(null)
    playingRef.current = null
    resultCache.playing = null
    setPaused(false)
    setSeekMs(-1)
    setProgress({ position: 0, duration: 0 })
    resumeMusicAfterMV()
  }, [])

  const handlePlay = useCallback(async(item: MVItem) => {
    if (resolving) return
    setResolving(true)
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
    } catch (err) {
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

  // 全屏状态上报给宿主（搜索页/MV页据此隐藏头部，实现真正全屏）
  useEffect(() => {
    props.onFullscreenChange?.(fullscreen)
    return () => { props.onFullscreenChange?.(false) }
  }, [fullscreen, props.onFullscreenChange])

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

  /** 播放器：单实例 MVPlayerView（普通/全屏只换容器样式，Surface 不重建——
   *  修复全屏后画面被截取、控制条丢失的问题：旧方案全屏时在 RNModal 里挂第二个
   *  原生播放视图，Surface 重建/双视图竞争导致显示错位）。
   *  第49轮：画面比例由原生按视频真实宽高 letterbox 居中（任何容器尺寸不变形），
   *  预览容器同时按 JS 收到的宽高比自适应，避免固定 16:9 造成的黑边。 */
  const renderPlayer = (isFullscreen: boolean) => {
    if (!playing) return null
    return (
      <View style={isFullscreen ? { ...styles.fsOverlay } : styles.playerBox}>
        <MVPlayerView
          url={playing.url}
          paused={paused}
          seekMs={seekMs}
          onMVProgress={onProgress}
          onMVVideoSize={handleVideoSize}
          style={isFullscreen
            ? styles.fsVideo
            : (() => {
                // 预览尺寸（第50轮）：宽度优先按视频比例算，高度封顶 45% 窗口高，
                // 任何比例、任何旋转方向都不会溢出容器
                const ratio = videoRatio ?? 16 / 9
                let w = winSize.width
                let h = w / ratio
                const maxH = winSize.height * 0.45
                if (h > maxH) {
                  h = maxH
                  w = h * ratio
                }
                return { width: Math.round(w), height: Math.round(h), backgroundColor: '#000' }
              })()}
        />
        {/* 全屏：顶部控制行（退出全屏 + 暂停）覆盖在视频内 */}
        {isFullscreen
          ? (
            <View style={styles.fsControls}>
              <TouchableOpacity style={styles.fsBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} onPress={() => { setFullscreen(false) }}>
                <Icon name="close" size={16} color="#FFFFFF" />
              </TouchableOpacity>
              <View style={{ flex: 1 }} />
              <TouchableOpacity style={styles.fsBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} onPress={handleTogglePlay}>
                <Icon name={paused ? 'play' : 'pause'} size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          )
          : null}
        {/* 控制条（暂停键最右；全屏时浮在视频内底部） */}
        <View style={isFullscreen
          ? { ...styles.controls, ...styles.controlsOverlay, backgroundColor: 'rgba(0,0,0,0.45)' }
          : { ...styles.controls, backgroundColor: theme['c-primary-background-active'] }}>
          <Text size={10} color={isFullscreen ? '#DDDDDD' : theme['c-font-label']} style={styles.timeText}>{formatPlayTime(Math.round(progress.position / 1000))}</Text>
          <Slider
            value={Math.min(progress.position, Math.max(progress.duration, 1))}
            minimumValue={0}
            maximumValue={Math.max(progress.duration, 1)}
            onSlidingStart={() => { slidingRef.current = true }}
            onSlidingComplete={handleSlidingComplete}
          />
          <Text size={10} color={isFullscreen ? '#DDDDDD' : theme['c-font-label']} style={styles.timeText}>{formatPlayTime(Math.round(progress.duration / 1000))}</Text>
          {/* 全屏切换按钮 */}
          <TouchableOpacity style={styles.playToggle} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} onPress={() => { setFullscreen(v => !v) }}>
            <Text size={11} color={isFullscreen ? '#FFFFFF' : theme['c-font']}>{isFullscreen ? '退出' : '全屏'}</Text>
          </TouchableOpacity>
          {/* 暂停/播放键（最右） */}
          <TouchableOpacity style={styles.playToggle} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} onPress={handleTogglePlay}>
            <Icon name={paused ? 'play' : 'pause'} size={18} color={isFullscreen ? '#FFFFFF' : theme['c-font']} />
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  return (
    <View style={{ ...styles.container, position: 'relative' }}>
      {/* 播放器区域：普通模式显示标题行+播放器；全屏切换只改容器样式（单视图不重建） */}
      {playing
        ? (
            <>
              {!fullscreen
                ? (
                  <View style={{ ...styles.playingInfo, backgroundColor: theme['c-primary-background-active'] }}>
                    <View style={styles.playingTexts}>
                      <Text size={12} numberOfLines={1} color={theme['c-font']}>{playing.item.title}</Text>
                      <Text size={11} numberOfLines={1} color={theme['c-font-label']}>{`${playing.item.author} · ${playing.item.duration}`}</Text>
                    </View>
                    <TouchableOpacity style={styles.closeBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} onPress={closePlayer}>
                      <Icon name="close" size={14} color={theme['c-font-label']} />
                    </TouchableOpacity>
                  </View>
                )
                : null}
              {renderPlayer(fullscreen)}
            </>
          )
        : null}
      {/* 搜索结果列表 */}
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 96 }}>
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

      {/* 底部返回按钮（第48轮）：关闭 MV 并恢复歌曲；列表加了底部留白，内容不会被按钮挡住。
          全屏时隐藏（第49轮：全屏要干净，只有视频+控制条） */}
      {playing && !fullscreen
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
  // 全屏覆盖层：绝对定位铺满本容器（单视图，Surface 不重建）。
  // 第50轮：zIndex/elevation 提高——本视图渲染在结果列表之前，Android 上
  // 后渲染的兄弟视图会盖在它上面（全屏时列表透出来的「全混在一起」的根因）
  fsOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
    elevation: 50,
  },
  // 第49轮：铺满容器即可，画面由原生按视频真实比例 letterbox 居中，
  // 不再用模块加载时算死的竖屏宽高（横屏全屏时曾只有一小块画面）
  fsVideo: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000000',
  },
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
  controlsOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingBottom: 6,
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
  fsControls: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 10,
    gap: 12,
  },
  fsBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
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
