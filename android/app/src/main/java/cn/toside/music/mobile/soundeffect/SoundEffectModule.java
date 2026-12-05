package cn.toside.music.mobile.soundeffect;

import android.media.audiofx.BassBoost;
import android.media.audiofx.Equalizer;
import android.media.audiofx.LoudnessEnhancer;
import android.media.audiofx.PresetReverb;
import android.media.audiofx.Virtualizer;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import androidx.annotation.NonNull;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * 音效模块：把 Android 系统级音效挂到 react-native-track-player 的音频会话上。
 * audioSessionId 由 RNTP LocalPlayback 推送到 SoundEffectBridge（不再反射 RNTP 内部类）；
 * 会话变化（换歌/音频设备切换）时自动用上次的参数重挂效果。
 */
public class SoundEffectModule extends ReactContextBaseJavaModule {
  private static final String TAG = "SoundEffectModule";

  private final ReactApplicationContext context;
  private final AtomicBoolean applying = new AtomicBoolean(false);

  private int effectSession = -1;
  private Equalizer equalizer;
  private BassBoost bassBoost;
  private Virtualizer virtualizer;
  private PresetReverb reverb;
  private LoudnessEnhancer loudness;

  // 上次成功/尝试应用的参数，会话变化时重放
  private volatile WritableMap lastOptions;
  private final Handler mainHandler = new Handler(Looper.getMainLooper());

  public SoundEffectModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.context = reactContext;
    SoundEffectBridge.setListener(sessionId -> {
      // 播放器音频会话变了：旧效果已随旧会话失效，用上次参数重挂
      WritableMap options = lastOptions;
      if (options != null) applyInternal(copy(options), null);
    });
  }

  @NonNull
  @Override
  public String getName() {
    return "SoundEffectModule";
  }

  private static WritableMap copy(ReadableMap src) {
    WritableMap dst = Arguments.createMap();
    dst.putBoolean("enabled", getBool(src, "enabled", false));
    ReadableArray levels = (src.hasKey("eqLevels") && !src.isNull("eqLevels")) ? src.getArray("eqLevels") : null;
    if (levels != null) {
      WritableArray arr = Arguments.createArray();
      for (int i = 0; i < levels.size(); i++) arr.pushInt(levels.getInt(i));
      dst.putArray("eqLevels", arr);
    } else {
      dst.putArray("eqLevels", Arguments.createArray());
    }
    dst.putInt("reverb", getInt(src, "reverb", PresetReverb.PRESET_NONE));
    dst.putInt("bass", getInt(src, "bass", 0));
    dst.putInt("virtual", getInt(src, "virtual", 0));
    dst.putInt("loudness", getInt(src, "loudness", 0));
    return dst;
  }

  /** audioSessionId 由 RNTP LocalPlayback 初始化及会话变化时推送到 SoundEffectBridge */
  private int getSessionId() {
    return SoundEffectBridge.getAudioSessionId();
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
    if (effectSession == session && (equalizer != null || bassBoost != null || loudness != null)) return true;
    releaseAll();
    effectSession = session;
    try { equalizer = new Equalizer(0, session); } catch (Exception e) { Log.w(TAG, "equalizer: " + e.getMessage()); }
    try { bassBoost = new BassBoost(0, session); } catch (Exception e) { Log.w(TAG, "bass: " + e.getMessage()); }
    try { virtualizer = new Virtualizer(0, session); } catch (Exception e) { Log.w(TAG, "virtual: " + e.getMessage()); }
    try { reverb = new PresetReverb(0, session); } catch (Exception e) { Log.w(TAG, "reverb: " + e.getMessage()); }
    try { loudness = new LoudnessEnhancer(session); } catch (Exception e) { Log.w(TAG, "loudness: " + e.getMessage()); }
    // 设备一个效果都不支持时才算失败
    return equalizer != null || bassBoost != null || virtualizer != null || reverb != null || loudness != null;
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
    try {
      int session = getSessionId();
      if (!ensureEffects(session)) {
        promise.reject("E_SESSION", "audio session not ready (bridge=" + SoundEffectBridge.getAudioSessionId() + ")");
        return;
      }
      if (equalizer == null) {
        promise.reject("E_NO_EQ", "equalizer not supported on this device");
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
  }

  /** 应用音效。options: enabled, eqLevels(整数数组，单位 mB), reverb, bass, virtual, loudness */
  @ReactMethod
  public void apply(ReadableMap options, Promise promise) {
    applyInternal(copy(options), promise);
  }

  private void applyInternal(WritableMap options, Promise promise) {
    if (!applying.compareAndSet(false, true)) {
      // 上一次应用还在进行：排队到主线程重试一次
      mainHandler.postDelayed(() -> {
        WritableMap o = lastOptions != null ? lastOptions : options;
        if (promise != null) applyInternal(copy(o), promise);
        else applyInternal(copy(o), null);
      }, 120);
      return;
    }
    try {
      boolean enabled = getBool(options, "enabled", false);
      if (!enabled) {
        lastOptions = null;
        releaseAll();
        if (promise != null) promise.resolve(true);
        return;
      }
      lastOptions = options;
      int session = getSessionId();
      if (!ensureEffects(session)) {
        if (promise != null) promise.reject("E_SESSION",
          "audio session not ready (playing? bridge=" + SoundEffectBridge.getAudioSessionId() + ")");
        return;
      }
      if (equalizer != null) {
        short count = equalizer.getNumberOfBands();
        short[] range = equalizer.getBandLevelRange();
        ReadableArray levels = (options.hasKey("eqLevels") && !options.isNull("eqLevels"))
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
      if (promise != null) promise.resolve(true);
    } catch (Exception e) {
      Log.w(TAG, "apply: " + e.getMessage());
      if (promise != null) promise.reject("EFFECT_APPLY", e.getMessage());
    } finally {
      applying.set(false);
    }
  }

  @ReactMethod
  public void reset(Promise promise) {
    lastOptions = null;
    releaseAll();
    promise.resolve(true);
  }
}
