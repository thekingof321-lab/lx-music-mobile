import { memo } from 'react'
import { useTimeInfo } from '@/components/TimeoutExitEditModal'
import { useTheme } from '@/store/theme/hook'
import { detailPopups } from '../../popupRegistry'
import Btn from './Btn'


export default memo(() => {
  const theme = useTheme()

  const timeInfo = useTimeInfo()

  // 第60轮：定时弹窗迁到屏幕根组件（ViewPopup 零原生窗口），这里只留按钮
  const handleShow = () => {
    detailPopups.timeout?.show()
  }

  return (
    <Btn icon="music_time" color={timeInfo.active ? theme['c-primary-font-active'] : theme['c-font']} onPress={handleShow} />
  )
})
