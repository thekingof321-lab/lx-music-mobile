import { memo, useRef, useState } from 'react'
import { View } from 'react-native'

import SubTitle from '../../components/SubTitle'
import Button from '../../components/Button'
import ChoosePath, { type ChoosePathType } from '@/components/common/ChoosePath'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'
import { DEFAULT_DOWNLOAD_PATH } from '@/core/download'

/** 下载目录（第54轮）：歌曲右键菜单「下载」的保存位置。
 *  默认 Download/LindaMusic；点「选择目录」用目录选择器改。 */
export default memo(() => {
  const theme = useTheme()
  const path = useSettingValue('common.downloadPath')
  const choosePathRef = useRef<ChoosePathType>(null)
  const [tip, setTip] = useState('')

  return (
    <SubTitle title="下载目录">
      <Text size={12} color={theme['c-500']} style={styles.path} numberOfLines={2}>
        {`当前：${path || DEFAULT_DOWNLOAD_PATH}${tip ? `\n${tip}` : ''}`}
      </Text>
      <View style={styles.btns}>
        <Button onPress={() => { choosePathRef.current?.show({ title: '选择下载目录', dirOnly: true }) }}>选择目录</Button>
        <Button onPress={() => {
          updateSetting({ 'common.downloadPath': '' })
          setTip('')
        }}>恢复默认</Button>
      </View>
      <ChoosePath ref={choosePathRef} onConfirm={path => {
        updateSetting({ 'common.downloadPath': path })
        setTip('已保存，之后的下载将存到该目录')
      }} />
    </SubTitle>
  )
})

const styles = createStyle({
  path: {
    marginBottom: 10,
    marginTop: -6,
  },
  btns: {
    flexDirection: 'row',
    marginBottom: 6,
  },
})
