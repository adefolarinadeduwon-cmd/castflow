/*
 * Decompiled with CFR 0.152.
 * 
 * Could not load the following classes:
 *  android.graphics.Matrix
 *  androidx.annotation.Nullable
 */
package org.webrtc;

import android.graphics.Matrix;
import androidx.annotation.Nullable;
import java.nio.ByteBuffer;
import org.webrtc.CalledByNative;
import org.webrtc.FrameMetadata;
import org.webrtc.RefCounted;

public class VideoFrame
implements RefCounted {
    private final Buffer buffer;
    private final int rotation;
    private final long timestampNs;
    private final long rtpTimestamp;
    @Nullable
    private final FrameMetadata frameMetadata;

    public VideoFrame(Buffer buffer, int rotation, long timestampNs) {
        this(buffer, rotation, timestampNs, 0L, null);
    }

    @CalledByNative
    public VideoFrame(Buffer buffer, int rotation, long timestampNs, long rtpTimestamp) {
        this(buffer, rotation, timestampNs, rtpTimestamp, null);
    }

    public VideoFrame(Buffer buffer, int rotation, long timestampNs, @Nullable FrameMetadata frameMetadata) {
        this(buffer, rotation, timestampNs, 0L, frameMetadata);
    }

    private VideoFrame(Buffer buffer, int rotation, long timestampNs, long rtpTimestamp, @Nullable FrameMetadata frameMetadata) {
        if (buffer == null) {
            throw new IllegalArgumentException("buffer not allowed to be null");
        }
        if (rotation % 90 != 0) {
            throw new IllegalArgumentException("rotation must be a multiple of 90");
        }
        this.buffer = buffer;
        this.rotation = rotation;
        this.timestampNs = timestampNs;
        this.rtpTimestamp = rtpTimestamp;
        this.frameMetadata = frameMetadata;
    }

    @CalledByNative
    public Buffer getBuffer() {
        return this.buffer;
    }

    @CalledByNative
    public int getRotation() {
        return this.rotation;
    }

    @CalledByNative
    public long getTimestampNs() {
        return this.timestampNs;
    }

    public long getRtpTimestamp() {
        return this.rtpTimestamp;
    }

    @Nullable
    public FrameMetadata getFrameMetadata() {
        return this.frameMetadata;
    }

    public int getRotatedWidth() {
        if (this.rotation % 180 == 0) {
            return this.buffer.getWidth();
        }
        return this.buffer.getHeight();
    }

    public int getRotatedHeight() {
        if (this.rotation % 180 == 0) {
            return this.buffer.getHeight();
        }
        return this.buffer.getWidth();
    }

    @Override
    public void retain() {
        this.buffer.retain();
    }

    @Override
    @CalledByNative
    public void release() {
        this.buffer.release();
    }

    public static interface Buffer
    extends RefCounted {
        @CalledByNative
        default public int getBufferType() {
            return 0;
        }

        @CalledByNative
        public int getWidth();

        @CalledByNative
        public int getHeight();

        @Nullable
        @CalledByNative
        public I420Buffer toI420();

        @Override
        @CalledByNative
        public void retain();

        @Override
        @CalledByNative
        public void release();

        @CalledByNative
        public Buffer cropAndScale(int var1, int var2, int var3, int var4, int var5, int var6);
    }

    public static interface TextureBuffer
    extends Buffer {
        public Type getType();

        public int getTextureId();

        public Matrix getTransformMatrix();

        default public TextureBuffer applyTransformMatrix(Matrix transformMatrix, int newWidth, int newHeight) {
            throw new UnsupportedOperationException("Not implemented");
        }

        default public int getUnscaledWidth() {
            return this.getWidth();
        }

        default public int getUnscaledHeight() {
            return this.getHeight();
        }

        public static enum Type {
            OES(36197),
            RGB(3553);

            private final int glTarget;

            private Type(int glTarget) {
                this.glTarget = glTarget;
            }

            public int getGlTarget() {
                return this.glTarget;
            }
        }
    }

    public static interface I420Buffer
    extends Buffer {
        @Override
        default public int getBufferType() {
            return 1;
        }

        @CalledByNative
        public ByteBuffer getDataY();

        @CalledByNative
        public ByteBuffer getDataU();

        @CalledByNative
        public ByteBuffer getDataV();

        @CalledByNative
        public int getStrideY();

        @CalledByNative
        public int getStrideU();

        @CalledByNative
        public int getStrideV();
    }
}

