import CoreMedia
import UIKit
import VideoToolbox

/// What this sender can honestly claim in the protocol `hello` capabilities.
enum SenderCapabilities {
    static func snapshot() -> Capabilities {
        let screen = UIScreen.main
        let native = screen.nativeBounds
        let longSide = Int(max(native.width, native.height).rounded())
        let shortSide = Int(min(native.width, native.height).rounded())

        // ReplayKit delivers at most 60 fps in practice. ProMotion can report
        // 120 Hz, but until a real 120 fps capture has been measured on this
        // device the honest capability is 60. The Gaming profile therefore
        // stays disabled with a reason instead of promising 120 fps.
        let measuredSafeFPS = max(1, min(screen.maximumFramesPerSecond, 60))
        let h264 = hasH264Encoder()

        return Capabilities(
            codecs: h264 ? [.H264] : [],
            maxWidth: longSide,
            maxHeight: shortSide,
            maxFps: measuredSafeFPS,
            audio: true,
            hardwareEncode: h264
        )
    }

    /// iOS ships a VideoToolbox H.264 encoder on every supported device; the
    /// encoder list check verifies it exists instead of assuming it.
    private static func hasH264Encoder() -> Bool {
        var list: CFArray?
        guard VTCopyVideoEncoderList(nil, &list) == noErr,
              let encoders = list as? [[String: Any]]
        else { return false }
        return encoders.contains { entry in
            let codec = entry[kVTVideoEncoderList_CodecType as String] as? NSNumber
            return codec?.uint32Value == kCMVideoCodecType_H264
        }
    }
}
