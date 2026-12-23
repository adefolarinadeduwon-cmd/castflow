/*
 * Decompiled with CFR 0.152.
 */
package org.jni_zero;

import org.jni_zero.JniPtrInner;
import org.jni_zero.JniTypeToken;

class JniPtrImpl<T extends JniTypeToken>
implements JniPtrInner<T> {
    private long mNativePtr;

    JniPtrImpl(long nativePtr) {
        if (nativePtr == 0L) {
            throw new IllegalArgumentException("JNI Zero internal error: if the pointer is 0, it should be converted to null");
        }
        this.mNativePtr = nativePtr;
    }

    void release() {
        this.mNativePtr = 0L;
    }

    @Override
    public long getNativePtr() {
        if (this.mNativePtr == 0L) {
            throw new IllegalStateException("Trying to access an already-released JniPtr");
        }
        return this.mNativePtr;
    }
}

