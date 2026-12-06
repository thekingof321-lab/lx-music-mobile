package cn.toside.music.mobile.soundeffect;

import android.os.Handler;
import android.os.Looper;

/**
 * 播放器桥：RNTP 的 LocalPlayback 通过反射把 audioSessionId 推到这里，并注册一个
 * Runnable 播放器更新器；SoundEffectModule 直接读/写静态字段，避免对 RNTP 内部类做
 * 反射（release 混淆下不可靠）。本类被 proguard keep，字段名恒定。
 *
 * aux 混响与音调升降必须作用在 ExoPlayer 实例上（setAuxEffectInfo / PlaybackParameters），
 * 因此这里保存静态请求参数，由 LocalPlayback 注册的 updater 统一应用。
 */
public class SoundEffectBridge {
  public interface Listener {
    void onAudioSessionChanged(int sessionId);
  }

  private static volatile int audioSessionId = 0;
  private static volatile Listener listener;
  private static final Handler mainHandler = new Handler(Looper.getMainLooper());

  // === 播放器侧参数（由 LocalPlayback 读取并应用）===
  /** 辅助混响效果 id，0 表示不挂载 */
  public static volatile int auxEffectId = 0;
  /** 辅助混响发送电平 0~1（环境音效增益） */
  public static volatile float auxSendLevel = 0f;
  /** 音调 0.5~2.0，1.0 = 原调 */
  public static volatile float pitch = 1.0f;
  /** LocalPlayback 注册的播放器状态更新器 */
  private static volatile Runnable playerUpdater;

  public static void setAudioSessionId(int id) {
    if (id <= 0) return;
    boolean changed = id != audioSessionId;
    audioSessionId = id;
    if (changed) {
      Listener l = listener;
      if (l != null) mainHandler.post(() -> {
        Listener ll = listener;
        if (ll != null) ll.onAudioSessionChanged(id);
      });
    }
  }

  public static int getAudioSessionId() {
    return audioSessionId;
  }

  public static void setListener(Listener l) {
    listener = l;
  }

  public static void setPlayerUpdater(Runnable r) {
    playerUpdater = r;
    // 注册时立即把当前参数同步一次（播放器可能已经初始化完成）
    if (r != null) requestPlayerUpdate();
  }

  private static void requestPlayerUpdate() {
    Runnable r = playerUpdater;
    if (r != null) mainHandler.post(r);
  }

  public static void setAuxEffect(int effectId, float sendLevel) {
    auxEffectId = effectId;
    auxSendLevel = sendLevel;
    requestPlayerUpdate();
  }

  public static void clearAuxEffect() {
    auxEffectId = 0;
    auxSendLevel = 0f;
    requestPlayerUpdate();
  }

  public static void setPitch(float p) {
    pitch = p;
    requestPlayerUpdate();
  }
}
