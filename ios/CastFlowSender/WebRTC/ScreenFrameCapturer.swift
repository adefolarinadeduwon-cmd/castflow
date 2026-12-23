import CoreVideo
import Foundation
import WebRTC

/// Feeds ReplayKit / in-app pixel buffers into an `RTCVideoSource`.
///
/// `RTCVideoSource` conforms to `RTCVideoCapturerDelegate`; pushing through a
/// capturer is the public ObjC path for custom frames (there is no public
/// `RTCVideoSource.pushFrame` method in this SDK).
final class ScreenFrameCapturer: RTCVideoCapturer {
    struct Snapshot {
        var frameCount: Int64
        var measuredFPS: Double
        var width: Int
        var height: Int
        var rotationDegrees: Int
        var droppedUnsupportedFormat: Int64

        var displayWidth: Int { rotationDegrees == 90 || rotationDegrees == 270 ? height : width }
        var displayHeight: Int { rotationDegrees == 90 || rotationDegrees == 270 ? width : height }
    }

    private let lock = NSLock()
    private var frameCount: Int64 = 0
    private var lastSecondFrameCount: Int64 = 0
    private var lastSampleTime = Date()
    private var measuredFPS: Double = 0
    private var lastWidth = 0
    private var lastHeight = 0
    private var lastRotationDegrees = 0
    private var droppedUnsupportedFormat: Int64 = 0

    /// Returns `false` when the pixel format is not accepted by
    /// `RTCCVPixelBuffer`; the caller can surface that instead of silently
    /// showing a frozen stream.
    @discardableResult
    func push(pixelBuffer: CVPixelBuffer, rotationDegrees: Int, timestampNs: Int64) -> Bool {
        let format = CVPixelBufferGetPixelFormatType(pixelBuffer)
        guard RTCCVPixelBuffer.supportedPixelFormats().contains(NSNumber(value: format)) else {
            lock.lock()
            droppedUnsupportedFormat += 1
            lock.unlock()
            return false
        }
        guard let rotation = RTCVideoRotation(rawValue: rotationDegrees) else { return false }

        let buffer = RTCCVPixelBuffer(pixelBuffer: pixelBuffer)
        let frame = RTCVideoFrame(buffer: buffer, rotation: rotation, timeStampNs: timestampNs)
        delegate?.capturer(self, didCaptureVideoFrame: frame)

        lock.lock()
        frameCount += 1
        lastWidth = CVPixelBufferGetWidth(pixelBuffer)
        lastHeight = CVPixelBufferGetHeight(pixelBuffer)
        lastRotationDegrees = rotationDegrees
        lock.unlock()
        return true
    }

    func snapshot() -> Snapshot {
        lock.lock()
        defer { lock.unlock() }

        let now = Date()
        let elapsed = now.timeIntervalSince(lastSampleTime)
        if elapsed >= 0.5 {
            measuredFPS = Double(frameCount - lastSecondFrameCount) / elapsed
            lastSecondFrameCount = frameCount
            lastSampleTime = now
        }
        return Snapshot(
            frameCount: frameCount,
            measuredFPS: measuredFPS,
            width: lastWidth,
            height: lastHeight,
            rotationDegrees: lastRotationDegrees,
            droppedUnsupportedFormat: droppedUnsupportedFormat
        )
    }
}
