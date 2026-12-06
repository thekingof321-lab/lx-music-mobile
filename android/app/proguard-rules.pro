# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Add any project specific keep options here:

-keep class com.reactnativenavigation.views.element.animators.** { *; }
# -keepclassmembers class com.reactnativenavigation.views.element.animators.** { *; }

# SoundEffectModule 通过反射读取 RNTP 的 MusicBinder.getPlayback / ExoPlayback.player（取 audioSessionId），
# release 混淆会把字段重命名导致音效静默失效，必须整体 keep
-keep class com.guichaguri.trackplayer.** { *; }

# RNTP 的 LocalPlayback 通过反射调用 SoundEffectBridge.setAudioSessionId，必须 keep
-keep class cn.toside.music.mobile.soundeffect.SoundEffectBridge { *; }
-keep class cn.toside.music.mobile.mvplayer.** { *; }


-keep class org.jaudiotagger.tag.** { *; }


-keep public class com.dylanvann.fastimage.* {*;}
-keep public class com.dylanvann.fastimage.** {*;}
-keep public class * implements com.bumptech.glide.module.GlideModule
-keep public class * extends com.bumptech.glide.module.AppGlideModule
-keep public enum com.bumptech.glide.load.ImageHeaderParser$** {
  **[] $VALUES;
  public *;
}
