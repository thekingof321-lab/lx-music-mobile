package cn.toside.music.mobile.recognition;

import android.util.Base64;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.zip.Deflater;

import javax.crypto.Cipher;
import javax.crypto.spec.SecretKeySpec;

/**
 * NetEase Cloud Music "audio match" fingerprint.
 * Ported from the pure-Go implementation of the afp.wasm algorithm:
 * github.com/XiaoMengXinX/NeteaseCloudMusic-Audio-Recognize-Reverse (GPL-3.0).
 *
 * Pipeline: 8kHz mono PCM -> 2048-pt KISS FFT (Hamming) -> power spectrum ->
 * log + mean -> 3x3 peak picking -> interference/rival filters ->
 * serialize -> zlib(6) -> PKCS7 -> AES-128-ECB -> base64.
 */
final class NcmFingerprint {
    private static final int FFT_LEN = 2048;
    private static final int HOP_LEN = 160;
    private static final int SPEC_BINS = 1025;
    private static final int FREQ_LO = 25;
    private static final int FREQ_HI = 1024;
    private static final int BAND_BINS = FREQ_HI - FREQ_LO; // 999
    private static final String VER_STR = "hyai_1.2.0_client_1.0.0";
    private static final String AES_KEY = "4B97221F27F02907";
    private static final float EPS = 1.119209287026024e-06f;

    private static final float[] hamming = new float[FFT_LEN];
    private static final int[] factors;
    private static final float[] twiddleRe = new float[FFT_LEN];
    private static final float[] twiddleIm = new float[FFT_LEN];

    static {
        for (int i = 0; i < FFT_LEN; i++) {
            hamming[i] = (float) (0.54 - 0.46 * Math.cos(2 * Math.PI * i / (FFT_LEN - 1)));
        }
        factors = factor(FFT_LEN);
        double s = 2 * Math.PI / FFT_LEN;
        for (int i = 0; i < FFT_LEN; i++) {
            double p = -s * i;
            twiddleRe[i] = (float) Math.cos(p);
            twiddleIm[i] = (float) Math.sin(p);
        }
    }

    /** Reproduce kiss_fft's kf_factor for power-of-two n. */
    private static int[] factor(int n) {
        List<Integer> out = new ArrayList<>();
        int p = 4;
        int floorSqrt = (int) Math.floor(Math.sqrt(n));
        while (true) {
            while (n % p != 0) {
                switch (p) {
                    case 4: p = 2; break;
                    case 2: p = 3; break;
                    default: p += 2;
                }
                if (p > floorSqrt) p = n;
            }
            n /= p;
            out.add(p);
            out.add(n);
            if (n <= 1) break;
        }
        int[] arr = new int[out.size()];
        for (int i = 0; i < arr.length; i++) arr[i] = out.get(i);
        return arr;
    }

    // float32 rounding barriers to mirror Go's f32mul/f32add (no FMA fusion)
    private static float f32(double v) { return Float.intBitsToFloat(Float.floatToIntBits((float) v)); }
    private static float fmul(float a, float b) { return f32(a * b); }
    private static float fadd(float a, float b) { return f32(a + b); }
    private static float fsub(float a, float b) { return f32(a - b); }

    // complex multiply -> returns packed [re, im]
    private static void cmul(float ar, float ai, float br, float bi, float[] out) {
        out[0] = fsub(fmul(ar, br), fmul(ai, bi));
        out[1] = fadd(fmul(ar, bi), fmul(ai, br));
    }

    private static void fftWork(float[] fre, float[] fim, float[] outRe, float[] outIm,
                                int fstride, int inStride, int fiBase, int off, int fo, int[] fac) {
        int p = fac[0], m = fac[1];
        if (m == 1) {
            int fi = fiBase;
            for (int j = 0; j < p; j++) {
                outRe[fo + j] = fre[fi];
                outIm[fo + j] = fim[fi];
                fi += fstride * inStride;
            }
        } else {
            int fi = fiBase;
            for (int j = 0; j < p; j++) {
                fftWork(fre, fim, outRe, outIm, fstride * p, inStride, fi, 0, fo + j * m,
                        java.util.Arrays.copyOfRange(fac, 2, fac.length));
                fi += fstride * inStride;
            }
        }
        if (p == 2) bfly2(outRe, outIm, fo, fstride, m);
        else if (p == 4) bfly4(outRe, outIm, fo, fstride, m);
    }

    private static void bfly2(float[] re, float[] im, int fo, int fstride, int m) {
        int tw = 0;
        float[] tmp = new float[2];
        for (int i = 0; i < m; i++) {
            cmul(re[fo + i + m], im[fo + i + m], twiddleRe[tw], twiddleIm[tw], tmp);
            tw += fstride;
            re[fo + i + m] = fsub(re[fo + i], tmp[0]);
            im[fo + i + m] = fsub(im[fo + i], tmp[1]);
            re[fo + i] = fadd(re[fo + i], tmp[0]);
            im[fo + i] = fadd(im[fo + i], tmp[1]);
        }
    }

