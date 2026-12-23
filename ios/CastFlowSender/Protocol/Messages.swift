import Foundation

// MARK: - Scalar types (mirrors protocol/src/messages.ts)

public enum CastFlowProtocol {
    public static let version = 1
}

public enum Role: String, Codable, Equatable {
    case sender
    case receiver
}

public enum Platform: String, Codable, Equatable, CaseIterable {
    case android
    case ios
    case windows
    case macos
    case linux
    case web
    case unknown

    public init(from decoder: Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        self = Platform(rawValue: raw) ?? .unknown
    }

    public var displayName: String {
        switch self {
        case .android: return "Android"
        case .ios: return "iOS"
        case .windows: return "Windows"
        case .macos: return "macOS"
        case .linux: return "Linux"
        case .web: return "Web"
        case .unknown: return "Unknown"
        }
    }
}

public enum CodecId: String, Codable, Equatable, CaseIterable {
    case H264
    case H265
    case AV1
    case VP8
    case VP9
}

public enum ProfileId: String, Codable, Equatable, CaseIterable {
    case battery
    case balanced
    case quality
    case gaming
    case experimental
}

public enum SignalKind: String, Codable, Equatable {
    case offer
    case answer
    case ice
}

public enum ControlAction: String, Codable, Equatable {
    case pause
    case resume
    case rotate
    case stop
    case setProfile = "set_profile"
    case requestKeyframe = "request_keyframe"
}

public enum ErrorCode: String, Codable, Equatable {
    case badToken = "bad_token"
    case rateLimited = "rate_limited"
    case sessionFull = "session_full"
    case badMessage = "bad_message"
    case peerGone = "peer_gone"
    case notPaired = "not_paired"
    case protocolMismatch = "protocol_mismatch"
}

public enum PairFailureReason: String, Codable, Equatable {
    case denied
    case badCode = "bad_code"
    case rateLimited = "rate_limited"
    case expired
}

// MARK: - Domain objects

public struct Capabilities: Codable, Equatable {
    public var codecs: [CodecId]
    public var maxWidth: Int
    public var maxHeight: Int
    public var maxFps: Int
    public var audio: Bool
    public var hardwareEncode: Bool

    public init(
        codecs: [CodecId],
        maxWidth: Int,
        maxHeight: Int,
        maxFps: Int,
        audio: Bool,
        hardwareEncode: Bool
    ) {
        self.codecs = codecs
        self.maxWidth = maxWidth
        self.maxHeight = maxHeight
        self.maxFps = maxFps
        self.audio = audio
        self.hardwareEncode = hardwareEncode
    }
}

public struct PeerInfo: Codable, Equatable {
    public var clientId: String
    public var role: Role
    public var deviceName: String
    public var platform: Platform
}

public struct ReceiverInfo: Codable, Equatable {
    public var id: String
    public var name: String
    public var platform: Platform
}

public struct IceServerConfig: Codable, Equatable {
    public var urls: String
    public var username: String?
    public var credential: String?
}

// MARK: - Client -> server

public struct HelloMessage: Codable, Equatable {
    public var type: String = "hello"
    public var v: Int = CastFlowProtocol.version
    public var clientId: String
    public var deviceName: String
    public var platform: Platform
    public var appVersion: String
    public var role: Role
    public var capabilities: Capabilities?
}

public struct PairRequestMessage: Codable, Equatable {
    public var type: String = "pair_request"
    public var v: Int = CastFlowProtocol.version
    public var code: String
}

public struct PairResponseMessage: Codable, Equatable {
    public var type: String = "pair_response"
    public var requestId: String
    public var approve: Bool
    public var remember: Bool?
}

public struct JoinMessage: Codable, Equatable {
    public var type: String = "join"
    public var v: Int = CastFlowProtocol.version
    public var sessionToken: String
}

public struct SignalPayload: Codable, Equatable {
    public var sdp: String?
    public var candidate: String?
    public var sdpMid: String?
    public var sdpMLineIndex: Int?
}

public struct SignalMessage: Codable, Equatable {
    public var type: String = "signal"
    public var to: String?
    public var from: String?
    public var kind: SignalKind
    public var payload: SignalPayload
}

/// `value` in the protocol is `number | string`.
public enum ControlValue: Codable, Equatable {
    case number(Double)
    case string(String)

    public init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if let int = try? container.decode(Int64.self) {
            self = .number(Double(int))
            return
        }
        if let double = try? container.decode(Double.self) {
            self = .number(double)
            return
        }
        if let string = try? container.decode(String.self) {
            self = .string(string)
            return
        }
        throw DecodingError.typeMismatch(
            ControlValue.self,
            DecodingError.Context(codingPath: decoder.codingPath, debugDescription: "Expected a number or a string")
        )
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        switch self {
        case .number(let value):
            if value.rounded() == value, abs(value) < 9_007_199_254_740_992 {
                try container.encode(Int64(value))
            } else {
                try container.encode(value)
            }
        case .string(let value):
            try container.encode(value)
        }
    }

    public var intValue: Int? {
        guard case .number(let value) = self else { return nil }
        return Int(value)
    }

    public var stringValue: String? {
        guard case .string(let value) = self else { return nil }
        return value
    }
}

