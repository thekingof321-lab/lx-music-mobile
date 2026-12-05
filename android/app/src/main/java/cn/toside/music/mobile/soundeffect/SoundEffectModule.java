package cn.toside.music.mobile.soundeffect;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.media.audiofx.BassBoost;
import android.media.audiofx.Equalizer;
import android.media.audiofx.LoudnessEnhancer;
import android.media.audiofx.PresetReverb;
import android.media.audiofx.Virtualizer;
import android.os.IBinder;
import android.util.Log;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;

/**
 * 音效模块：把 Android 系统级音效挂到 react-native-track-player 的音频会话上。
 * 通过反射取得 RNTP 服务的 playback.player，避免直接依赖库内部类型。
 */
public class SoundEffectModule extends ReactContextBaseJavaModule {
  private static final String TAG = "SoundEffectModule";
  private static final String RNTP_SERVICE = "com.guichaguri.trackplayer.service.MusicService";
  private static final String RNTP_CONNECT = "com.guichaguri.trackplayer.connect";

  private final ReactApplicationContext context;
  private IBinder binder;
  private boolean binding;
  private final List<Runnable> pending = new ArrayList<>();

  private int effectSession = -1;
  private Equalizer equalizer;
  private BassBoost bassBoost;
  private Virtualizer virtualizer;
  private PresetReverb reverb;
  private LoudnessEnhancer loudness;

