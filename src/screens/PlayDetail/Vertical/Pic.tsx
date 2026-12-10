import { useEffect, useMemo, useState } from 'react'
import { View, TouchableOpacity, AppState } from 'react-native'
// import { useLayout } from '@/utils/hooks'
import { createStyle, toast } from '@/utils/tools'
import { usePlayerMusicInfo } from '@/store/player/hook'
import { useWindowSize } from '@/utils/hooks'
import { NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import { useNavigationComponentDidAppear, navigations, pop } from '@/navigation'
import { HEADER_HEIGHT } from './components/Header'
import Image from '@/components/common/Image'
import Text from '@/components/common/Text'
import { useStatusbarHeight } from '@/store/common/hook'
import commonState from '@/store/common/state'
import { useTheme } from '@/store/theme/hook'
import musicSdk from '@/utils/musicSdk'
import searchState from '@/store/search/state'
import searchActions from '@/store/search/action'
import { setNavActiveId } from '@/core/common'
import { saveSearchSetting } from '@/utils/data'
import { windowSizeTools } from '@/utils/windowSizeTools'


// 歌名中的括号及括号内内容不作为搜索关键字，如「ste(录音版)」搜索 ste
const cleanSongKeyword = (name: string) => {
  const cleaned = name.replace(/[（(][^（(）)]*[）)]/g, '').trim()
  return cleaned || name
}

export default ({ componentId }: { componentId: string }) => {
  const musicInfo = usePlayerMusicInfo()
  const { width: winWidth, height: winHeight } = useWindowSize()
  const statusBarHeight = useStatusbarHeight()
  const theme = useTheme()

  const [animated, setAnimated] = useState(!!commonState.componentIds.playDetail)
  const [pic, setPic] = useState(musicInfo.pic)
  useEffect(() => {
    if (animated) setPic(musicInfo.pic)
  }, [musicInfo.pic, animated])

  // 第73轮：熄屏亮屏后封面偶发「位图不随新尺寸重绘」（图片缩在框左上角）。
  // 亮屏回来时给封面加一个 key 重挂载，强制重新分配位图。
  // 第74轮：重挂载时机修正——此前在 AppState active 瞬间就重挂，而窗口要等
  // 原生 refreshWindowResize（60~200ms）完成重排后才变尺寸，位图又按旧尺寸
  // 分配一次 → 残影依旧。改为订阅 windowSizeTools 尺寸广播（重排完成后触发）
  // 时重挂 + 亮屏 1.2s 后兜底重挂一次。
  const [picKick, setPicKick] = useState(0)
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state == 'active') setTimeout(() => { setPicKick(k => k + 1) }, 1200)
    })
    const removeSizeListener = windowSizeTools.onSizeChanged(() => {
      setPicKick(k => k + 1)
    })
    return () => {
      subscription.remove()
      removeSizeListener()
    }
  }, [])

  useNavigationComponentDidAppear(componentId, () => {
    setAnimated(true)
  })
  // console.log('render pic')

  const style = useMemo(() => {
    const imgWidth = Math.min(winWidth * 0.8, (winHeight - statusBarHeight - HEADER_HEIGHT) * 0.42)
    return {
      width: imgWidth,
      height: imgWidth,
      borderRadius: 2,
    }
  }, [statusBarHeight, winHeight, winWidth])

  // 点击歌手名：搜索该歌手（酷狗源），进入第一个匹配的歌手主页
  const openSinger = () => {
    const name = musicInfo.singer
    if (!name) return
    toast('正在查找歌手...')
    void musicSdk.kg.singer.search(name, 1, 20).then(({ list }) => {
      if (!list.length) {
        toast('未找到该歌手')
        return
      }
      const target = list.find((s: any) => s.name == name) ?? list[0]
      navigations.pushSingerDetailScreen(commonState.componentIds.home!, {
        singerid: target.singerid,
        name: target.name,
      })
    }).catch(() => {
      toast('查找歌手失败')
    })
  }

  // 点击专辑名：搜索该专辑（酷狗源），进入匹配的专辑详情
  const openAlbum = () => {
    const albumName = musicInfo.album
    if (!albumName) return
    toast('正在查找专辑...')
    void musicSdk.kg.album.search(albumName, 1, 20).then(({ list }) => {
      if (!list.length) {
        toast('未找到该专辑')
        return
      }
      // 优先精确匹配专辑名，其次包含匹配，最后取第一条
      const target = list.find((a: any) => a.name == albumName)
        ?? list.find((a: any) => a.name.includes(albumName) || albumName.includes(a.name))
        ?? list[0]
      navigations.pushAlbumDetailScreen(commonState.componentIds.home!, {
        id: target.albumId,
        name: target.name,
        author: target.author,
        img: target.img,
      })
    }).catch(() => {
      toast('查找专辑失败')
    })
  }

  // 点击歌名：跳转搜索页「歌/人」并展示聚合搜索结果（关键字去掉括号内容）
  const openSong = () => {
    const name = musicInfo.name
    if (!name) return
    const keyword = cleanSongKeyword(name)
    searchActions.setSearchText(keyword)
    void saveSearchSetting({ type: 'music' })
    setNavActiveId('nav_search')
    global.app_event.searchQueryText(keyword)
    void pop(componentId)
  }

  // 歌手名+歌名估算总宽超过可用宽度时，改为上下两行展示
  const estTextWidth = (text: string) => {
    let units = 0
    for (const ch of text) units += ch.charCodeAt(0) > 0x2e7f ? 1 : 0.56
    return units * 17
  }
  const nameRowGap = 34 // 歌手与歌名之间的全角空格
  const arrows = 40 // 两个下拉箭头
  const availWidth = winWidth * 0.92 - nameRowGap - arrows
  const stacked = estTextWidth(musicInfo.singer ?? '') + estTextWidth(musicInfo.name ?? '') > availWidth

  return (
    <View style={styles.container}>
      {
        stacked ? (
          <View style={styles.nameStack}>
            <TouchableOpacity onPress={openSinger} disabled={!musicInfo.singer}>
              <View style={styles.nameBtn}>
                <Text style={{ ...styles.nameText, color: theme['c-font'] }} numberOfLines={1}>{musicInfo.singer}</Text>
                <Text style={{ ...styles.triText, color: theme['c-font-label'] }}>▼</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity onPress={openSong} disabled={!musicInfo.name}>
              <View style={styles.nameBtn}>
                <Text style={{ ...styles.nameText, color: theme['c-font'] }} numberOfLines={1}>{musicInfo.name}</Text>
                <Text style={{ ...styles.triText, color: theme['c-font-label'] }}>▼</Text>
              </View>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.nameRow}>
            <TouchableOpacity onPress={openSinger} disabled={!musicInfo.singer}>
              <View style={styles.nameBtn}>
                <Text style={{ ...styles.nameText, color: theme['c-font'] }} numberOfLines={1}>{musicInfo.singer}</Text>
                <Text style={{ ...styles.triText, color: theme['c-font-label'] }}>▼</Text>
              </View>
            </TouchableOpacity>
            <Text style={{ ...styles.nameText, color: theme['c-font'] }}>　　</Text>
            <TouchableOpacity onPress={openSong} disabled={!musicInfo.name}>
              <View style={styles.nameBtn}>
                <Text style={{ ...styles.nameText, color: theme['c-font'] }} numberOfLines={1}>{musicInfo.name}</Text>
                <Text style={{ ...styles.triText, color: theme['c-font-label'] }}>▼</Text>
              </View>
            </TouchableOpacity>
          </View>
        )
      }
      <View style={{ ...styles.content, elevation: animated ? 3 : 0 }}>
        <Image key={picKick} url={pic} nativeID={NAV_SHEAR_NATIVE_IDS.playDetail_pic} style={style} />
      </View>
      <TouchableOpacity style={styles.albumBtn} onPress={openAlbum} disabled={!musicInfo.album}>
        <Text style={{ ...styles.albumLabel, color: theme['c-font-label'] }}>专辑名</Text>
        <View style={styles.albumNameRow}>
          <Text style={{ ...styles.albumText, color: theme['c-font'] }} numberOfLines={1}>{musicInfo.album}</Text>
          <Text style={{ ...styles.triText, color: theme['c-font-label'] }}>▼</Text>
        </View>
      </TouchableOpacity>
    </View>
  )
}

const styles = createStyle({
  container: {
    flexGrow: 1,
    flexShrink: 1,
    justifyContent: 'center',
    alignItems: 'center',
    // backgroundColor: 'rgba(0,0,0,0.1)',
  },
  nameRow: {
    maxWidth: '92%',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  nameStack: {
    maxWidth: '92%',
    flexDirection: 'column',
    alignItems: 'center',
    marginBottom: 12,
  },
  nameBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 2,
    paddingVertical: 3,
  },
  nameText: {
    fontSize: 17,
    fontWeight: '600',
  },
  triText: {
    fontSize: 9,
    marginLeft: 5,
  },
  content: {
    // elevation: 3,
    backgroundColor: 'rgba(0,0,0,0)',
    borderRadius: 4,
  },
  albumBtn: {
    maxWidth: '80%',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 2,
  },
  albumLabel: {
    fontSize: 11,
  },
  albumNameRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  albumText: {
    fontSize: 15,
    marginTop: 2,
  },
})
