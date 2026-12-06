import { createStyle } from '@/utils/tools'
import { TouchableOpacity, View } from 'react-native'
import { useRef } from 'react'
import PlayModeBtn from './PlayModeBtn'
import MusicAddBtn from './MusicAddBtn'
import TimeoutExitBtn from './TimeoutExitBtn'
import PlayQueuePopup, { QueueIcon, type PlayQueuePopupType } from '@/screens/PlayDetail/components/PlayQueuePopup'
import { useTheme } from '@/store/theme/hook'
import { scaleSizeW } from '@/utils/pixelRatio'

const QueueBtn = () => {
  const theme = useTheme()
  const popupRef = useRef<PlayQueuePopupType>(null)
  return (
    <>
      <TouchableOpacity style={styles.queueBtn} activeOpacity={0.5} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} delayPressIn={0} onPress={() => popupRef.current?.show()}>
        <QueueIcon color={theme['c-font-label']} size={scaleSizeW(22)} />
      </TouchableOpacity>
      <PlayQueuePopup ref={popupRef} />
    </>
  )
}

export default () => {
  return (
    <View style={styles.container}>
      <TimeoutExitBtn />
      <MusicAddBtn />
      <QueueBtn />
      <PlayModeBtn />
    </View>
  )
}


const styles = createStyle({
  container: {
    flexShrink: 0,
    flexGrow: 0,
    flexDirection: 'column',
    alignItems: 'center',
    // backgroundColor: 'rgba(0,0,0,0.1)',
    justifyContent: 'center',
    position: 'absolute',
    height: '100%',
    left: 0,
    gap: 16,
    zIndex: 1,
  },
  queueBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
})
