import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import OnlineList, { type OnlineListType, type OnlineListProps } from '@/components/OnlineList'
import musicSdk from '@/utils/musicSdk'
import { handlePlay } from './listAction'
import Header, { type HeaderType } from './Header'
import type { AlbumDetailInfo } from './index'

export interface MusicListProps {
  componentId: string
  info: AlbumDetailInfo
}

export interface MusicListType {
  loadList: (info: AlbumDetailInfo) => void
}

export default forwardRef<MusicListType, MusicListProps>(({ componentId, info }, ref) => {
  const listRef = useRef<OnlineListType>(null)
  const headerRef = useRef<HeaderType>(null)
  const isUnmountedRef = useRef(false)
  const listDataRef = useRef<LX.Music.MusicInfoOnline[]>([])
  const infoRef = useRef<AlbumDetailInfo>(info)

  useImperativeHandle(ref, () => ({
    loadList(newInfo) {
      infoRef.current = newInfo
      listRef.current?.setList([])
      listRef.current?.setStatus('loading')
      headerRef.current?.setInfo({
        name: newInfo.name,
        author: newInfo.author,
        desc: '',
        imgUrl: newInfo.img,
      })
      void musicSdk.kg.album.getAlbumDetail(String(newInfo.id), 1, 300).then((detail) => {
        if (isUnmountedRef.current) return
        listDataRef.current = detail.list
        requestAnimationFrame(() => {
          headerRef.current?.setInfo({
            name: detail.info.name || newInfo.name,
            author: detail.info.author || newInfo.author,
            desc: detail.info.desc || '',
            imgUrl: detail.info.img || newInfo.img,
          })
          listRef.current?.setList(detail.list)
          listRef.current?.setStatus('end')
        })
      }).catch(() => {
        if (isUnmountedRef.current) return
        listRef.current?.setStatus('error')
      })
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

  const header = useMemo(() => <Header ref={headerRef} componentId={componentId} info={info} onPlayAll={handlePlayAll} />, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps

  return <OnlineList
    ref={listRef}
    onPlayList={handlePlayList}
    ListHeaderComponent={header}
  />
})
