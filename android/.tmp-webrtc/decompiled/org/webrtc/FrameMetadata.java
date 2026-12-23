/*
 * Decompiled with CFR 0.152.
 * 
 * Could not load the following classes:
 *  androidx.annotation.Nullable
 */
package org.webrtc;

import androidx.annotation.Nullable;
import org.webrtc.CalledByNative;

public class FrameMetadata {
    private final long userTimestampUs;
    private final long frameId;
    @Nullable
    private final byte[] userData;

    @CalledByNative
    public FrameMetadata(long userTimestampUs, long frameId, @Nullable byte[] userData) {
        this.userTimestampUs = userTimestampUs;
        this.frameId = frameId;
        this.userData = userData;
    }

    @CalledByNative
    public long getUserTimestampUs() {
        return this.userTimestampUs;
    }

    @CalledByNative
    public long getFrameId() {
        return this.frameId;
    }

    @Nullable
    @CalledByNative
    public byte[] getUserData() {
        return this.userData;
    }
}

