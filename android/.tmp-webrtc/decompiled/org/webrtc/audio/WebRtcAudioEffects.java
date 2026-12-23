/*
 * Decompiled with CFR 0.152.
 * 
 * Could not load the following classes:
 *  android.media.audiofx.AcousticEchoCanceler
 *  android.media.audiofx.AudioEffect
 *  android.media.audiofx.AudioEffect$Descriptor
 *  android.media.audiofx.NoiseSuppressor
 *  androidx.annotation.Nullable
 */
package org.webrtc.audio;

import android.media.audiofx.AcousticEchoCanceler;
import android.media.audiofx.AudioEffect;
import android.media.audiofx.NoiseSuppressor;
import androidx.annotation.Nullable;
import java.util.UUID;
import org.webrtc.Logging;
import org.webrtc.audio.WebRtcAudioUtils;

class WebRtcAudioEffects {
    private static final boolean DEBUG = false;
    private static final String TAG = "WebRtcAudioEffectsExternal";
    private static final UUID AOSP_ACOUSTIC_ECHO_CANCELER = UUID.fromString("bb392ec0-8d4d-11e0-a896-0002a5d5c51b");
    private static final UUID AOSP_NOISE_SUPPRESSOR = UUID.fromString("c06c8400-8e06-11e0-9cb6-0002a5d5c51b");
    @Nullable
    private static AudioEffect.Descriptor[] cachedEffects;
    @Nullable
    private AcousticEchoCanceler aec;
    @Nullable
    private NoiseSuppressor ns;
    private boolean shouldEnableAec;
    private boolean shouldEnableNs;

    public static boolean isAcousticEchoCancelerSupported() {
        return WebRtcAudioEffects.isEffectTypeAvailable(AudioEffect.EFFECT_TYPE_AEC, AOSP_ACOUSTIC_ECHO_CANCELER);
    }

    public static boolean isNoiseSuppressorSupported() {
        return WebRtcAudioEffects.isEffectTypeAvailable(AudioEffect.EFFECT_TYPE_NS, AOSP_NOISE_SUPPRESSOR);
    }

    public WebRtcAudioEffects() {
        Logging.d(TAG, "ctor" + WebRtcAudioUtils.getThreadInfo());
    }

    public synchronized boolean setAEC(boolean enable) {
        Logging.d(TAG, "setAEC(" + enable + ")");
        if (!WebRtcAudioEffects.isAcousticEchoCancelerSupported()) {
            Logging.w(TAG, "Platform AEC is not supported");
            this.shouldEnableAec = false;
            return false;
        }
        if (this.aec == null) {
            this.shouldEnableAec = enable;
            return true;
        }
        return this.toggleAEC(enable);
    }

    public synchronized boolean setNS(boolean enable) {
        Logging.d(TAG, "setNS(" + enable + ")");
        if (!WebRtcAudioEffects.isNoiseSuppressorSupported()) {
            Logging.w(TAG, "Platform NS is not supported");
            this.shouldEnableNs = false;
            return false;
        }
        if (this.ns == null) {
            this.shouldEnableNs = enable;
            return true;
        }
        return this.toggleNS(enable);
    }

    public synchronized boolean toggleAEC(boolean enable) {
        boolean togglingSucceeded;
        if (this.aec == null) {
            Logging.e(TAG, "Attempting to enable or disable nonexistent AcousticEchoCanceler.");
            return false;
        }
        Logging.d(TAG, "toggleAEC(" + enable + ")");
        boolean bl = togglingSucceeded = this.aec.setEnabled(enable) == 0;
        if (togglingSucceeded) {
            this.shouldEnableAec = enable;
        }
        Logging.d(TAG, "AcousticEchoCanceler: is now: " + (this.aec.getEnabled() ? "enabled" : "disabled"));
        return togglingSucceeded;
    }

    public synchronized boolean toggleNS(boolean enable) {
        boolean togglingSucceeded;
        if (this.ns == null) {
            Logging.e(TAG, "Attempting to enable or disable nonexistent NoiseSuppressor.");
            return false;
        }
        Logging.d(TAG, "toggleNS(" + enable + ")");
        boolean bl = togglingSucceeded = this.ns.setEnabled(enable) == 0;
        if (togglingSucceeded) {
            this.shouldEnableNs = enable;
        }
        Logging.d(TAG, "NoiseSuppressor: is now: " + (this.ns.getEnabled() ? "enabled" : "disabled"));
        return togglingSucceeded;
    }

    public synchronized boolean shouldEnableAEC() {
        return this.shouldEnableAec;
    }

