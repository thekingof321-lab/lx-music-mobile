import { forwardRef, useEffect, useRef, useState } from 'react'
import { AppState, TouchableOpacity, View } from 'react-native'
import { Icon } from '@/components/common/Icon'
import ViewPopup, { type ViewPopupType } from '@/components/common/ViewPopup'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import commonState from '@/store/common/state'
import playerState from '@/store/player/state'
import { usePlayerMusicInfo } from '@/store/player/hook'
import { pushMVScreen } from '@/navigation/navigation'
import { createStyle, toast } from '@/utils/tools'
import {
  collectMusic, dislikeMusic, uncollectMusic,
} from '@/core/player/player'
import { hasDislike, removeDislikeInfo } from '@/core/dislikeList'
import { getListMusicSync, getListMusics } from '@/utils/listManage'
import { LIST_IDS } from '@/config/constant'
import SettingVolume from '@/screens/PlayDetail/components/SettingPopup/settings/SettingVolume'
import { useTimeInfo } from '@/components/TimeoutExitEditModal'
import { detailPopups, hideAllDetailPopups, type PanelHandle } from '../popupRegistry'
import { log } from '@/utils/log'
import { usePullClose } from '@/utils/hooks/usePullClose'

// ===== 更多功能面板（第60轮重构 / 第61轮状态化）=====
// 历史变更：第45轮两点入口 → 第53轮面板化 → 第54轮 instant 无动画 →
// 第60轮脱离 RN Modal：改为 ViewPopup 纯 View 覆盖层（零原生窗口），
// 解决「切后台后幽灵窗口吞触摸 / 弹窗叠加卡死」与面板开关硬直。
// 第61轮：
//  ①「拉黑此歌 / 收藏此歌」按当前歌曲状态切换——已拉黑显示「取消拉黑」（圆圈+叉），
//    点击移除规则；已收藏显示「取消收藏」（实心心），点击移出收藏列表。
//    面板保持打开，用户能直接看到状态翻转。
//  ② 歌单状态订阅 list_event / dislike_event / playerMusicInfoChanged，实时刷新。

/** 自绘均衡器小图标 */
const EqualizerGlyph = ({ color }: { color: string }) => {
  return (
    <View style={styles.eqWrap}>
      <View style={styles.eqBars}>
        {[7, 12, 9, 15].map((h, i) => (
          <View key={i} style={{ width: 2.5, height: h, borderRadius: 1.5, backgroundColor: color, marginHorizontal: 1.5 }} />
        ))}
      </View>
    </View>
  )
}

/** 自绘摄像机图标（第54轮）：圆角机身+播放三角+右侧镜头 */
const VideoCameraGlyph = ({ color }: { color: string }) => {
  return (
    <View style={styles.camWrap}>
      <View style={{ ...styles.camBody, borderColor: color }}>
        <View style={{ ...styles.camTriangle, borderLeftColor: color }} />
      </View>
      <View style={{ ...styles.camLens, borderRightColor: color }} />
    </View>
  )
}

/** 自绘下载图标：向下箭头 + 托盘 */
const DownloadGlyph = ({ color }: { color: string }) => {
  return (
    <View style={styles.dlWrap}>
      <View style={{ ...styles.dlArrowTail, backgroundColor: color }} />
      <View style={{ ...styles.dlArrow, backgroundColor: color }} />
      <View style={{ ...styles.dlTray, borderColor: color }} />
    </View>
  )
}

/** 自绘拉黑图标：圆环 + 斜杠（禁止标志）。 */
const BlockGlyph = ({ color }: { color: string }) => {
  return (
    <View style={{ ...styles.blockCircle, borderColor: color }}>
      <View style={{ ...styles.blockSlash, backgroundColor: color }} />
    </View>
  )
}

/** 自绘「已拉黑」图标：圆环 + 中间交叉 X（第61轮） */
const BlockXGlyph = ({ color }: { color: string }) => {
  return (
    <View style={{ ...styles.blockCircle, borderColor: color }}>
      <View style={{ ...styles.blockCross1, backgroundColor: color }} />
      <View style={{ ...styles.blockCross2, backgroundColor: color }} />
    </View>
  )
}

