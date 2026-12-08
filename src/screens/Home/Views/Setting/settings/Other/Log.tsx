import { memo, useRef, useState, useEffect } from 'react'
import { TouchableOpacity, View } from 'react-native'
import Clipboard from '@react-native-clipboard/clipboard'
import { getLogs, clearLogs, setLogEnabled } from '@/utils/log'
// import { gzip, ungzip } from 'pako'

import SubTitle from '../../components/SubTitle'
import Button from '../../components/Button'
import { createStyle, toast } from '@/utils/tools'
import ConfirmAlert, { type ConfirmAlertType } from '@/components/common/ConfirmAlert'
import CheckBoxItem from '../../components/CheckBoxItem'
import { useI18n } from '@/lang'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const alertRef = useRef<ConfirmAlertType>(null)
  const [logText, setLogText] = useState('')
  const isUnmountedRef = useRef(true)
  const [isEnableSyncErrorLog, setIsEnableSyncErrorLog] = useState(global.lx.isEnableSyncLog)
  const [isEnableUserApiLog, setIsEnableUserApiLog] = useState(global.lx.isEnableUserApiLog)
  // 第58轮：运行日志总开关（关闭后完全不写盘，文件上限 512KB 自动滚动清理）
  const isSaveLog = useSettingValue('common.isSaveLog')
  const handleSetIsSaveLog = (enable: boolean) => {
    setLogEnabled(enable)
    updateSetting({ 'common.isSaveLog': enable })
  }

  /** 读取并整理日志文本（最新在最上） */
  const formatLogs = (log: string) => {
    const logArr = log.split(/^----lx log----\n|\n----lx log----\n|\n----lx log----$/)
    logArr.reverse()
    return logArr.join('\n\n').replace(/^\n+|\n+$/, '')
  }

  const getErrorLog = () => {
    void getLogs().then(log => {
      if (isUnmountedRef.current) return
      setLogText(formatLogs(log))
    })
  }

  const openLogModal = () => {
    getErrorLog()
    alertRef.current?.setVisible(true)
  }

  const handleCleanLog = () => {
    void clearLogs().then(() => {
      toast(t('setting_other_log_tip_clean_success'))
      getErrorLog()
    })
  }

  // 第55轮：一键复制日志——避免用户逐行选中文本。直接读文件，不依赖弹窗是否已打开
  const handleCopyLog = () => {
    void getLogs().then(log => {
      const text = formatLogs(log)
      if (!text) return
      Clipboard.setString(text)
      setLogText(text)
      toast(t('setting_other_log_tip_copy_success'))
    })
  }

  const handleSetEnableSyncErrorLog = (enable: boolean) => {
    setIsEnableSyncErrorLog(enable)
    global.lx.isEnableSyncLog = enable
  }

  const handleSetEnableUserApiLog = (enable: boolean) => {
    setIsEnableUserApiLog(enable)
    global.lx.isEnableUserApiLog = enable
  }


  useEffect(() => {
    isUnmountedRef.current = false
    return () => {
      isUnmountedRef.current = true
    }
  }, [])

  return (
    <>
      <SubTitle title={t('setting_other_log')}>
        <View style={styles.checkBox}>
          <CheckBoxItem check={isSaveLog} label={t('setting_other_log_save_log')} onChange={handleSetIsSaveLog} />
          <CheckBoxItem check={isEnableSyncErrorLog} label={t('setting_other_log_sync_log')} onChange={handleSetEnableSyncErrorLog} />
          <CheckBoxItem check={isEnableUserApiLog} label={t('setting_other_log_user_api_log')} onChange={handleSetEnableUserApiLog} />
        </View>
        <View style={styles.btn}>
          <Button onPress={openLogModal}>{t('setting_other_log_btn_show')}</Button>
          <Button onPress={handleCopyLog}>{t('setting_other_log_btn_copy')}</Button>
        </View>
      </SubTitle>
      <ConfirmAlert
        ref={alertRef}
        cancelText={t('setting_other_log_btn_hide')}
        confirmText={t('setting_other_log_btn_clean')}
        onConfirm={handleCleanLog}
        showConfirm={!!logText}
        reverseBtn={true}
        >
        <View onStartShouldSetResponder={() => true}>
          {logText
            ? (
              <>
                <TouchableOpacity activeOpacity={0.7} style={styles.copyBtn} onPress={handleCopyLog}>
                  <Text size={13} color={theme['c-primary']}>{t('setting_other_log_btn_copy')}</Text>
                </TouchableOpacity>
                <Text selectable size={13}>{ logText }</Text>
              </>
            )
            : <Text size={13}>{t('setting_other_log_tip_null')}</Text>}
        </View>
      </ConfirmAlert>
    </>
  )
})

const styles = createStyle({
  checkBox: {
    // paddingTop: 10,
    paddingBottom: 15,
    marginLeft: -25,
  },
  btn: {
    flexDirection: 'row',
  },
  copyBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginBottom: 10,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(128,128,128,0.4)',
  },
})
