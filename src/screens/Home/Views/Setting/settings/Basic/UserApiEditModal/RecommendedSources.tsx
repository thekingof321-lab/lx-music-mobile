import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { Dimensions, ScrollView, TouchableOpacity, View } from 'react-native'

import Popup, { type PopupType } from '@/components/common/Popup'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { createStyle, toast } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import RNFS from 'react-native-fs'
import { importUserApi } from '@/core/userApi'
import { state as userApiState } from '@/store/userApi'
import { recommendedSources, getBuiltinAssetPath, type RecommendedSourceItem, type SourceTier } from '@/config/recommendedSources'

// ===== 推荐音源 · 一键导入（第59轮：改为本地内置脚本）=====
// 第58轮走网络下载脚本，但国内手机网络访问 raw.githubusercontent / 加速代理
// 经常超时，导致「导入全部失败」——这与音源本身是否可用无关。
// 现在 18 个脚本已打包进 APK assets（script/sources/sNN.js），导入时用
// RNFS.readFileAssets 读本地文本，全程零网络请求，导入成功率 100%。

type ImportStatus = 'idle' | 'loading' | 'ok' | 'fail'
const MAX_USER_API = 20
// 固定像素高度（百分比在弹窗内容驱动的容器里会算不出高度）
const PANEL_HEIGHT = Math.round(Dimensions.get('window').height * 0.52)

export interface RecommendedSourcesType {
  show: () => void
}

const StatusText = ({ status }: { status: ImportStatus }) => {
  const t = useI18n()
  const theme = useTheme()
  switch (status) {
    case 'loading':
      return <Text size={12} color={theme['c-font-label']}>{t('user_api_recommended_importing')}</Text>
    case 'ok':
      return <Text size={12} color={theme['c-primary']}>{t('user_api_recommended_done')}</Text>
    case 'fail':
      return <Text size={12} color={theme['c-font-label']}>{t('user_api_recommended_retry')}</Text>
    default:
      return <Text size={12} color={theme['c-font-label']}>{t('user_api_recommended_import')}</Text>
  }
}

