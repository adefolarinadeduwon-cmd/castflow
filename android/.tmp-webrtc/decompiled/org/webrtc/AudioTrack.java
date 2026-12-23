/*
 * Decompiled with CFR 0.152.
 * 
 * Could not load the following classes:
 *  androidx.annotation.Nullable
 */
package org.webrtc;

import androidx.annotation.Nullable;
import java.util.IdentityHashMap;
import org.webrtc.AudioTrackSink;
import org.webrtc.MediaStreamTrack;
import org.webrtc.audio.AudioProcessingOptions;
import org.webrtc.audio.AudioProcessingOptionsResult;
import org.webrtc.audio.JavaAudioDeviceModule;

public class AudioTrack
extends MediaStreamTrack {
    private final IdentityHashMap<AudioTrackSink, Long> sinks = new IdentityHashMap();
    @Nullable
    private final AudioProcessingPlatformPolicy audioProcessingPlatformPolicy;

    public AudioTrack(long nativeTrack) {
        this(nativeTrack, null);
    }

    AudioTrack(long nativeTrack, @Nullable AudioProcessingPlatformPolicy audioProcessingPlatformPolicy) {
        super(nativeTrack);
        this.audioProcessingPlatformPolicy = audioProcessingPlatformPolicy;
    }

    public void setVolume(double volume) {
        AudioTrack.nativeSetVolume(this.getNativeAudioTrack(), volume);
    }

    public double getVolume() {
        return AudioTrack.nativeGetVolume(this.getNativeAudioTrack());
    }

    public AudioProcessingOptionsResult setAudioProcessingOptions(AudioProcessingOptions options) {
        if (options == null) {
            throw new IllegalArgumentException("AudioProcessingOptions is not allowed to be null");
        }
        boolean isEchoCancellationPlatformAvailable = this.audioProcessingPlatformPolicy == null ? JavaAudioDeviceModule.isBuiltInAcousticEchoCancelerSupported() : this.audioProcessingPlatformPolicy.isEchoCancellationPlatformAvailable;
        boolean isNoiseSuppressionPlatformAvailable = this.audioProcessingPlatformPolicy == null ? JavaAudioDeviceModule.isBuiltInNoiseSuppressorSupported() : this.audioProcessingPlatformPolicy.isNoiseSuppressionPlatformAvailable;
        return AudioProcessingOptionsResult.fromNativeResult(AudioTrack.nativeSetAudioProcessingOptions(this.getNativeAudioTrack(), options.echoCancellation, options.noiseSuppression, options.autoGainControl, options.highPassFilter, isEchoCancellationPlatformAvailable, isNoiseSuppressionPlatformAvailable, options.echoCancellationMode.ordinal(), options.noiseSuppressionMode.ordinal(), options.autoGainControlMode.ordinal(), options.highPassFilterMode.ordinal()));
    }

    public void addSink(AudioTrackSink sink) {
        if (sink == null) {
            throw new IllegalArgumentException("The AudioTrackSink is not allowed to be null");
        }
        if (!this.sinks.containsKey(sink)) {
            long nativeSink = AudioTrack.nativeWrapSink(sink);
            this.sinks.put(sink, nativeSink);
            AudioTrack.nativeAddSink(this.getNativeMediaStreamTrack(), nativeSink);
        }
    }

    public void removeSink(AudioTrackSink sink) {
        Long nativeSink = this.sinks.remove(sink);
        if (nativeSink != null) {
            AudioTrack.nativeRemoveSink(this.getNativeMediaStreamTrack(), nativeSink);
            AudioTrack.nativeFreeSink(nativeSink);
        }
    }

    @Override
    public void dispose() {
        for (long nativeSink : this.sinks.values()) {
            AudioTrack.nativeRemoveSink(this.getNativeMediaStreamTrack(), nativeSink);
            AudioTrack.nativeFreeSink(nativeSink);
        }
        this.sinks.clear();
        super.dispose();
    }

    long getNativeAudioTrack() {
        return this.getNativeMediaStreamTrack();
    }

    private static native void nativeSetVolume(long var0, double var2);

    private static native double nativeGetVolume(long var0);

    private static native String nativeSetAudioProcessingOptions(long var0, boolean var2, boolean var3, boolean var4, boolean var5, boolean var6, boolean var7, int var8, int var9, int var10, int var11);

    private static native void nativeAddSink(long var0, long var2);

    private static native void nativeRemoveSink(long var0, long var2);

    private static native long nativeWrapSink(AudioTrackSink var0);

    private static native void nativeFreeSink(long var0);

    static final class AudioProcessingPlatformPolicy {
        final boolean isEchoCancellationPlatformAvailable;
        final boolean isNoiseSuppressionPlatformAvailable;

        AudioProcessingPlatformPolicy(boolean isEchoCancellationPlatformAvailable, boolean isNoiseSuppressionPlatformAvailable) {
            this.isEchoCancellationPlatformAvailable = isEchoCancellationPlatformAvailable;
            this.isNoiseSuppressionPlatformAvailable = isNoiseSuppressionPlatformAvailable;
        }

        static AudioProcessingPlatformPolicy fromJavaAudioDeviceModule(JavaAudioDeviceModule audioDeviceModule) {
            JavaAudioDeviceModule.PlatformAudioProcessingState state = audioDeviceModule.getPlatformAudioProcessingState();
            return new AudioProcessingPlatformPolicy(state.echoCancellation.isAvailable, state.noiseSuppression.isAvailable);
        }
    }
}

