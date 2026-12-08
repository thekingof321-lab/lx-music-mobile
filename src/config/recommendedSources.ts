// 推荐音源清单（第59轮：改为「脚本内置」，导入完全不联网）
//
// 为什么改：第58轮用的是在线地址（加速站 / raw.githubusercontent.com）。
// 实测结论——raw.githubusercontent.com 在国内网络基本不可达，加速站这类代理
// 在国内手机网络下也经常超时/被劫持。脚本下载不到，导入自然失败，
// 与「源是否可用」无关。所以现在把脚本本体打包进 APK 的 assets：
//     android/app/src/main/assets/script/sources/sNN.js
// 导入时用 RNFS.readFileAssets 直接读本地文本，不再发起任何网络请求。
// 这样「能不能导入」只取决于脚本格式（addUserApi 要求以 /* 注释头开头），
// 与网络、代理、运营商完全无关。
//
// 脚本快照：2026-12-05（V261205 批次）。音源上游会变，若某源日后失效，
// 属脚本内部上游问题，需等新批次脚本；导入本身永远能成功。

export type SourceTier = 'premium' | 'backup'

export interface RecommendedSourceItem {
  /** 稳定 id（也用于「已导入」标记） */
  id: string
  /** 显示名 */
  name: string
  /** 一句话说明 */
  desc: string
  /** 分组：优质档 / 备用档 */
  tier: SourceTier
  /** 内置脚本文件名（assets/script/sources/<asset>） */
  asset: string
  /** 是否主推 */
  main?: boolean
  /** 额外提示（限流/音质要求等） */
  note?: string
}

/** 内置脚本统一放在 APK assets 的这个目录下 */
export const BUILTIN_SCRIPT_DIR = 'script/sources'

export const getBuiltinAssetPath = (item: RecommendedSourceItem) => `${BUILTIN_SCRIPT_DIR}/${item.asset}`

export const tierLabel = (tier: SourceTier) => tier == 'premium' ? '优质档' : '备用档'

export const recommendedSources: RecommendedSourceItem[] = [
  // ===== 优质档 =====
  {
    id: 'coconut',
    name: '椰子音源 春·清明',
    desc: '聚合五平台 + MF 转 LX，支持母带/全景声，可填自有 Cookie 解锁 VIP 四档',
    tier: 'premium',
    asset: 's01.js',
    main: true,
    note: '本期最强主力，服务端偶尔限速，别连续快速切歌',
  },
  {
    id: 'molan',
    name: '墨澜音乐源 v2.4.0',
    desc: '全平台 FLAC，QQ/网易/酷我/酷狗/咪咕支持母带，新增汽水音乐',
    tier: 'premium',
    asset: 's02.js',
    main: true,
    note: '可在脚本头填 Cookie 解锁高档音质',
  },
  {
    id: 'huibi',
    name: '回避聚合 V0.0.1',
    desc: '星澜 + 星海深度融合，全平台母带/全景声，智能音质降级 + 顺序回退',
    tier: 'premium',
    asset: 's03.js',
    main: true,
  },
  {
    id: 'anni',
    name: '安妮独家音源 v5',
    desc: '公益 VIP 解析接口汇总，音质覆盖到 atmos/master',
    tier: 'premium',
    asset: 's04.js',
  },
  {
    id: 'qixian',
    name: '栖弦 Dev1.1.2蛊',
    desc: '全平台多源，下载路径重写，总超时 10 秒',
    tier: 'premium',
    asset: 's05.js',
  },
  {
    id: 'helloworld_new',
    name: 'HelloWorld 中秋版',
    desc: '多线路并发，缓存 20 分钟；比上一版清单里的版本更新（260925）',
    tier: 'premium',
    asset: 's06.js',
    note: '共享卡密，音质取决于上游授权',
  },
  {
    id: 'xinghai_new',
    name: '星海音乐源 v3.2.22',
    desc: '全平台 24bit FLAC，服务端签发 token 绑定设备',
    tier: 'premium',
    asset: 's07.js',
    note: '换网需重新签发 token，QQ 部分时段不可用',
  },
  {
    id: 'jiexiang_new',
    name: '杰翔聚合音源 V2.3.0',
    desc: '多平台，本批次恢复了 QQ 支持；可填 Cookie 解锁 hires/atmos/master',
    tier: 'premium',
    asset: 's08.js',
    note: '不填 Cookie 只有 128k/320k/FLAC',
  },
  {
    id: 'dujia8',
    name: '独家音源 v8',
    desc: '服务端下发配置型，适合做备用槽位',
    tier: 'premium',
    asset: 's17.js',
  },
  {
    id: 'kulao',
    name: '裤佬SVIP v3.1.0',
    desc: 'SVIP 解析通道整合版，音质档位高',
    tier: 'premium',
    asset: 's18.js',
    note: '共享通道，批量拉取容易被掐断',
  },

  // ===== 备用档 =====
  {
    id: 'nianxin',
    name: '念心音源 v1.0.2',
    desc: '全平台 FLAC，稳定性口碑好，适合长期挂着做兜底',
    tier: 'backup',
    asset: 's09.js',
  },
  {
    id: 'qingliang_new',
    name: '轻量音源 多源并行',
    desc: '原来在用的轻量，多源并行（酷我/网易无损 + 其他 mp3），解析快',
    tier: 'backup',
    asset: 's10.js',
    note: '冷却 45 秒，别连续快速切歌',
  },
  {
    id: 'feichangdao_new',
    name: '非常刀 v5',
    desc: '聚合 ChKSz/酷我/咪咕/汽水 H5，前 3 源并发竞速',
    tier: 'backup',
    asset: 's11.js',
    note: '搜索上限 30 条、最多 3 页',
  },
  {
    id: 'suyin_new',
    name: '溯音音源 v1',
    desc: '共享 QQ Key，搜索上限 30 条',
    tier: 'backup',
    asset: 's12.js',
  },
  {
    id: 'huanyin_new',
    name: '幻音音源 v3',
    desc: '咪狗为主，搜索上限 20 条、最多 3 页',
    tier: 'backup',
    asset: 's13.js',
  },
  {
    id: 'hyw_new',
    name: 'HYWmusic 公益版',
    desc: '共享卡密，音质看卡密权限',
    tier: 'backup',
    asset: 's14.js',
    note: '429 = 请求过速，401/403 = 鉴权失败',
  },
  {
    id: 'fish_new',
    name: 'Fish 1.9.0',
    desc: '强混淆 + 并发去重，服务端控制配额',
    tier: 'backup',
    asset: 's15.js',
  },
  {
    id: 'yuningxi_new',
    name: '玉宁熙 1.2.5',
    desc: '备用槽位，公益源',
    tier: 'backup',
    asset: 's16.js',
    note: '限制最严：2 秒内最多 4 次请求，禁止批量下载',
  },
]
