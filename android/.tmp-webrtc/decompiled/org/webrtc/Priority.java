/*
 * Decompiled with CFR 0.152.
 */
package org.webrtc;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Target(value={ElementType.TYPE_USE})
@Retention(value=RetentionPolicy.SOURCE)
public @interface Priority {
    public static final int VERY_LOW = 0;
    public static final int LOW = 1;
    public static final int MEDIUM = 2;
    public static final int HIGH = 3;
}

