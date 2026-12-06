import { useRef, useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { Icon } from '@/components/common/Icon'
import Popup, { type PopupType } from '@/components/common/Popup'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
// import { useIsPlay } from '@/store/player/hook'
import { playNext, playPrev, togglePlay } from '@/core/player/player'
import { useIsPlay } from '@/store/player/hook'
import playerState from '@/store/player/state'
import commonState from '@/store/common/state'
import { pushMVScreen } from '@/navigation/navigation'
import { createStyle } from '@/utils/tools'
import { useWindowSize } from '@/utils/hooks'
import { BTN_WIDTH } from './MoreBtn/Btn'
import { useMemo } from 'react'
import SettingVolume from '@/screens/PlayDetail/components/SettingPopup/settings/SettingVolume'

const PrevBtn = ({ size }: { size: number }) => {
  const theme = useTheme()
  const handlePlayPrev = () => {
    void playPrev()
  }
  return (
    <TouchableOpacity style={{ ...styles.cotrolBtn, width: size, height: size }} activeOpacity={0.5} onPress={handlePlayPrev}>
      <Icon name='prevMusic' color={theme['c-button-font']} rawSize={size * 0.7} />
    </TouchableOpacity>
  )
}
const NextBtn = ({ size }: { size: number }) => {
  const theme = useTheme()
  const handlePlayNext = () => {
    void playNext()
  }
  return (
    <TouchableOpacity style={{ ...styles.cotrolBtn, width: size, height: size }} activeOpacity={0.5} onPress={handlePlayNext}>
      <Icon name='nextMusic' color={theme['c-button-font']} rawSize={size * 0.7} />
    </TouchableOpacity>
  )
}

const TogglePlayBtn = ({ size }: { size: number }) => {
  const theme = useTheme()
  const isPlay = useIsPlay()
  return (
    <TouchableOpacity style={{ ...styles.cotrolBtn, width: size, height: size }} activeOpacity={0.5} onPress={togglePlay}>
      <Icon name={isPlay ? 'pause' : 'play'} color={theme['c-button-font']} rawSize={size * 0.7} />
    </TouchableOpacity>
  )
}

/** MV 入口（第45轮）：竖排两点图标，位于下一首按钮右边；点击弹出上拉卡片，卡片内有 MV 图标+文字说明 */
const MVBtn = ({ size }: { size: number }) => {
  const theme = useTheme()
  const popupRef = useRef<PopupType>(null)
  const [visible, setVisible] = useState(false)

  const show = () => {
    if (visible) popupRef.current?.setVisible(true)
    else {
      setVisible(true)
      requestAnimationFrame(() => popupRef.current?.setVisible(true))
    }
  }
  const hide = () => popupRef.current?.setVisible(false)

  const handleOpenMV = () => {
    hide()
    const mi = playerState.playMusicInfo.musicInfo as LX.Music.MusicInfo | null
    if (!mi) return
    const keyword = `${mi.name} ${mi.singer}`.trim()
    const componentId = commonState.componentIds.playDetail
    if (!componentId) return
    pushMVScreen(componentId, keyword)
  }

  return (
    <>
      {/* 竖排两点：独立窄容器贴近右缘（不占用三键的大热区） */}
      <TouchableOpacity style={styles.mvBtnWrap} activeOpacity={0.5} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} onPress={show}>
        <View style={styles.dots}>
          <View style={{ ...styles.dot, backgroundColor: theme['c-button-font'] }} />
          <View style={{ ...styles.dot, backgroundColor: theme['c-button-font'] }} />
        </View>
      </TouchableOpacity>
      {visible
        ? (
            <Popup ref={popupRef} title="" onPullClose={hide}>
              <View style={styles.mvCard}>
                {/* 总音量（第50轮挪位）：与 MV 同属一个版块，放在 MV 入口上方 */}
                <View style={styles.mvVolume}>
                  <SettingVolume />
                </View>
                <TouchableOpacity style={styles.mvItem} activeOpacity={0.7} onPress={handleOpenMV}>
                  <View style={{ ...styles.mvBadge, backgroundColor: theme['c-primary'] }}>
                    <Text size={15} color="#FFFFFF" style={styles.mvBadgeText}>MV</Text>
                  </View>
                  <Text size={13} color={theme['c-font']}>MV</Text>
                </TouchableOpacity>
              </View>
            </Popup>
          )
        : null}
    </>
  )
}

const MAX_SIZE = BTN_WIDTH * 1.6
const MIN_SIZE = BTN_WIDTH * 1.2

export default () => {
  const winSize = useWindowSize()
  const maxHeight = Math.max(winSize.height * 0.11, MIN_SIZE)
  const containerStyle = useMemo(() => {
    return {
      ...styles.conatiner,
      maxHeight,
    }
  }, [maxHeight])
  const size = Math.min(Math.max(winSize.width * 0.33 * global.lx.fontSize * 0.4, MIN_SIZE), MAX_SIZE, maxHeight)

  return (
    <View style={containerStyle}>
      {/* 三键主区：占满整行均匀居中（第47轮：MV 按钮改绝对定位不再挤占空间，
          播放键中心与下方第五功能键行的中心对齐） */}
      <View style={styles.mainControls}>
        <PrevBtn size={size} />
        <TogglePlayBtn size={size}/>
        <NextBtn size={size} />
      </View>
      {/* MV 两点按钮：绝对定位贴右缘（不参与 flex 布局） */}
      <View style={styles.mvAbsolute} pointerEvents="box-none">
        <MVBtn size={size} />
      </View>
    </View>
  )
}


const styles = createStyle({
  conatiner: {
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
    flexShrink: 1,
    // 第46轮：去掉整体 padding，两点按钮贴右缘；三键主区自动居中
    paddingVertical: 22,
    // backgroundColor: 'rgba(0, 0, 0, .1)',
  },
  // 三键主区：与原版（无 MV 按钮）相同的均匀居中布局
  mainControls: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
  },
  cotrolBtn: {
    justifyContent: 'center',
    alignItems: 'center',

    // backgroundColor: '#ccc',
    shadowOpacity: 1,
    textShadowRadius: 1,
  },
  dots: {
    flexDirection: 'column',
    alignItems: 'center',
    gap: 3,
  },
  // 两点按钮：绝对定位贴右缘（第47轮，垂直居中由 top/bottom 0 + justifyContent 完成）
  mvAbsolute: {
    position: 'absolute',
    right: 2,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  // 两点按钮专属窄容器
  mvBtnWrap: {
    width: 34,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  mvCard: {
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
    paddingTop: 16,
    paddingBottom: 30,
  },
  mvVolume: {
    width: '100%',
    paddingHorizontal: 24,
  },
  mvItem: {
    alignItems: 'center',
    gap: 8,
  },
  mvBadge: {
    width: 56,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mvBadgeText: {
    fontWeight: '700',
  },
})
