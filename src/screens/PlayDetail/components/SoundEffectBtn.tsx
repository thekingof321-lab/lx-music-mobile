import { TouchableOpacity, View } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import { scaleSizeH } from '@/utils/pixelRatio'
import { HEADER_HEIGHT as _HEADER_HEIGHT } from '@/config/constant'

/** 自绘均衡器图标：四根高低不同的竖条 + 圆点（与其他头部按钮同色调，不做开启高亮） */
export default ({ onPress }: { onPress: () => void }) => {
  const theme = useTheme()
  const height = scaleSizeH(_HEADER_HEIGHT)
  const color = theme['c-font']

  return (
    <TouchableOpacity onPress={onPress} style={{ width: height, height, justifyContent: 'center', alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 17 }}>
        {[7, 12, 9, 15].map((h, i) => (
          <View key={i} style={{ width: 2, height: h, borderRadius: 1, backgroundColor: color, marginHorizontal: 1.5 }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', marginTop: 2 }}>
        {[0, 1, 2, 3].map(i => (
          <View key={i} style={{ width: 2, height: 2, borderRadius: 1, backgroundColor: color, marginHorizontal: 1.5 }} />
        ))}
      </View>
    </TouchableOpacity>
  )
}
