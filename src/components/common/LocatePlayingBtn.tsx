import { memo } from 'react'
import { TouchableOpacity, View } from 'react-native'

import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'

export interface LocatePlayingBtnProps {
  active: boolean
  onPress: () => void
  size?: number
  style?: object
}

// 列表定位按钮：自绘瞄准图标（圆环 + 中心点 + 上下左右刻度）
// active=false 时 38% 透明且不可点（正在播放的歌不在当前列表）
export default memo(({ active, onPress, size = 20, style }: LocatePlayingBtnProps) => {
  const theme = useTheme()
  const color = theme['c-button-font']
  const ringSize = Math.round(size * 0.54)
  const dotSize = Math.round(size * 0.18)
  const tickLong = Math.max(2, Math.round(size * 0.16))
  const tickThin = 1.5

  return (
    <TouchableOpacity
      style={style}
      activeOpacity={0.5}
      disabled={!active}
      onPress={onPress}
    >
      <View style={{ ...styles.iconWrap, width: size, height: size, opacity: active ? 1 : 0.38 }}>
        <View style={{ ...styles.ring, width: ringSize, height: ringSize, borderWidth: tickThin, borderColor: color }} />
        <View style={{ ...styles.dot, width: dotSize, height: dotSize, backgroundColor: color }} />
        <View style={{ ...styles.tickV, backgroundColor: color, top: 0, height: tickLong, width: tickThin }} />
        <View style={{ ...styles.tickV, backgroundColor: color, bottom: 0, height: tickLong, width: tickThin }} />
        <View style={{ ...styles.tickH, backgroundColor: color, left: 0, width: tickLong, height: tickThin }} />
        <View style={{ ...styles.tickH, backgroundColor: color, right: 0, width: tickLong, height: tickThin }} />
      </View>
    </TouchableOpacity>
  )
})

const styles = createStyle({
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    borderRadius: 999,
    position: 'absolute',
  },
  dot: {
    borderRadius: 999,
    position: 'absolute',
  },
  tickV: {
    position: 'absolute',
    left: '50%',
    marginLeft: -0.75,
    borderRadius: 1,
  },
  tickH: {
    position: 'absolute',
    top: '50%',
    marginTop: -0.75,
    borderRadius: 1,
  },
})
