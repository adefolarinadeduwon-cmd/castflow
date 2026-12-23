import Foundation

/// Thin wrapper around the Darwin notification centre (CFNotificationCenter).
///
/// Darwin notifications carry no payload: they are only a wake-up hint. The
/// actual frame data lives in the App Group ring file.
public enum DarwinNotification {
    public static func post(_ name: String) {
        let center = CFNotificationCenterGetDarwinNotifyCenter()
        CFNotificationCenterPostNotification(
            center,
            CFNotificationName(name as CFString),
            nil,
            nil,
            true
        )
    }
}

/// Retains a Darwin notification registration. Keep the returned observer
/// alive for as long as notifications should be delivered.
public final class DarwinNotificationObserver {
    private let name: String
    private let handler: () -> Void

    public init(name: String, handler: @escaping () -> Void) {
        self.name = name
        self.handler = handler

        let center = CFNotificationCenterGetDarwinNotifyCenter()
        CFNotificationCenterAddObserver(
            center,
            Unmanaged.passUnretained(self).toOpaque(),
            DarwinNotificationObserver.callback,
            name as CFString,
            nil,
            .deliverImmediately
        )
    }

    deinit {
        let center = CFNotificationCenterGetDarwinNotifyCenter()
        CFNotificationCenterRemoveObserver(
            center,
            Unmanaged.passUnretained(self).toOpaque(),
            CFNotificationName(name as CFString),
            nil
        )
    }

    private static let callback: CFNotificationCallback = { _, observer, _, _, _ in
        guard let observer else { return }
        let token = Unmanaged<DarwinNotificationObserver>.fromOpaque(observer).takeUnretainedValue()
        token.handler()
    }
}