/** 自绘实心心形（第61轮「已收藏」状态）：两个圆 + 旋转方块拼成 */
const HeartFillGlyph = ({ color }: { color: string }) => {
  return (
    <View style={styles.heartWrap}>
      <View style={{ ...styles.heartSquare, backgroundColor: color }} />
      <View style={{ ...styles.heartCircleL, backgroundColor: color }} />
      <View style={{ ...styles.heartCircleR, backgroundColor: color }} />
    </View>
  )
}

/** 功能圆钮：圆形底 + 图标 + 下方标签；active 时图标与标签转主色（第61轮） */
const FeatureBtn = ({ label, onPress, active, children }: {
  label: string
  onPress: () => void
  active?: boolean
  children: React.ReactNode
}) => {
  const theme = useTheme()
  return (
    <TouchableOpacity style={styles.featureBtn} activeOpacity={0.7} onPress={onPress}>
      <View style={{ ...styles.featureCircle, backgroundColor: active ? theme['c-primary-alpha-700'] : theme['c-button-background'] }}>
        {children}
      </View>
      <Text size={10} color={active ? theme['c-primary'] : theme['c-font-label']} style={styles.featureLabel} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  )
}

/** 取当前播放歌曲（兼容带进度包装的下载结构） */
const getPlayingMusicInfo = (): LX.Music.MusicInfo | null => {
  const raw = playerState.playMusicInfo.musicInfo
  if (!raw) return null
  return ('progress' in raw ? raw.metadata.musicInfo : raw) as LX.Music.MusicInfo
}

