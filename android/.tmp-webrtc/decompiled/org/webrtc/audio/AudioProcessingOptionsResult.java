/*
 * Decompiled with CFR 0.152.
 */
package org.webrtc.audio;

public final class AudioProcessingOptionsResult {
    public final Code code;
    public final String message;

    public AudioProcessingOptionsResult(Code code, String message) {
        this.code = code;
        this.message = message;
    }

    public boolean isSuccess() {
        return this.code == Code.APPLIED || this.code == Code.STORED;
    }

    public static AudioProcessingOptionsResult stored() {
        return new AudioProcessingOptionsResult(Code.STORED, "");
    }

    public static AudioProcessingOptionsResult rejected(Code code, String message) {
        return new AudioProcessingOptionsResult(code, message);
    }

    public static AudioProcessingOptionsResult fromNativeCode(int nativeCode) {
        return AudioProcessingOptionsResult.fromNativeCodeAndMessage(nativeCode, "");
    }

    public static AudioProcessingOptionsResult fromNativeResult(String nativeResult) {
        if (nativeResult == null) {
            return AudioProcessingOptionsResult.rejected(Code.APPLY_FAILED, "Missing native audio processing result");
        }
        int separator = nativeResult.indexOf(10);
        String nativeCode = separator < 0 ? nativeResult : nativeResult.substring(0, separator);
        String message = separator < 0 ? "" : nativeResult.substring(separator + 1);
        try {
            return AudioProcessingOptionsResult.fromNativeCodeAndMessage(Integer.parseInt(nativeCode), message);
        }
        catch (NumberFormatException e) {
            return AudioProcessingOptionsResult.rejected(Code.APPLY_FAILED, "Invalid native audio processing result");
        }
    }

    private static AudioProcessingOptionsResult fromNativeCodeAndMessage(int nativeCode, String message) {
        Code[] values = Code.values();
        if (nativeCode < 0 || nativeCode >= values.length) {
            return AudioProcessingOptionsResult.rejected(Code.APPLY_FAILED, "Unknown native audio processing result code");
        }
        Code code = values[nativeCode];
        if (message == null || message.isEmpty()) {
            message = AudioProcessingOptionsResult.defaultMessage(code);
        }
        return new AudioProcessingOptionsResult(code, message);
    }

    private static String defaultMessage(Code code) {
        switch (code.ordinal()) {
            case 0: 
            case 1: {
                return "";
            }
            case 2: {
                return "Audio processing options can only be set on local audio tracks";
            }
            case 3: {
                return "Audio processing options contain an invalid platform/software combination";
            }
            case 4: {
                return "Requested platform audio processing is not available";
            }
        }
        return "Failed to apply audio processing options";
    }

    public static enum Code {
        APPLIED,
        STORED,
        REJECTED_REMOTE_TRACK,
        REJECTED_INVALID_COMBINATION,
        REJECTED_PLATFORM_UNAVAILABLE,
        APPLY_FAILED;

    }
}

