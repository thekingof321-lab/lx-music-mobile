import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import Popup, { type PopupType, type PopupProps } from '@/components/common/Popup'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'

import SettingLyricProgress from './settings/SettingLyricProgress'
import SettingVolume from './settings/SettingVolume'
import SettingPlaybackRate from './settings/SettingPlaybackRate'
import SettingLrcFontSize from './settings/SettingLrcFontSize'
import SettingLrcAlign from './settings/SettingLrcAlign'

export interface SettingPopupProps extends Omit<PopupProps, 'children'> {
  direction: 'vertical' | 'horizontal'
}

export interface SettingPopupType {
  show: () => void
}

export default forwardRef<SettingPopupType, SettingPopupProps>(({ direction, ...props }, ref) => {
  const [visible, setVisible] = useState(false)
  const popupRef = useRef<PopupType>(null)
  // console.log('render import export')
  const t = useI18n()
  const theme = useTheme()

  useImperativeHandle(ref, () => ({
    show() {
      if (visible) popupRef.current?.setVisible(true)
      else {
        setVisible(true)
        requestAnimationFrame(() => {
          popupRef.current?.setVisible(true)
        })
      }
    },
  }))


  return (
    visible
      ? (
        <Popup ref={popupRef} title={t('play_detail_setting_title')} onPullClose={() => popupRef.current?.setVisible(false)} {...props}>
          <ScrollView>
            <>
              <SettingLyricProgress />
              <SettingVolume />
              <SettingPlaybackRate />
              <SettingLrcFontSize direction={direction} />
              <SettingLrcAlign />
            </>
          </ScrollView>
          {/* 底部收起面板栏（第47轮） */}
          <View style={{ ...styles.footerBar, borderTopColor: 'rgba(128,128,128,0.2)' }}>
            <TouchableOpacity activeOpacity={0.7} style={styles.footerCollapse} onPress={() => popupRef.current?.setVisible(false)}>
              <Icon name="chevron-right" size={14} color={theme['c-font-label']} style={{ transform: [{ rotate: '90deg' }] }} />
              <Text size={12} color={theme['c-font-label']}>收起面板</Text>
            </TouchableOpacity>
          </View>
        </Popup>
        )
      : null
  )
})

const styles = createStyle({
  footerBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 4,
  },
  footerCollapse: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
})
