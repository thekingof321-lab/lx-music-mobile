import { memo, useEffect, useState } from 'react'

import themeState, { ThemeContext } from '../theme/state'
import AppToast from '@/components/common/AppToast'


export default memo(({ children }: {
  children: React.ReactNode
}) => {
  const [theme, setTheme] = useState(themeState.theme)

  useEffect(() => {
    const handleUpdateTheme = (theme: LX.ActiveTheme) => {
      requestAnimationFrame(() => {
        setTheme(theme)
      })
    }
    global.state_event.on('themeUpdated', handleUpdateTheme)
    return () => {
      global.state_event.off('themeUpdated', handleUpdateTheme)
    }
  }, [])

  return (
    <ThemeContext.Provider value={theme}>
      {children}
      {/* 应用内 toast（第49轮）：每个屏幕各挂一份，当前显示的屏幕负责展示；
          新通知立即替换旧通知，不再像系统 Toast 那样排队等待 */}
      <AppToast />
    </ThemeContext.Provider>
  )
})
