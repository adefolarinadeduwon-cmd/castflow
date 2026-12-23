import Foundation

/// Names shared by the sender app and the Broadcast Upload Extension.
///
/// The App Group identifier must be enabled for *both* bundle identifiers in
/// the Apple Developer portal and in each target's entitlements file.
public enum AppGroup {
    public static let identifier = "group.io.castflow.sender"

    /// Memory-mapped hand-off file written by the extension and read by the app.
    public static let broadcastRingFileName = "broadcast-ring.bin"

    /// Darwin notification posted (throttled) when the extension writes a sample.
    public static let framesAvailableNotification = "io.castflow.sender.frames-available"

    /// Darwin notification posted when a broadcast starts or finishes.
    public static let broadcastStateNotification = "io.castflow.sender.broadcast-state"

    public static var containerURL: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: identifier)
    }

    public static func fileURL(named name: String) -> URL? {
        containerURL?.appendingPathComponent(name, isDirectory: false)
    }
}
