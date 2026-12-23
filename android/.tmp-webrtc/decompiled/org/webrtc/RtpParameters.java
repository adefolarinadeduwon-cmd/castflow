/*
 * Decompiled with CFR 0.152.
 * 
 * Could not load the following classes:
 *  androidx.annotation.Nullable
 */
package org.webrtc;

import androidx.annotation.Nullable;
import java.util.List;
import java.util.Map;
import org.webrtc.CalledByNative;
import org.webrtc.MediaStreamTrack;

public class RtpParameters {
    public final String transactionId;
    @Nullable
    public DegradationPreference degradationPreference;
    @Nullable
    public FecProtection fecProtection;
    private final Rtcp rtcp;
    private final List<HeaderExtension> headerExtensions;
    public final List<Encoding> encodings;
    public final List<Codec> codecs;

    @CalledByNative
    RtpParameters(String transactionId, DegradationPreference degradationPreference, @Nullable FecProtection fecProtection, Rtcp rtcp, List<HeaderExtension> headerExtensions, List<Encoding> encodings, List<Codec> codecs) {
        this.transactionId = transactionId;
        this.degradationPreference = degradationPreference;
        this.fecProtection = fecProtection;
        this.rtcp = rtcp;
        this.headerExtensions = headerExtensions;
        this.encodings = encodings;
        this.codecs = codecs;
    }

    @CalledByNative
    String getTransactionId() {
        return this.transactionId;
    }

    @CalledByNative
    DegradationPreference getDegradationPreference() {
        return this.degradationPreference;
    }

    @Nullable
    @CalledByNative
    FecProtection getFecProtection() {
        return this.fecProtection;
    }

    @CalledByNative
    public Rtcp getRtcp() {
        return this.rtcp;
    }

    @CalledByNative
    public List<HeaderExtension> getHeaderExtensions() {
        return this.headerExtensions;
    }

    @CalledByNative
    List<Encoding> getEncodings() {
        return this.encodings;
    }

    @CalledByNative
    List<Codec> getCodecs() {
        return this.codecs;
    }

    public static enum DegradationPreference {
        MAINTAIN_FRAMERATE_AND_RESOLUTION,
        MAINTAIN_FRAMERATE,
        MAINTAIN_RESOLUTION,
        BALANCED,
        DISABLED;


        @CalledByNative
        static DegradationPreference fromNativeIndex(int nativeIndex) {
            return DegradationPreference.values()[nativeIndex];
        }
    }

    public static class FecProtection {
        @Nullable
        public FecProtectionMode mode = FecProtectionMode.ADAPTIVE;
        public double protectionFactor;
        @Nullable
        public Double keyFrameProtectionFactor;
        @Nullable
        public Integer maxFecFrames;

        public FecProtection(@Nullable FecProtectionMode mode, double protectionFactor) {
            this.mode = mode;
            this.protectionFactor = protectionFactor;
        }

        @CalledByNative
        FecProtection(FecProtectionMode mode, double protectionFactor, @Nullable Double keyFrameProtectionFactor, @Nullable Integer maxFecFrames) {
            this.mode = mode;
            this.protectionFactor = protectionFactor;
            this.keyFrameProtectionFactor = keyFrameProtectionFactor;
            this.maxFecFrames = maxFecFrames;
        }

        @CalledByNative
        int getModeNativeIndex() {
            return (this.mode != null ? this.mode : FecProtectionMode.ADAPTIVE).ordinal();
        }

        @CalledByNative
        double getProtectionFactor() {
            return this.protectionFactor;
        }

        @Nullable
        @CalledByNative
        Double getKeyFrameProtectionFactor() {
            return this.keyFrameProtectionFactor;
        }

        @Nullable
        @CalledByNative
        Integer getMaxFecFrames() {
            return this.maxFecFrames;
        }
    }

    public static class Rtcp {
        private final String cname;
        private final boolean reducedSize;

        @CalledByNative
        Rtcp(String cname, boolean reducedSize) {
            this.cname = cname;
            this.reducedSize = reducedSize;
        }

        @CalledByNative
        public String getCname() {
            return this.cname;
        }

        @CalledByNative
        public boolean getReducedSize() {
            return this.reducedSize;
        }
    }

    public static class HeaderExtension {
        private final String uri;
        private final int id;
        private final boolean encrypted;