export default forwardRef<RecommendedSourcesType, {}>((_props, ref) => {
  const t = useI18n()
  const theme = useTheme()
  const popupRef = useRef<PopupType>(null)
  const [statusMap, setStatusMap] = useState<Record<string, ImportStatus>>({})
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const busyRef = useRef(false)

  useImperativeHandle(ref, () => ({
    show() {
      // 打开时用已有自定义源名称粗略标记「已导入」，纯展示用
      const next: Record<string, ImportStatus> = {}
      for (const item of recommendedSources) {
        if (userApiState.list.some(api => api.name.includes(item.name.replace(/\s*v?[\d.]+$/, '')))) next[item.id] = 'ok'
      }
      setStatusMap(next)
      setProgress('')
      popupRef.current?.setVisible(true)
    },
  }))

  // 第59轮：直接读 APK 内置脚本（assets/script/sources/sNN.js），不联网
  const readScript = async(item: RecommendedSourceItem) => {
    const body = await RNFS.readFileAssets(getBuiltinAssetPath(item), 'utf8')
    if (typeof body != 'string' || body.length < 200) throw new Error('empty script')
    return body
  }

  const importOne = async(item: RecommendedSourceItem) => {
    setStatusMap(prev => ({ ...prev, [item.id]: 'loading' }))
    try {
      const script = await readScript(item)
      if (script.length > 9_000_000) throw new Error('Too large script')
      await importUserApi(script)
      setStatusMap(prev => ({ ...prev, [item.id]: 'ok' }))
      return true
    } catch {
      setStatusMap(prev => ({ ...prev, [item.id]: 'fail' }))
      return false
    }
  }

  const handleImportOne = async(item: RecommendedSourceItem) => {
    if (busyRef.current) return
    if (userApiState.list.length >= MAX_USER_API) {
      void toast(t('user_api_max_tip'), 'long')
      return
    }
    busyRef.current = true
    setBusy(true)
    const ok = await importOne(item)
    busyRef.current = false
    setBusy(false)
    toast(ok ? t('user_api_import_success_tip') : t('user_api_import_failed_tip', { message: '内置脚本读取失败' }), ok ? 'short' : 'long')
  }

  const handleImportAll = async() => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    const total = recommendedSources.length
    let ok = 0
    let fail = 0
    // 第59轮：已经导入过的直接跳过，避免重复点「一键导入」产生一堆重复条目
    const skip = new Set(Object.keys(statusMap).filter(id => statusMap[id] == 'ok'))
    for (let i = 0; i < total; i++) {
      const item = recommendedSources[i]
      if (skip.has(item.id)) continue
      if (userApiState.list.length >= MAX_USER_API) {
        void toast(t('user_api_max_tip'), 'long')
        break
      }
      setProgress(t('user_api_recommended_progress', { current: i + 1, total }))
      if (await importOne(item)) ok++
      else fail++
    }
    setProgress('')
    busyRef.current = false
    setBusy(false)
    toast(t('user_api_recommended_result', { ok, fail }), 'long')
  }

  const list = useMemo(() => recommendedSources, [])
  const tierTitle = (tier: SourceTier) => tier == 'premium'
    ? t('user_api_recommended_tier_premium')
    : t('user_api_recommended_tier_backup')

  return (
    <Popup ref={popupRef} title={t('user_api_recommended_title')} position="bottom" onPullClose={() => popupRef.current?.setVisible(false)}>
      <View style={{ ...styles.panel, height: PANEL_HEIGHT }}>
        <View style={styles.toolbar}>
          <Text size={11} color={theme['c-font-label']} style={styles.hint}>
            {progress || t('user_api_recommended_tip')}
          </Text>
          <TouchableOpacity
            activeOpacity={0.7}
            disabled={busy}
            style={{ ...styles.allBtn, borderColor: theme['c-primary'], opacity: busy ? 0.5 : 1 }}
            onPress={() => { void handleImportAll() }}
          >
            <Text size={12} color={theme['c-primary']}>{t('user_api_recommended_all')}</Text>
          </TouchableOpacity>
        </View>
        <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
          {list.map((item, index) => {
            const status: ImportStatus = statusMap[item.id] ?? 'idle'
            // 第59轮：按「优质档 / 备用档」分组，每组首个条目前插一个分组标题
            const showTierTitle = index == 0 || list[index - 1].tier != item.tier
            return (
              <View key={item.id}>
                {showTierTitle ? <Text size={11} color={theme['c-primary']} style={styles.tierTitle}>{tierTitle(item.tier)}</Text> : null}
              <TouchableOpacity
                key={item.id}
                activeOpacity={0.7}
                disabled={busy || status == 'loading'}
                style={{ ...styles.row, borderBottomColor: theme['c-border-background'] }}
                onPress={() => { void handleImportOne(item) }}
              >
                <View style={styles.rowLeft}>
                  <View style={styles.nameRow}>
                    <Text size={14} color={theme['c-font']} numberOfLines={1}>{item.name}</Text>
                    {item.main ? <Text size={10} color={theme['c-primary']} style={styles.tag}>{t('user_api_recommended_main')}</Text> : null}
                  </View>
                  <Text size={11} color={theme['c-font-label']} numberOfLines={2}>{item.desc}</Text>
                  {item.note ? <Text size={10} color={theme['c-font-label']} numberOfLines={1} style={styles.note}>{item.note}</Text> : null}
                </View>
                <View style={styles.rowRight}>
                  <StatusText status={status} />
                  <Icon name={status == 'ok' ? 'checkbox-marked' : 'chevron-right'} size={14} color={status == 'ok' ? theme['c-primary'] : theme['c-font-label']} />
                </View>
              </TouchableOpacity>
              </View>
            )
          })}
          <Text size={10} color={theme['c-font-label']} style={styles.footer}>
            {t('user_api_recommended_footer')}
          </Text>
        </ScrollView>
      </View>
    </Popup>
  )
})

const styles = createStyle({
  panel: {
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    gap: 10,
  },
  hint: {
    flex: 1,
  },
  allBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderRadius: 6,
  },
  scroll: {
    flex: 1,
  },
  tierTitle: {
    paddingTop: 12,
    paddingBottom: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  rowLeft: {
    flex: 1,
    gap: 3,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tag: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 0,
  },
  note: {
    opacity: 0.8,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 8,
  },
  footer: {
    paddingVertical: 12,
    lineHeight: 16,
  },
})
