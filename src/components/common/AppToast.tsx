import { memo, useEffect, useState } from 'react'
import { View } from 'react-native'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'
import {
  subscribeToast, subscribePopupHostCount, getCurrentToast,
  enterPopupHost, exitPopupHost, type AppToastMsg,
} from '@/utils/appToast'

// ===== 全局应用内 Toast 宿主（第49轮建 / 第52轮重构为双宿主） =====
// 纯普通 View + pointerEvents="none"：显示期间绝不挡任何点击/滚动。
// - level="screen"：挂载在全局 Provider，覆盖普通页面；有弹窗打开时自动隐藏
//   （弹窗内由 popup 宿主接管显示）。
// - level="popup"：挂载在每个 Popup 的 Modal 内部，天然盖在弹窗内容之上。
// 新通知立即替换旧内容并重置计时（不排队）。

export const AppToastHost = memo(({ level }: { level: 'screen' | 'popup' }) => {
  const theme = useTheme()
  const [toast, setToast] = useState<AppToastMsg | null>(getCurrentToast())
  const [popupHostCount, setPopupHostCount] = useState(0)

  useEffect(() => subscribeToast(setToast), [])
  useEffect(() => {
    if (level != 'screen') return
    return subscribePopupHostCount(setPopupHostCount)
  }, [level])

  // popup 宿主挂载/卸载上报（弹窗关闭时 Modal children 卸载 → 计数回落）
  useEffect(() => {
    if (level != 'popup') return
    enterPopupHost()
    return () => exitPopupHost()
  }, [level])

  if (!toast) return null
  // screen 宿主被弹窗接管时隐藏，避免透过弹窗遮罩出现重影
  if (level == 'screen' && popupHostCount > 0) return null
  const positionStyle = toast.position == 'top'
    ? styles.top
    : toast.position == 'center'
      ? styles.center
      : styles.bottom
  return (
    <View pointerEvents="none" style={{ ...styles.overlay, ...positionStyle }}>
      {/* 第75轮：toast 背景取「比主题色略深一档」的实色，并让文字随主题明暗反转。
          第74轮用 c-primary-dark-1000 太深；深色主题里这个 token 又是接近白色（248），
          配白字就完全看不见。c-000 在浅色主题是白、深色主题是深灰，天然形成对比。 */}
      <View key={toast.key} style={{
        ...styles.pill,
        backgroundColor: theme.isDark ? theme['c-primary-light-100'] : theme['c-primary-dark-100'],
      }}>
        <Text size={13} color={theme['c-000']} style={styles.text}>{toast.msg}</Text>
      </View>
    </View>
  )
})

export default memo(() => <AppToastHost level="screen" />)

const styles = createStyle({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  top: {
    top: 80,
  },
  center: {
    top: '50%',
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
