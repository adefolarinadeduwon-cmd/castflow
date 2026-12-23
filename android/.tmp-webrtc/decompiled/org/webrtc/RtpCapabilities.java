/*
 * Decompiled with CFR 0.152.
 */
package org.webrtc;

import java.util.List;
import java.util.Map;
import org.webrtc.CalledByNative;
import org.webrtc.MediaStreamTrack;

public class RtpCapabilities {
    public List<CodecCapability> codecs;
    public List<HeaderExtensionCapability> headerExtensions;

    @CalledByNative
    RtpCapabilities(List<CodecCapability> codecs, List<HeaderExtensionCapability> headerExtensions) {
        this.headerExtensions = headerExtensions;
        this.codecs = codecs;
    }

    @CalledByNative
    public List<HeaderExtensionCapability> getHeaderExtensions() {
        return this.headerExtensions;
    }

    @CalledByNative
    List<CodecCapability> getCodecs() {
        return this.codecs;
    }

    public static class HeaderExtensionCapability {
        private final String uri;
        private final int preferredId;
        private final boolean preferredEncrypted;

        @CalledByNative
        HeaderExtensionCapability(String uri, int preferredId, boolean preferredEncrypted) {
            this.uri = uri;
            this.preferredId = preferredId;
            this.preferredEncrypted = preferredEncrypted;
        }

        @CalledByNative
        public String getUri() {
            return this.uri;
        }

        @CalledByNative
        public int getPreferredId() {
            return this.preferredId;
        }

        @CalledByNative
        public boolean getPreferredEncrypted() {
            return this.preferredEncrypted;
        }
    }

    public static class CodecCapability {
        public int preferredPayloadType;
        public String name;
        public MediaStreamTrack.MediaType kind;
        public Integer clockRate;
        public Integer numChannels;
        public Map<String, String> parameters;
        public String mimeType;

        public CodecCapability() {
        }

        @CalledByNative
        CodecCapability(int preferredPayloadType, String name, MediaStreamTrack.MediaType kind, Integer clockRate, Integer numChannels, String mimeType, Map<String, String> parameters) {
            this.preferredPayloadType = preferredPayloadType;
            this.name = name;
            this.kind = kind;
            this.clockRate = clockRate;
            this.numChannels = numChannels;
            this.parameters = parameters;
            this.mimeType = mimeType;
        }

        @CalledByNative
        int getPreferredPayloadType() {
            return this.preferredPayloadType;
        }

        @CalledByNative
        String getName() {
            return this.name;
        }

        @CalledByNative
        MediaStreamTrack.MediaType getKind() {
            return this.kind;
        }

        @CalledByNative
        Integer getClockRate() {
            return this.clockRate;
        }

        @CalledByNative
        Integer getNumChannels() {
            return this.numChannels;
        }

        @CalledByNative
        Map<String, String> getParameters() {
            return this.parameters;
        }
    }
}

