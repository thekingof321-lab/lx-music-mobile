import { TouchableOpacity, View } from 'react-native'
import { Navigation } from 'react-native-navigation'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { pop } from '@/navigation/utils'
import { createStyle } from '@/utils/tools'
import MVView from '@/screens/Home/Views/Search/MVView'

/** MV 播放页（第45轮）：详情页入口进入，自动以「歌名 歌手」搜索 B站 MV */
export default ({ componentId, keyword }: { componentId: string, keyword?: string }) => {
  const theme = useTheme()

  return (
    <View style={{ ...styles.container, backgroundColor: theme['c-content-background'] }}>
      <View style={{ ...styles.header, backgroundColor: theme['c-content-background'] }}>
        <TouchableOpacity style={styles.backBtn} onPress={() => void pop(componentId)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Icon name="chevron-left" size={20} color={theme['c-font']} />
        </TouchableOpacity>
        <Text size={15} color={theme['c-font']}>MV</Text>
        <View style={styles.backBtn} />
      </View>
      <View style={styles.content}>
        <MVView initialKeyword={keyword} />
      </View>
    </View>
  )
}

const styles = createStyle({
  container: {
    flex: 1,
  },
  header: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  backBtn: {
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
  },
})
