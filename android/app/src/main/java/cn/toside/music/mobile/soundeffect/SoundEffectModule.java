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
 *
 * 分类：均衡器 / 环境混响音效 / 音调升降 / 3D 立体环绕。
 * - Equalizer、BassBoost、Virtualizer、LoudnessEnhancer 是 insert 效果，按真实 session 创建；
 * - PresetReverb 是 aux（辅助）效果，必须用 session 0 创建并 attach 到 ExoPlayer
 *   （setAuxEffectInfo），否则只 setPreset 完全听不到变化；
 * - 音调升降通过 ExoPlayer PlaybackParameters.pitch，也由 SoundEffectBridge 转发。
 *
 * 所有 insert 效果创建后保持 enabled=true，强度/增益平滑逼近目标值，避免拖动到 0 时
 * setEnabled(false) 把效果从音频链骤然摘除产生爆破声。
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

  // 上次应用的参数，会话变化时重放
  private volatile WritableMap lastOptions;
  private final Handler mainHandler = new Handler(Looper.getMainLooper());

  // 平滑过渡：目标值与当前值，避免拖到 0 产生 pop
  private volatile int targetBass = 0;
  private volatile int targetVirtual = 0;
  private volatile int targetLoudness = 0;
  private int currentBass = 0;
  private int currentVirtual = 0;
  private int currentLoudness = 0;
  private volatile int virtualSpeed = 0;
  private boolean rampRunning = false;

  public SoundEffectModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.context = reactContext;
    SoundEffectBridge.setListener(sessionId -> {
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
    dst.putInt("reverb", getInt(src, "reverb", 0));
    dst.putInt("reverbWet", getInt(src, "reverbWet", 90));
    dst.putInt("bass", getInt(src, "bass", 0));
    dst.putInt("virtual", getInt(src, "virtual", 0));
    dst.putInt("virtualSpeed", getInt(src, "virtualSpeed", 0));
    dst.putInt("loudness", getInt(src, "loudness", 0));
    dst.putInt("pitch", getInt(src, "pitch", 100));
    return dst;
  }

  private int getSessionId() {
    return SoundEffectBridge.getAudioSessionId();
  }

  private void releaseAll() {
    mainHandler.removeCallbacks(rampRunnable);
    rampRunning = false;
    virtualSpeed = 0;
    try { if (equalizer != null) { equalizer.release(); equalizer = null; } } catch (Exception ignored) {}
    try { if (bassBoost != null) { bassBoost.release(); bassBoost = null; } } catch (Exception ignored) {}
    try { if (virtualizer != null) { virtualizer.release(); virtualizer = null; } } catch (Exception ignored) {}
    try { if (reverb != null) { reverb.release(); reverb = null; } } catch (Exception ignored) {}
    try { if (loudness != null) { loudness.release(); loudness = null; } } catch (Exception ignored) {}
    SoundEffectBridge.clearAuxEffect();
    SoundEffectBridge.setPitch(1.0f);
    effectSession = -1;
    currentBass = currentVirtual = currentLoudness = 0;
  }

  private boolean ensureEffects(int session) {
    if (session <= 0) return false;
    if (effectSession == session && (equalizer != null || bassBoost != null || loudness != null)) return true;
    releaseAll();
    effectSession = session;
    try { equalizer = new Equalizer(0, session); equalizer.setEnabled(true); } catch (Exception e) { Log.w(TAG, "equalizer: " + e.getMessage()); }
    try { bassBoost = new BassBoost(0, session); bassBoost.setEnabled(true); } catch (Exception e) { Log.w(TAG, "bass: " + e.getMessage()); }
    try { virtualizer = new Virtualizer(0, session); virtualizer.setEnabled(true); } catch (Exception e) { Log.w(TAG, "virtual: " + e.getMessage()); }
    // PresetReverb 是 aux 效果：必须用 session 0 创建，之后 attach 到播放器
    try { reverb = new PresetReverb(0, 0); reverb.setEnabled(true); } catch (Exception e) { Log.w(TAG, "reverb: " + e.getMessage()); }
    try { loudness = new LoudnessEnhancer(session); loudness.setEnabled(true); } catch (Exception e) { Log.w(TAG, "loudness: " + e.getMessage()); }
    return equalizer != null || bassBoost != null || virtualizer != null || reverb != null || loudness != null;
  }

  private static boolean getBool(ReadableMap map, String key, boolean def) {
    return map.hasKey(key) && !map.isNull(key) ? map.getBoolean(key) : def;
  }

  private static int getInt(ReadableMap map, String key, int def) {
    return map.hasKey(key) && !map.isNull(key) ? map.getInt(key) : def;
  }

  private static short clampShort(int v, int min, int max) {
    return (short) Math.max(min, Math.min(max, v));
  }

  /** 读设备均衡器频段能力（频段数 / 频率 / 电平范围）。纯只读，不写任何效果器状态。 */
  private WritableArray readBandCapabilities(Equalizer eq) {
    WritableArray bands = Arguments.createArray();
    short count = eq.getNumberOfBands();
    short[] range = eq.getBandLevelRange();
    for (short i = 0; i < count; i++) {
      WritableMap band = Arguments.createMap();
      band.putInt("index", i);
      band.putInt("freq", eq.getCenterFreq(i) / 1000);
      band.putInt("min", range[0]);
      band.putInt("max", range[1]);
      // UI 的拖条值来自设置项（预设/自定义），不读当前电平，恒给 0 即可。
      band.putInt("level", 0);
      bands.pushMap(band);
    }
    return bands;
  }

  /** 读取设备实际支持的频段（不同手机 5 段或 10 段不等）。
   *  关键（第106轮修复）：这里只做「能力探测」，绝不能调用 ensureEffects() / releaseAll()——
   *  那会新建并 setEnabled(true) 一组 insert 效果器（EQ/BassBoost/Virtualizer/Loudness）
   *  挂到正在播放的 audio session，即使「开启音效」没勾选也会改变音色/响度，
   *  而系统音量数值不变——正是「打开音效面板声音就变了」的根因。
   *  探测只用临时 Equalizer，读完立即 release，不碰 effectSession / lastOptions / 常驻效果器。 */
  @ReactMethod
  public void getBands(Promise promise) {
    // 音效正在生效：复用已存在的 equalizer 读能力，零副作用。
    if (equalizer != null) {
      try { promise.resolve(readBandCapabilities(equalizer)); }
      catch (Exception e) { promise.reject("EFFECT_BANDS", e.getMessage()); }
      return;
    }
    // 音效未开启：用临时 Equalizer 探测。优先 session 0（全局，不 attach 播放器），
    // 失败再退到播放 session；全程 create→read→release，从不 setEnabled(true)。
    int playSession = getSessionId();
    int[] sessions = playSession > 0 ? new int[]{0, playSession} : new int[]{0};
    for (int session : sessions) {
      Equalizer probe = null;
      try {
        probe = new Equalizer(0, session);
        promise.resolve(readBandCapabilities(probe));
        return;
      } catch (Exception ignored) {
      } finally {
        if (probe != null) { try { probe.release(); } catch (Exception ignored2) {} }
      }
    }
    promise.reject("E_NO_EQ", "equalizer not supported on this device");
  }

  @ReactMethod
  public void apply(ReadableMap options, Promise promise) {
    applyInternal(copy(options), promise);
  }

  private void applyInternal(WritableMap options, Promise promise) {
    if (!applying.compareAndSet(false, true)) {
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
        if (promise != null) promise.reject("E_SESSION", "audio session not ready (bridge=" + session + ")");
        return;
      }

      // 均衡器：拖条值 mB（设备 range 通常 ±1500）
      if (equalizer != null) {
        short count = equalizer.getNumberOfBands();
        short[] range = equalizer.getBandLevelRange();
        ReadableArray levels = (options.hasKey("eqLevels") && !options.isNull("eqLevels")) ? options.getArray("eqLevels") : null;
        for (short i = 0; i < count; i++) {
          int level = 0;
          if (levels != null && i < levels.size()) level = levels.getInt(i);
          equalizer.setBandLevel(i, clampShort(level, range[0], range[1]));
        }
      }

      // 环境混响：aux 挂载到 ExoPlayer，wet 控制发送电平（0~1）
      int reverbPreset = getInt(options, "reverb", 0);
      int reverbWet = Math.max(0, Math.min(100, getInt(options, "reverbWet", 90)));
      if (reverb != null) {
        try {
          reverb.setPreset((short) Math.max(0, Math.min(6, reverbPreset)));
          if (reverbPreset > 0) {
            // wet 用 0.7 次幂映射提升中低增益段的发送电平（系统 PresetReverb 天然偏弱）
            float send = (float) Math.pow(reverbWet / 100.0, 0.7);
            SoundEffectBridge.setAuxEffect(reverb.getId(), send);
          } else {
            SoundEffectBridge.clearAuxEffect();
          }
        } catch (Exception e) {
          Log.w(TAG, "reverb preset: " + e.getMessage());
        }
      }

      // 音调升降：100 = 1.00x，范围 50~200 → 0.5~2.0
      int pitch = Math.max(50, Math.min(200, getInt(options, "pitch", 100)));
      SoundEffectBridge.setPitch(pitch / 100f);

      // 强度类效果：只更新目标值，由 ramp 循环平滑逼近，杜绝拖动到 0 的爆破声
      targetBass = Math.max(0, Math.min(100, getInt(options, "bass", 0)));
      targetVirtual = Math.max(0, Math.min(100, getInt(options, "virtual", 0)));
      targetLoudness = Math.max(0, Math.min(100, getInt(options, "loudness", 0)));
      virtualSpeed = Math.max(0, Math.min(100, getInt(options, "virtualSpeed", 0)));
      startRamp();

      if (promise != null) promise.resolve(true);
    } catch (Exception e) {
      Log.w(TAG, "apply: " + e.getMessage());
      if (promise != null) promise.reject("EFFECT_APPLY", e.getMessage());
    } finally {
      applying.set(false);
    }
  }

  /** 每 16ms 向目标值逼近一帧；环绕速度>0 时叠加轻微摆动，制造 3D 运动感 */
  private void startRamp() {
    if (rampRunning) return;
    rampRunning = true;
    mainHandler.post(rampRunnable);
  }

  private final Runnable rampRunnable = new Runnable() {
    private int phase = 0;
    @Override
    public void run() {
      boolean more = approach(currentBass, targetBass) != 0
        || approach(currentVirtual, targetVirtual) != 0
        || approach(currentLoudness, targetLoudness) != 0;
      // 逼近一步（返回新值）
      int nb = step(currentBass, targetBass);
      int nv = step(currentVirtual, targetVirtual);
      int nl = step(currentLoudness, targetLoudness);
      currentBass = nb;
      currentVirtual = nv;
      currentLoudness = nl;

      int appliedVirtual = nv;
      if (virtualSpeed > 0 && nv > 0) {
        // 环绕速度 → 摆动频率；缓慢摆动（高频调 strength 会产生沙沙 zipper 噪声）
        phase += 1 + virtualSpeed / 6;
        double wave = Math.sin(phase * Math.PI / 180.0);
        appliedVirtual = Math.max(0, Math.min(100, (int) Math.round(nv * (1 - 0.35 * (virtualSpeed / 100f) * (0.5 - 0.5 * wave)))));
      }
      try {
        if (bassBoost != null) bassBoost.setStrength(clampShort(currentBass * 10, 0, 1000));
        if (virtualizer != null) virtualizer.setStrength(clampShort(appliedVirtual * 10, 0, 1000));
        if (loudness != null) loudness.setTargetGain(Math.max(0, Math.min(3000, currentLoudness * 30)));
      } catch (Exception ignored) { }

      boolean swinging = virtualSpeed > 0 && targetVirtual > 0;
      if (more || swinging) mainHandler.postDelayed(this, swinging ? 48 : 16);
      else rampRunning = false;
    }
  };

  private static int approach(int current, int target) {
    return current == target ? 0 : 1;
  }

  private static int step(int current, int target) {
    if (current == target) return current;
    int diff = target - current;
    int delta = Math.max(1, Math.abs(diff) / 4);
    return current + (diff > 0 ? Math.min(delta, diff) : -Math.min(delta, -diff));
  }

  @ReactMethod
  public void reset(Promise promise) {
    lastOptions = null;
    releaseAll();
    promise.resolve(true);
  }
}
