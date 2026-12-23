/*
 * Decompiled with CFR 0.152.
 */
package org.jni_zero;

import java.util.ArrayList;
import org.jni_zero.JniTestInstanceHolder;

public class JniTestInstancesSnapshot {
    private final Object[] mValues;

    private JniTestInstancesSnapshot(Object[] values) {
        this.mValues = values;
    }

    /*
     * WARNING - Removed try catching itself - possible behaviour change.
     */
    public static JniTestInstancesSnapshot snapshotOverridesForTesting() {
        Class<JniTestInstanceHolder> clazz = JniTestInstanceHolder.class;
        synchronized (JniTestInstanceHolder.class) {
            ArrayList<JniTestInstanceHolder> holders = JniTestInstanceHolder.sAllOverrides;
            if (holders == null) {
                // ** MonitorExit[var0] (shouldn't be in output)
                return new JniTestInstancesSnapshot(new Object[0]);
            }
            Object[] overrideValues = new Object[holders.size()];
            int size = holders.size();
            for (int i = 0; i < size; ++i) {
                overrideValues[i] = holders.get((int)i).value;
            }
            // ** MonitorExit[var0] (shouldn't be in output)
            return new JniTestInstancesSnapshot(overrideValues);
        }
    }

    /*
     * WARNING - Removed try catching itself - possible behaviour change.
     */
    public static void restoreSnapshotForTesting(JniTestInstancesSnapshot overrides) {
        Class<JniTestInstanceHolder> clazz = JniTestInstanceHolder.class;
        synchronized (JniTestInstanceHolder.class) {
            int i;
            Object[] snapshotValues = overrides.mValues;
            ArrayList<JniTestInstanceHolder> holders = JniTestInstanceHolder.sAllOverrides;
            int snapshotSize = snapshotValues.length;
            if (holders == null) {
                assert (snapshotSize == 0);
                // ** MonitorExit[var1_1] (shouldn't be in output)
                return;
            }
            int holdersSize = holders.size();
            assert (holdersSize >= snapshotSize);
            for (i = 0; i < snapshotSize; ++i) {
                holders.get((int)i).value = snapshotValues[i];
            }
            for (i = snapshotSize; i < holdersSize; ++i) {
                holders.get((int)i).value = null;
            }
            // ** MonitorExit[var1_1] (shouldn't be in output)
            return;
        }
    }

    public static void clearAllForTesting() {
        JniTestInstancesSnapshot.restoreSnapshotForTesting(new JniTestInstancesSnapshot(new Object[0]));
    }
}

