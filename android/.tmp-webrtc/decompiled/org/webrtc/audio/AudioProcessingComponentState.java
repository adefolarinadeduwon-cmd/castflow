/*
 * Decompiled with CFR 0.152.
 * 
 * Could not load the following classes:
 *  androidx.annotation.Nullable
 */
package org.webrtc.audio;

import androidx.annotation.Nullable;
import org.webrtc.CalledByNative;
import org.webrtc.audio.AudioProcessingComponentOptions;
import org.webrtc.audio.AudioProcessingImplementation;

public final class AudioProcessingComponentState {
    @Nullable
    public final AudioProcessingComponentOptions requested;
    public final boolean isSoftwareResolved;
    public final boolean isSoftwareActive;
    public final boolean isPlatformAvailable;
    public final boolean isPlatformResolved;
    public final boolean isPlatformActive;
    public final AudioProcessingImplementation effective;

    @CalledByNative
    AudioProcessingComponentState(@Nullable AudioProcessingComponentOptions requested, boolean isSoftwareResolved, boolean isSoftwareActive, boolean isPlatformAvailable, boolean isPlatformResolved, boolean isPlatformActive, AudioProcessingImplementation effective) {
        this.requested = requested;
        this.isSoftwareResolved = isSoftwareResolved;
        this.isSoftwareActive = isSoftwareActive;
        this.isPlatformAvailable = isPlatformAvailable;
        this.isPlatformResolved = isPlatformResolved;
        this.isPlatformActive = isPlatformActive;
        this.effective = effective;
    }
}

