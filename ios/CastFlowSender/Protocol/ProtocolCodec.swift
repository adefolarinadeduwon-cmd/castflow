import Foundation

enum ProtocolCodec {
    static func encode<T: Encodable>(_ value: T) throws -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys]
        let data = try encoder.encode(value)
        guard let string = String(data: data, encoding: .utf8) else {
            throw ProtocolCodecError.invalidUTF8
        }
        return string
    }

    static func decode<T: Decodable>(_ type: T.Type, from string: String) throws -> T {
        guard let data = string.data(using: .utf8) else {
            throw ProtocolCodecError.invalidUTF8
        }
        return try JSONDecoder().decode(type, from: data)
    }

    static func decodeServerMessage(from string: String) throws -> ServerMessage {
        try decode(ServerMessage.self, from: string)
    }
}

enum ProtocolCodecError: LocalizedError {
    case invalidUTF8

    var errorDescription: String? {
        switch self {
        case .invalidUTF8: return "Message was not valid UTF-8"
        }
    }
}
