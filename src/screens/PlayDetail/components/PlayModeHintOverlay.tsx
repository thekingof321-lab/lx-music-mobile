import { memo } from 'react'
import { View } from 'react-native'
import Text from '@/components/common/Text'
import { usePlayModeHint } from '@/core/player/playModeHint'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'

/** 播放模式切换的即时提示浮层，挂在播放详情页根层（替代系统 Toast 队列） */
export default memo(() => {
  const text = usePlayModeHint()
  const theme = useTheme()
  if (!text) return null
  return (
    <View pointerEvents="none" style={styles.wrap}>
      <View style={{ ...styles.bubble, backgroundColor: theme['c-primary'] }}>
        <Text size={15} color="#FFFFFF" style={styles.text}>{text}</Text>
      </View>
    </View>
  )
})

const styles = createStyle({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '38%',
    alignItems: 'center',
    zIndex: 99,
  },
  bubble: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 22,
    maxWidth: '80%',
  },
  text: {
    fontWeight: '600',
    textAlign: 'center',
  },
})
