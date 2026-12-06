package cn.toside.music.mobile.mvplayer;

import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.media.AudioAttributes;
import android.media.MediaPlayer;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.uimanager.SimpleViewManager;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.annotations.ReactProp;
import com.facebook.react.uimanager.events.RCTEventEmitter;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * MV 视频播放原生组件（第45轮首版 / 第46轮大改）。
 * 用 Android 自带 MediaPlayer + SurfaceView 实现（media3 是 RNTP 模块的 implementation
 * 依赖，app 模块编译期不可见）。B站视频流要求带 Referer 头。
 *
 * 第46轮改动（支持进度条/暂停/切页进度记忆）：
 * - MediaPlayer 改为静态单例：SurfaceView 销毁重建（切 tab、页面滚动）只 setDisplay(null)
 *   解除画面，不释放播放器——进度保留，音频状态由 JS 端 paused prop 控制。
 * - 新增 paused / seekMs prop：JS 控制暂停恢复与拖动进度。
 * - 新增 onMVProgress 直接事件：每 500ms 上报 position/duration 供进度条显示。
 */
public class MVPlayerViewManager extends SimpleViewManager<FrameLayout> {

    public static final String NAME = "MVPlayerView";
    private static final String EVENT_PROGRESS = "onMVProgress";

    private static final String UA =
        "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

    // ===== 静态单例播放状态（跨视图生命周期保留进度） =====
    private static MediaPlayer sPlayer;
    private static String sUrl;
    private static boolean sPaused = false;
    private static int sPendingSeekMs = -1;
    private static boolean sPrepared = false;
    private static final List<FrameLayout> sViews = new ArrayList<>();
    private static ThemedReactContext sReactContext;
    private static final Handler sHandler = new Handler(Looper.getMainLooper());

    private static final Runnable sProgressTick = new Runnable() {
        @Override
        public void run() {
            try {
                if (sPlayer != null && sPrepared && sReactContext != null && !sViews.isEmpty()) {
                    WritableMap map = Arguments.createMap();
                    map.putInt("position", sPlayer.getCurrentPosition());
                    int dur = sPlayer.getDuration();
                    map.putInt("duration", dur > 0 ? dur : 0);
                    FrameLayout target = sViews.get(sViews.size() - 1);
                    sReactContext.getJSModule(RCTEventEmitter.class)
                        .receiveEvent(target.getId(), EVENT_PROGRESS, map);
                }
            } catch (Exception ignored) {}
            sHandler.postDelayed(this, 500);
        }
    };

    private static void startProgress() {
        // 允许多次调用：跑一个循环即可（先移除旧的）
        sHandler.removeCallbacks(sProgressTick);
        sHandler.postDelayed(sProgressTick, 500);
    }

    private static void releasePlayer() {
        try { if (sPlayer != null) sPlayer.stop(); } catch (Exception ignored) {}
        try { if (sPlayer != null) sPlayer.release(); } catch (Exception ignored) {}
        sPlayer = null;
        sPrepared = false;
        sPendingSeekMs = -1;
    }

