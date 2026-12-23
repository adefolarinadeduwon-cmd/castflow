/*
 * Decompiled with CFR 0.152.
 */
package org.webrtc;

import org.webrtc.Environment;

public class TimestampAligner {
    private volatile long nativeTimestampAligner;

    @Deprecated
    public static long getRtcTimeNanos() {
        return Environment.builder().build().getCurrentTimeNanos();
    }

    @Deprecated
    public TimestampAligner() {
        this(Environment.builder().build());
    }

    public TimestampAligner(Environment webrtcEnv) {
        this.nativeTimestampAligner = TimestampAligner.nativeCreateTimestampAligner(webrtcEnv.ref());
    }

    public long translateTimestamp(long cameraTimeNs) {
        this.checkNativeAlignerExists();
        return TimestampAligner.nativeTranslateTimestamp(this.nativeTimestampAligner, cameraTimeNs);
    }

    public void dispose() {
        this.checkNativeAlignerExists();
        TimestampAligner.nativeReleaseTimestampAligner(this.nativeTimestampAligner);
        this.nativeTimestampAligner = 0L;
    }

    private void checkNativeAlignerExists() {
        if (this.nativeTimestampAligner == 0L) {
            throw new IllegalStateException("TimestampAligner has been disposed.");
        }
    }

    private static native long nativeCreateTimestampAligner(long var0);

    private static native void nativeReleaseTimestampAligner(long var0);

    private static native long nativeTranslateTimestamp(long var0, long var2);
}

