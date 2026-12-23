import UIKit

enum DeviceInfo {
    private static let clientIDKey = "io.castflow.sender.client-id"

    /// Stable per-install identifier used in the protocol `hello` message.
    static var clientID: String {
        if let existing = UserDefaults.standard.string(forKey: clientIDKey) {
            return existing
        }
        let created = UUID().uuidString.lowercased()
        UserDefaults.standard.set(created, forKey: clientIDKey)
        return created
    }

    /// On iOS 16+ the user-assigned device name needs an entitlement and often
    /// comes back as just "iPhone". That is acceptable: receivers show it only
    /// as a human hint next to the pairing code.
    static var deviceName: String {
        let name = UIDevice.current.name
        return name.isEmpty ? UIDevice.current.model : name
    }

    static var appVersion: String {
        let short = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0.1.0"
        let build = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "1"
        return "\(short) (\(build))"
    }

    static var platform: Platform { .ios }

    static var systemSummary: String {
        "\(UIDevice.current.model) · \(UIDevice.current.systemName) \(UIDevice.current.systemVersion)"
    }

    static var broadcastExtensionBundleID: String {
        (Bundle.main.bundleIdentifier ?? "io.castflow.sender") + ".broadcast"
    }
}
