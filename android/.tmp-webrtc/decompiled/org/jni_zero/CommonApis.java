/*
 * Decompiled with CFR 0.152.
 */
package org.jni_zero;

import java.util.HashMap;
import java.util.Map;
import org.jni_zero.CalledByNative;
import org.jni_zero.JNINamespace;

@JNINamespace(value="jni_zero")
public class CommonApis {
    @CalledByNative
    private static Object[] mapToArray(Map<Object, Object> map) {
        Object[] ret = new Object[map.size() * 2];
        int i = 0;
        for (Map.Entry<Object, Object> entry : map.entrySet()) {
            ret[i++] = entry.getKey();
            ret[i++] = entry.getValue();
        }
        return ret;
    }

    @CalledByNative
    private static Map<Object, Object> arrayToMap(Object[] array) {
        int len = array.length;
        HashMap<Object, Object> ret = new HashMap<Object, Object>(len / 2);
        for (int i = 0; i < len; i += 2) {
            ret.put(array[i], array[i + 1]);
        }
        return ret;
    }
}

