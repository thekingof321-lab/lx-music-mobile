package cn.toside.music.mobile.lockscreen;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Shader;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.util.Log;
import android.util.LruCache;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.TextView;

import com.guichaguri.trackplayer.service.MusicService;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 锁屏播放器卡片（第64轮，方案B）
 * 半透明 Activity：锁屏点亮时显示，只卡片区域可点；按截图布局：
 * 左封面 + 歌名/歌手 + 一行歌词 + 进度条 + 五个按钮（上一首/播放暂停/停止/下一首/收藏）
 */
public class LockScreenPlayerActivity extends Activity {
  private static final String TAG = "LockScreenPlayer";

  private final Handler handler = new Handler(Looper.getMainLooper());
  private final ExecutorService workers = Executors.newFixedThreadPool(2);
  private static final LruCache<String, Bitmap> artCache = new LruCache<>(8);

  private TextView titleView;
  private TextView lyricView;
  private TextView posView;
  private TextView durView;
  private SeekBar seekBar;
  private ImageView coverView;
  private GlyphView playGlyph;
  private GlyphView loveGlyph;

  private boolean seeking = false;
  private String loadedArt = "";
  private final Runnable progressTick = new Runnable() {
    @Override
    public void run() {
      if (!isFinishing() && !seeking) updateProgress();
      handler.postDelayed(this, 500);
    }
  };

  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    try {
      // 锁屏显示 + 点亮屏幕
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
        setShowWhenLocked(true);
        setTurnScreenOn(true);
      } else {
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
          | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD);
      }
      getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      // 第67轮：卡片背景做毛玻璃（Android 12+ 支持窗口背后模糊；低版本自动降级为半透明）
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        try {
          getWindow().addFlags(WindowManager.LayoutParams.FLAG_BLUR_BEHIND);
          getWindow().setBackgroundBlurRadius(64);
        } catch (Throwable ignored) { }
      }
      getWindow().setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
      setContentView(buildView());
      LockScreenState.get().setActivity(this);
      refresh();
      handler.post(progressTick);
    } catch (Exception e) {
      Log.e(TAG, "onCreate: " + e.getMessage());
      finish();
    }
  }

  private View buildView() {
    DisplayMetrics dm = new DisplayMetrics();
    getWindowManager().getDefaultDisplay().getMetrics(dm);
    int cardW = Math.min(dm.widthPixels - dp(32), dp(560));

    // 根布局：点击卡片外区域关闭
    FrameLayout root = new FrameLayout(this);
    root.setBackgroundColor(Color.argb(60, 0, 0, 0));
    root.setOnClickListener(v -> finishSafely());

    LinearLayout card = new LinearLayout(this);
    card.setOrientation(LinearLayout.VERTICAL);
    card.setClickable(true);
    GradientDrawable bg = new GradientDrawable();
    bg.setColor(Color.argb(205, 32, 30, 40));
    bg.setCornerRadius(dp(20));
    card.setBackground(bg);
    card.setPadding(dp(18), dp(18), dp(18), dp(14));
    card.setElevation(dp(16));
    FrameLayout.LayoutParams cardLp = new FrameLayout.LayoutParams(cardW, ViewGroup.LayoutParams.WRAP_CONTENT);
    cardLp.gravity = Gravity.CENTER_HORIZONTAL | Gravity.BOTTOM;
    cardLp.bottomMargin = dp(150);
    root.addView(card, cardLp);

    // ---- 第一行：封面 + 歌名歌手 + 歌词 ----
    LinearLayout head = new LinearLayout(this);
    head.setOrientation(LinearLayout.HORIZONTAL);
    head.setGravity(Gravity.CENTER_VERTICAL);
    card.addView(head, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

    coverView = new ImageView(this);
    coverView.setScaleType(ImageView.ScaleType.CENTER_CROP);
    GradientDrawable coverBg = new GradientDrawable();
    coverBg.setColor(Color.argb(160, 90, 85, 100));
    coverBg.setCornerRadius(dp(10));
    coverView.setBackground(coverBg);
    int coverSize = dp(66);
    head.addView(coverView, new LinearLayout.LayoutParams(coverSize, coverSize));

    LinearLayout texts = new LinearLayout(this);
    texts.setOrientation(LinearLayout.VERTICAL);
    LinearLayout.LayoutParams textsLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
    textsLp.leftMargin = dp(14);
    head.addView(texts, textsLp);

    titleView = new TextView(this);
    titleView.setTextSize(17);
    titleView.setTextColor(Color.WHITE);
    titleView.setSingleLine(true);
    titleView.setEllipsize(android.text.TextUtils.TruncateAt.END);
    texts.addView(titleView);

    lyricView = new TextView(this);
    lyricView.setTextSize(14);
    lyricView.setTextColor(Color.argb(205, 235, 235, 240));
    lyricView.setSingleLine(true);
    lyricView.setEllipsize(android.text.TextUtils.TruncateAt.END);
    LinearLayout.LayoutParams lyricLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    lyricLp.topMargin = dp(6);
    texts.addView(lyricView, lyricLp);

    // ---- 第二行：进度条 ----
    LinearLayout prog = new LinearLayout(this);
    prog.setOrientation(LinearLayout.HORIZONTAL);
    prog.setGravity(Gravity.CENTER_VERTICAL);
    LinearLayout.LayoutParams progLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    progLp.topMargin = dp(14);
    card.addView(prog, progLp);

    posView = timeLabel("00:00");
    prog.addView(posView, new LinearLayout.LayoutParams(dp(48), ViewGroup.LayoutParams.WRAP_CONTENT));

    seekBar = new SeekBar(this);
    seekBar.setMax(1000);
    seekBar.setThumb(null);
    seekBar.setPadding(dp(6), 0, dp(6), 0);
    seekBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
      @Override public void onProgressChanged(SeekBar s, int p, boolean fromUser) { }
      @Override public void onStartTrackingTouch(SeekBar s) { seeking = true; }
      @Override public void onStopTrackingTouch(SeekBar s) {
        seeking = false;
        LockScreenState st = LockScreenState.get();
        if (st.duration > 0) st.emitSeek((int) (st.duration * s.getProgress() / 1000));
      }
    });
    prog.addView(seekBar, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

    durView = timeLabel("00:00");
    durView.setGravity(Gravity.END);
    prog.addView(durView, new LinearLayout.LayoutParams(dp(48), ViewGroup.LayoutParams.WRAP_CONTENT));

    // ---- 第三行：五个按钮 ----
    LinearLayout bar = new LinearLayout(this);
    bar.setOrientation(LinearLayout.HORIZONTAL);
    bar.setGravity(Gravity.CENTER_VERTICAL);
    LinearLayout.LayoutParams barLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    barLp.topMargin = dp(12);
    card.addView(bar, barLp);

    int white = Color.WHITE;
    bar.addView(glyphButton(GlyphView.PREV, white, v -> sendAction(MusicService.ACTION_PREVIOUS)), glyphLp());
    playGlyph = new GlyphView(this, GlyphView.PAUSE, white);
    bar.addView(wrapButton(playGlyph, v -> sendAction(
      LockScreenState.get().isPlaying ? MusicService.ACTION_PAUSE : MusicService.ACTION_PLAY)), glyphLp());
    bar.addView(glyphButton(GlyphView.STOP, white, v -> sendAction(MusicService.ACTION_STOP)), glyphLp());
    bar.addView(glyphButton(GlyphView.NEXT, white, v -> sendAction(MusicService.ACTION_NEXT)), glyphLp());
    loveGlyph = new GlyphView(this, GlyphView.HEART_OUTLINE, white);
    bar.addView(wrapButton(loveGlyph, v -> LockScreenState.get().emitLove()), glyphLp());

    return root;
  }

  private LinearLayout.LayoutParams glyphLp() {
    return new LinearLayout.LayoutParams(0, dp(46), 1f);
  }

  private View glyphButton(int glyph, int color, View.OnClickListener l) {
    return wrapButton(new GlyphView(this, glyph, color), l);
  }

  private View wrapButton(View child, View.OnClickListener l) {
    FrameLayout wrap = new FrameLayout(this);
    wrap.setClickable(true);
    wrap.setOnClickListener(l);
    FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(dp(30), dp(30), Gravity.CENTER);
    wrap.addView(child, lp);
    return wrap;
  }

  private TextView timeLabel(String text) {
    TextView tv = new TextView(this);
    tv.setText(text);
    tv.setTextSize(11);
    tv.setTextColor(Color.argb(200, 225, 225, 230));
    return tv;
  }

  /** 走 RNTP 显式 service action 通道（与通知栏按钮同款，已实测可靠） */
  private void sendAction(String action) {
    try {
      Intent intent = new Intent(this, MusicService.class);
      intent.setAction(action);
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(intent);
      else startService(intent);
      // 收藏外的按钮同时隐藏卡片，避免锁屏卡片滞留
      if (MusicService.ACTION_STOP.equals(action)) finishSafely();
    } catch (Exception e) {
      Log.e(TAG, "sendAction: " + e.getMessage());
    }
  }

  void refresh() {
    if (isFinishing()) return;
    handler.post(() -> {
      if (isFinishing()) return;
      LockScreenState s = LockScreenState.get();
      // 第65轮：第一行「歌名 - 歌手」，第二行才是歌词（原为「歌手 - 歌名」）
      titleView.setText(s.title.isEmpty() ? s.artist : (s.artist.isEmpty() ? s.title : s.title + " - " + s.artist));
      lyricView.setText(s.lyric);
      playGlyph.setGlyph(s.isPlaying ? GlyphView.PAUSE : GlyphView.PLAY);
      loveGlyph.setGlyph(s.isLoved ? GlyphView.HEART_FILLED : GlyphView.HEART_OUTLINE);
      durView.setText(fmt(s.duration));
      if (!seeking) updateProgress();
      if (!s.artwork.equals(loadedArt)) {
        loadedArt = s.artwork;
        loadCover(s.artwork);
      }
    });
  }

  private void updateProgress() {
    LockScreenState s = LockScreenState.get();
    long pos = s.getPositionNow();
    posView.setText(fmt(pos));
    seekBar.setProgress(s.duration > 0 ? (int) (pos * 1000 / s.duration) : 0);
  }

  private static String fmt(long sec) {
    long m = sec / 60, ss = sec % 60;
    return (m < 10 ? "0" : "") + m + ":" + (ss < 10 ? "0" : "") + ss;
  }

  private void loadCover(String url) {
    Bitmap cached = url == null || url.isEmpty() ? null : artCache.get(url);
    if (cached != null) { coverView.setImageBitmap(cached); return; }
    if (url == null || url.isEmpty()) { coverView.setImageBitmap(null); return; }
    workers.execute(() -> {
      Bitmap bmp = null;
      HttpURLConnection conn = null;
      try {
        String u = url.startsWith("file://") ? url : url;
        if (u.startsWith("http")) {
          conn = (HttpURLConnection) new URL(u).openConnection();
          conn.setConnectTimeout(6000);
          conn.setReadTimeout(6000);
          conn.setDoInput(true);
          InputStream in = conn.getInputStream();
          bmp = BitmapFactory.decodeStream(in);
          in.close();
        } else {
          bmp = BitmapFactory.decodeFile(Uri.parse(u).getPath());
        }
      } catch (Exception e) {
        Log.d(TAG, "loadCover: " + e.getMessage());
      } finally {
        if (conn != null) conn.disconnect();
      }
      final Bitmap result = bmp;
      handler.post(() -> {
        if (isFinishing()) return;
        if (result != null) {
          artCache.put(url, result);
          coverView.setImageBitmap(result);
        } else coverView.setImageBitmap(null);
      });
    });
  }

  void finishSafely() {
    try {
      handler.post(() -> {
        LockScreenState.get().setActivity(null);
        finish();
      });
    } catch (Exception ignored) { }
  }

  @Override
  protected void onDestroy() {
    handler.removeCallbacks(progressTick);
    LockScreenState.get().setActivity(null);
    workers.shutdownNow();
    super.onDestroy();
  }

  @Override
  public void onBackPressed() { finishSafely(); }

  private int dp(int v) {
    return Math.round(v * getResources().getDisplayMetrics().density);
  }

  /** 自绘播放控制图标：上一首/播放/暂停/停止/下一首/心形（空心/实心） */
  static class GlyphView extends View {
    static final int PREV = 0, PLAY = 1, PAUSE = 2, STOP = 3, NEXT = 4, HEART_OUTLINE = 5, HEART_FILLED = 6;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private int glyph;

    GlyphView(Context c, int glyph, int color) {
      super(c);
      this.glyph = glyph;
      paint.setColor(color);
      paint.setStyle(Paint.Style.FILL);
    }

    void setGlyph(int g) {
      if (g == glyph) return;
      glyph = g;
      invalidate();
    }

    @Override
    protected void onDraw(Canvas canvas) {
      super.onDraw(canvas);
      float w = getWidth(), h = getHeight();
      float cx = w / 2, cy = h / 2;
      float s = Math.min(w, h);
      switch (glyph) {
        case PREV: {
          Path tri = new Path();
          tri.moveTo(cx + s * 0.28f, cy - s * 0.24f);
          tri.lineTo(cx - s * 0.18f, cy);
          tri.lineTo(cx + s * 0.28f, cy + s * 0.24f);
          tri.close();
          canvas.drawPath(tri, paint);
          canvas.drawRect(cx - s * 0.32f, cy - s * 0.24f, cx - s * 0.22f, cy + s * 0.24f, paint);
          break;
        }
        case NEXT: {
          Path tri = new Path();
          tri.moveTo(cx - s * 0.28f, cy - s * 0.24f);
          tri.lineTo(cx + s * 0.18f, cy);
          tri.lineTo(cx - s * 0.28f, cy + s * 0.24f);
          tri.close();
          canvas.drawPath(tri, paint);
          canvas.drawRect(cx + s * 0.22f, cy - s * 0.24f, cx + s * 0.32f, cy + s * 0.24f, paint);
          break;
        }
        case PLAY: {
          Path tri = new Path();
          tri.moveTo(cx - s * 0.16f, cy - s * 0.28f);
          tri.lineTo(cx + s * 0.30f, cy);
          tri.lineTo(cx - s * 0.16f, cy + s * 0.28f);
          tri.close();
          canvas.drawPath(tri, paint);
          break;
        }
        case PAUSE:
          canvas.drawRect(cx - s * 0.26f, cy - s * 0.28f, cx - s * 0.06f, cy + s * 0.28f, paint);
          canvas.drawRect(cx + s * 0.06f, cy - s * 0.28f, cx + s * 0.26f, cy + s * 0.28f, paint);
          break;
        case STOP:
          canvas.drawRect(cx - s * 0.26f, cy - s * 0.26f, cx + s * 0.26f, cy + s * 0.26f, paint);
          break;
        case HEART_OUTLINE:
        case HEART_FILLED: {
          Path heart = new Path();
          float x = cx, y = cy + s * 0.06f;
          heart.moveTo(x, y + s * 0.28f);
          heart.cubicTo(x - s * 0.62f, y - s * 0.10f, x - s * 0.26f, y - s * 0.46f, x, y - s * 0.12f);
          heart.cubicTo(x + s * 0.26f, y - s * 0.46f, x + s * 0.62f, y - s * 0.10f, x, y + s * 0.28f);
          heart.close();
          if (glyph == HEART_FILLED) {
            canvas.drawPath(heart, paint);
          } else {
            Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
            stroke.setColor(paint.getColor());
            stroke.setStyle(Paint.Style.STROKE);
            stroke.setStrokeWidth(Math.max(2f, s * 0.055f));
            canvas.drawPath(heart, stroke);
          }
          break;
        }
        default: break;
      }
    }
  }
}
