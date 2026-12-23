/*
 * Decompiled with CFR 0.152.
 */
package org.jni_zero;

import org.jni_zero.JniPtr;
import org.jni_zero.JniTypeToken;

interface JniPtrInner<T extends JniTypeToken>
extends JniPtr<T> {
    public long getNativePtr();
}

