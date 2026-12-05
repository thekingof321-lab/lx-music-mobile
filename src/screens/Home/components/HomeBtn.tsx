import { memo } from 'react'
import { TouchableOpacity } from 'react-native'

import { Icon } from '@/components/common/Icon'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'
import { setNavActiveId } from '@/core/common'
import { confirmDialog } from '@/utils/tools'
import type { NAV_ID_Type } from '@/config/constant'

// 主页按钮：按设置中「主页按钮直达」勾选的导航页直达；未设置时弹窗引导去设置
export default memo(() => {
  const theme = useTheme()
  const directPage = useSettingValue('home.directPage')

  const handlePress = () => {
    if (!directPage) {
      void confirmDialog({
        message: global.i18n.t('home_direct_not_set'),
        cancelButtonText: global.i18n.t('cancel_button_text_2'),
        confirmButtonText: global.i18n.t('home_direct_go_setting'),
      }).then((confirm) => {
        if (confirm) setNavActiveId('nav_setting' as NAV_ID_Type)
      })
      return
    }
    setNavActiveId(directPage as NAV_ID_Type)
  }

  return (
    <TouchableOpacity style={styles.btn} activeOpacity={0.6} onPress={handlePress}>
      <Icon color={theme['c-font']} name="home" size={16} />
    </TouchableOpacity>
  )
})

const styles = {
  btn: {
    width: 34,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    height: '100%' as const,
  },
}
