package cn.toside.music.mobile.lockscreen;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;

/**
 * 锁屏卡片状态单例（第64轮）
 *
 * 设计：JS 侧通过 LockScreenModule.updateState() 把当前歌曲信息写进来；
 * 原生 Activity 只负责渲染，不自己解析歌词 / 不直接碰 RNTP 内部，
 * 这样和 JS 侧的列表逻辑（稍后播放、收藏、拉黑）始终保持一致。
 */
public final class LockScreenState {
  private static final LockScreenState INSTANCE = new LockScreenState();

  public String title = "";
  public String artist = "";
  public String artwork = "";
  public String lyric = "";
  public long position = 0;     // 秒
  public long duration = 0;     // 秒
  public long positionAt = 0;   // 上次收到 position 的墙上时间，原生本地走进度用
  public boolean isPlaying = false;
  public boolean hasTrack = false;
  public boolean isLoved = false;

  private ReactApplicationContext reactContext = null;
  private LockScreenPlayerActivity activity = null;

  public static LockScreenState get() { return INSTANCE; }

  public void attach(ReactApplicationContext ctx) { this.reactContext = ctx; }

  public void setActivity(LockScreenPlayerActivity a) { this.activity = a; }
  public LockScreenPlayerActivity getActivity() { return activity; }

  /** 当前进度：以 JS 推送的基准 + 本地流逝时间估算，避免锁屏时 JS 被冻结导致进度条不动 */
  public long getPositionNow() {
    long base = position;
    if (isPlaying && positionAt > 0) base += (System.currentTimeMillis() - positionAt) / 1000;
    if (duration > 0 && base > duration) base = duration;
    return Math.max(0, base);
  }

  private void emit(String event, WritableMap params) {
    ReactApplicationContext ctx = reactContext;
    if (ctx == null) return;
    try {
      ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class).emit(event, params);
    } catch (Exception ignored) {
      // JS 线程可能还没起来（冷启动），忽略即可
    }
  }

  /** 收藏按钮：JS 侧执行 collectMusic / uncollectMusic */
  public void emitLove() { emit("lockscreen-action", Arguments.createMap()); }

  /** 进度拖动：JS 侧走 app_event.setProgress → TrackPlayer.seekTo */
  public void emitSeek(int positionSec) {
    WritableMap params = Arguments.createMap();
    params.putInt("position", positionSec);
    emit("lockscreen-seek", params);
  }
}
