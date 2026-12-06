import { useEffect, useMemo, useState } from 'react'
import { ScrollView, TouchableOpacity } from 'react-native'

import { createStyle } from '@/utils/tools'
import { type SearchType } from '@/store/search/state'
import { useI18n } from '@/lang'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { getSearchSetting } from '@/utils/data'

const SEARCH_TYPE_LIST = [
  'music',
  'songlist',
  'singer',
  'album',
  'recognition',
  'mv',
] as const

export default () => {
  const t = useI18n()
  const theme = useTheme()
  const [type, setType] = useState<SearchType>('music')

  useEffect(() => {
    void getSearchSetting().then(info => {
      setType(info.type)
    })
  }, [])

  const list = useMemo(() => {
    return SEARCH_TYPE_LIST.map(type => ({ label: t(`search_type_${type}`), id: type }))
  }, [t])

  // 与歌/人、歌单等标签同逻辑：单选互斥，选中变大变色
  const handleTypeChange = (item: SearchType) => {
    if (item == type) return
    setType(item)
    global.app_event.searchTypeChanged(item)
  }

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps={'always'} horizontal={true} showsHorizontalScrollIndicator={false}>
      {
        list.map(item => (
          <TouchableOpacity style={styles.button} onPress={() => { handleTypeChange(item.id) }} key={item.id}>
            <Text size={type == item.id ? 15 : 14} style={{ ...styles.buttonText, borderWidth: 1, borderColor: type == item.id ? theme['c-primary'] : theme['c-500'], backgroundColor: type == item.id ? theme['c-primary-background-active'] : 'transparent' }} color={type == item.id ? theme['c-primary-font-active'] : theme['c-500']}>{item.label}</Text>
          </TouchableOpacity>
        ))
      }
    </ScrollView>
  )
}

const styles = createStyle({
  container: {
    height: '100%',
    flexGrow: 0,
    flexShrink: 1,
    // paddingLeft: 5,
    // paddingRight: 5,
    // backgroundColor: 'rgba(0,0,0,0.1)',
  },
  button: {
    // height: 38,
    // lineHeight: 38,
    justifyContent: 'center',
    paddingLeft: 4,
    paddingRight: 4,
    // width: 80,
    // backgroundColor: 'rgba(0,0,0,0.1)',
  },
  buttonText: {
    // height: 38,
    // lineHeight: 38,
    textAlign: 'center',
    paddingLeft: 8,
    paddingRight: 8,
    // paddingTop: 10,
    paddingTop: 4,
    paddingBottom: 4,
    borderRadius: 13,
    // width: 80,
  },
})
