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
] as const

// 识歌是一个动作，不是搜索类型，单独作为一个标签放在最后
const RECOGNIZE_TYPE = 'recognition'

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

  const handleTypeChange = (type: SearchType) => {
    setType(type)
    global.app_event.searchTypeChanged(type)
  }

  const handleRecognize = () => {
    global.app_event.showRecognition()
  }

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps={'always'} horizontal={true} showsHorizontalScrollIndicator={false}>
      {
        list.map(t => (
          <TouchableOpacity style={styles.button} onPress={() => { handleTypeChange(t.id) }} key={t.id}>
            <Text size={type == t.id ? 15 : 14} style={{ ...styles.buttonText, borderWidth: 1, borderColor: type == t.id ? theme['c-primary'] : theme['c-500'], backgroundColor: type == t.id ? theme['c-primary-background-active'] : 'transparent' }} color={type == t.id ? theme['c-primary-font-active'] : theme['c-500']}>{t.label}</Text>
          </TouchableOpacity>
        ))
      }
      <TouchableOpacity style={styles.button} onPress={handleRecognize} key={RECOGNIZE_TYPE}>
        <Text size={14} style={{ ...styles.buttonText, borderWidth: 1, borderColor: theme['c-primary'], backgroundColor: theme['c-primary-background-active'] }} color={theme['c-primary-font-active']}>{t(`search_type_${RECOGNIZE_TYPE}`)}</Text>
      </TouchableOpacity>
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
