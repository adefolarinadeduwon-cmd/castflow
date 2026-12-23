/*
 * Decompiled with CFR 0.152.
 */
package org.jni_zero;

import java.util.ArrayList;

public class JniTestInstanceHolder {
    static ArrayList<JniTestInstanceHolder> sAllOverrides;
    public Object value;

    private JniTestInstanceHolder() {
    }

    public static synchronized JniTestInstanceHolder create() {
        if (sAllOverrides == null) {
            sAllOverrides = new ArrayList();
        }
        JniTestInstanceHolder ret = new JniTestInstanceHolder();
        sAllOverrides.add(ret);
        return ret;
    }
}

