import { memo, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'

import SubTitle from '../../components/SubTitle'
import CheckBox from '@/components/common/CheckBox'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'

const DIRECT_IDS = [
  'nav_search',
  'nav_shuage',
  'nav_songlist',
  'nav_top',
  'nav_love',
  'nav_setting',
] as const

const useActive = (id: string) => {
  const directPage = useSettingValue('home.directPage')
  const isActive = useMemo(() => directPage == id, [directPage, id])
  return isActive
}

const Item = ({ id, label }: { id: typeof DIRECT_IDS[number], label: string }) => {
  const isActive = useActive(id)
  // 与「导航、收藏列表弹出方向」同级同样式：点击已选中项取消选择（恢复未设置）
  return (
    <CheckBox
      marginRight={8}
      check={isActive}
      label={label}
      onChange={checked => { updateSetting({ 'home.directPage': checked ? id : '' }) }}
      need
    />
  )
}

// 主页按钮直达：单选，横排自动换行（约两行），样式对齐导航弹出方向设置
export default memo(() => {
  const t = useI18n()

  const list = useMemo(() => {
    return DIRECT_IDS.map(id => ({ id, label: t(id) }))
  }, [t])

  return (
    <SubTitle title={t('setting_home_direct')}>
      <View style={styles.list}>
        {
          list.map(({ id, label }) => <Item key={id} id={id} label={label} />)
        }
      </View>
    </SubTitle>
  )
})

const styles = StyleSheet.create({
  list: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
})
