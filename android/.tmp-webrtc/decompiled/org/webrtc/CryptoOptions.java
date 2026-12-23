/*
 * Decompiled with CFR 0.152.
 */
package org.webrtc;

import org.webrtc.CalledByNative;

public final class CryptoOptions {
    private final Srtp srtp;
    private final SFrame sframe;

    private CryptoOptions(boolean enableGcmCryptoSuites, boolean enableAes128Sha1_32CryptoCipher, boolean enableAes128Sha1_80CryptoCipher, boolean enableEncryptedRtpHeaderExtensions, boolean requireFrameEncryption) {
        this.srtp = new Srtp(this, enableGcmCryptoSuites, enableAes128Sha1_32CryptoCipher, enableAes128Sha1_80CryptoCipher, enableEncryptedRtpHeaderExtensions);
        this.sframe = new SFrame(this, requireFrameEncryption);
    }

    public static Builder builder() {
        return new Builder();
    }

    @CalledByNative
    public Srtp getSrtp() {
        return this.srtp;
    }

    @CalledByNative
    public SFrame getSFrame() {
        return this.sframe;
    }

    public final class Srtp {
        private final boolean enableGcmCryptoSuites;
        private final boolean enableAes128Sha1_32CryptoCipher;
        private final boolean enableAes128Sha1_80CryptoCipher;
        private final boolean enableEncryptedRtpHeaderExtensions;

        private Srtp(CryptoOptions this$0, boolean enableGcmCryptoSuites, boolean enableAes128Sha1_32CryptoCipher, boolean enableAes128Sha1_80CryptoCipher, boolean enableEncryptedRtpHeaderExtensions) {
            this.enableGcmCryptoSuites = enableGcmCryptoSuites;
            this.enableAes128Sha1_32CryptoCipher = enableAes128Sha1_32CryptoCipher;
            this.enableAes128Sha1_80CryptoCipher = enableAes128Sha1_80CryptoCipher;
            this.enableEncryptedRtpHeaderExtensions = enableEncryptedRtpHeaderExtensions;
        }

        @CalledByNative
        public boolean getEnableGcmCryptoSuites() {
            return this.enableGcmCryptoSuites;
        }

        @CalledByNative
        public boolean getEnableAes128Sha1_32CryptoCipher() {
            return this.enableAes128Sha1_32CryptoCipher;
        }

        @CalledByNative
        public boolean getEnableAes128Sha1_80CryptoCipher() {
            return this.enableAes128Sha1_80CryptoCipher;
        }

        @CalledByNative
        public boolean getEnableEncryptedRtpHeaderExtensions() {
            return this.enableEncryptedRtpHeaderExtensions;
        }
    }

    public final class SFrame {
        private final boolean requireFrameEncryption;

        private SFrame(CryptoOptions this$0, boolean requireFrameEncryption) {
            this.requireFrameEncryption = requireFrameEncryption;
        }

        @CalledByNative
        public boolean getRequireFrameEncryption() {
            return this.requireFrameEncryption;
        }
    }

    public static class Builder {
        private boolean enableGcmCryptoSuites;
        private boolean enableAes128Sha1_32CryptoCipher;
        private boolean enableAes128Sha1_80CryptoCipher = true;
        private boolean enableEncryptedRtpHeaderExtensions;
        private boolean requireFrameEncryption;

        private Builder() {
        }

        public Builder setEnableGcmCryptoSuites(boolean enableGcmCryptoSuites) {
            this.enableGcmCryptoSuites = enableGcmCryptoSuites;
            return this;
        }

        public Builder setEnableAes128Sha1_32CryptoCipher(boolean enableAes128Sha1_32CryptoCipher) {
            this.enableAes128Sha1_32CryptoCipher = enableAes128Sha1_32CryptoCipher;
            return this;
        }

        public Builder setEnableAes128Sha1_80CryptoCipher(boolean enableAes128Sha1_80CryptoCipher) {
            this.enableAes128Sha1_80CryptoCipher = enableAes128Sha1_80CryptoCipher;
            return this;
        }

        public Builder setEnableEncryptedRtpHeaderExtensions(boolean enableEncryptedRtpHeaderExtensions) {
            this.enableEncryptedRtpHeaderExtensions = enableEncryptedRtpHeaderExtensions;
            return this;
        }

        public Builder setRequireFrameEncryption(boolean requireFrameEncryption) {
            this.requireFrameEncryption = requireFrameEncryption;
            return this;
        }

        public CryptoOptions createCryptoOptions() {
            if (!(this.enableGcmCryptoSuites || this.enableAes128Sha1_32CryptoCipher || this.enableAes128Sha1_80CryptoCipher)) {
                throw new IllegalStateException("CryptoOptions: no SRTP crypto suite enabled");
            }
            return new CryptoOptions(this.enableGcmCryptoSuites, this.enableAes128Sha1_32CryptoCipher, this.enableAes128Sha1_80CryptoCipher, this.enableEncryptedRtpHeaderExtensions, this.requireFrameEncryption);
        }
    }
}

