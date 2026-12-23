/*
 * Decompiled with CFR 0.152.
 */
package org.webrtc;

import org.webrtc.FrameMetadataTransformer;

public class FrameMetadataTransformerFactory {
    public static FrameMetadataTransformer createFrameMetadataTransformer(FrameMetadataTransformer.Direction direction) {
        return new FrameMetadataTransformer(FrameMetadataTransformerFactory.nativeCreateFrameMetadataTransformer(direction.getValue()), direction);
    }

    private static native long nativeCreateFrameMetadataTransformer(int var0);
}

