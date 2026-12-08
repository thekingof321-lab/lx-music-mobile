package cn.toside.music.mobile.lockscreen;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;

import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableMap;
import com.guichaguri.trackplayer.service.metadata.LockScreenExtra;

/** JS → 原生状态桥 + 锁屏卡片显示控制 */
public class LockScreenModule extends ReactContextBaseJavaModule {
  private static final String TAG = "LockScreenModule";
  private final ReactApplicationContext reactContext;
  private final Handler mainHandler = new Handler(Looper.getMainLooper());
  private BroadcastReceiver screenReceiver;
  private BroadcastReceiver loveReceiver;
  private boolean receiverRegistered = false;
  // 第66轮：与设置默认值一致（common.lockScreenPlayer 默认 true）。
  // 原默认 false 会导致 JS setEnabled(true) 未及时到达时，SCREEN_ON 路径被 !enabled 静默跳过。
  private boolean enabled = true;

  LockScreenModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.reactContext = reactContext;
    LockScreenState.get().attach(reactContext);
    // 第66轮：接收器在模块构造时就注册，不再依赖 JS setEnabled 的调用时机
    registerReceiver();
  }

  @Override
  public String getName() { return "LockScreenModule"; }

  /** JS 每次状态变化时推全量字段（缺失字段保持原值） */
  @ReactMethod
  public void updateState(ReadableMap state) {
    LockScreenState s = LockScreenState.get();
    if (state.hasKey("title")) s.title = value(state, "title", "");
    if (state.hasKey("artist")) s.artist = value(state, "artist", "");
    if (state.hasKey("artwork")) s.artwork = value(state, "artwork", "");
    if (state.hasKey("lyric")) s.lyric = value(state, "lyric", "");
    if (state.hasKey("position")) s.position = (long) state.getDouble("position");
    if (state.hasKey("duration")) s.duration = (long) state.getDouble("duration");
    if (state.hasKey("isPlaying")) s.isPlaying = state.getBoolean("isPlaying");
    if (state.hasKey("hasTrack")) s.hasTrack = state.getBoolean("hasTrack");
    if (state.hasKey("isLoved")) s.isLoved = state.getBoolean("isLoved");
    s.positionAt = System.currentTimeMillis();
    // 第67轮：把收藏状态同步给通知按钮（空心 ↔ 实心）
    LockScreenExtra.setLoved(s.isLoved);
    LockScreenPlayerActivity activity = s.getActivity();
    if (activity != null) activity.refresh();
  }

  private static String value(ReadableMap map, String key, String def) {
    try {
      return map.isNull(key) ? def : map.getString(key);
    } catch (Exception e) {
      return def;
    }
  }

  /** 是否启用锁屏卡片（设置开关，默认由 JS 决定何时打开） */
  @ReactMethod
  public void setEnabled(boolean enabled) {
    this.enabled = enabled;
    // 第75轮：真正接上设置开关——切媒体通知的锁屏可见性。
    // PUBLIC=亮屏未解锁时显示卡片；SECRET=锁屏不显示，但下拉通知栏不受影响。
    LockScreenExtra.setLockScreenVisible(enabled);
    // 第66轮：接收器已常驻注册，这里只切换状态；关闭时立即隐藏遗留 Activity
    if (!enabled) hide();
  }

  @ReactMethod
  public void show() { showIfPossible(true, true); }

  @ReactMethod
  public void hide() { hideActivity(); }

  @ReactMethod
  public void canDrawOverlays(Promise promise) {
    promise.resolve(Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(reactContext));
  }

  // NativeEventEmitter 需要这两个方法才能注册（LyricModule 同款写法）
  @ReactMethod
  public void addListener(String eventName) { }

  @ReactMethod
  public void removeListeners(Integer count) { }

  private void registerReceiver() {
    if (receiverRegistered) return;
    screenReceiver = new BroadcastReceiver() {
      @Override
      public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (Intent.ACTION_SCREEN_ON.equals(action)) {
          // 第68轮：卡片已改为「自定义通知布局」承载，锁屏点亮时由通知自己显示，
          // 不再从 SCREEN_ON 启动 Activity（原逻辑会在用户点亮屏幕打开 App 时误弹）。
        } else if (Intent.ACTION_SCREEN_OFF.equals(action) || Intent.ACTION_USER_PRESENT.equals(action)) {
          hideActivity();
        }
      }
    };
    IntentFilter filter = new IntentFilter();
    filter.addAction(Intent.ACTION_SCREEN_ON);
    filter.addAction(Intent.ACTION_SCREEN_OFF);
    filter.addAction(Intent.ACTION_USER_PRESENT);
    try {
      // 第66轮：用应用级 context 注册，避免 ReactContext 重建导致接收器失效
      reactContext.getApplicationContext().registerReceiver(screenReceiver, filter);
      receiverRegistered = true;
      Log.d(TAG, "registerReceiver: ok");
    } catch (Exception e) {
      Log.e(TAG, "registerReceiver: " + e.getMessage());
    }

    // 第67轮：锁屏通知的「收藏」按钮（RNTP 通知第 5 个按钮）走广播回传，
    // 这里转成 JS 事件，复用 JS 侧已实现的 collectMusic / uncollectMusic。
    loveReceiver = new BroadcastReceiver() {
      @Override
      public void onReceive(Context context, Intent intent) {
        LockScreenState.get().emitLove();
      }
    };
    try {
      reactContext.getApplicationContext().registerReceiver(
        loveReceiver, new IntentFilter(LockScreenExtra.ACTION_LOVE));
    } catch (Exception e) {
      Log.e(TAG, "registerLoveReceiver: " + e.getMessage());
    }
  }

  /**
   * @param force      true=忽略 enabled（JS 主动调用），false=要求开关已开（SCREEN_ON）
   * @param allowInApp true=允许在应用内也弹出（JS force 场景），false=仅锁屏时弹
   */
  private void showIfPossible(boolean force, boolean allowInApp) {
    if (!enabled && !force) return;
    LockScreenState s = LockScreenState.get();
    if (!s.hasTrack) return;
    if (s.getActivity() != null) return;
    // 第66轮：不再用 isKeyguardLocked() 判断——SCREEN_ON 广播发出瞬间 keyguard 状态
    // 尚未就绪，会误判为"未锁屏"而静默跳过（这正是熄屏点亮只看到老通知的根因）。
    // SCREEN_ON 路径信号本身已代表"从熄屏点亮"，无需再查 keyguard。
    // SCREEN_ON 路径用 allowInApp=false：若 Activity 已存在则不重复，避免应用内误弹。
    try {
      Intent intent = new Intent(reactContext, LockScreenPlayerActivity.class);
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
      reactContext.startActivity(intent);
      Log.d(TAG, "startActivity: ok (force=" + force + ", allowInApp=" + allowInApp + ")");
    } catch (Exception e) {
      Log.e(TAG, "startActivity: " + e.getMessage() + " (可能需要后台启动Activity权限)");
    }
  }

  static void hideActivity() {
    LockScreenPlayerActivity activity = LockScreenState.get().getActivity();
    if (activity != null) activity.finishSafely();
  }
}