const MorePanel = forwardRef<unknown, {}>((_, ref) => {
  const theme = useTheme()
  const popupRef = useRef<ViewPopupType>(null)
  const timeInfo = useTimeInfo()
  const visibleRef = useRef(false)
  const rawMusicInfo = usePlayerMusicInfo()
  const musicInfo = rawMusicInfo ? getPlayingMusicInfo() : null
  // 当前歌曲的拉黑 / 收藏状态（第61轮）
  const [isDisliked, setIsDisliked] = useState(false)
  const [isLoved, setIsLoved] = useState(false)

  const show = () => {
    log.info('[panel] 更多面板 打开')
    popupRef.current?.setVisible(true)
  }
  const hide = (reason = '') => {
    if (visibleRef.current) log.info(`[panel] 更多面板 关闭${reason ? ' ' + reason : ''}`)
    popupRef.current?.setVisible(false)
  }
  const handleVisibleChange = (v: boolean) => {
    visibleRef.current = v
    if (!v) log.info('[panel] 更多面板 关闭')
  }

  // 内容区下滑返回：更多面板内容固定不滚动，atTop 恒 true（无需上报 scroll），
  // 纵向明显下拉即可收起（与播放列表导航卡片一致）。
  const panelHideRef = useRef<() => void>(() => {})
  panelHideRef.current = () => hide('内容下滑')
  const { panHandlers: contentPanHandlers } = usePullClose(() => panelHideRef.current())

  // 刷新当前歌曲的拉黑/收藏状态（切歌、开面板、列表变化时调用）
  const refreshSongStates = () => {
    const mi = getPlayingMusicInfo()
    if (!mi) {
      setIsDisliked(false)
      setIsLoved(false)
      return
    }
    setIsDisliked(hasDislike(mi))
    const loveList = getListMusicSync(LIST_IDS.LOVE) as LX.Music.MusicInfo[]
    setIsLoved(loveList.some(m => m.id == mi.id))
  }

  // 注册到全局注册表（单例面板；句柄闭包内只用 ref 与稳定 setter，无 stale 问题）
  useEffect(() => {
    const handle: PanelHandle = { show: () => show(), hide: () => hide() }
    detailPopups.panel = handle
    // 熄屏或切后台：收起全部弹窗（View 覆盖层无窗口风险，保持原有自动收起体验）
    const sub = AppState.addEventListener('change', (state) => {
      if (state != 'active') hideAllDetailPopups(state)
    })
    return () => {
      sub.remove()
      if (detailPopups.panel == handle) detailPopups.panel = null
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 状态刷新：切歌 / 打开面板 / 收藏列表变化 / 拉黑规则变化
  useEffect(() => {
    refreshSongStates()
    if (visibleRef.current) {
      // LOVE 列表可能尚未从磁盘加载（getListMusicSync 只读内存缓存），异步补一次
      void getListMusics(LIST_IDS.LOVE).then(() => refreshSongStates())
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [musicInfo])

  useEffect(() => {
    refreshSongStates()
    const onListChanged = async(listId: string) => {
      if (listId == LIST_IDS.LOVE) refreshSongStates()
    }
    global.list_event.on('list_music_add', onListChanged)
    global.list_event.on('list_music_remove', onListChanged)
    global.dislike_event.on('dislike_changed', refreshSongStates)
    return () => {
      global.list_event.off('list_music_add', onListChanged)
      global.list_event.off('list_music_remove', onListChanged)
      global.dislike_event.off('dislike_changed', refreshSongStates)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleOpenMV = () => {
    hide('打开MV')
    const mi = getPlayingMusicInfo()
    if (!mi) {
      toast('当前没有正在播放的歌曲')
      return
    }
    const keyword = `${mi.name} ${mi.singer}`.trim()
    const componentId = commonState.componentIds.playDetail
    if (!componentId) return
    log.info('[panel] 打开 MV 页')
    setTimeout(() => { void pushMVScreen(componentId, keyword) }, 40)
  }

  /** 需要当前歌曲的功能按钮统一入口 */
  const withPlayingMusic = (action: (mi: LX.Music.MusicInfo) => void) => {
    const mi = getPlayingMusicInfo()
    if (!mi) {
      toast('当前没有正在播放的歌曲')
      return
    }
    action(mi)
  }

  const handleDownload = () => {
    hide('打开下载歌曲')
    withPlayingMusic(mi => detailPopups.quality?.show(mi))
  }

  // 第61轮：拉黑/取消拉黑（面板保持打开，状态直接翻转）
  const handleDislikeToggle = () => {
    withPlayingMusic(mi => {
      if (isDisliked) {
        void removeDislikeInfo([{ name: mi.name, singer: mi.singer }])
        toast(`已取消拉黑「${mi.name}」`)
        log.info(`[panel] 取消拉黑 ${mi.name}`)
      } else {
        void dislikeMusic()
        toast(`已拉黑「${mi.name}」，将跳过播放`)
        log.info(`[panel] 拉黑 ${mi.name}`)
      }
    })
  }

  // 第61轮：收藏/取消收藏（面板保持打开）
  const handleCollectToggle = () => {
    withPlayingMusic(mi => {
      if (isLoved) {
        uncollectMusic()
        toast(`已取消收藏「${mi.name}」`)
        log.info(`[panel] 取消收藏 ${mi.name}`)
      } else {
        collectMusic()
        toast(`已收藏「${mi.name}」到我的收藏`)
        log.info(`[panel] 收藏 ${mi.name}`)
      }
    })
  }

  return (
    <ViewPopup ref={popupRef} title="更多功能" onVisibleChange={handleVisibleChange} onPullClose={() => hide('下拉')}>
      <View style={styles.card} {...contentPanHandlers}>
        {/* 音量大小：直接控制系统媒体音量 */}
        <View style={{ ...styles.section, borderColor: theme['c-border-background'] }}>
          <Text size={12} color={theme['c-font-label']} style={styles.sectionTitle}>音量大小</Text>
          <SettingVolume />
        </View>
        {/* 第一行功能键（原有） */}
        <View style={{ ...styles.section, borderColor: theme['c-border-background'] }}>
          <View style={styles.featureRow}>
            <FeatureBtn label="音效设置" onPress={() => { hide('打开音效设置'); detailPopups.settingsHub?.show('sound') }}>
              <EqualizerGlyph color={theme['c-font']} />
            </FeatureBtn>
            <FeatureBtn label="播放设置" onPress={() => { hide('打开播放设置'); detailPopups.settingsHub?.show('setting') }}>
              <Icon name="slider" size={20} color={theme['c-font']} />
            </FeatureBtn>
            <FeatureBtn label="定时关闭" onPress={() => { hide('打开定时关闭'); detailPopups.settingsHub?.show('timeout') }}>
              <Icon name="music_time" size={20} color={timeInfo.active ? theme['c-primary'] : theme['c-font']} />
            </FeatureBtn>
            <FeatureBtn label="MV视频" onPress={handleOpenMV}>
              <VideoCameraGlyph color={theme['c-font']} />
            </FeatureBtn>
          </View>
          {/* 第二行功能键：下载歌曲 / 拉黑此歌 / 收藏此歌（第61轮状态化切换） */}
          <View style={styles.featureRowSecond}>
            <FeatureBtn label="下载歌曲" onPress={handleDownload}>
              <DownloadGlyph color={theme['c-font']} />
            </FeatureBtn>
            <FeatureBtn label={isDisliked ? '取消拉黑' : '拉黑此歌'} active={isDisliked} onPress={handleDislikeToggle}>
              {isDisliked
                ? <BlockXGlyph color={theme['c-primary']} />
                : <BlockGlyph color={theme['c-font']} />}
            </FeatureBtn>
            <FeatureBtn label={isLoved ? '取消收藏' : '收藏此歌'} active={isLoved} onPress={handleCollectToggle}>
              {isLoved
                ? <HeartFillGlyph color={theme['c-primary']} />
                : <Icon name="love" size={22} color={theme['c-font']} />}
            </FeatureBtn>
          </View>
        </View>
        {/* 底部收起面板栏 */}
        <View style={styles.footerBar}>
          <TouchableOpacity activeOpacity={0.7} style={styles.footerCollapse} hitSlop={{ top: 14, bottom: 16, left: 120, right: 120 }} onPress={() => hide('收起面板')}>
            <Icon name="chevron-right" size={14} color={theme['c-font-label']} style={{ transform: [{ rotate: '90deg' }] }} />
            <Text size={12} color={theme['c-font-label']}>收起面板</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ViewPopup>
  )
})

export default MorePanel

const styles = createStyle({
  card: {
    flexDirection: 'column',
    gap: 10,
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  section: {
    width: '100%',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 6,
  },
  sectionTitle: {},
  featureRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-start',
  },
  featureRowSecond: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-start',
    marginTop: 14,
  },
  featureBtn: {
    width: 72,
    alignItems: 'center',
    gap: 6,
  },
  featureCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureLabel: {},
  footerBar: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(128,128,128,0.2)',
    paddingTop: 10,
    marginTop: 2,
  },
  footerCollapse: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    width: '100%',
  },
  eqWrap: {
    alignItems: 'center',
  },
  eqBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 17,
  },
  camWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  camBody: {
    width: 32,
    height: 24,
    borderWidth: 2.2,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  camTriangle: {
    width: 0,
    height: 0,
    borderTopWidth: 5,
    borderBottomWidth: 5,
    borderLeftWidth: 8,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    marginLeft: 2,
  },
  camLens: {
    width: 0,
    height: 0,
    borderTopWidth: 6,
    borderBottomWidth: 6,
    borderRightWidth: 7,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  dlWrap: {
    alignItems: 'center',
  },
  dlArrow: {
    width: 3,
    height: 6,
    borderRadius: 1.5,
  },
  dlArrowTail: {
    width: 12,
    height: 3,
    borderRadius: 1.5,
  },
  dlTray: {
    width: 18,
    height: 9,
    borderWidth: 2,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    marginTop: 2,
  },
  blockCircle: {
    width: 20,
    height: 20,
    borderWidth: 2.2,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockSlash: {
    position: 'absolute',
    width: 20,
    height: 2.2,
    borderRadius: 1.1,
    transform: [{ rotate: '-45deg' }],
  },
  // 「已拉黑」圆环内交叉 X（第61轮）
  blockCross1: {
    position: 'absolute',
    width: 12,
    height: 2.2,
    borderRadius: 1.1,
    transform: [{ rotate: '45deg' }],
  },
  blockCross2: {
    position: 'absolute',
    width: 12,
    height: 2.2,
    borderRadius: 1.1,
    transform: [{ rotate: '-45deg' }],
  },
  // 实心心形：两个圆 + 旋转方块（第61轮）
  heartWrap: {
    width: 24,
    height: 22,
  },
  heartSquare: {
    position: 'absolute',
    left: 5,
    top: 5,
    width: 14,
    height: 14,
    borderRadius: 2,
    transform: [{ rotate: '45deg' }],
  },
  heartCircleL: {
    position: 'absolute',
    left: 0.5,
    top: 0.5,
    width: 13,
    height: 13,
    borderRadius: 6.5,
  },
  heartCircleR: {
    position: 'absolute',
    right: 0.5,
    top: 0.5,
    width: 13,
    height: 13,
    borderRadius: 6.5,
  },
})
