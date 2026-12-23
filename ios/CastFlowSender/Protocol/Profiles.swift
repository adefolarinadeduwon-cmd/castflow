import Foundation

/// Mirrors `PROFILES` and `profileAvailability` from the TypeScript protocol.
public struct ProfileSpec: Identifiable, Equatable {
    public let id: ProfileId
    public let label: String
    public let width: Int
    public let height: Int
    public let fps: Int
    public let maxBitrateBps: Int
    public let experimental: Bool
    public let description: String

    public var maxBitrateKbps: Int { maxBitrateBps / 1000 }

    public var resolutionLabel: String {
        if width == 1280 && height == 720 { return "720p" }
        if width == 1920 && height == 1080 { return "1080p" }
        if width == 2560 && height == 1440 { return "QHD" }
        return "\(width)×\(height)"
    }

    /// `nil` means available; otherwise this is the reason the option is disabled.
    public func availabilityReason(capabilities: Capabilities?) -> String? {
        guard let capabilities else { return "waiting for sender capabilities" }
        if width > capabilities.maxWidth || height > capabilities.maxHeight {
            return "sender caps at \(capabilities.maxWidth)×\(capabilities.maxHeight)"
        }
        if fps > capabilities.maxFps {
            return "sender caps at \(capabilities.maxFps) fps"
        }
        if experimental {
            return "experimental · enabled only after end-to-end benchmark on this exact device pair"
        }
        return nil
    }
}

public enum Profiles {
    public static let battery = ProfileSpec(
        id: .battery, label: "Battery", width: 1280, height: 720, fps: 30,
        maxBitrateBps: 2_500_000, experimental: false,
        description: "720p / 30 · lowest heat and power"
    )

    public static let balanced = ProfileSpec(
        id: .balanced, label: "Balanced", width: 1920, height: 1080, fps: 60,
        maxBitrateBps: 8_000_000, experimental: false,
        description: "1080p / 60 · best default"
    )

    public static let quality = ProfileSpec(
        id: .quality, label: "Quality", width: 2560, height: 1440, fps: 60,
        maxBitrateBps: 16_000_000, experimental: false,
        description: "QHD / 60 · sharp text, needs capable devices"
    )

    public static let gaming = ProfileSpec(
        id: .gaming, label: "Gaming", width: 1920, height: 1080, fps: 120,
        maxBitrateBps: 12_000_000, experimental: false,
        description: "up to 1080p / 120 · needs a 120 Hz chain"
    )

    public static let experimental = ProfileSpec(
        id: .experimental, label: "Experimental", width: 2560, height: 1440, fps: 240,
        maxBitrateBps: 30_000_000, experimental: true,
        description: "up to QHD / 240 · only after real-device benchmarks"
    )

    public static let all: [ProfileSpec] = [battery, balanced, quality, gaming, experimental]

    public static func spec(for id: ProfileId) -> ProfileSpec {
        switch id {
        case .battery: return battery
        case .balanced: return balanced
        case .quality: return quality
        case .gaming: return gaming
        case .experimental: return experimental
        }
    }
}