    private static void bfly4(float[] re, float[] im, int fo, int fstride, int m) {
        int tw1 = 0, tw2 = 0, tw3 = 0;
        int m2 = 2 * m, m3 = 3 * m;
        float[] s0 = new float[2], s1 = new float[2], s2 = new float[2];
        for (int i = 0; i < m; i++) {
            cmul(re[fo + i + m], im[fo + i + m], twiddleRe[tw1], twiddleIm[tw1], s0);
            cmul(re[fo + i + m2], im[fo + i + m2], twiddleRe[tw2], twiddleIm[tw2], s1);
            cmul(re[fo + i + m3], im[fo + i + m3], twiddleRe[tw3], twiddleIm[tw3], s2);
            float s5r = fsub(re[fo + i], s1[0]);
            float s5i = fsub(im[fo + i], s1[1]);
            re[fo + i] = fadd(re[fo + i], s1[0]);
            im[fo + i] = fadd(im[fo + i], s1[1]);
            float s3r = fadd(s0[0], s2[0]);
            float s3i = fadd(s0[1], s2[1]);
            float s4r = fsub(s0[0], s2[0]);
            float s4i = fsub(s0[1], s2[1]);
            re[fo + i + m2] = fsub(re[fo + i], s3r);
            im[fo + i + m2] = fsub(im[fo + i], s3i);
            re[fo + i] = fadd(re[fo + i], s3r);
            im[fo + i] = fadd(im[fo + i], s3i);
            re[fo + i + m] = fadd(s5r, s4i);
            im[fo + i + m] = fsub(s5i, s4r);
            re[fo + i + m3] = fsub(s5r, s4i);
            im[fo + i + m3] = fadd(s5i, s4r);
            tw1 += fstride;
            tw2 += fstride * 2;
            tw3 += fstride * 3;
        }
    }

    private static final class Peak {
        int bin, frame;
        float val;
        Peak(int bin, int frame, float val) { this.bin = bin; this.frame = frame; this.val = val; }
    }

    /** musl-style float log approximation is close enough; peaks only need approximate levels. */
    private static float logf32(float x) {
        return (float) Math.log(x);
    }