public struct ControlMessage: Codable, Equatable {
    public var type: String = "control"
    public var action: ControlAction
    public var value: ControlValue?

    public init(action: ControlAction, value: ControlValue? = nil) {
        self.action = action
        self.value = value
    }
}

public struct StatsFeedbackMessage: Codable, Equatable {
    public var type: String = "stats"
    public var fpsDisplayed: Double
    public var fpsDecoded: Double
    public var bitrateKbps: Double
    public var lossPct: Double
    public var jitterMs: Double
    public var rttMs: Double
    public var width: Int
    public var height: Int
}

public struct PingMessage: Codable, Equatable {
    public var type: String = "ping"
    public var t: Int64
}

public struct PongMessage: Codable, Equatable {
    public var type: String = "pong"
    public var t: Int64
}

public struct ByeMessage: Codable, Equatable {
    public var type: String = "bye"
}

// MARK: - Server -> client

public struct WelcomeMessage: Codable, Equatable {
    public var type: String = "welcome"
    public var v: Int
    public var serverVersion: String
    public var clientId: String
    public var iceServers: [IceServerConfig]
    public var receiver: ReceiverInfo
}

public struct PairPendingMessage: Codable, Equatable {
    public var type: String = "pair_pending"
    public var requestId: String
    public var deviceName: String
    public var platform: Platform
}

public struct PairResultMessage: Codable, Equatable {
    public var type: String = "pair_result"
    public var approved: Bool
    public var sessionToken: String?
    public var expiresAt: Double?
    public var reason: PairFailureReason?
}

public struct JoinedMessage: Codable, Equatable {
    public var type: String = "joined"
    public var sessionId: String
    public var peers: [PeerInfo]
}

public struct PeerJoinedMessage: Codable, Equatable {
    public var type: String = "peer_joined"
    public var peer: PeerInfo
}

public struct PeerLeftMessage: Codable, Equatable {
    public var type: String = "peer_left"
    public var clientId: String
}

public struct ErrorMessage: Codable, Equatable {
    public var type: String = "error"
    /// Wire value from the protocol's `ErrorCode` union. Kept as a String so an
    /// unknown future code cannot make the whole message fail to decode.
    public var code: String
    public var message: String

    public var knownCode: ErrorCode? { ErrorCode(rawValue: code) }
}

public enum ServerMessage: Decodable, Equatable {
    case welcome(WelcomeMessage)
    case pairPending(PairPendingMessage)
    case pairResult(PairResultMessage)
    case joined(JoinedMessage)
    case peerJoined(PeerJoinedMessage)
    case peerLeft(PeerLeftMessage)
    case signal(SignalMessage)
    case control(ControlMessage)
    case stats(StatsFeedbackMessage)
    case error(ErrorMessage)
    case ping(PingMessage)
    case pong(PongMessage)
    case bye(ByeMessage)
    case unknown(type: String)

    private enum CodingKeys: String, CodingKey {
        case type
    }

    public init(from decoder: Decoder) throws {
        let type = try decoder.container(keyedBy: CodingKeys.self).decode(String.self, forKey: .type)
        switch type {
        case "welcome": self = .welcome(try WelcomeMessage(from: decoder))
        case "pair_pending": self = .pairPending(try PairPendingMessage(from: decoder))
        case "pair_result": self = .pairResult(try PairResultMessage(from: decoder))
        case "joined": self = .joined(try JoinedMessage(from: decoder))
        case "peer_joined": self = .peerJoined(try PeerJoinedMessage(from: decoder))
        case "peer_left": self = .peerLeft(try PeerLeftMessage(from: decoder))
        case "signal": self = .signal(try SignalMessage(from: decoder))
        case "control": self = .control(try ControlMessage(from: decoder))
        case "stats": self = .stats(try StatsFeedbackMessage(from: decoder))
        case "error": self = .error(try ErrorMessage(from: decoder))
        case "ping": self = .ping(try PingMessage(from: decoder))
        case "pong": self = .pong(try PongMessage(from: decoder))
        case "bye": self = .bye(try ByeMessage(from: decoder))
        default: self = .unknown(type: type)
        }
    }
}

// MARK: - Discovery

public let discoveryPort = 47801
public let defaultHTTPPort = 47800

public struct DiscoveryAdvertise: Codable, Equatable {
    public var cf: Int = CastFlowProtocol.version
    public var type: String = "advertise"
    public var id: String
    public var name: String
    public var platform: Platform
    public var port: Int
    public var secure: Bool
    public var pairing: Bool
}

public struct DiscoveryProbe: Codable, Equatable {
    public var cf: Int = CastFlowProtocol.version
    public var type: String = "probe"
}

public enum DiscoveryMessage: Decodable, Equatable {
    case advertise(DiscoveryAdvertise)
    case probe
    case unknown(type: String)

    private enum CodingKeys: String, CodingKey { case type }

    public init(from decoder: Decoder) throws {
        let type = try decoder.container(keyedBy: CodingKeys.self).decode(String.self, forKey: .type)
        switch type {
        case "advertise": self = .advertise(try DiscoveryAdvertise(from: decoder))
        case "probe": self = .probe
        default: self = .unknown(type: type)
        }
    }
}
