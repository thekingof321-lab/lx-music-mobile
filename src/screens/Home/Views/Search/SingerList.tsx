import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { FlatList, Image, RefreshControl, ScrollView, Text as RNText, TouchableOpacity, View } from 'react-native'

import musicSdk from '@/utils/musicSdk'
import { navigations } from '@/navigation'
import commonState from '@/store/common/state'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import Text from '@/components/common/Text'

interface SingerItem {
  id: string
  singerid: number | string
  name: string
  img?: string | null
  source: string
}

export interface MusicListType {
  loadList: (text: string, source: string) => void
}

const LIMIT = 30

// 歌手分类（酷狗 classid）
const CLASS_LIST = [
  { key: 0, label: '全部' },
  { key: 1, label: '华语' },
  { key: 7, label: '粤语' },
  { key: 8, label: '闽南语' },
  { key: 2, label: '欧美' },
  { key: 5, label: '日本' },
  { key: 6, label: '韩国' },
]

export default forwardRef<MusicListType, unknown>((props, ref) => {
  const theme = useTheme()
  const t = useI18n()
  const [list, setList] = useState<SingerItem[]>([])
  const [status, setStatus] = useState<'loading' | 'refreshing' | 'idle' | 'error' | 'end'>('idle')
  const [classKey, setClassKey] = useState<number>(0)
  const searchInfoRef = useRef<{ text: string, page: number }>({ text: '', page: 1 })
  const listRef = useRef<SingerItem[]>([])
  const isUnmountedRef = useRef(false)

  const maxPage = (total: number) => Math.max(1, Math.ceil(total / LIMIT))
  const totalRef = useRef(0)

  const searchPage = async(text: string, page: number): Promise<SingerItem[]> => {
    const result = text
      ? await musicSdk.kg.singer.search(text, page, LIMIT)
      : await musicSdk.kg.singer.getList(classKey, page, LIMIT)
    totalRef.current = result.total
    const mergeList = page == 1 ? result.list : [...listRef.current, ...result.list]
    listRef.current = mergeList
    return mergeList
  }

  useImperativeHandle(ref, () => ({
    async loadList(text, _source) {
      if (searchInfoRef.current.text == text && listRef.current.length) {
        requestAnimationFrame(() => {
          setList(listRef.current)
        })
        return
      }
      listRef.current = []
      setList([])
      setStatus('loading')
      searchInfoRef.current.text = text
      searchInfoRef.current.page = 1
      return searchPage(text, 1).then((resultList) => {
        if (isUnmountedRef.current) return
        requestAnimationFrame(() => {
          setList(resultList)
          setStatus(1 >= maxPage(totalRef.current) ? 'end' : 'idle')
        })
      }).catch(() => {
        if (isUnmountedRef.current) return
        setStatus('error')
      })
    },
  }), [classKey])

  useEffect(() => {
    isUnmountedRef.current = false
    return () => {
      isUnmountedRef.current = true
    }
  }, [])

  // 未输入关键词时切换分类，重新加载目录
  const handleClassChange = (key: number) => {
    if (searchInfoRef.current.text) return // 搜索状态下不响应分类
    if (key == classKey) return
    setClassKey(key)
    listRef.current = []
    setList([])
    setStatus('loading')
    searchInfoRef.current.page = 1
    searchPage('', 1).then((resultList) => {
      if (isUnmountedRef.current) return
      setList(resultList)
      setStatus(1 >= maxPage(totalRef.current) ? 'end' : 'idle')
    }).catch(() => {
      if (isUnmountedRef.current) return
      setStatus('error')
    })
  }

  const handleRefresh = () => {
    setStatus('refreshing')
    searchPage(searchInfoRef.current.text, 1).then((resultList) => {
      if (isUnmountedRef.current) return
      searchInfoRef.current.page = 1
      setList(resultList)
      setStatus('idle')
    }).catch(() => {
      if (isUnmountedRef.current) return
      setStatus('error')
    })
  }

  const handleLoadMore = () => {
    if (status != 'idle') return
    if (listRef.current.length >= totalRef.current) {
      setStatus('end')
      return
    }
    setStatus('loading')
    const page = searchInfoRef.current.page + 1
    searchPage(searchInfoRef.current.text, page).then((resultList) => {
      if (isUnmountedRef.current) return
      searchInfoRef.current.page = page
      setList(resultList)
      setStatus(resultList.length >= totalRef.current ? 'end' : 'idle')
    }).catch(() => {
      if (isUnmountedRef.current) return
      setStatus('error')
    })
  }

  const handleOpen = (item: SingerItem) => {
    void navigations.pushSingerDetailScreen(commonState.componentIds.home!, {
      singerid: item.singerid,
      name: item.name,
    })
  }

  const isSearchMode = !!searchInfoRef.current.text
  const footerLabel = status == 'loading'
    ? t('list_loading')
    : status == 'end'
      ? (list.length ? t('list_end') : null)
      : status == 'error'
        ? t('list_error')
        : null

  return (
    <View style={styles.container}>
      { // 目录模式下显示分类标签
        !isSearchMode
          ? (
            <ScrollView style={styles.classBar} horizontal={true} keyboardShouldPersistTaps={'always'} showsHorizontalScrollIndicator={false}>
              {
                CLASS_LIST.map(item => (
                  <TouchableOpacity key={item.key} onPress={() => { handleClassChange(item.key) }}>
                    <Text
                      size={classKey == item.key ? 14 : 13}
                      style={{
                        ...styles.classItem,
                        borderWidth: 1,
                        borderColor: classKey == item.key ? theme['c-primary'] : theme['c-500'],
                        backgroundColor: classKey == item.key ? theme['c-primary-background-active'] : 'transparent',
                      }}
                      color={classKey == item.key ? theme['c-primary-font-active'] : theme['c-500']}
                    >{item.label}</Text>
                  </TouchableOpacity>
                ))
              }
            </ScrollView>
          )
          : null
      }
      <FlatList
        style={styles.list}
        data={list}
        keyExtractor={item => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity style={{ ...styles.item, borderBottomColor: theme['c-border-background'] }} onPress={() => { handleOpen(item) }}>
            {
              item.img
                ? <Image url={item.img} style={{ ...styles.avatar, backgroundColor: theme['c-border-background'] }} />
                : (
                  <View style={{ ...styles.avatar, backgroundColor: theme['c-border-background'] }}>
                    <Text style={{ ...styles.avatarText, color: theme['c-font-label'] }}>{item.name.slice(0, 1)}</Text>
                  </View>
                )
            }
            <Text style={styles.itemName} numberOfLines={1}>{item.name}</Text>
          </TouchableOpacity>
        )}
        onEndReachedThreshold={0.2}
        onEndReached={handleLoadMore}
        refreshControl={
          <RefreshControl
            colors={[theme['c-primary']]}
            refreshing={status == 'refreshing'}
            onRefresh={handleRefresh}
          />
        }
        ListFooterComponent={
          footerLabel
            ? (
              <View style={styles.footer}>
                <RNText style={{ ...styles.footerText, color: theme['c-500'] }}>{footerLabel}</RNText>
              </View>
            )
            : null
        }
      />
    </View>
  )
})

const styles = createStyle({
  container: {
    flex: 1,
    width: '100%',
  },
  classBar: {
    flexGrow: 0,
    flexShrink: 0,
    width: '100%',
  },
  classItem: {
    paddingLeft: 10,
    paddingRight: 10,
    paddingTop: 4,
    paddingBottom: 4,
    borderRadius: 13,
    marginLeft: 8,
    textAlign: 'center',
  },
  list: {
    flex: 1,
    width: '100%',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginRight: 10,
  },
  avatarText: {
    fontSize: 16,
  },
  itemName: {
    flexShrink: 1,
    fontSize: 15,
  },
  footer: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 12,
  },
})
