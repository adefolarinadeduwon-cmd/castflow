/*
 * Decompiled with CFR 0.152.
 */
package org.webrtc.audio;

import org.webrtc.CalledByNative;
import org.webrtc.audio.AudioProcessingComponentState;

public final class AudioProcessingState {
    public final boolean hasAudioProcessingModule;
    public final AudioProcessingComponentState echoCancellation;
    public final AudioProcessingComponentState noiseSuppression;
    public final AudioProcessingComponentState autoGainControl;
    public final AudioProcessingComponentState highPassFilter;

    @CalledByNative
    AudioProcessingState(boolean hasAudioProcessingModule, AudioProcessingComponentState echoCancellation, AudioProcessingComponentState noiseSuppression, AudioProcessingComponentState autoGainControl, AudioProcessingComponentState highPassFilter) {
        this.hasAudioProcessingModule = hasAudioProcessingModule;
        this.echoCancellation = echoCancellation;
        this.noiseSuppression = noiseSuppression;
        this.autoGainControl = autoGainControl;
        this.highPassFilter = highPassFilter;
    }
}

