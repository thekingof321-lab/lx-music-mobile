import { memo } from 'react'
import { useTimeInfo } from '@/components/TimeoutExitEditModal'
import { useTheme } from '@/store/theme/hook'
import { detailPopups } from '../../popupRegistry'
import Btn from './Btn'


export default memo(() => {
  const theme = useTheme()

  const timeInfo = useTimeInfo()

  // 第101轮：定时页并入统一设置面板，跳到「定时关闭」页
  const handleShow = () => {
    detailPopups.settingsHub?.show('timeout')
  }

  return (
    <Btn icon="music_time" color={timeInfo.active ? theme['c-primary-font-active'] : theme['c-font']} onPress={handleShow} />
  )
})
