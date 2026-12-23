/*
 * Decompiled with CFR 0.152.
 */
package org.jni_zero;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import org.jni_zero.UsedReflectively;

@Target(value={ElementType.FIELD})
@Retention(value=RetentionPolicy.CLASS)
@UsedReflectively
public @interface AccessedByNative {
    public String value() default "";
}

