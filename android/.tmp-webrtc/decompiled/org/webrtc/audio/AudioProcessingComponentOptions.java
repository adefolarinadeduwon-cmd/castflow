/*
 * Decompiled with CFR 0.152.
 */
package org.webrtc.audio;

import org.webrtc.CalledByNative;
import org.webrtc.audio.AudioProcessingMode;

public final class AudioProcessingComponentOptions {
    public final boolean isEnabled;
    public final AudioProcessingMode mode;

    public AudioProcessingComponentOptions(boolean isEnabled) {
        this(isEnabled, AudioProcessingMode.AUTOMATIC);
    }

    @CalledByNative
    public AudioProcessingComponentOptions(boolean isEnabled, AudioProcessingMode mode) {
        this.isEnabled = isEnabled;
        this.mode = AudioProcessingComponentOptions.checkNotNull(mode, "mode");
    }

    private static <T> T checkNotNull(T value, String name) {
        if (value == null) {
            throw new IllegalArgumentException(name + " is not allowed to be null");
        }
        return value;
    }
}