    public synchronized boolean hasAEC() {
        return this.aec != null;
    }

    public synchronized boolean isAECEnabled() {
        return this.aec != null && this.aec.getEnabled();
    }

    public synchronized boolean shouldEnableNS() {
        return this.shouldEnableNs;
    }

    public synchronized boolean hasNS() {
        return this.ns != null;
    }

    public synchronized boolean isNSEnabled() {
        return this.ns != null && this.ns.getEnabled();
    }

    public synchronized State getState() {
        return new State(this.shouldEnableAec, this.aec == null ? null : Boolean.valueOf(this.aec.getEnabled()), this.shouldEnableNs, this.ns == null ? null : Boolean.valueOf(this.ns.getEnabled()));
    }

    public synchronized void enable(int audioSession) {
        boolean enable;
        boolean enabled;
        Logging.d(TAG, "enable(audioSession=" + audioSession + ")");
        WebRtcAudioEffects.assertTrue(this.aec == null);
        WebRtcAudioEffects.assertTrue(this.ns == null);
        if (WebRtcAudioEffects.isAcousticEchoCancelerSupported()) {
            this.aec = AcousticEchoCanceler.create((int)audioSession);
            if (this.aec != null) {
                enabled = this.aec.getEnabled();
                boolean bl = enable = this.shouldEnableAec && WebRtcAudioEffects.isAcousticEchoCancelerSupported();
                if (this.aec.setEnabled(enable) != 0) {
                    Logging.e(TAG, "Failed to set the AcousticEchoCanceler state");
                }
                Logging.d(TAG, "AcousticEchoCanceler: was " + (enabled ? "enabled" : "disabled") + ", enable: " + enable + ", is now: " + (this.aec.getEnabled() ? "enabled" : "disabled"));
            } else {
                Logging.e(TAG, "Failed to create the AcousticEchoCanceler instance");
            }
        }
        if (WebRtcAudioEffects.isNoiseSuppressorSupported()) {
            this.ns = NoiseSuppressor.create((int)audioSession);
            if (this.ns != null) {
                enabled = this.ns.getEnabled();
                boolean bl = enable = this.shouldEnableNs && WebRtcAudioEffects.isNoiseSuppressorSupported();
                if (this.ns.setEnabled(enable) != 0) {
                    Logging.e(TAG, "Failed to set the NoiseSuppressor state");
                }
                Logging.d(TAG, "NoiseSuppressor: was " + (enabled ? "enabled" : "disabled") + ", enable: " + enable + ", is now: " + (this.ns.getEnabled() ? "enabled" : "disabled"));
            } else {
                Logging.e(TAG, "Failed to create the NoiseSuppressor instance");
            }
        }
    }

    public synchronized void release() {
        Logging.d(TAG, "release");
        if (this.aec != null) {
            this.aec.release();
            this.aec = null;
        }
        if (this.ns != null) {
            this.ns.release();
            this.ns = null;
        }
    }

    private boolean effectTypeIsVoIP(UUID type) {
        return AudioEffect.EFFECT_TYPE_AEC.equals(type) && WebRtcAudioEffects.isAcousticEchoCancelerSupported() || AudioEffect.EFFECT_TYPE_NS.equals(type) && WebRtcAudioEffects.isNoiseSuppressorSupported();
    }

    private static void assertTrue(boolean condition) {
        if (!condition) {
            throw new AssertionError((Object)"Expected condition to be true");
        }
    }

    @Nullable
    private static AudioEffect.Descriptor[] getAvailableEffects() {
        if (cachedEffects != null) {
            return cachedEffects;
        }
        cachedEffects = AudioEffect.queryEffects();
        return cachedEffects;
    }

    private static boolean isEffectTypeAvailable(UUID effectType, UUID blockListedUuid) {
        AudioEffect.Descriptor[] effects = WebRtcAudioEffects.getAvailableEffects();
        if (effects == null) {
            return false;
        }
        for (AudioEffect.Descriptor d : effects) {
            if (!d.type.equals(effectType)) continue;
            return !d.uuid.equals(blockListedUuid);
        }
        return false;
    }

    static final class State {
        final boolean isAecRequested;
        @Nullable
        final Boolean aecActive;
        final boolean isNsRequested;
        @Nullable
        final Boolean nsActive;

        State(boolean isAecRequested, @Nullable Boolean aecActive, boolean isNsRequested, @Nullable Boolean nsActive) {
            this.isAecRequested = isAecRequested;
            this.aecActive = aecActive;
            this.isNsRequested = isNsRequested;
            this.nsActive = nsActive;
        }
    }
}

