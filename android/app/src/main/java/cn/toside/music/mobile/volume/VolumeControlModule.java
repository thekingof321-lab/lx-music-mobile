package cn.toside.music.mobile.volume;

import android.content.Context;
import android.media.AudioManager;

import androidx.annotation.NonNull;

import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;

/**
 * 系统媒体音量控制（第53轮）。
 * 此前详情页/面板里的音量条走 RNTP 的 TrackPlayer.setVolume（应用内相对音量，
 * 系统音量 50% 时条拉满也只有一半响度，用户反馈「没控制音量」）。
 * 现在直接读写 STREAM_MUSIC 系统媒体音量（0-100）。
 */
public class VolumeControlModule extends ReactContextBaseJavaModule {

    public static final String NAME = "VolumeControl";
    private final AudioManager audioManager;

    public VolumeControlModule(ReactApplicationContext reactContext) {
        super(reactContext);
        audioManager = (AudioManager) reactContext.getApplicationContext()
            .getSystemService(Context.AUDIO_SERVICE);
    }

    @NonNull
    @Override
    public String getName() {
        return NAME;
    }

    /** 读取系统媒体音量（0-100） */
    @ReactMethod
    public void getVolume(Promise promise) {
        try {
            int max = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
            int cur = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC);
            promise.resolve(max <= 0 ? 0 : Math.round(cur * 100f / max));
        } catch (Exception e) {
            promise.resolve(100);
        }
    }

    /** 设置系统媒体音量（0-100） */
    @ReactMethod
    public void setVolume(float volume) {
        try {
            int max = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
            if (max <= 0) return;
            int v = Math.max(0, Math.min(max, Math.round(volume / 100f * max)));
            audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, v, 0);
        } catch (Exception ignored) {}
    }
}
