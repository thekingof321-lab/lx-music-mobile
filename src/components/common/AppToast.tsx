import { memo, useEffect, useRef, useState } from 'react'
import { Animated, View } from 'react-native'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'
import { registerToastListener } from '@/utils/appToast'

// ===== 全局应用内 Toast（第49轮） =====
// 背景：Android 系统 Toast 是排队制——快速连续调用时第二条要等第一条的规定
// 展示时长走完才显示，「已加入待播列表」连加时提示严重滞后。
// 方案：自绘 toast（挂载在每个屏幕的 Provider 内），新调用立即替换旧内容并
// 重置计时。tools.toast() 在有监听时走这里，未挂载（极早期）兜底系统 Toast。

const HIDE_DURATION = 180

export default memo(() => {
  const theme = useTheme()
  const [toast, setToast] = useState<{ msg: string, position: 'top' | 'center' | 'bottom', key: number } | null>(null)
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const animOpacity = useRef(new Animated.Value(0)).current
  const animTranslateY = useRef(new Animated.Value(16)).current
  const keyRef = useRef(0)
  useEffect(() => {
    registerToastListener((msg, duration, position) => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current)
      keyRef.current += 1
      // 立即替换：不等待旧提示淡出，直接切内容并重置入场动画与计时
      animOpacity.stopAnimation()
      setToast({ msg, position, key: keyRef.current })
      animOpacity.setValue(1)
      animTranslateY.setValue(16)
      Animated.timing(animTranslateY, { toValue: 0, duration: 120, useNativeDriver: true }).start()
      hideTimerRef.current = setTimeout(() => {
        Animated.timing(animOpacity, { toValue: 0, duration: HIDE_DURATION, useNativeDriver: true }).start(({ finished }) => {
          if (finished) setToast(null)
        })
      }, duration)
    })
    return () => {
      registerToastListener(null)
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current)
    }
  }, [animOpacity, animTranslateY])

  if (!toast) return null
  const positionStyle = toast.position == 'top'
    ? styles.top
    : toast.position == 'center'
      ? styles.center
      : styles.bottom
  return (
    <View pointerEvents="none" style={{ ...styles.overlay, ...positionStyle }}>
      <Animated.View
        key={toast.key}
        style={{ ...styles.pill, backgroundColor: theme['c-primary-dark-100-alpha-900'], opacity: animOpacity, transform: [{ translateY: animTranslateY }] }}
      >
        <Text size={13} color={theme['c-primary-font-active']} style={styles.text}>{toast.msg}</Text>
      </Animated.View>
    </View>
  )
})

const styles = createStyle({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    // 需要盖过弹窗（Popup elevation 6）
    elevation: 99,
    zIndex: 99,
  },
  top: {
    top: 80,
  },
  center: {
    top: '50%',
    transform: [{ translateY: -24 }],
  },
  bottom: {
    bottom: 110,
  },
  pill: {
    maxWidth: '80%',
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  text: {
    textAlign: 'center',
  },
})
