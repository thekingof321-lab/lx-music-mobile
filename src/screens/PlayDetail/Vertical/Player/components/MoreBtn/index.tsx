import { useRef } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { createStyle } from '@/utils/tools'
import PlayModeBtn from './PlayModeBtn'
import MusicAddBtn from './MusicAddBtn'
import DesktopLyricBtn from './DesktopLyricBtn'
import CommentBtn from './CommentBtn'
import PlayQueuePopup, { QueueIcon, type PlayQueuePopupType } from '@/screens/PlayDetail/components/PlayQueuePopup'
import { useTheme } from '@/store/theme/hook'
import { BTN_WIDTH, BTN_ICON_SIZE } from './Btn'

const QueueBtn = () => {
  const theme = useTheme()
  const popupRef = useRef<PlayQueuePopupType>(null)
  return (
    <>
      <TouchableOpacity
        style={{ ...styles.cotrolBtn, width: BTN_WIDTH, height: BTN_WIDTH }}
        activeOpacity={0.5}
        onPress={() => popupRef.current?.show()}
      >
        <QueueIcon color={theme['c-font-label']} size={BTN_ICON_SIZE} />
      </TouchableOpacity>
      <PlayQueuePopup ref={popupRef} />
    </>
  )
}

export default () => {
  return (
    <View style={styles.container}>
      <DesktopLyricBtn />
      <MusicAddBtn />
      <QueueBtn />
      <PlayModeBtn />
      <CommentBtn />
    </View>
  )
}


const styles = createStyle({
  container: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  cotrolBtn: {
    marginLeft: 5,
    justifyContent: 'center',
    alignItems: 'center',
    shadowOpacity: 1,
    textShadowRadius: 1,
  },
})