        @CalledByNative
        HeaderExtension(String uri, int id, boolean encrypted) {
            this.uri = uri;
            this.id = id;
            this.encrypted = encrypted;
        }

        @CalledByNative
        public String getUri() {
            return this.uri;
        }

        @CalledByNative
        public int getId() {
            return this.id;
        }

        @CalledByNative
        public boolean getEncrypted() {
            return this.encrypted;
        }
    }

    public static class Codec {
        public int payloadType;
        public String name;
        MediaStreamTrack.MediaType kind;
        public Integer clockRate;
        public Integer numChannels;
        public Map<String, String> parameters;

        @CalledByNative
        Codec(int payloadType, String name, MediaStreamTrack.MediaType kind, Integer clockRate, Integer numChannels, Map<String, String> parameters) {
            this.payloadType = payloadType;
            this.name = name;
            this.kind = kind;
            this.clockRate = clockRate;
            this.numChannels = numChannels;
            this.parameters = parameters;
        }

        @CalledByNative
        int getPayloadType() {
            return this.payloadType;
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

    public static class Encoding {
        @Nullable
        public String rid;
        public boolean active = true;
        public double bitratePriority = 1.0;
        public int networkPriority = 1;
        @Nullable
        public Integer maxBitrateBps;
        @Nullable
        public Integer minBitrateBps;
        @Nullable
        public Integer maxFramerate;
        @Nullable
        public Integer numTemporalLayers;
        @Nullable
        public Double scaleResolutionDownBy;
        @Nullable
        public String scalabilityMode;
        public Long ssrc;
        public boolean adaptiveAudioPacketTime;

        public Encoding(String rid, boolean active, Double scaleResolutionDownBy) {
            this.rid = rid;
            this.active = active;
            this.scaleResolutionDownBy = scaleResolutionDownBy;
        }

        @CalledByNative
        Encoding(String rid, boolean active, double bitratePriority, int networkPriority, Integer maxBitrateBps, Integer minBitrateBps, Integer maxFramerate, Integer numTemporalLayers, Double scaleResolutionDownBy, String scalabilityMode, Long ssrc, boolean adaptiveAudioPacketTime) {
            this.rid = rid;
            this.active = active;
            this.bitratePriority = bitratePriority;
            this.networkPriority = networkPriority;
            this.maxBitrateBps = maxBitrateBps;
            this.minBitrateBps = minBitrateBps;
            this.maxFramerate = maxFramerate;
            this.numTemporalLayers = numTemporalLayers;
            this.scaleResolutionDownBy = scaleResolutionDownBy;
            this.scalabilityMode = scalabilityMode;
            this.ssrc = ssrc;
            this.adaptiveAudioPacketTime = adaptiveAudioPacketTime;
        }

        @Nullable
        @CalledByNative
        String getRid() {
            return this.rid;
        }

        @CalledByNative
        boolean getActive() {
            return this.active;
        }

        @CalledByNative
        double getBitratePriority() {
            return this.bitratePriority;
        }

        @CalledByNative
        int getNetworkPriority() {
            return this.networkPriority;
        }

        @Nullable
        @CalledByNative
        Integer getMaxBitrateBps() {
            return this.maxBitrateBps;
        }

        @Nullable
        @CalledByNative
        Integer getMinBitrateBps() {
            return this.minBitrateBps;
        }

        @Nullable
        @CalledByNative
        Integer getMaxFramerate() {
            return this.maxFramerate;
        }

        @Nullable
        @CalledByNative
        Integer getNumTemporalLayers() {
            return this.numTemporalLayers;
        }

        @Nullable
        @CalledByNative
        Double getScaleResolutionDownBy() {
            return this.scaleResolutionDownBy;
        }

        @Nullable
        @CalledByNative
        String getScalabilityMode() {
            return this.scalabilityMode;
        }

        @CalledByNative
        Long getSsrc() {
            return this.ssrc;
        }

        @CalledByNative
        boolean getAdaptivePTime() {
            return this.adaptiveAudioPacketTime;
        }
    }

    public static enum FecProtectionMode {
        ADAPTIVE,
        FIXED,
        MINIMUM,
        DISABLED;


        @CalledByNative
        static FecProtectionMode fromNativeIndex(int nativeIndex) {
            return FecProtectionMode.values()[nativeIndex];
        }
    }
}

