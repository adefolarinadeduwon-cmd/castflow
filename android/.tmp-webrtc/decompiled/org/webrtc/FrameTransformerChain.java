/*
 * Decompiled with CFR 0.152.
 */
package org.webrtc;

import org.webrtc.FrameTransformer;
import org.webrtc.JniCommon;

public class FrameTransformerChain
implements FrameTransformer {
    private long nativeFrameTransformerChain;

    public FrameTransformerChain(FrameTransformer first, FrameTransformer second) {
        if (first == null || second == null) {
            throw new IllegalArgumentException("Chain stages must not be null.");
        }
        this.nativeFrameTransformerChain = FrameTransformerChain.nativeCreateFrameTransformerChain(first.getNativeFrameTransformer(), second.getNativeFrameTransformer());
    }

    @Override
    public long getNativeFrameTransformer() {
        this.checkExists();
        return this.nativeFrameTransformerChain;
    }

    public void dispose() {
        this.checkExists();
        JniCommon.nativeReleaseRef(this.nativeFrameTransformerChain);
        this.nativeFrameTransformerChain = 0L;
    }

    private void checkExists() {
        if (this.nativeFrameTransformerChain == 0L) {
            throw new IllegalStateException("FrameTransformerChain has been disposed.");
        }
    }

    private static native long nativeCreateFrameTransformerChain(long var0, long var2);
}

