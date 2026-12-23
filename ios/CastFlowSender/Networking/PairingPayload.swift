import Foundation

/// QR / deep-link payload for pairing.
///
/// Canonical form (produced by the receiver UI):
///
///     castflow://pair?host=192.168.1.24&port=47800&code=482913&secure=0
///
/// `code` and `secure` are optional. For manual entry the app also accepts
/// `host`, `host:port` and `host:port:code`.
struct PairingPayload: Equatable {
    var host: String
    var port: Int
    var code: String?
    var secure: Bool

    var canonicalURLString: String {
        var components = URLComponents()
        components.scheme = "castflow"
        components.host = "pair"
        var items = [
            URLQueryItem(name: "host", value: host),
            URLQueryItem(name: "port", value: String(port))
        ]
        if let code { items.append(URLQueryItem(name: "code", value: code)) }
        items.append(URLQueryItem(name: "secure", value: secure ? "1" : "0"))
        components.queryItems = items
        return components.string ?? "castflow://pair?host=\(host)&port=\(port)"
    }

    static func parse(_ raw: String) -> PairingPayload? {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }

        if let components = URLComponents(string: trimmed), let scheme = components.scheme?.lowercased() {
            guard scheme == "castflow" || scheme == "http" || scheme == "https" else { return nil }
            let query = Dictionary(
                (components.queryItems ?? []).map { ($0.name.lowercased(), $0.value ?? "") },
                uniquingKeysWith: { first, _ in first }
            )

            let queryHost = query["host"]?.trimmingCharacters(in: .whitespaces)
            let urlHost = components.host
            let host: String?
            if let queryHost, !queryHost.isEmpty {
                host = queryHost
            } else if let urlHost, urlHost.lowercased() != "pair" {
                host = urlHost
            } else {
                host = nil
            }
            guard let host, !host.isEmpty else { return nil }

            let port = Int(query["port"] ?? "") ?? components.port ?? 47800
            guard (1...65535).contains(port) else { return nil }
            let code = PairingCode.normalize(query["code"] ?? "")
            let secure = ["1", "true", "yes"].contains((query["secure"] ?? "0").lowercased())
            return PairingPayload(
                host: host,
                port: port,
                code: code.count == 6 ? code : nil,
                secure: secure
            )
        }

        // host[:port[:code]] manual form.
        let parts = trimmed.split(separator: ":").map(String.init)
        guard let host = parts.first, !host.isEmpty else { return nil }
        var port = 47800
        var code: String?
        if parts.count >= 2 {
            guard let parsedPort = Int(parts[1]), (1...65535).contains(parsedPort) else { return nil }
            port = parsedPort
        }
        if parts.count >= 3 {
            let normalized = PairingCode.normalize(parts[2])
            if normalized.count == 6 { code = normalized }
        }
        return PairingPayload(host: host, port: port, code: code, secure: false)
    }
}

enum PairingCode {
    /// Digits only, capped at six characters.
    static func normalize(_ raw: String) -> String {
        String(raw.filter { $0.isNumber }.prefix(6))
    }

    static func isValid(_ raw: String) -> Bool {
        normalize(raw).count == 6
    }
}
