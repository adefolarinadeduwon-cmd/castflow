/*
 * Decompiled with CFR 0.152.
 * 
 * Could not load the following classes:
 *  androidx.annotation.NonNull
 *  androidx.annotation.Nullable
 */
package org.webrtc;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import org.webrtc.CalledByNative;
import org.webrtc.RtcException;

public class RtcError {
    private final RtcException error;

    private RtcError(RtcException error) {
        this.error = error;
    }

    @CalledByNative
    public static RtcError success() {
        return new RtcError(null);
    }

    @CalledByNative
    public static RtcError error(@NonNull String error) {
        return new RtcError(new RtcException(error));
    }

    public boolean isSuccess() {
        return this.error == null;
    }

    public boolean isError() {
        return this.error != null;
    }

    @Nullable
    public RtcException error() {
        return this.error;
    }

    public void throwError() {
        if (this.error != null) {
            throw this.error;
        }
    }
}

