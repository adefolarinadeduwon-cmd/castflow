/*
 * Decompiled with CFR 0.152.
 */
package org.webrtc.audio;

import org.webrtc.CalledByNative;

public enum AudioProcessingMode {
    AUTOMATIC,
    PLATFORM,
    SOFTWARE;


    @CalledByNative
    static AudioProcessingMode fromNativeIndex(int nativeIndex) {
        return AudioProcessingMode.values()[nativeIndex];
    }
}

