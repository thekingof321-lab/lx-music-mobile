import { memo } from 'react'
import { View } from 'react-native'

import CheckBoxItem from '../../components/CheckBoxItem'
import { createStyle } from '@/utils/tools'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { setLockScreenPlayerEnabled } from '@/core/lockScreen'

// 「锁屏显示播放卡片」（第65轮建，第75轮迁到播放设置，第77轮去掉小标题）
// 开关只控制这条媒体通知在锁屏上的可见性（VISIBILITY_PUBLIC / SECRET），
// 不影响下拉通知本身：关掉后下拉通知照常显示，只是亮屏未解锁时锁屏上不出现。
// 第77轮：原来外面套了 SubTitle「锁屏播放器」，比上一行「将播放的中文歌词转换为繁体」
// 多出一行小标题、整体缩进更深。改成和 IsS2T 一样的裸 CheckBoxItem，左对齐。
export default memo(() => {
  const enabled = useSettingValue('common.lockScreenPlayer')

  const handleChange = (enable: boolean) => {
    setLockScreenPlayerEnabled(enable)
    updateSetting({ 'common.lockScreenPlayer': enable })
  }

  return (
    <View style={styles.content}>
      <CheckBoxItem check={enabled} onChange={handleChange} label="锁屏显示播放卡片（含歌词与收藏）" />
    </View>
  )
})

const styles = createStyle({
  content: {
    marginTop: 5,
  },
})
