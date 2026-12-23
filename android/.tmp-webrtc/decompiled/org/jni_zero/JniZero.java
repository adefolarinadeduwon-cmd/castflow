/*
 * Decompiled with CFR 0.152.
 * 
 * Could not load the following classes:
 *  org.jni_zero.JniZeroJni
 */
package org.jni_zero;

import java.util.Collections;
import org.jni_zero.CalledByNative;
import org.jni_zero.JNINamespace;
import org.jni_zero.JniZeroJni;

@JNINamespace(value="jni_zero")
public class JniZero {
    private static ClassLoader sPendingJniClassLoader;
    private static boolean sInitialized;

    public static void setJniClassLoader(ClassLoader classLoader) {
        if (sInitialized) {
            JniZeroJni.get().setJniClassLoader(classLoader);
        } else {
            sPendingJniClassLoader = classLoader;
        }
    }

    @CalledByNative
    private static Object[] init() {
        sInitialized = true;
        ClassLoader jniClassLoader = sPendingJniClassLoader;
        if (jniClassLoader != null) {
            sPendingJniClassLoader = null;
        } else {
            jniClassLoader = JniZero.class.getClassLoader();
        }
        return new Object[]{Collections.EMPTY_LIST, Collections.EMPTY_MAP, jniClassLoader};
    }

    @CalledByNative
    private static void crashIfMultiplexingMisaligned(long wholeHash, long priorityHash) {
        block3: {
            try {
                long javaWholeHash = Class.forName("J.N").getField("WHOLE_HASH").getLong(null);
                long javaPriorityHash = Class.forName("J.N").getField("PRIORITY_HASH").getLong(null);
                if (javaWholeHash != wholeHash && javaWholeHash != priorityHash && javaPriorityHash != wholeHash) {
                    throw new RuntimeException("JNI Zero multiplexing hashes do not align. Native: " + wholeHash + " or " + priorityHash + " Java: " + javaWholeHash + " or " + javaPriorityHash);
                }
            }
            catch (ReflectiveOperationException e) {
                if ($assertionsDisabled) break block3;
                throw new AssertionError((Object)("JNI multiplexing hash lookup failed with " + e.getMessage()));
            }
        }
    }

    static interface Natives {
        public void setJniClassLoader(ClassLoader var1);
    }
}

