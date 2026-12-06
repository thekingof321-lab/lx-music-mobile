import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Image, Modal as RNModal, ScrollView, TouchableOpacity, View, Dimensions } from 'react-native'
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

const WIN_W = Dimensions.get('window').width

export default forwardRef<MVViewType, { initialKeyword?: string }>((props, ref) => {
  const theme = useTheme()
  const [searchText, setSearchText] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [list, setList] = useState<MVItem[]>([])
  const [playing, setPlaying] = useState<{ item: MVItem, url: string } | null>(null)
  const [resolving, setResolving] = useState(false)
  // 播放控制
  const [paused, setPaused] = useState(false)
  const [seekMs, setSeekMs] = useState(-1)
  const [progress, setProgress] = useState({ position: 0, duration: 0 })
  const [fullscreen, setFullscreen] = useState(false)
  const slidingRef = useRef(false)
  const searchSeqRef = useRef(0)

  const doSearch = useCallback(async(text: string) => {
    const keyword = text.trim()
    if (!keyword) return
    const seq = ++searchSeqRef.current
    setSearchText(keyword)
    setLoading(true)
    setError('')
    try {
      const result = await searchMv(keyword)
      if (searchSeqRef.current != seq) return
      setList(result)
      if (!result.length) setError('没有找到相关视频')
    } catch (err) {
      if (searchSeqRef.current != seq) return
      setList([])
      setError(`搜索失败：${(err as Error).message ?? err}`)
    } finally {
      if (searchSeqRef.current == seq) setLoading(false)
    }
  }, [])

  /** 关闭 MV 播放器（第47轮语义：离开 MV 界面 = 关闭 MV）：
   *  移除播放器 UI + 停止声音 + 恢复被暂停的歌曲。进度由原生单例保留，
   *  再次点同一个 MV 时从上次进度继续。 */
  const closePlayer = useCallback(() => {
    setFullscreen(false)
    setPlaying(null)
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
      // 歌曲互斥（第47轮：无条件暂停，修复歌曲与 MV 同时出声）
      suspendMusicForMV()
      setPlaying(prev => {
        // 换 MV 时清 seek；同一 MV 保留进度由原生处理
        return { item, url }
      })
      setPaused(false)
      setSeekMs(-1)
      setProgress({ position: 0, duration: 0 })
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

  // 切换首页 tab（搜索 → 刷歌等）= 离开 MV 界面 → 关闭 MV 并恢复歌曲（第47轮）
  useEffect(() => {
    const handleNavIdUpdate = (id: string) => {
      if (id != 'nav_search') closePlayer()
    }
    global.state_event.on('navActiveIdUpdated', handleNavIdUpdate)
    return () => {
      global.state_event.off('navActiveIdUpdated', handleNavIdUpdate)
    }
  }, [closePlayer])

  // 卸载兜底：组件被移除（如 MV 页返回）时停 MV 并恢复歌曲
  useEffect(() => () => {
    searchSeqRef.current++
    resumeMusicAfterMV()
  }, [])

  const handleTogglePlay = useCallback(() => {
    setPaused(p => !p)
  }, [])

  // 拖动完成：Slider 值域即毫秒（value=position(ms)、maximumValue=duration(ms)）。
  // 第46轮这里误乘了 1000（ms→成了 1000 倍），seek 超出时长被强制拉到结尾——已修复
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

  /** 播放器 + 控制条。fullscreen=true 时控制条覆盖在视频内部（全屏模式）。 */
  const renderPlayer = (isFullscreen: boolean) => {
    if (!playing) return null
    return (
      <View style={isFullscreen ? { ...styles.fsPlayerWrap, backgroundColor: '#000' } : styles.playerBox}>
        <MVPlayerView
          url={playing.url}
          paused={paused}
          seekMs={seekMs}
          onMVProgress={onProgress}
          style={isFullscreen ? styles.fsPlayer : { ...styles.player, backgroundColor: '#000' }}
        />
        {/* 全屏模式：控制条覆盖在视频内部底部 */}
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
        {/* 控制条（第47轮：暂停键放最右；全屏时浮在视频内） */}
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
            <Text size={11} color={isFullscreen ? '#FFFFFF' : theme['c-font']}>全屏</Text>
          </TouchableOpacity>
          {/* 暂停/播放键（第47轮：移到最右） */}
          <TouchableOpacity style={styles.playToggle} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} onPress={handleTogglePlay}>
            <Icon name={paused ? 'play' : 'pause'} size={18} color={isFullscreen ? '#FFFFFF' : theme['c-font']} />
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  return (
    <View style={styles.container}>
      {/* 播放器区域（16:9） */}
      {playing && !fullscreen
        ? (
            <View>
              <View style={{ ...styles.playingInfo, backgroundColor: theme['c-primary-background-active'] }}>
                <View style={styles.playingTexts}>
                  <Text size={12} numberOfLines={1} color={theme['c-font']}>{playing.item.title}</Text>
                  <Text size={11} numberOfLines={1} color={theme['c-font-label']}>{`${playing.item.author} · ${playing.item.duration}`}</Text>
                </View>
                <TouchableOpacity style={styles.closeBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} onPress={closePlayer}>
                  <Icon name="close" size={14} color={theme['c-font-label']} />
                </TouchableOpacity>
              </View>
              {renderPlayer(false)}
            </View>
          )
        : null}
      {/* 搜索结果列表 */}
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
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

      {/* 全屏播放覆盖层：系统级 Modal 覆盖整个屏幕（含底部播放条/导航） */}
      <RNModal visible={!!playing && fullscreen} transparent statusBarTranslucent onRequestClose={() => { setFullscreen(false) }}>
        <View style={styles.fsContainer}>
          {renderPlayer(true)}
        </View>
      </RNModal>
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
  // 全屏覆盖层
  fsContainer: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
  },
  fsPlayerWrap: {
    width: '100%',
  },
  fsPlayer: {
    width: '100%',
    aspectRatio: 16 / 9,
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
