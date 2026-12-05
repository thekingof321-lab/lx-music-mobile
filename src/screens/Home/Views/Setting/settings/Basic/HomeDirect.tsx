import { memo } from 'react'
import { View } from 'react-native'

import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import Text from '@/components/common/Text'
import CheckBoxItem from '../../components/CheckBoxItem'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'

const DIRECT_IDS = [
  'nav_search',
  'nav_shuage',
  'nav_songlist',
  'nav_top',
  'nav_love',
  'nav_setting',
] as const

// 主页按钮直达：单选，点击已选中的项取消选择（恢复未设置状态）
export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const directPage = useSettingValue('home.directPage')

  return (
    <View style={styles.content}>
      <Text size={13} color={theme['c-500']} style={styles.title}>{t('setting_home_direct')}</Text>
      {
        DIRECT_IDS.map(id => (
          <CheckBoxItem
            key={id}
            check={directPage == id}
            label={t(id)}
            onChange={checked => { updateSetting({ 'home.directPage': checked ? id : '' }) }}
          />
        ))
      }
    </View>
  )
})


const styles = createStyle({
  content: {
    marginTop: 5,
  },
  title: {
    paddingLeft: 15,
    paddingRight: 15,
    paddingBottom: 3,
  },
})
