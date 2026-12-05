import { forwardRef, useImperativeHandle, useState } from 'react'
import { View } from 'react-native'
import { BorderWidths } from '@/theme'
import Button from '@/components/common/Button'
import { pop } from '@/navigation'
import { useTheme } from '@/store/theme/hook'
import commonState from '@/store/common/state'
import Text from '@/components/common/Text'
import LocatePlayingBtn from '@/components/common/LocatePlayingBtn'
import { createStyle } from '@/utils/tools'
import Image from '@/components/common/Image'
import { useI18n } from '@/lang'
import { useStatusbarHeight } from '@/store/common/hook'
import type { SingerDetailInfo } from './index'

const IMAGE_WIDTH = 70

export interface HeaderType {
  setInfo: (info: { name: string, desc: string, imgUrl?: string | null }) => void
  setLocateActive: (active: boolean) => void
}

interface HeaderProps {
  componentId: string
  info: SingerDetailInfo
  onPlayAll: () => void
  onCollect: () => void
  onLocate: () => void
}

export default forwardRef<HeaderType, HeaderProps>(({ componentId, info: initialInfo, onPlayAll, onCollect, onLocate }, ref) => {
  const statusBarHeight = useStatusbarHeight()
  const theme = useTheme()
  const t = useI18n()
  const [detailInfo, setDetailInfo] = useState<{
    name: string
    desc: string
    imgUrl?: string | null
  }>({
    name: initialInfo.name,
    desc: '',
    imgUrl: null,
  })
  const [locateActive, setLocateActive] = useState(false)

  useImperativeHandle(ref, () => ({
    setInfo(info) {
      setDetailInfo(info)
    },
    setLocateActive(active) {
      setLocateActive(active)
    },
  }), [])

  const back = () => {
    void pop(componentId || commonState.componentIds.singerDetail!)
  }

  return (
    <View style={{ ...styles.container, paddingTop: statusBarHeight, borderBottomColor: theme['c-border-background'] }}>
      <View style={styles.header}>
        <View style={{ ...styles.picWrap, width: IMAGE_WIDTH, height: IMAGE_WIDTH }}>
          {
            detailInfo.imgUrl
              ? <Image url={detailInfo.imgUrl} style={{ flex: 1, borderRadius: IMAGE_WIDTH / 2 }} />
              : <View style={{ ...styles.picPlaceholder, borderRadius: IMAGE_WIDTH / 2, backgroundColor: theme['c-border-background'] }} />
          }
        </View>
        <View style={styles.info}>
          <Text size={15} numberOfLines={1}>{detailInfo.name}</Text>
          {
            detailInfo.desc
              ? <Text size={12} color={theme['c-font-label']} numberOfLines={3}>{detailInfo.desc}</Text>
              : null
          }
        </View>
      </View>
      <View style={styles.btnBar}>
        <Button onPress={onCollect} style={styles.controlBtn}>
          <Text style={{ ...styles.controlBtnText, color: theme['c-button-font'] }}>{t('collect_songlist')}</Text>
        </Button>
        <Button onPress={onPlayAll} style={styles.controlBtn}>
          <Text style={{ ...styles.controlBtnText, color: theme['c-button-font'] }}>{t('play_all')}</Text>
        </Button>
        <Button onPress={back} style={styles.controlBtn}>
          <Text style={{ ...styles.controlBtnText, color: theme['c-button-font'] }}>{t('back')}</Text>
        </Button>
        <LocatePlayingBtn active={locateActive} onPress={onLocate} size={18} style={styles.locateBtn} />
      </View>
    </View>
  )
})

const styles = createStyle({
  container: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
    flexGrow: 0,
    flexShrink: 0,
    borderBottomWidth: BorderWidths.normal,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 0,
    flexShrink: 0,
    padding: 10,
  },
  picWrap: {
    flexGrow: 0,
    flexShrink: 0,
    overflow: 'hidden',
  },
  picPlaceholder: {
    flex: 1,
  },
  info: {
    flexDirection: 'column',
    flexGrow: 1,
    flexShrink: 1,
    paddingLeft: 10,
    gap: 3,
  },
  btnBar: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    flexGrow: 0,
    flexShrink: 0,
    paddingBottom: 10,
  },
  controlBtn: {
    flexGrow: 1,
    flexShrink: 1,
  },
  locateBtn: {
    width: 40,
    // 不能用 height:'100%'：本组件在 FlatList 头部内，百分比会按视口高度解析，把表头撑到整屏
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 6,
    paddingBottom: 6,
  },
  controlBtnText: {
    fontSize: 13,
    textAlign: 'center',
    paddingTop: 6,
    paddingBottom: 6,
  },
})
