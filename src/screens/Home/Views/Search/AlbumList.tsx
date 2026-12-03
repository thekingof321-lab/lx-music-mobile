import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'

import musicSdk from '@/utils/musicSdk'
import List, { type ListProps, type ListType } from '@/screens/Home/Views/SongList/components/Songlist/List'
import { navigations } from '@/navigation'
import commonState from '@/store/common/state'
import { type ListInfoItem } from '@/store/songlist/state'

export interface AlbumSearchResultItem extends ListInfoItem {
  albumId: number | string
}

export interface MusicListType {
  loadList: (text: string, source: string) => void
}

export default forwardRef<MusicListType, unknown>((props, ref) => {
  const listRef = useRef<ListType>(null)
  const searchInfoRef = useRef<{ text: string, page: number, total: number, limit: number, list: AlbumSearchResultItem[] }>({ text: '', page: 1, total: 0, limit: 20, list: [] })
  const isUnmountedRef = useRef(false)

  const maxPage = () => Math.max(1, Math.ceil(searchInfoRef.current.total / searchInfoRef.current.limit))

  const search = async(text: string, page: number): Promise<AlbumSearchResultItem[]> => {
    const result = text
      ? await musicSdk.kg.album.search(text, page, 20)
      : await musicSdk.kg.album.getList(page, 20) // 空关键词：浏览新专辑目录
    searchInfoRef.current.total = result.total
    searchInfoRef.current.limit = result.limit
    searchInfoRef.current.list = page == 1 ? result.list : [...searchInfoRef.current.list, ...result.list]
    return searchInfoRef.current.list
  }

  useImperativeHandle(ref, () => ({
    async loadList(text, _source) {
      listRef.current?.setList([])
      if (searchInfoRef.current.text == text && searchInfoRef.current.list.length) {
        requestAnimationFrame(() => {
          listRef.current?.setList(searchInfoRef.current.list)
        })
      } else {
        listRef.current?.setStatus('loading')
        const page = 1
        searchInfoRef.current.text = text
        searchInfoRef.current.page = page
        return search(text, page).then((list) => {
          if (isUnmountedRef.current) return
          requestAnimationFrame(() => {
            listRef.current?.setList(list)
            listRef.current?.setStatus(page >= maxPage() ? 'end' : 'idle')
          })
        }).catch(() => {
          listRef.current?.setStatus('error')
        })
      }
    },
  }), [])

  useEffect(() => {
    isUnmountedRef.current = false
    return () => {
      isUnmountedRef.current = true
    }
  }, [])

  const handleOpenDetail: ListProps['onOpenDetail'] = (item) => {
    const album = item as AlbumSearchResultItem
    void navigations.pushAlbumDetailScreen(commonState.componentIds.home!, {
      id: album.albumId,
      name: album.name,
      author: album.author,
      img: album.img,
    })
  }

  const handleRefresh: ListProps['onRefresh'] = () => {
    listRef.current?.setStatus('refreshing')
    search(searchInfoRef.current.text, 1).then((list) => {
      if (isUnmountedRef.current) return
      listRef.current?.setList(list)
      listRef.current?.setStatus(1 >= maxPage() ? 'end' : 'idle')
    }).catch(() => {
      listRef.current?.setStatus('error')
    })
  }
  const handleLoadMore: ListProps['onLoadMore'] = () => {
    listRef.current?.setStatus('loading')
    const page = searchInfoRef.current.page + 1
    search(searchInfoRef.current.text, page).then((list) => {
      if (isUnmountedRef.current) return
      searchInfoRef.current.page = page
      listRef.current?.setList(list)
      listRef.current?.setStatus(page >= maxPage() ? 'end' : 'idle')
    }).catch(() => {
      listRef.current?.setStatus('error')
    })
  }

  return <List
    ref={listRef}
    onRefresh={handleRefresh}
    onLoadMore={handleLoadMore}
    onOpenDetail={handleOpenDetail}
  />
})
