/*
 * Decompiled with CFR 0.152.
 */
package org.jni_zero;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Target(value={ElementType.TYPE_USE})
@Retention(value=RetentionPolicy.CLASS)
public @interface JniType {
    public String value();
}

