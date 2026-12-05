import { View, TouchableOpacity } from 'react-native'

import { useTheme } from '@/store/theme/hook'
import { useNavActiveId } from '@/store/common/hook'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import Text from '@/components/common/Text'
import { setNavActiveId } from '@/core/common'
import { type InitState as CommonState } from '@/store/common/state'

export const NAV_IDS: Array<CommonState['navActiveId']> = [
  'nav_search',
  'nav_shuage',
  'nav_songlist',
  'nav_top',
  'nav_love',
  'nav_setting',
]

// 顶部导航标签：当前页黑字加下划线，前后页灰色，点击切换（竖屏/横屏共用）
export default () => {
  const theme = useTheme()
  const activeId = useNavActiveId()
  const t = useI18n()
  const activeIndex = NAV_IDS.indexOf(activeId)

  return (
    <View style={styles.tabs}>
      {
        NAV_IDS.map((id, index) => {
          if (Math.abs(index - activeIndex) > 1) return null
          const active = id == activeId
          return (
            <TouchableOpacity key={id} style={styles.tab} activeOpacity={0.6} onPress={() => { if (!active) setNavActiveId(id) }}>
              <Text
                size={active ? 17 : 15}
                style={active ? { ...styles.tabTextActive, borderBottomColor: theme['c-font'] } : null}
                color={active ? theme['c-font'] : theme['c-500']}
              >{t(id)}</Text>
            </TouchableOpacity>
          )
        })
      }
    </View>
  )
}


const styles = createStyle({
  tabs: {
    // 紧贴内容：主页按钮要紧跟在最后一个导航名后面，而不是被推到最右端
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 8,
    height: '100%',
  },
  tab: {
    paddingHorizontal: 9,
    height: '100%',
    justifyContent: 'center',
  },
  tabTextActive: {
    fontWeight: '700',
    borderBottomWidth: 2,
    paddingBottom: 2,
  },
})
