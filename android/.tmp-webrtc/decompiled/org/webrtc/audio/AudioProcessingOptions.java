/*
 * Decompiled with CFR 0.152.
 */
package org.webrtc.audio;

import org.webrtc.audio.AudioProcessingComponentOptions;
import org.webrtc.audio.AudioProcessingMode;

public final class AudioProcessingOptions {
    public final boolean echoCancellation;
    public final boolean noiseSuppression;
    public final boolean autoGainControl;
    public final boolean highPassFilter;
    public final AudioProcessingMode echoCancellationMode;
    public final AudioProcessingMode noiseSuppressionMode;
    public final AudioProcessingMode autoGainControlMode;
    public final AudioProcessingMode highPassFilterMode;

    public AudioProcessingOptions(boolean echoCancellation, boolean noiseSuppression, boolean autoGainControl, boolean highPassFilter) {
        this(new AudioProcessingComponentOptions(echoCancellation, AudioProcessingMode.AUTOMATIC), new AudioProcessingComponentOptions(noiseSuppression, AudioProcessingMode.AUTOMATIC), new AudioProcessingComponentOptions(autoGainControl, AudioProcessingMode.AUTOMATIC), new AudioProcessingComponentOptions(highPassFilter, AudioProcessingMode.AUTOMATIC));
    }

    public AudioProcessingOptions(AudioProcessingComponentOptions echoCancellationOptions, AudioProcessingComponentOptions noiseSuppressionOptions, AudioProcessingComponentOptions autoGainControlOptions, AudioProcessingComponentOptions highPassFilterOptions) {
        echoCancellationOptions = AudioProcessingOptions.checkNotNull(echoCancellationOptions, "echoCancellationOptions");
        noiseSuppressionOptions = AudioProcessingOptions.checkNotNull(noiseSuppressionOptions, "noiseSuppressionOptions");
        autoGainControlOptions = AudioProcessingOptions.checkNotNull(autoGainControlOptions, "autoGainControlOptions");
        highPassFilterOptions = AudioProcessingOptions.checkNotNull(highPassFilterOptions, "highPassFilterOptions");
        this.echoCancellation = echoCancellationOptions.isEnabled;
        this.noiseSuppression = noiseSuppressionOptions.isEnabled;
        this.autoGainControl = autoGainControlOptions.isEnabled;
        this.highPassFilter = highPassFilterOptions.isEnabled;
        this.echoCancellationMode = echoCancellationOptions.mode;
        this.noiseSuppressionMode = noiseSuppressionOptions.mode;
        this.autoGainControlMode = autoGainControlOptions.mode;
        this.highPassFilterMode = highPassFilterOptions.mode;
    }

    public static AudioProcessingOptions communication() {
        return new AudioProcessingOptions(true, true, true, true);
    }

    public static AudioProcessingOptions raw() {
        return new AudioProcessingOptions(false, false, false, false);
    }

    private static <T> T checkNotNull(T value, String name) {
        if (value == null) {
            throw new IllegalArgumentException(name + " is not allowed to be null");
        }
        return value;
    }
}

