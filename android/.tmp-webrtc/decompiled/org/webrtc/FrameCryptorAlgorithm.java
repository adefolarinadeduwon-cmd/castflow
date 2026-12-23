/*
 * Decompiled with CFR 0.152.
 */
package org.webrtc;

public enum FrameCryptorAlgorithm {
    AES_GCM(0);

    private final int value;

    private FrameCryptorAlgorithm(int value) {
        this.value = value;
    }

    public int getValue() {
        return this.value;
    }
}

