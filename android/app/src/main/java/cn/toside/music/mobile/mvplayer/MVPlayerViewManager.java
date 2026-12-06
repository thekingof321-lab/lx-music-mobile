package cn.toside.music.mobile.mvplayer;

import android.net.Uri;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.media.AudioAttributes;
import android.media.MediaPlayer;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.facebook.react.uimanager.SimpleViewManager;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.annotations.ReactProp;

import java.util.HashMap;
import java.util.Map;

/**
 * MV 视频播放原生组件（第45轮）。
 * 用 Android 自带 MediaPlayer + SurfaceView 实现（media3 是 RNTP 模块的 implementation
 * 依赖，app 模块编译期不可见，引入新依赖需要网络解析故不采用）。B站视频流要求带
 * Referer 头，MediaPlayer 的 setDataSource(ctx, uri, headers) 支持自定义请求头。
 */
public class MVPlayerViewManager extends SimpleViewManager<FrameLayout> {

    public static final String NAME = "MVPlayerView";

    private static final String UA =
        "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

    /** 持有播放器状态：挂在 FrameLayout 的 tag 上 */
    private static class Holder implements SurfaceHolder.Callback {
        final SurfaceView surface;
        MediaPlayer player;
        String url;
        boolean surfaceReady = false;

        Holder(SurfaceView surface) {
            this.surface = surface;
            surface.getHolder().addCallback(this);
        }

        void tryPlay() {
            if (!surfaceReady || url == null || url.isEmpty()) return;
            releasePlayer();
            try {
                player = new MediaPlayer();
                player.setLooping(true);
                player.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MOVIE)
                    .build());
                Map<String, String> headers = new HashMap<>();
                headers.put("Referer", "https://www.bilibili.com/");
                headers.put("User-Agent", UA);
                player.setDataSource(surface.getContext(), Uri.parse(url), headers);
                player.setDisplay(surface.getHolder());
                player.setOnPreparedListener(MediaPlayer::start);
                player.setOnErrorListener((p, what, extra) -> true);
                player.prepareAsync();
            } catch (Exception ignored) {
                releasePlayer();
            }
        }

        void releasePlayer() {
            if (player != null) {
                try { player.stop(); } catch (Exception ignored) {}
                try { player.release(); } catch (Exception ignored) {}
                player = null;
            }
        }

        @Override
        public void surfaceCreated(@NonNull SurfaceHolder holder) {
            surfaceReady = true;
            tryPlay();
        }

        @Override
        public void surfaceChanged(@NonNull SurfaceHolder holder, int format, int width, int height) {
            try {
                if (player != null) player.setDisplay(holder);
            } catch (Exception ignored) {}
        }

        @Override
        public void surfaceDestroyed(@NonNull SurfaceHolder holder) {
            surfaceReady = false;
            releasePlayer();
        }
    }

    @NonNull
    @Override
    public String getName() {
        return NAME;
    }

    @NonNull
    @Override
    public FrameLayout createViewInstance(@NonNull ThemedReactContext reactContext) {
        FrameLayout root = new FrameLayout(reactContext);
        SurfaceView surface = new SurfaceView(reactContext);
        root.addView(surface, new ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.setTag(new Holder(surface));
        return root;
    }

    @ReactProp(name = "url")
    public void setUrl(FrameLayout root, @Nullable String url) {
        Object tag = root.getTag();
        if (!(tag instanceof Holder)) return;
        Holder holder = (Holder) tag;
        holder.url = (url == null || url.isEmpty()) ? null : url;
        if (holder.url == null) holder.releasePlayer();
        else holder.tryPlay();
    }

    @Override
    public void onDropViewInstance(@NonNull FrameLayout root) {
        Object tag = root.getTag();
        if (tag instanceof Holder) ((Holder) tag).releasePlayer();
        super.onDropViewInstance(root);
    }
}
