/*
 * Decompiled with CFR 0.152.
 */
package org.webrtc;

import org.webrtc.DataPacketCryptor;
import org.webrtc.FrameCryptorAlgorithm;
import org.webrtc.FrameCryptorKeyProvider;

public class DataPacketCryptorFactory {
    public static DataPacketCryptor createDataPacketCryptor(FrameCryptorAlgorithm algorithm, FrameCryptorKeyProvider keyProvider) {
        return DataPacketCryptorFactory.nativeCreateDataPacketCryptor(algorithm.getValue(), keyProvider.getNativeKeyProvider());
    }

    private static native DataPacketCryptor nativeCreateDataPacketCryptor(int var0, long var1);
}