  public SoundEffectModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.context = reactContext;
  }

  @Override
  public String getName() {
    return "SoundEffectModule";
  }

  private final ServiceConnection connection = new ServiceConnection() {
    @Override
    public void onServiceConnected(ComponentName name, IBinder service) {
      binder = service;
      binding = false;
      for (Runnable r : pending) r.run();
      pending.clear();
    }

    @Override
    public void onServiceDisconnected(ComponentName name) {
      binder = null;
      releaseAll();
    }
  };

  private void withBinder(Runnable task) {
    if (binder != null) {
      task.run();
      return;
    }
    pending.add(task);
    if (binding) return;
    binding = true;
    try {
      Intent intent = new Intent();
      intent.setComponent(new ComponentName(context.getPackageName(), RNTP_SERVICE));
      context.startService(intent);
      intent.setAction(RNTP_CONNECT);
      context.bindService(intent, connection, Context.BIND_AUTO_CREATE);
    } catch (Exception e) {
      binding = false;
      Log.w(TAG, "bind rntp service: " + e.getMessage());
      for (Runnable r : pending) r.run();
      pending.clear();
    }
  }

  private static Field findField(Class<?> clazz, String name) {
    Class<?> c = clazz;
    while (c != null) {
      try {
        Field f = c.getDeclaredField(name);
        f.setAccessible(true);
        return f;
      } catch (NoSuchFieldException ignored) {
        c = c.getSuperclass();
      }
    }
    return null;
  }

  /** 取得 RNTP 当前 ExoPlayer 的 audio session id，0 表示播放器尚未就绪 */
  private int getSessionId() {
    if (binder == null) return 0;
    try {
      Method getPlayback = binder.getClass().getMethod("getPlayback");
      Object playback = getPlayback.invoke(binder);
      if (playback == null) return 0;
      Field playerField = findField(playback.getClass(), "player");
      if (playerField == null) return 0;
      Object player = playerField.get(playback);
      if (player == null) return 0;
      Method getSession = player.getClass().getMethod("getAudioSessionId");
      Object result = getSession.invoke(player);
      return result instanceof Integer ? (Integer) result : 0;
    } catch (Exception e) {
      Log.w(TAG, "getSessionId: " + e.getMessage());
      return 0;
    }
  }

  private void releaseAll() {
    try { if (equalizer != null) { equalizer.release(); equalizer = null; } } catch (Exception ignored) {}
    try { if (bassBoost != null) { bassBoost.release(); bassBoost = null; } } catch (Exception ignored) {}
    try { if (virtualizer != null) { virtualizer.release(); virtualizer = null; } } catch (Exception ignored) {}
    try { if (reverb != null) { reverb.release(); reverb = null; } } catch (Exception ignored) {}
    try { if (loudness != null) { loudness.release(); loudness = null; } } catch (Exception ignored) {}
    effectSession = -1;
  }

  private boolean ensureEffects(int session) {
    if (session <= 0) return false;
    if (effectSession == session && (equalizer != null || bassBoost != null)) return true;
    releaseAll();
    effectSession = session;
    try { equalizer = new Equalizer(0, session); } catch (Exception e) { Log.w(TAG, "equalizer: " + e.getMessage()); }
    try { bassBoost = new BassBoost(0, session); } catch (Exception e) { Log.w(TAG, "bass: " + e.getMessage()); }
    try { virtualizer = new Virtualizer(0, session); } catch (Exception e) { Log.w(TAG, "virtual: " + e.getMessage()); }
    try { reverb = new PresetReverb(0, session); } catch (Exception e) { Log.w(TAG, "reverb: " + e.getMessage()); }
    try { loudness = new LoudnessEnhancer(session); } catch (Exception e) { Log.w(TAG, "loudness: " + e.getMessage()); }
    // 设备不支持 Equalizer 时也允许挂其它效果
    return effectSession == session;
  }

  private static boolean getBool(ReadableMap map, String key, boolean def) {
    return map.hasKey(key) ? map.getBoolean(key) : def;
  }

  private static int getInt(ReadableMap map, String key, int def) {
    return map.hasKey(key) ? map.getInt(key) : def;
  }

  private static short clampShort(int v, int min, int max) {
    return (short) Math.max(min, Math.min(max, v));
  }

  /** 读取设备实际支持的频段（不同手机 5 段或 10 段不等） */
  @ReactMethod
  public void getBands(Promise promise) {
    withBinder(() -> {
      try {
        int session = getSessionId();
        if (!ensureEffects(session)) {
          promise.resolve(Arguments.createArray());
          return;
        }
        WritableArray bands = Arguments.createArray();
        short count = equalizer.getNumberOfBands();
        short[] range = equalizer.getBandLevelRange();
        for (short i = 0; i < count; i++) {
          WritableMap band = Arguments.createMap();
          band.putInt("index", i);
          band.putInt("freq", equalizer.getCenterFreq(i) / 1000);
          band.putInt("min", range[0]);
          band.putInt("max", range[1]);
          band.putInt("level", equalizer.getBandLevel(i));
          bands.pushMap(band);
        }
        promise.resolve(bands);
      } catch (Exception e) {
        promise.reject("EFFECT_BANDS", e.getMessage());
      }
    });
  }

  /** 应用音效。options: enabled, eqLevels(整数数组，单位 mB), reverb, bass, virtual, loudness */
  @ReactMethod
  public void apply(ReadableMap options, Promise promise) {
    withBinder(() -> {
      try {
        boolean enabled = getBool(options, "enabled", false);
        if (!enabled) {
          releaseAll();
          promise.resolve(true);
          return;
        }
        int session = getSessionId();
        if (!ensureEffects(session)) {
          promise.resolve(false);
          return;
        }
        if (equalizer != null) {
          short count = equalizer.getNumberOfBands();
          short[] range = equalizer.getBandLevelRange();
          ReadableArray levels = options.hasKey("eqLevels") && !options.isNull("eqLevels")
            ? options.getArray("eqLevels") : null;
          for (short i = 0; i < count; i++) {
            int level = 0;
            if (levels != null && i < levels.size()) level = levels.getInt(i);
            equalizer.setBandLevel(i, clampShort(level, range[0], range[1]));
          }
          equalizer.setEnabled(true);
        }

        if (bassBoost != null) {
          // 滑条值 0-100 → setStrength 实际范围 0-1000
          int bass = getInt(options, "bass", 0);
          bassBoost.setStrength(clampShort(bass * 10, 0, 1000));
          bassBoost.setEnabled(bass > 0);
        }
        if (virtualizer != null) {
          int virtual = getInt(options, "virtual", 0);
          virtualizer.setStrength(clampShort(virtual * 10, 0, 1000));
          virtualizer.setEnabled(virtual > 0);
        }
        if (reverb != null) {
          int preset = getInt(options, "reverb", PresetReverb.PRESET_NONE);
          reverb.setPreset((short) Math.max(0, Math.min(6, preset)));
          reverb.setEnabled(preset > 0);
        }
        if (loudness != null) {
          // 0-100 → 0-3000 mB（0-30 dB）
          int gain = getInt(options, "loudness", 0);
          loudness.setTargetGain(Math.max(0, Math.min(3000, gain * 30)));
          loudness.setEnabled(gain > 0);
        }
        promise.resolve(true);
      } catch (Exception e) {
        Log.w(TAG, "apply: " + e.getMessage());
        promise.reject("EFFECT_APPLY", e.getMessage());
      }
    });
  }

  @ReactMethod
  public void reset(Promise promise) {
    releaseAll();
    promise.resolve(true);
  }
}
