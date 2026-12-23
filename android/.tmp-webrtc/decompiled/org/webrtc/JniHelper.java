/*
 * Decompiled with CFR 0.152.
 */
package org.webrtc;

import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.webrtc.CalledByNative;

class JniHelper {
    JniHelper() {
    }

    @CalledByNative
    static byte[] getStringBytes(String s) {
        return s.getBytes(StandardCharsets.ISO_8859_1);
    }

    @CalledByNative
    static Object getStringClass() {
        return String.class;
    }

    @CalledByNative
    static Object getKey(Map.Entry<?, ?> entry) {
        return entry.getKey();
    }

    @CalledByNative
    static Object getValue(Map.Entry<?, ?> entry) {
        return entry.getValue();
    }
}

