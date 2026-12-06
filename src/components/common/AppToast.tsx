import { memo, useEffect, useRef, useState } from 'react'
import { Modal, View } from 'react-native'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'
import { registerToastListener, unregisterToastListener } from '@/utils/appToast'

// ===== 全局应用内 Toast（第49轮建 / 第50轮改 Modal 承载） =====
// 背景：Android 系统 Toast 是排队制——快速连续调用时第二条要等第一条的规定
// 展示时长走完才显示，「已加入待播列表」连加时提示严重滞后。
//
// 第50轮关键修复：v1.9.34 的 toast 完全不显示——加待播都是在弹窗（Popup→RN
// Modal 独立原生窗口，盖住一切普通视图）里点的，普通 View 承载的 toast 被压在
// 弹窗之下。现在 toast 自身也用透明 RN Modal 承载：弹出晚于已打开的弹窗，
// 窗口叠在其上，必定可见；pointerEvents="none" 不挡弹窗内任何操作。
// 新通知立即替换旧内容并重置计时（不排队）。

export default memo(() => {
  const theme = useTheme()
  const [toast, setToast] = useState<{ msg: string, position: 'top' | 'center' | 'bottom', key: number } | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const keyRef = useRef(0)

  useEffect(() => {
    const listener = (msg: string, duration: number, position: 'top' | 'center' | 'bottom') => {
      if (timerRef.current) clearTimeout(timerRef.current)
      keyRef.current += 1
      setToast({ msg, position, key: keyRef.current })
      timerRef.current = setTimeout(() => setToast(null), duration)
    }
    registerToastListener(listener)
    return () => {
      unregisterToastListener(listener)
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  if (!toast) return null
  const positionStyle = toast.position == 'top'
    ? styles.top
    : toast.position == 'center'
      ? styles.center
      : styles.bottom
  return (
    <Modal transparent visible pointerEvents="none" statusBarTranslucent onRequestClose={() => {}}>
      <View pointerEvents="none" style={{ ...styles.overlay, ...positionStyle }}>
        <View key={toast.key} style={{ ...styles.pill, backgroundColor: theme['c-primary-dark-100-alpha-900'] }}>
          <Text size={13} color={theme['c-primary-font-active']} style={styles.text}>{toast.msg}</Text>
        </View>
      </View>
    </Modal>
  )
})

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