    /** Compute the base64 rawdata fingerprint from 8kHz mono float PCM. */
    static String fingerprint(float[] pcm) {
        int frames = 1 + (pcm.length - FFT_LEN) / HOP_LEN;
        if (frames < 1) throw new IllegalArgumentException("audio too short");

        // power spectrogram (frame-major)
        float[] spec = new float[frames * SPEC_BINS];
        float[] fre = new float[FFT_LEN];
        float[] fim = new float[FFT_LEN];
        float[] outRe = new float[FFT_LEN];
        float[] outIm = new float[FFT_LEN];
        for (int f = 0; f < frames; f++) {
            int base = f * HOP_LEN;
            for (int i = 0; i < FFT_LEN; i++) {
                fre[i] = fmul(pcm[base + i], hamming[i]);
                fim[i] = 0f;
            }
            fftWork(fre, fim, outRe, outIm, 1, 1, 0, 0, 0, factors);
            int off = f * SPEC_BINS;
            for (int b = 0; b < SPEC_BINS; b++) {
                spec[off + b] = fadd(fmul(outRe[b], outRe[b]), fmul(outIm[b], outIm[b]));
            }
        }

        // transpose band 25..1023, sqrt -> log -> subtract global mean
        float[] mat = new float[BAND_BINS * frames];
        int idx = 0;
        for (int b = 0; b < BAND_BINS; b++) {
            int off = b + FREQ_LO;
            for (int f = 0; f < frames; f++) {
                mat[idx++] = (float) Math.sqrt(spec[f * SPEC_BINS + off]);
            }
        }
        double sum = 0;
        for (int i = 0; i < mat.length; i++) {
            float v = mat[i] < EPS ? EPS : mat[i];
            float l = logf32(v);
            mat[i] = l;
            sum += l;
        }
        float mean = (float) (sum / mat.length);
        for (int i = 0; i < mat.length; i++) mat[i] = fsub(mat[i], mean);

        // 3x3 local maxima
        List<Peak> peaks = new ArrayList<>();
        for (int b = 0; b < BAND_BINS; b++) {
            int b0 = Math.max(0, b - 1), b1 = Math.min(BAND_BINS, b + 2);
            int row = b * frames;
            for (int f = 0; f < frames; ) {
                float c = mat[row + f];
                int f0 = Math.max(0, f - 1), f1 = Math.min(frames, f + 2);
                boolean isMax = true;
                for (int bb = b0; bb < b1 && isMax; bb++) {
                    int r = bb * frames;
                    for (int ff = f0; ff < f1; ff++) {
                        if (mat[r + ff] > c) { isMax = false; break; }
                    }
                }
                if (isMax) {
                    peaks.add(new Peak(b, f, c));
                    f += 2; // wasm skips the next frame after a peak
                } else {
                    f++;
                }
            }
        }

        // interference filter
        List<Peak> filtered = new ArrayList<>();
        for (Peak p : peaks) {
            float c = p.val;
            if (c <= 0) continue;
            int b0 = Math.max(0, p.bin - 10), b1 = Math.min(BAND_BINS, p.bin + 11);
            int f0 = Math.max(0, p.frame - 5), f1 = Math.min(frames, p.frame + 6);
            float s = 0f;
            int cnt = 0;
            for (int bb = b0; bb < b1; bb++) {
                int r = bb * frames;
                for (int ff = f0; ff < f1; ff++) { s = fadd(s, mat[r + ff]); cnt++; }
            }
            float m = fdiv(s, (float) cnt);
            if (m > 2f || fsub(c, m) > 1f) filtered.add(p);
        }
        peaks = filtered;

        // rival suppression
        List<Peak> survived = new ArrayList<>();
        for (Peak p : peaks) {
            float c = p.val;
            int b0 = Math.max(0, p.bin - 30), b1 = Math.min(BAND_BINS, p.bin + 31);
            int f0 = Math.max(0, p.frame - 8), f1 = Math.min(frames, p.frame + 9);
            boolean shadowed = false;
            for (int bb = b0; bb < b1 && !shadowed; bb++) {
                int r = bb * frames;
                for (int ff = f0; ff < f1; ff++) {
                    if (mat[r + ff] > c) { shadowed = true; break; }
                }
            }
            if (!shadowed) survived.add(new Peak(p.bin + FREQ_LO, p.frame, c));
        }
        survived.sort(Comparator.comparingInt((Peak p) -> p.frame).thenComparingInt(p -> p.bin));

        // serialize plaintext
        ByteArrayOutputStream plain = new ByteArrayOutputStream();
        appendU32(plain, VER_STR.length());
        writeBytes(plain, VER_STR.getBytes(StandardCharsets.UTF_8));
        appendU32(plain, 0);
        appendF32(plain, 0f);
        float duration = (float) pcm.length / 8000f;
        appendF32(plain, duration);
        writeBytes(plain, "FPVER".getBytes(StandardCharsets.US_ASCII));
        appendU32(plain, VER_STR.length());
        writeBytes(plain, VER_STR.getBytes(StandardCharsets.UTF_8));
        writeBytes(plain, "Peak".getBytes(StandardCharsets.US_ASCII));
        appendU32(plain, survived.size());
        for (Peak p : survived) {
            appendU32(plain, p.bin);
            appendU32(plain, p.frame);
            appendF32(plain, p.val);
        }

        // zlib level 6
        Deflater def = new Deflater(6);
        byte[] raw = plain.toByteArray();
        def.setInput(raw);
        def.finish();
        ByteArrayOutputStream compressed = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        while (!def.finished()) {
            int n = def.deflate(buf);
            if (n <= 0) break;
            compressed.write(buf, 0, n);
        }
        def.end();
        byte[] data = compressed.toByteArray();

        // PKCS#7
        int pad = 16 - (data.length % 16);
        byte[] padded = new byte[data.length + pad];
        System.arraycopy(data, 0, padded, 0, data.length);
        for (int i = data.length; i < padded.length; i++) padded[i] = (byte) pad;

        // AES-128-ECB
        try {
            Cipher cipher = Cipher.getInstance("AES/ECB/NoPadding");
            SecretKeySpec key = new SecretKeySpec(AES_KEY.getBytes(StandardCharsets.US_ASCII), "AES");
            cipher.init(Cipher.ENCRYPT_MODE, key);
            byte[] enc = cipher.doFinal(padded);
            return Base64.encodeToString(enc, Base64.NO_WRAP);
        } catch (Exception e) {
            throw new RuntimeException("AES encrypt failed: " + e.getMessage());
        }
    }

    private static float fdiv(float a, float b) { return f32(a / b); }
    private static void writeBytes(ByteArrayOutputStream b, byte[] v) { b.write(v, 0, v.length); }
    private static void appendU32(ByteArrayOutputStream b, int v) {
        b.write(v & 0xff); b.write((v >> 8) & 0xff); b.write((v >> 16) & 0xff); b.write((v >> 24) & 0xff);
    }
    private static void appendF32(ByteArrayOutputStream b, float v) {
        int bits = Float.floatToIntBits(v);
        appendU32(b, bits);
    }
}
