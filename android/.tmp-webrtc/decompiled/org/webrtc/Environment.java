/*
 * Decompiled with CFR 0.152.
 * 
 * Could not load the following classes:
 *  androidx.annotation.Nullable
 */
package org.webrtc;

import androidx.annotation.Nullable;

public final class Environment
implements AutoCloseable {
    private final long webrtcEnv;

    public static Builder builder() {
        return new Builder();
    }

    public long ref() {
        return this.webrtcEnv;
    }

    public long getCurrentTimeNanos() {
        return Environment.nativeCurrentTimeNanos(this.webrtcEnv);
    }

    @Override
    public void close() {
        Environment.nativeFree(this.webrtcEnv);
    }

    private Environment(@Nullable String fieldTrials) {
        this.webrtcEnv = Environment.nativeCreate(fieldTrials);
    }

    private static native long nativeCreate(@Nullable String var0);

    private static native long nativeCurrentTimeNanos(long var0);

    private static native void nativeFree(long var0);

    public static class Builder {
        @Nullable
        private String fieldTrials;

        public Builder setFieldTrials(String fieldTrials) {
            this.fieldTrials = fieldTrials;
            return this;
        }

        public Environment build() {
            return new Environment(this.fieldTrials);
        }
    }
}

