import Foundation

/// WebSocket client for the CastFlow signaling server.
///
/// Endpoint: `ws(s)://<receiver-host>:<port>/ws`. The protocol is JSON text
/// frames, so the client just encodes/decodes the models in `Messages.swift`.
/// All callbacks are delivered on the main queue.
final class SignalingClient {
    enum ConnectionState: Equatable {
        case idle
        case connecting
        case open
        case closed(code: Int?, reason: String?)
        case failed(String)
    }

    struct Endpoint: Equatable {
        var host: String
        var port: Int
        var secure: Bool

        var webSocketURL: URL? {
            var components = URLComponents()
            components.scheme = secure ? "wss" : "ws"
            components.host = host
            components.port = port
            components.path = "/ws"
            return components.url
        }

        /// Accepts `192.168.1.10`, `192.168.1.10:47800` or a pasted
        /// `ws://192.168.1.10:47800/ws` and keeps only the host.
        static func sanitizedHost(_ raw: String) -> String {
            let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            if let url = URL(string: trimmed), let host = url.host, url.scheme != nil {
                return host
            }
            return trimmed
        }
    }

    var onStateChange: ((ConnectionState) -> Void)?
    var onMessage: ((ServerMessage) -> Void)?
    var onLog: ((String) -> Void)?
    var onSignalingRTT: ((Double) -> Void)?

    private let endpoint: Endpoint
    private var session: URLSession?
    private var task: URLSessionWebSocketTask?
    private var pingTimer: DispatchSourceTimer?
    private var pendingPings: [Int64: Date] = [:]
    private var state: ConnectionState = .idle
    private var isClosed = true

    init(endpoint: Endpoint) {
        self.endpoint = endpoint
    }

    // MARK: - Lifecycle

    func connect() {
        guard let url = endpoint.webSocketURL else {
            deliver(state: .failed("Invalid receiver address"))
            return
        }
        disconnect(notify: false)
        isClosed = false

        let configuration = URLSessionConfiguration.default
        configuration.waitsForConnectivity = true
        configuration.timeoutIntervalForRequest = 15
        let session = URLSession(configuration: configuration)
        let task = session.webSocketTask(with: url)
        self.session = session
        self.task = task

        deliver(state: .connecting)
        log("Connecting to \(url.absoluteString)")
        task.resume()
        receiveNext()
        startPingTimer()
    }

    func disconnect(reason: String? = nil, notify: Bool = true) {
        isClosed = true
        pingTimer?.cancel()
        pingTimer = nil
        pendingPings.removeAll()
        if let task {
            task.cancel(with: .normalClosure, reason: reason?.data(using: .utf8))
        }
        task = nil
        session?.invalidateAndCancel()
        session = nil
        if notify {
            deliver(state: .closed(code: 1000, reason: reason))
        }
    }

    /// Sends `bye`, waits for the frame to be handed to the socket, then closes.
    func sendByeAndDisconnect(reason: String = "Sender left") {
        send(ByeMessage()) { [weak self] _ in
            self?.disconnect(reason: reason)
        }
    }

    // MARK: - Sending

    @discardableResult
    func send<T: Encodable>(_ message: T, completion: ((Result<Void, Error>) -> Void)? = nil) -> Bool {
        guard let task else {
            completion?(.failure(SignalingError.notConnected))
            return false
        }
        guard let text = try? ProtocolCodec.encode(message) else {
            completion?(.failure(SignalingError.encodingFailed))
            return false
        }
        task.send(.string(text)) { [weak self] error in
            DispatchQueue.main.async {
                guard let self else { return }
                if let error {
                    self.handleTransportError(error)
                    completion?(.failure(error))
                } else {
                    self.markOpen()
                    completion?(.success(()))
                }
            }
        }
        return true
    }

    // MARK: - Receiving

    private func receiveNext() {
        guard let task else { return }
        task.receive { [weak self] result in
            DispatchQueue.main.async {
                guard let self, !self.isClosed else { return }
                switch result {
                case .success(let message):
                    self.markOpen()
                    switch message {
                    case .string(let text):
                        self.handle(text: text)
                    case .data(let data):
                        if let text = String(data: data, encoding: .utf8) {
                            self.handle(text: text)
                        } else {
                            self.log("Ignored a binary WebSocket message.")
                        }
                    @unknown default:
                        self.log("Ignored an unknown WebSocket message kind.")
                    }
                    self.receiveNext()
                case .failure(let error):
                    self.handleTransportError(error)
                }
            }
        }
    }

    private func handle(text: String) {
        do {
            let message = try ProtocolCodec.decodeServerMessage(from: text)
            switch message {
            case .ping(let ping):
                send(PongMessage(t: ping.t))
            case .pong(let pong):
                if let sent = pendingPings.removeValue(forKey: pong.t) {
                    onSignalingRTT?(Date().timeIntervalSince(sent) * 1000)
                }
            default:
                break
            }
            onMessage?(message)
        } catch {
            log("Could not decode a signaling message: \(error.localizedDescription)")
        }
    }

    // MARK: - Keepalive

    private func startPingTimer() {
        let timer = DispatchSource.makeTimerSource(queue: .main)
        timer.schedule(deadline: .now() + 10, repeating: 10, leeway: .seconds(1))
        timer.setEventHandler { [weak self] in
            guard let self else { return }
            let now = Int64(Date().timeIntervalSince1970 * 1000)
            self.pendingPings[now] = Date()
            // Do not accumulate stale entries if pongs are lost.
            let cutoff = now - 60_000
            self.pendingPings = self.pendingPings.filter { $0.key >= cutoff }
            self.send(PingMessage(t: now))
        }
        timer.resume()
        pingTimer = timer
    }

    // MARK: - State

    private func markOpen() {
        if case .open = state { return }
        deliver(state: .open)
    }

    private func handleTransportError(_ error: Error) {
        guard !isClosed else { return }
        isClosed = true
        let closeCode = task?.closeCode.rawValue
        let closeReason = task?.closeReason.flatMap { String(data: $0, encoding: .utf8) }
        let code = ((closeCode ?? 0) == 0) ? nil : closeCode
        deliver(state: .closed(code: code, reason: closeReason ?? error.localizedDescription))

        pingTimer?.cancel()
        pingTimer = nil
        task = nil
        session?.invalidateAndCancel()
        session = nil
    }

    private func deliver(state newState: ConnectionState) {
        self.state = newState
        onStateChange?(newState)
    }

    private func log(_ message: String) {
        DispatchQueue.main.async { [weak self] in
            self?.onLog?(message)
        }
    }
}

enum SignalingError: LocalizedError {
    case notConnected
    case encodingFailed

    var errorDescription: String? {
        switch self {
        case .notConnected: return "Signaling is not connected"
        case .encodingFailed: return "Could not encode the signaling message"
        }
    }
}
