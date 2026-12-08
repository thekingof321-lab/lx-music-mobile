// 推荐音源清单：18 条内置音源已移除（2026-12-08）。
// 保留类型与空数组，避免相关页面导入报错；用户仍可自行导入自定义音源。

export type SourceTier = "premium" | "backup"

export interface RecommendedSourceItem {
  id: string
  name: string
  desc: string
  tier: SourceTier
  asset: string
  main?: boolean
  note?: string
}

export const BUILTIN_SCRIPT_DIR = "script/sources"

export const getBuiltinAssetPath = (item: RecommendedSourceItem) => `${BUILTIN_SCRIPT_DIR}/${item.asset}`

export const tierLabel = (tier: SourceTier) => tier == "premium" ? "优质档" : "备用档"

export const recommendedSources: RecommendedSourceItem[] = []
