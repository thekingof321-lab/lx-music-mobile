import { useMemo } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { Icon } from '@/components/common/Icon'
import { useTheme } from '@/store/theme/hook'
import { playNext, playPrev, togglePlay } from '@/core/player/player'
import { useIsPlay } from '@/store/player/hook'
import { createStyle } from '@/utils/tools'
import { useWindowSize } from '@/utils/hooks'
import { BTN_WIDTH } from './MoreBtn/Btn'
import { detailPopups } from '../../../popupRegistry'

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

/** 两点入口（第45轮首版；第60轮重构）：
 *  面板与功能弹窗已整体迁出到屏幕根组件（Vertical/index + popupRegistry），
 *  全部改为 ViewPopup 纯 View 覆盖层（零原生窗口）——根治切后台后幽灵窗口
 *  吞触摸/弹窗叠加卡死，且开关零窗口开销（消除硬直）。本组件只保留两点按钮。 */
const MVBtn = () => {
  const theme = useTheme()

  return (
    <TouchableOpacity
      style={styles.mvBtnWrap}
      activeOpacity={0.5}
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      onPress={() => detailPopups.panel?.show()}
    >
      <View style={styles.dots}>
        <View style={{ ...styles.dot, backgroundColor: theme['c-button-font'] }} />
        <View style={{ ...styles.dot, backgroundColor: theme['c-button-font'] }} />
      </View>
    </TouchableOpacity>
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
        <MVBtn />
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
    paddingVertical: 22,
  },
  mainControls: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
  },
  cotrolBtn: {
    justifyContent: 'center',
    alignItems: 'center',
    shadowOpacity: 1,
    textShadowRadius: 1,
  },
  dots: {
    flexDirection: 'column',
    alignItems: 'center',
    gap: 3,
  },
  mvAbsolute: {
    position: 'absolute',
    right: 2,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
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
})