    private static void ensurePlayer(FrameLayout root) {
        if (sUrl == null || sUrl.isEmpty()) return;
        if (sPlayer != null) return;
        try {
            sPlayer = new MediaPlayer();
            sPlayer.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MOVIE)
                .build());
            sPlayer.setOnPreparedListener(p -> {
                sPrepared = true;
                if (sPendingSeekMs > 0) {
                    try { p.seekTo(sPendingSeekMs); } catch (Exception ignored) {}
                    sPendingSeekMs = -1;
                }
                if (!sPaused) {
                    try { p.start(); } catch (Exception ignored) {}
                }
            });
            sPlayer.setOnErrorListener((p, what, extra) -> true);
            Map<String, String> headers = new HashMap<>();
            headers.put("Referer", "https://www.bilibili.com/");
            headers.put("User-Agent", UA);
            sPlayer.setDataSource(root.getContext(), Uri.parse(sUrl), headers);
            // 第47轮关键修复：换 MV 时 SurfaceView 的 surface 已存在（不会触发
            // surfaceCreated/surfaceChanged 回调），必须立即绑定 display——
            // 否则新视频只有声音没有画面，屏幕停留旧视频最后一帧。
            try {
                SurfaceView sv = findSurfaceView(root);
                if (sv != null) sPlayer.setDisplay(sv.getHolder());
            } catch (Exception ignored) {}
            sPlayer.prepareAsync();
            startProgress();
        } catch (Exception e) {
            releasePlayer();
        }
    }

    private static SurfaceView findSurfaceView(ViewGroup root) {
        for (int i = 0; i < root.getChildCount(); i++) {
            android.view.View child = root.getChildAt(i);
            if (child instanceof SurfaceView) return (SurfaceView) child;
        }
        return null;
    }

    private static class Holder implements SurfaceHolder.Callback {
        final SurfaceView surface;

        Holder(SurfaceView surface) {
            this.surface = surface;
            surface.getHolder().addCallback(this);
        }

        @Override
        public void surfaceCreated(@NonNull SurfaceHolder holder) {
            // 恢复画面：单例播放器可能还持有进度（切 tab 回来/页面滚动回来）
            try {
                if (sPlayer != null) sPlayer.setDisplay(holder);
            } catch (Exception ignored) {}
            if (sPlayer == null) {
                ensurePlayerWithSurface();
            } else if (sPrepared && !sPaused) {
                try { sPlayer.start(); } catch (Exception ignored) {}
            }
        }

        private void ensurePlayerWithSurface() {
            // 与 ensurePlayer 相同逻辑，context 取自 surface
            if (sUrl == null || sUrl.isEmpty() || sPlayer != null) return;
            try {
                sPlayer = new MediaPlayer();
                sPlayer.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MOVIE)
                    .build());
                sPlayer.setOnPreparedListener(p -> {
                    sPrepared = true;
                    if (sPendingSeekMs > 0) {
                        try { p.seekTo(sPendingSeekMs); } catch (Exception ignored) {}
                        sPendingSeekMs = -1;
                    }
                    if (!sPaused) {
                        try { p.start(); } catch (Exception ignored) {}
                    }
                });
                sPlayer.setOnErrorListener((p, what, extra) -> true);
                Map<String, String> headers = new HashMap<>();
                headers.put("Referer", "https://www.bilibili.com/");
                headers.put("User-Agent", UA);
                sPlayer.setDataSource(surface.getContext(), Uri.parse(sUrl), headers);
                sPlayer.prepareAsync();
                startProgress();
            } catch (Exception e) {
                releasePlayer();
            }
        }

        @Override
        public void surfaceChanged(@NonNull SurfaceHolder holder, int format, int width, int height) {
            try {
                if (sPlayer != null) sPlayer.setDisplay(holder);
            } catch (Exception ignored) {}
        }

        @Override
        public void surfaceDestroyed(@NonNull SurfaceHolder holder) {
            // 关键：不释放播放器，只解除画面——切 tab / 页面滚走时进度保留
            try {
                if (sPlayer != null) sPlayer.setDisplay(null);
            } catch (Exception ignored) {}
        }
    }

    @NonNull
    @Override
    public String getName() {
        return NAME;
    }

    @Nullable
    @Override
    public Map<String, Object> getExportedCustomDirectEventTypeConstants() {
        return com.facebook.react.common.MapBuilder.<String, Object>of(
            EVENT_PROGRESS, com.facebook.react.common.MapBuilder.of("registrationName", EVENT_PROGRESS));
    }

    @NonNull
    @Override
    public FrameLayout createViewInstance(@NonNull ThemedReactContext reactContext) {
        FrameLayout root = new FrameLayout(reactContext);
        SurfaceView surface = new SurfaceView(reactContext);
        root.addView(surface, new ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.setTag(new Holder(surface));
        sViews.add(root);
        sReactContext = reactContext;
        return root;
    }

    @ReactProp(name = "url")
    public void setUrl(FrameLayout root, @Nullable String url) {
        String newUrl = (url == null || url.isEmpty()) ? null : url;
        if (newUrl == null) {
            // JS 明确关闭 MV
            if (sUrl != null && !sUrl.equals("")) releasePlayer();
            sUrl = null;
            sPaused = false;
            return;
        }
        if (newUrl.equals(sUrl)) return; // 视图重挂载，保留播放器与进度
        // 换 MV：重建播放器
        releasePlayer();
        sUrl = newUrl;
        sPaused = false;
        ensurePlayer(root);
    }

    @ReactProp(name = "paused", defaultBoolean = false)
    public void setPaused(FrameLayout root, boolean paused) {
        sPaused = paused;
        // 第48轮：MV 播放中屏幕常亮（用户反馈播视频时未触控会熄屏只留声音）
        root.setKeepScreenOn(!paused);
        if (sPlayer == null || !sPrepared) return;
        try {
            if (paused) {
                if (sPlayer.isPlaying()) sPlayer.pause();
            } else {
                if (!sPlayer.isPlaying()) sPlayer.start();
            }
        } catch (Exception ignored) {}
    }

    @ReactProp(name = "seekMs", defaultInt = -1)
    public void setSeekMs(FrameLayout root, int seekMs) {
        if (seekMs < 0) return;
        sPendingSeekMs = seekMs;
        if (sPlayer != null && sPrepared) {
            try { sPlayer.seekTo(seekMs); } catch (Exception ignored) {}
            sPendingSeekMs = -1;
        }
    }

    @Override
    public void onDropViewInstance(@NonNull FrameLayout root) {
        sViews.remove(root);
        // 最后一个视图移除时（MV 页返回 / 搜索页关闭播放器）暂停播放器保住进度，不释放；
        // 音频立即停，歌曲恢复由 JS 端 resumeMusicAfterMV 完成
        if (sViews.isEmpty() && sPlayer != null && sPrepared) {
            try {
                if (sPlayer.isPlaying()) sPlayer.pause();
            } catch (Exception ignored) {}
        }
        super.onDropViewInstance(root);
    }
}
