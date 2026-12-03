import { useEffect, useRef } from 'react'

import MusicList, { type MusicListType } from './MusicList'
import PageContent from '@/components/PageContent'
import StatusBar from '@/components/common/StatusBar'
import { setComponentId } from '@/core/common'
import { COMPONENT_IDS } from '@/config/constant'
import PlayerBar from '@/components/player/PlayerBar'

export interface SingerDetailInfo {
  singerid: string | number
  name: string
}

export default ({ componentId, info }: { componentId: string, info: SingerDetailInfo }) => {
  const musicListRef = useRef<MusicListType>(null)

  useEffect(() => {
    setComponentId(COMPONENT_IDS.singerDetail, componentId)
    musicListRef.current?.loadList(info)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <PageContent>
      <StatusBar />
      <MusicList ref={musicListRef} componentId={componentId} info={info} />
      <PlayerBar />
    </PageContent>
  )
}
