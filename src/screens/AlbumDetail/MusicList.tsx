import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import OnlineList, { type OnlineListType, type OnlineListProps } from '@/components/OnlineList'
import musicSdk from '@/utils/musicSdk'
import { toNewMusicInfo } from '@/utils'
import { handlePlay, handleCollect } from './listAction'
import { toast } from '@/utils/tools'
import Header, { type HeaderType } from './Header'
import type { AlbumDetailInfo } from './index'

export interface MusicListProps {
  componentId: string
  info: AlbumDetailInfo
}

export interface MusicListType {
  loadList: (info: AlbumDetailInfo) => void
}

const PAGE_LIMIT = 100

export default forwardRef<MusicListType, MusicListProps>(({ componentId, info }, ref) => {
  const listRef = useRef<OnlineListType>(null)
  const headerRef = useRef<HeaderType>(null)
  const isUnmountedRef = useRef(false)
  const listDataRef = useRef<LX.Music.MusicInfoOnline[]>([])
  const pageRef = useRef(1)
  const totalRef = useRef(0)
  const infoRef = useRef<AlbumDetailInfo>(info)

  const loadPage = (page: number) => {
    // 传入专辑名/歌手供搜索方案使用（搜索接口按 专辑ID 精确过滤）
    void musicSdk.kg.album.getAlbumDetail(String(infoRef.current.id), page, PAGE_LIMIT, {
      name: infoRef.current.name,
      author: infoRef.current.author,
    }).then((detail) => {
      if (isUnmountedRef.current) return
      pageRef.current = page
      totalRef.current = detail.total ?? listDataRef.current.length
      // 旧格式 → 新格式（meta._qualitys 等），否则播放/列表渲染崩溃
      const newList = detail.list.map(m => toNewMusicInfo(m)) as LX.Music.MusicInfoOnline[]
      listDataRef.current = page == 1 ? newList : [...listDataRef.current, ...newList]
      requestAnimationFrame(() => {
        headerRef.current?.setInfo({
          name: detail.info.name || infoRef.current.name,
          author: detail.info.author || infoRef.current.author,
          desc: detail.info.desc || '',
          imgUrl: detail.info.img || infoRef.current.img,
        })
        listRef.current?.setList(listDataRef.current, page > 1)
        listRef.current?.setStatus(listDataRef.current.length >= totalRef.current ? 'end' : 'idle')
      })
    }).catch(() => {
      if (isUnmountedRef.current) return
      if (page == 1 && listDataRef.current.length) {
        // 保留已有数据，仅提示失败
        listRef.current?.setStatus('end')
        return
      }
      listRef.current?.setStatus('error')
    })
  }

  useImperativeHandle(ref, () => ({
    loadList(newInfo) {
      infoRef.current = newInfo
      listDataRef.current = []
      pageRef.current = 1
      totalRef.current = 0
      listRef.current?.setList([])
      listRef.current?.setStatus('loading')
      headerRef.current?.setInfo({
        name: newInfo.name,
        author: newInfo.author,
        desc: '',
        imgUrl: newInfo.img,
      })
      loadPage(1)
    },
  }), [])

  useEffect(() => {
    isUnmountedRef.current = false
    return () => {
      isUnmountedRef.current = true
    }
  }, [])

  const getTempListName = () => {
    const detailInfo = infoRef.current
    return `${detailInfo.name} - ${detailInfo.author}`
  }

  const handlePlayList: OnlineListProps['onPlayList'] = (index) => {
    if (!listDataRef.current.length) return
    void handlePlay(`kg__album__${infoRef.current.id}`, listDataRef.current, index, getTempListName())
  }
  const handlePlayAll = () => {
    if (!listDataRef.current.length) return
    void handlePlay(`kg__album__${infoRef.current.id}`, listDataRef.current, 0, getTempListName())
  }
  // 收藏歌单：列表名 = 专辑名 + 歌手名
  const handleCollectList = () => {
    if (!listDataRef.current.length) {
      toast('歌曲列表尚未加载完成')
      return
    }
    const detailInfo = infoRef.current
    const name = `${detailInfo.name} ${detailInfo.author}`.trim()
    void handleCollect(`kg__album__${detailInfo.id}`, name, listDataRef.current)
  }
  const handleLoadMore: OnlineListProps['onLoadMore'] = () => {
    if (listDataRef.current.length >= totalRef.current) {
      listRef.current?.setStatus('end')
      return
    }
    listRef.current?.setStatus('loading')
    loadPage(pageRef.current + 1)
  }
  const handleRefresh: OnlineListProps['onRefresh'] = () => {
    listRef.current?.setStatus('refreshing')
    pageRef.current = 1
    loadPage(1)
  }

  const handleLocate = () => {
    listRef.current?.scrollToLocate()
  }
  const handleLocateIndexChanged: OnlineListProps['onLocateIndexChanged'] = (index) => {
    headerRef.current?.setLocateActive(index >= 0)
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const header = useMemo(() => <Header ref={headerRef} componentId={componentId} info={info} onPlayAll={handlePlayAll} onCollect={handleCollectList} onLocate={handleLocate} />, [])

  return <OnlineList
    ref={listRef}
    onPlayList={handlePlayList}
    onLoadMore={handleLoadMore}
    onRefresh={handleRefresh}
    ListHeaderComponent={header}
    onLocateIndexChanged={handleLocateIndexChanged}
  />
})
