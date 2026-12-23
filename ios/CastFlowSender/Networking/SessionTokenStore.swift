import Foundation
import Security

struct StoredSessionToken: Codable, Equatable {
    var token: String
    var expiresAt: Date

    var isExpired: Bool {
        expiresAt.timeIntervalSinceNow < 30 // small clock-skew margin
    }
}

/// Session tokens are bearer credentials, so they go to the Keychain rather
/// than UserDefaults. One item per receiver id.
final class SessionTokenStore {
    private let service = "io.castflow.session-tokens"

    func load(receiverID: String) -> StoredSessionToken? {
        var query = baseQuery(receiverID: receiverID)
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne

        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess, let data = item as? Data else { return nil }
        return try? JSONDecoder().decode(StoredSessionToken.self, from: data)
    }

    @discardableResult
    func save(_ token: StoredSessionToken, receiverID: String) -> Bool {
        guard let data = try? JSONEncoder().encode(token) else { return false }
        delete(receiverID: receiverID)
        var attributes = baseQuery(receiverID: receiverID)
        attributes[kSecValueData as String] = data
        attributes[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        return SecItemAdd(attributes as CFDictionary, nil) == errSecSuccess
    }

    func delete(receiverID: String) {
        SecItemDelete(baseQuery(receiverID: receiverID) as CFDictionary)
    }

    private func baseQuery(receiverID: String) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: receiverID
        ]
    }
}
