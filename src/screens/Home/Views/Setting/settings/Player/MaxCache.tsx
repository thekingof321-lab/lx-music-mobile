import { memo, useMemo } from 'react'
import { View } from 'react-native'

import RNFS from 'react-native-fs'
import InputItem, { type InputItemProps } from '../../components/InputItem'
import { createStyle, toast } from '@/utils/tools'
import { useSettingValue } from '@/store/setting/hook'
import { useI18n } from '@/lang'
import { updateSetting } from '@/core/common'
import Text from '@/components/common/Text'

const MAX_SIZE = 1024 * 1024 * 1024
export default memo(() => {
  const t = useI18n()
  const cacheSize = useSettingValue('player.cacheSize')
  const setCacheSize = (size: string) => {
    updateSetting({ 'player.cacheSize': size })
  }

  const size = useMemo(() => {
    let size: number | string = parseInt(cacheSize)
    if (size == 0 || Number.isNaN(size)) size = ''
    return size.toString()
  }, [cacheSize])

  const setSize: InputItemProps['onChanged'] = (value, callback) => {
    let size: number | string = parseInt(value)
    if (Number.isNaN(size) || size < 0) size = ''
    else if (size > MAX_SIZE) size = MAX_SIZE
    size = size.toString()
    callback(size)
    if (cacheSize == size) return
    setCacheSize(size)
    toast(t('setting_play_cache_size_save_tip'))
  }

  return (
    <View style={styles.content} >
      <InputItem
        value={size}
        label={t('setting_play_cache_size')}
        onChanged={setSize}
        keyboardType="number-pad"
        placeholder={t('setting_play_cache_size_no_cache')} />
      <View style={styles.pathContent}>
        <Text style={styles.pathLabel}>歌曲缓存路径（长按文字可选择复制）</Text>
        <Text selectable style={styles.pathText}>{RNFS.DocumentDirectoryPath + '/TrackPlayer'}</Text>
        <Text style={styles.pathLabel}>提示：缓存为播放器分片文件，拉出来无法直接当完整歌曲播放；想保存歌曲请用列表里的下载功能</Text>
      </View>
    </View>
  )
})

const styles = createStyle({
  content: {
    marginTop: 10,
  },
  pathContent: {
    marginTop: 8,
    marginBottom: 4,
  },
  pathLabel: {
    fontSize: 12,
    color: 'rgba(0,0,0,0.5)',
    marginBottom: 2,
  },
  pathText: {
    fontSize: 12,
    marginBottom: 6,
  },
})

