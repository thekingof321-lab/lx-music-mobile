import { NativeModules } from 'react-native'

const { UtilsModule } = NativeModules

/** MV 页竖屏锁定（第54轮）：MV 页禁止自动旋转横屏——
 *  竖屏下播放条永远适配屏宽，不再出现「旋转后播放条超出屏幕」。 */
export const lockPortrait = () => {
  try {
    UtilsModule.setScreenOrientation(true)
  } catch {}
}

/** 恢复跟随系统方向（离开 MV 视图时调用） */
export const unlockOrientation = () => {
  try {
    UtilsModule.setScreenOrientation(false)
  } catch {}
}
