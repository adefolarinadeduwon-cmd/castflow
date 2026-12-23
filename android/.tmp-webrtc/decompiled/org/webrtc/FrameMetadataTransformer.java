/*
 * Decompiled with CFR 0.152.
 * 
 * Could not load the following classes:
 *  androidx.annotation.Nullable
 */
package org.webrtc;

import androidx.annotation.Nullable;
import org.webrtc.FrameMetadata;
import org.webrtc.FrameTransformer;
import org.webrtc.JniCommon;

public class FrameMetadataTransformer
implements FrameTransformer {
    private long nativeFrameMetadataTransformer;
    private final Direction direction;

    FrameMetadataTransformer(long nativeFrameMetadataTransformer, Direction direction) {
        this.nativeFrameMetadataTransformer = nativeFrameMetadataTransformer;
        this.direction = direction;
    }

    public Direction getDirection() {
        return this.direction;
    }

    public void setEnabled(boolean enabled) {
        this.checkExists();
        FrameMetadataTransformer.nativeSetEnabled(this.nativeFrameMetadataTransformer, enabled);
    }

    public boolean isEnabled() {
        this.checkExists();
        return FrameMetadataTransformer.nativeIsEnabled(this.nativeFrameMetadataTransformer);
    }

    @Nullable
    public FrameMetadata lookup(long rtpTimestamp) {
        this.checkExists();
        return FrameMetadataTransformer.nativeLookup(this.nativeFrameMetadataTransformer, rtpTimestamp);
    }

    public void dispose() {
        this.checkExists();
        JniCommon.nativeReleaseRef(this.nativeFrameMetadataTransformer);
        this.nativeFrameMetadataTransformer = 0L;
    }

    @Override
    public long getNativeFrameTransformer() {
        this.checkExists();
        return FrameMetadataTransformer.nativeGetFrameTransformer(this.nativeFrameMetadataTransformer);
    }

    long getNativeFrameMetadataTransformer() {
        this.checkExists();
        return this.nativeFrameMetadataTransformer;
    }

    private void checkExists() {
        if (this.nativeFrameMetadataTransformer == 0L) {
            throw new IllegalStateException("FrameMetadataTransformer has been disposed.");
        }
    }

    private static native void nativeSetEnabled(long var0, boolean var2);

    private static native boolean nativeIsEnabled(long var0);

    @Nullable
    private static native FrameMetadata nativeLookup(long var0, long var2);

    private static native long nativeGetFrameTransformer(long var0);

    public static enum Direction {
        SEND(0),
        RECEIVE(1);

        private final int value;

        private Direction(int value) {
            this.value = value;
        }

        int getValue() {
            return this.value;
        }
    }
}

