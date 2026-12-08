import { memo, useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import SubTitle from '../../components/SubTitle'
import CheckBoxItem from '../../components/CheckBoxItem'
import Text from '@/components/common/Text'
import { LIST_IDS } from '@/config/constant'
import { getListMusics } from '@/utils/listManage'
import { updateSetting } from '@/core/common'
import { useSettingValue } from '@/store/setting/hook'

// 「我的收藏」设置（第60轮）：存放列表 + 刷歌混入开关（第65轮移除说明文字）。
// 收藏功能本体 = LOVE 列表（我的列表 → 我的收藏）。刷歌联动在 core/shuage.ts（≤5%、当日不重复）。
export default memo(() => {
  const [num, setNum] = useState(0)
  const mixEnabled = useSettingValue('common.shuageMixLove')

  useEffect(() => {
    const load = () => {
      void getListMusics(LIST_IDS.LOVE).then(list => setNum(list.length)).catch(() => {})
    }
    load()
    global.state_event.on('mylistUpdated', load)
    return () => {
      global.state_event.off('mylistUpdated', load)
    }
  }, [])

  return (
    <SubTitle title="「我的收藏」歌曲">
      <View style={styles.ruleNum}>
        <Text>歌曲数量：{num}</Text>
      </View>
      <View style={styles.checkBox}>
        <CheckBoxItem
          check={mixEnabled}
          label="刷歌时混入收藏歌曲（≤5%，当日不重复）"
          onChange={v => updateSetting({ 'common.shuageMixLove': v })}
        />
      </View>
    </SubTitle>
  )
})

const styles = StyleSheet.create({
  ruleNum: {
    marginBottom: 5,
  },
  checkBox: {
    marginTop: 6,
  },
})
