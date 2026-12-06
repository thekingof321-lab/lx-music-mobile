import { useRef, useEffect } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { Navigation } from 'react-native-navigation'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { pop } from '@/navigation/utils'
import { createStyle } from '@/utils/tools'
import { useStatusbarHeight } from '@/store/common/hook'
import MVView, { type MVViewType } from '@/screens/Home/Views/Search/MVView'

/** MV 播放页（第45轮）：详情页入口进入，自动以「歌名 歌手」搜索 B站 MV。
 *  第46轮：header 增加状态栏高度留白（修复返回键与系统时钟重叠）；
 *  返回退出时 MV 自动暂停保进度、被暂停的歌曲自动恢复播放（见 MVView 卸载兜底）。 */
export default ({ componentId, keyword }: { componentId: string, keyword?: string }) => {
  const theme = useTheme()
  const statusBarHeight = useStatusbarHeight()
  const mvRef = useRef<MVViewType>(null)

  // 卸载兜底：确保退出页面时 MV 播放器停住（组件卸载时原生侧会自动 pause）
  useEffect(() => () => { mvRef.current?.stop() }, [])

  return (
    <View style={{ ...styles.container, backgroundColor: theme['c-content-background'] }}>
      <View style={{ ...styles.header, backgroundColor: theme['c-content-background'], paddingTop: statusBarHeight, height: statusBarHeight + 44 }}>
        <TouchableOpacity style={styles.backBtn} onPress={() => void pop(componentId)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Icon name="chevron-left" size={20} color={theme['c-font']} />
        </TouchableOpacity>
        <Text size={15} color={theme['c-font']}>MV</Text>
        <View style={styles.backBtn} />
      </View>
      <View style={styles.content}>
        <MVView ref={mvRef} initialKeyword={keyword} />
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
