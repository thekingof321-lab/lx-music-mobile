import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { FlatList, RefreshControl, Text as RNText, TouchableOpacity, View } from 'react-native'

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
  source: string
}

export interface MusicListType {
  loadList: (text: string, source: string) => void
}

const LIMIT = 20

export default forwardRef<MusicListType, unknown>((props, ref) => {
  const theme = useTheme()
  const t = useI18n()
  const [list, setList] = useState<SingerItem[]>([])
  const [status, setStatus] = useState<'loading' | 'refreshing' | 'idle' | 'error' | 'end'>('idle')
  const searchInfoRef = useRef<{ text: string, page: number }>({ text: '', page: 1 })
  const listRef = useRef<SingerItem[]>([])
  const isUnmountedRef = useRef(false)

  const searchPage = async(text: string, page: number): Promise<SingerItem[]> => {
    const result = await musicSdk.kg.singer.search(text, page, LIMIT)
    const mergeList = page == 1 ? result : [...listRef.current, ...result]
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
          setStatus(resultList.length < LIMIT ? 'end' : 'idle')
        })
      }).catch(() => {
        if (isUnmountedRef.current) return
        setStatus('error')
      })
    },
  }), [])

  useEffect(() => {
    isUnmountedRef.current = false
    return () => {
      isUnmountedRef.current = true
    }
  }, [])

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
    if (status != 'idle' || !listRef.current.length) return
    setStatus('loading')
    const page = searchInfoRef.current.page + 1
    searchPage(searchInfoRef.current.text, page).then((resultList) => {
      if (isUnmountedRef.current) return
      searchInfoRef.current.page = page
      setList(resultList)
      setStatus(resultList.length < page * LIMIT ? 'end' : 'idle')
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

  const footerLabel = status == 'loading'
    ? t('list_loading')
    : status == 'end'
      ? t('list_end')
      : status == 'error'
        ? t('list_error')
        : null

  return (
    <FlatList
      style={styles.container}
      data={list}
      keyExtractor={item => item.id}
      renderItem={({ item }) => (
        <TouchableOpacity style={{ ...styles.item, borderBottomColor: theme['c-border-background'] }} onPress={() => { handleOpen(item) }}>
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
  )
})

const styles = createStyle({
  container: {
    flex: 1,
    width: '100%',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 13,
    borderBottomWidth: 1,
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
