package cn.toside.music.mobile;

import android.view.MotionEvent;

import com.reactnativenavigation.NavigationActivity;

public class MainActivity extends NavigationActivity {

  // ===== 第59轮：静置 / 息屏回来后「第一次点击没反应，必须上下拖一下才恢复」=====
  // 原因：App 静置或窗口失去焦点时，Android 可能不给正在进行的触摸序列补发
  // ACTION_CANCEL。ReactScrollView / FlatList 内部会停在「mIsTouching = true」的
  // 中间状态：之后每个 ACTION_DOWN 都被它当成「可能是一次滚动」而拦截，
  // 子 View（歌曲行、按钮）永远收不到 onPress —— 表现就是点什么都没反应。
  // 而上下拖动是一次完整的 DOWN/MOVE/UP，结束时把 mIsTouching 复位，于是又正常了。
  //
  // 修法：窗口重新获得焦点 / onResume 之后，等第一个 ACTION_DOWN 到来时，
  // 先给视图树补发一个「合成 ACTION_CANCEL」清掉上一次残留的手势状态，
  // 再正常分发这次真实 DOWN。用户的这一下点击不会被丢掉。
  private boolean needTouchReset = false;

  @Override
  protected void onResume() {
    super.onResume();
    needTouchReset = true;
  }

  @Override
  public void onWindowFocusChanged(boolean hasFocus) {
    super.onWindowFocusChanged(hasFocus);
    if (hasFocus) needTouchReset = true;
  }

  @Override
  public boolean dispatchTouchEvent(MotionEvent ev) {
    if (needTouchReset && ev.getActionMasked() == MotionEvent.ACTION_DOWN) {
      needTouchReset = false;
      try {
        MotionEvent cancel = MotionEvent.obtain(ev);
        cancel.setAction(MotionEvent.ACTION_CANCEL);
        super.dispatchTouchEvent(cancel);
        cancel.recycle();
      } catch (Throwable ignored) {
        // 复位失败不影响正常分发
      }
    }
    return super.dispatchTouchEvent(ev);
  }
}
