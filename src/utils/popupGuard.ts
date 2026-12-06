// 弹窗打开守卫：任一 Modal（弹窗）打开时，播放详情页的手势（下滑返回等）必须让位。
// 部分机型 transparent Modal 存在触摸穿透，弹窗内的滚动/滚轮手势会被详情页
// PanResponder 抢走，表现为「在弹窗内滑动时背景详情页跟着动、滚轮滚不动」。
let openCount = 0

export const markPopupOpen = () => {
  openCount++
}

export const markPopupClose = () => {
  openCount = Math.max(0, openCount - 1)
}

export const isAnyPopupOpen = () => openCount > 0
