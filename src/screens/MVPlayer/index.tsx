import { useRef, useEffect, useState } from 'react'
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
 *  第46轮：header 增加状态栏高度留白（修复返回键与系统时钟重叠）。
 *  第47轮：离开页面必须关闭 MV（用户明确「离开 MV 界面应该是关闭 MV」）。
 *  双保险：① RNN componentDidDisappear 事件（页面消失即触发，比 unmount 更早更可靠，
 *  修复「MV 界面切回歌曲时 MV 还在响」）② unmount cleanup 兜底。 */
export default ({ componentId, keyword }: { componentId: string, keyword?: string }) => {
  const theme = useTheme()
  const statusBarHeight = useStatusbarHeight()
  const mvRef = useRef<MVViewType>(null)
  // MV 全屏（第49轮）：全屏时连头部一起隐藏，画面铺满整个页面
  const [fullscreen, setFullscreen] = useState(false)

  // 页面消失时关闭 MV 并恢复歌曲
  useEffect(() => {
    const listener = Navigation.events().registerComponentListener({
      componentDidDisappear: () => {
        mvRef.current?.stop()
      },
    }, componentId)
    return () => {
      listener.remove()
      mvRef.current?.stop()
    }
  }, [componentId])

  return (
    <View style={fullscreen ? { ...styles.container, backgroundColor: '#000000' } : { ...styles.container, backgroundColor: theme['c-content-background'] }}>
      {!fullscreen
        ? (
          <View style={{ ...styles.header, backgroundColor: theme['c-content-background'], paddingTop: statusBarHeight, height: statusBarHeight + 44 }}>
            <TouchableOpacity style={styles.backBtn} onPress={() => void pop(componentId)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Icon name="chevron-left" size={20} color={theme['c-font']} />
            </TouchableOpacity>
            <Text size={15} color={theme['c-font']}>MV</Text>
            <View style={styles.backBtn} />
          </View>
        )
        : null}
      <View style={styles.content}>
        <MVView ref={mvRef} initialKeyword={keyword} onFullscreenChange={setFullscreen} />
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
