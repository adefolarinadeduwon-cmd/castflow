/*
 * Decompiled with CFR 0.152.
 */
package org.webrtc;

public enum FrameCryptorKeyDerivationAlgorithm {
    PBKDF2(0),
    HKDF(1);

    private final int value;

    private FrameCryptorKeyDerivationAlgorithm(int value) {
        this.value = value;
    }

    public int getValue() {
        return this.value;
    }
}

