import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import OnlineList, { type OnlineListType, type OnlineListProps } from '@/components/OnlineList'
import musicSdk from '@/utils/musicSdk'
import { toNewMusicInfo } from '@/utils'
import { handlePlay, handleCollect } from './listAction'
import { toast } from '@/utils/tools'
import Header, { type HeaderType } from './Header'
import type { SingerDetailInfo } from './index'

export interface MusicListProps {
  componentId: string
  info: SingerDetailInfo
}

export interface MusicListType {
  loadList: (info: SingerDetailInfo) => void
}

const PAGE_LIMIT = 30

export default forwardRef<MusicListType, MusicListProps>(({ componentId, info }, ref) => {
  const listRef = useRef<OnlineListType>(null)
  const headerRef = useRef<HeaderType>(null)
  const isUnmountedRef = useRef(false)
  const listDataRef = useRef<LX.Music.MusicInfoOnline[]>([])
  const pageRef = useRef(1)
  const allPageRef = useRef(1)
  const infoRef = useRef<SingerDetailInfo>(info)
  const loadedRef = useRef(false)

  const loadPage = (page: number) => {
    void musicSdk.kg.singer.getSingerSongList(String(infoRef.current.singerid), page, PAGE_LIMIT).then((result) => {
      if (isUnmountedRef.current) return
      pageRef.current = page
      allPageRef.current = result.allPage || 1
      // 旧格式 → 新格式（meta._qualitys 等），否则播放/列表渲染崩溃
      const newList = result.list.map(m => toNewMusicInfo(m)) as LX.Music.MusicInfoOnline[]
      listDataRef.current = page == 1 ? newList : [...listDataRef.current, ...newList]
      requestAnimationFrame(() => {
        listRef.current?.setList(listDataRef.current, page > 1)
        listRef.current?.setStatus(page >= allPageRef.current ? 'end' : 'idle')
      })
    }).catch(() => {
      if (isUnmountedRef.current) return
      listRef.current?.setStatus('error')
    })
  }

  useImperativeHandle(ref, () => ({
    loadList(newInfo) {
      infoRef.current = newInfo
      listDataRef.current = []
      pageRef.current = 1
      allPageRef.current = 1
      listRef.current?.setList([])
      listRef.current?.setStatus('loading')
      headerRef.current?.setInfo({
        name: newInfo.name,
        desc: '',
        imgUrl: null,
      })
      // 歌手头像与简介
      void musicSdk.kg.singer.getSingerInfo(String(newInfo.singerid)).then((singerInfo) => {
        if (isUnmountedRef.current) return
        headerRef.current?.setInfo({
          name: singerInfo.info.name || newInfo.name,
          desc: singerInfo.info.desc || '',
          imgUrl: singerInfo.info.img,
        })
      }).catch(() => {})
      if (loadedRef.current) return
      loadedRef.current = true
      loadPage(1)
    },
  }), [])

  useEffect(() => {
    isUnmountedRef.current = false
    return () => {
      isUnmountedRef.current = true
    }
  }, [])

  const handlePlayList: OnlineListProps['onPlayList'] = (index) => {
    if (!listDataRef.current.length) return
    void handlePlay(`kg__singer__${infoRef.current.singerid}`, listDataRef.current, index, `${infoRef.current.name}热门歌曲`)
  }
  const handlePlayAll = () => {
    if (!listDataRef.current.length) return
    void handlePlay(`kg__singer__${infoRef.current.singerid}`, listDataRef.current, 0, `${infoRef.current.name}热门歌曲`)
  }
  // 收藏歌单：列表名 = 歌手名
  const handleCollectList = () => {
    if (!listDataRef.current.length) {
      toast('歌曲列表尚未加载完成')
      return
    }
    void handleCollect(`kg__singer__${infoRef.current.singerid}`, infoRef.current.name, listDataRef.current)
  }
  const handleLoadMore: OnlineListProps['onLoadMore'] = () => {
    if (pageRef.current >= allPageRef.current) return
    listRef.current?.setStatus('loading')
    loadPage(pageRef.current + 1)
  }
  const handleLocate = () => {
    listRef.current?.scrollToLocate()
  }
  const handleLocateIndexChanged: OnlineListProps['onLocateIndexChanged'] = (index) => {
    headerRef.current?.setLocateActive(index >= 0)
  }

  const header = useMemo(() => <Header ref={headerRef} componentId={componentId} info={info} onPlayAll={handlePlayAll} onCollect={handleCollectList} onLocate={handleLocate} />, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps

  return <OnlineList
    ref={listRef}
    onPlayList={handlePlayList}
    onLoadMore={handleLoadMore}
    ListHeaderComponent={header}
    onLocateIndexChanged={handleLocateIndexChanged}
  />
})
