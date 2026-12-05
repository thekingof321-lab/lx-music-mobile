package cn.toside.music.mobile.recognition;

import android.Manifest;
import android.content.pm.PackageManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.util.Log;

import androidx.core.content.ContextCompat;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/**
 * Song recognition bridge. Records ~6s of microphone audio, computes the
 * NetEase audio-match fingerprint and queries the public match endpoint.
 * Returns a list of {name, artist} candidates. Free for personal use.
 */
public class RecognitionModule extends ReactContextBaseJavaModule {
    private static final String TAG = "Recognition";
    private static final int SAMPLE_RATE = 8000;
    private static final int RECORD_SECONDS = 6;
    private static final String MATCH_URL = "https://interface.music.163.com/api/music/audio/match";
    private static volatile boolean recording = false;

    public RecognitionModule(ReactApplicationContext reactContext) {
        super(reactContext);
    }

    @Override
    public String getName() {
        return "RecognitionModule";
    }

    @ReactMethod
    public void isRecording(Promise promise) {
        promise.resolve(recording);
    }

    @ReactMethod
    public void recognize(Promise promise) {
        if (recording) {
            promise.reject("BUSY", "Recognition already in progress");
            return;
        }
        recording = true;
        try {
            if (ContextCompat.checkSelfPermission(getReactApplicationContext(), Manifest.permission.RECORD_AUDIO)
                    != PackageManager.PERMISSION_GRANTED) {
                promise.reject("NO_PERMISSION", "Microphone permission not granted");
                return;
            }
            float[] pcm = recordPcm();
            if (pcm == null || pcm.length < 2048) {
                promise.reject("NO_AUDIO", "No audio captured");
                return;
            }
            String rawdata = NcmFingerprint.fingerprint(pcm);
            String response = postFingerprint(rawdata);
            JSONObject root = new JSONObject(response);
            int code = root.optInt("code", -1);
            WritableArray result = parseResult(root);
            // 接口明确返回错误码时把原因带给 JS，便于诊断（code=200 但无结果是真没识别到）
            if (result.size() == 0 && code != 200) {
                promise.reject("API_" + code, "识歌接口返回异常 code=" + code);
                return;
            }
            promise.resolve(result);
        } catch (Exception e) {
            Log.e(TAG, "recognize failed", e);
            promise.reject("ERROR", e.getMessage() == null ? e.toString() : e.getMessage());
        } finally {
            recording = false;
        }
    }

    /** Record 6 seconds of 8kHz mono PCM as normalized floats. */
    private float[] recordPcm() {
        int minBuf = AudioRecord.getMinBufferSize(SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        if (minBuf <= 0) return null;
        int bufSize = Math.max(minBuf, SAMPLE_RATE * 2);
        AudioRecord recorder = null;
        try {
            recorder = new AudioRecord(MediaRecorder.AudioSource.MIC, SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, bufSize);
            if (recorder.getState() != AudioRecord.STATE_INITIALIZED) return null;
            recorder.startRecording();
            int total = SAMPLE_RATE * RECORD_SECONDS;
            float[] out = new float[total];
            short[] buf = new short[bufSize / 2];
            int filled = 0;
            long deadline = System.currentTimeMillis() + RECORD_SECONDS * 1000L + 2000L;
            while (filled < total && System.currentTimeMillis() < deadline) {
                int n = recorder.read(buf, 0, Math.min(buf.length, total - filled));
                if (n <= 0) continue;
                for (int i = 0; i < n; i++) {
                    out[filled + i] = buf[i] / 32768f;
                }
                filled += n;
            }
            if (filled < total) {
                float[] trimmed = new float[filled];
                System.arraycopy(out, 0, trimmed, 0, filled);
                return trimmed;
            }
            return out;
        } finally {
            if (recorder != null) {
                try { recorder.stop(); } catch (Exception ignored) {}
                recorder.release();
            }
        }
    }

    /** 与 Go 原版一致：x-www-form-urlencoded 表单（不能用 multipart，服务器解析不到字段） */
    private String postFingerprint(String rawdata) throws Exception {
        StringBuilder form = new StringBuilder();
        form.append("sessionId=").append(urlEncode(UUID.randomUUID().toString()));
        form.append("&algorithmCode=").append(urlEncode("shazam_v2"));
        form.append("&duration=").append(RECORD_SECONDS);
        form.append("&rawdata=").append(urlEncode(rawdata));
        form.append("&times=2");
        form.append("&decrypt=1");
        byte[] body = form.toString().getBytes(StandardCharsets.ISO_8859_1);

        HttpURLConnection conn = (HttpURLConnection) new URL(MATCH_URL).openConnection();
        try {
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(15000);
            conn.setRequestProperty("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8");
            conn.setRequestProperty("Accept", "*/*");
            conn.setRequestProperty("Accept-Language", "zh-CN,zh-TW;q=0.9,zh;q=0.8");
            conn.setRequestProperty("Cache-Control", "no-cache");
            conn.setRequestProperty("Pragma", "no-cache");
            OutputStream os = conn.getOutputStream();
            os.write(body);
            os.flush();
            os.close();
            int code = conn.getResponseCode();
            java.io.InputStream is = code >= 200 && code < 300 ? conn.getInputStream() : conn.getErrorStream();
            if (is == null) throw new RuntimeException("HTTP " + code);
            byte[] resp = readAll(is);
            is.close();
            return new String(resp, StandardCharsets.UTF_8);
        } finally {
            conn.disconnect();
        }
    }

    private static String urlEncode(String value) throws Exception {
        return java.net.URLEncoder.encode(value, "UTF-8");
    }

    private static byte[] readAll(java.io.InputStream is) throws Exception {
        java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = is.read(buf)) > 0) bos.write(buf, 0, n);
        return bos.toByteArray();
    }

    /** Parse response.data.result -> array of {name, artist}. */
    private WritableArray parseResult(JSONObject root) {
        WritableArray list = Arguments.createArray();
        try {
            JSONObject data = root.optJSONObject("data");
            if (data == null) return list;
            JSONArray result = data.optJSONArray("result");
            if (result == null) return list;
            for (int i = 0; i < result.length(); i++) {
                JSONObject item = result.optJSONObject(i);
                if (item == null) continue;
                JSONObject song = item.optJSONObject("song");
                if (song == null) continue;
                String name = song.optString("name", "");
                StringBuilder artists = new StringBuilder();
                JSONArray artistArr = song.optJSONArray("artists");
                if (artistArr != null) {
                    for (int j = 0; j < artistArr.length(); j++) {
                        JSONObject a = artistArr.optJSONObject(j);
                        if (a == null) continue;
                        if (artists.length() > 0) artists.append("/");
                        artists.append(a.optString("name", ""));
                    }
                }
                String album = "";
                JSONObject albumObj = song.optJSONObject("album");
                if (albumObj != null) album = albumObj.optString("name", "");
                if (name.isEmpty()) continue;
                WritableMap map = Arguments.createMap();
                map.putString("name", name);
                map.putString("artist", artists.toString());
                map.putString("album", album);
                list.pushMap(map);
            }
        } catch (Exception e) {
            Log.e(TAG, "parse result failed", e);
        }
        return list;
    }
}
