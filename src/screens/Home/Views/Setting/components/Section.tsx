import { View } from 'react-native'

import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'


interface Props {
  title: string
  children: React.ReactNode | React.ReactNode[]
}

export default ({ title, children }: Props) => {
  const theme = useTheme()

  return (
    <View style={styles.container}>
      <Text
        size={15}
        style={{ ...styles.title, borderWidth: 1, borderColor: theme['c-primary'], backgroundColor: theme['c-primary-background-active'] }}
        color={theme['c-primary-font-active']}
      >
        {title}
      </Text>
      <View>
        {children}
      </View>
    </View>
  )
}


const styles = createStyle({
  container: {
    // paddingLeft: 10,
    // backgroundColor: 'rgba(0,0,0,0.2)',
  },
  title: {
    alignSelf: 'flex-start',
    textAlign: 'center',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 13,
    marginBottom: 10,
    overflow: 'hidden',
  },
})
