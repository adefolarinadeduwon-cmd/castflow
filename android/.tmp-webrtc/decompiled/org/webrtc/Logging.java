/*
 * Decompiled with CFR 0.152.
 * 
 * Could not load the following classes:
 *  androidx.annotation.Nullable
 */
package org.webrtc;

import androidx.annotation.Nullable;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.util.logging.Level;
import java.util.logging.Logger;
import org.webrtc.Loggable;

public class Logging {
    private static final Logger fallbackLogger = Logging.createFallbackLogger();
    private static volatile boolean loggingEnabled;
    @Nullable
    private static Loggable loggable;
    private static Severity loggableSeverity;

    private static Logger createFallbackLogger() {
        Logger fallbackLogger = Logger.getLogger("org.webrtc.Logging");
        fallbackLogger.setLevel(Level.ALL);
        return fallbackLogger;
    }

    static void injectLoggable(Loggable injectedLoggable, Severity severity) {
        if (injectedLoggable != null) {
            loggable = injectedLoggable;
            loggableSeverity = severity;
        }
    }

    static void deleteInjectedLoggable() {
        loggable = null;
    }

    public static void enableLogThreads() {
        Logging.nativeEnableLogThreads();
    }

    public static void enableLogTimeStamps() {
        Logging.nativeEnableLogTimeStamps();
    }

    public static synchronized void enableLogToDebugOutput(Severity severity) {
        if (loggable != null) {
            throw new IllegalStateException("Logging to native debug output not supported while Loggable is injected. Delete the Loggable before calling this method.");
        }
        Logging.nativeEnableLogToDebugOutput(severity.ordinal());
        loggingEnabled = true;
    }

    public static void log(Severity severity, String tag, String message) {
        if (tag == null || message == null) {
            throw new IllegalArgumentException("Logging tag or message may not be null.");
        }
        if (loggable != null) {
            if (severity.ordinal() < loggableSeverity.ordinal()) {
                return;
            }
            loggable.onLogMessage(message, severity, tag);
            return;
        }
        if (loggingEnabled) {
            Logging.nativeLog(severity.ordinal(), tag, message);
            return;
        }
        fallbackLogger.log(switch (severity.ordinal()) {
            case 3 -> Level.SEVERE;
            case 2 -> Level.WARNING;
            case 1 -> Level.INFO;
            default -> Level.FINE;
        }, tag + ": " + message);
    }

    public static void d(String tag, String message) {
        Logging.log(Severity.LS_INFO, tag, message);
    }

    public static void e(String tag, String message) {
        Logging.log(Severity.LS_ERROR, tag, message);
    }

    public static void w(String tag, String message) {
        Logging.log(Severity.LS_WARNING, tag, message);
    }

    public static void e(String tag, String message, Throwable e) {
        Logging.log(Severity.LS_ERROR, tag, message);
        Logging.log(Severity.LS_ERROR, tag, e.toString());
        Logging.log(Severity.LS_ERROR, tag, Logging.getStackTraceString(e));
    }

    public static void w(String tag, String message, Throwable e) {
        Logging.log(Severity.LS_WARNING, tag, message);
        Logging.log(Severity.LS_WARNING, tag, e.toString());
        Logging.log(Severity.LS_WARNING, tag, Logging.getStackTraceString(e));
    }

    public static void v(String tag, String message) {
        Logging.log(Severity.LS_VERBOSE, tag, message);
    }

    private static String getStackTraceString(Throwable e) {
        if (e == null) {
            return "";
        }
        StringWriter sw = new StringWriter();
        PrintWriter pw = new PrintWriter(sw);
        e.printStackTrace(pw);
        return sw.toString();
    }

    private static native void nativeEnableLogToDebugOutput(int var0);

    private static native void nativeEnableLogThreads();

    private static native void nativeEnableLogTimeStamps();

    private static native void nativeLog(int var0, String var1, String var2);

    public static enum Severity {
        LS_VERBOSE,
        LS_INFO,
        LS_WARNING,
        LS_ERROR,
        LS_NONE;

    }
}

