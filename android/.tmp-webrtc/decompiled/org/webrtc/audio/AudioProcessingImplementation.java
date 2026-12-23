/*
 * Decompiled with CFR 0.152.
 */
package org.webrtc.audio;

import org.webrtc.CalledByNative;

public enum AudioProcessingImplementation {
    UNKNOWN,
    DISABLED,
    SOFTWARE,
    PLATFORM,
    SOFTWARE_AND_PLATFORM;


    @CalledByNative
    static AudioProcessingImplementation fromNativeIndex(int nativeIndex) {
        return AudioProcessingImplementation.values()[nativeIndex];
    }
}

