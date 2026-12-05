package cn.toside.music.mobile.soundeffect;

import android.os.Handler;
import android.os.Looper;

/**
 * 播放器音频会话桥：RNTP 的 LocalPlayback 通过反射把 audioSessionId 推到这里，
 * SoundEffectModule 直接读静态字段，避免对 RNTP 内部类做反射（release 混淆下不可靠）。
 * 本类被 proguard keep，字段名恒定。
 */
public class SoundEffectBridge {
  public interface Listener {
    void onAudioSessionChanged(int sessionId);
  }

  private static volatile int audioSessionId = 0;
  private static volatile Listener listener;
  private static final Handler mainHandler = new Handler(Looper.getMainLooper());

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
}
