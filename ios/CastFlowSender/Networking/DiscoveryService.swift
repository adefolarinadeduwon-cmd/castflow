import Darwin
import Foundation

struct DiscoveredReceiver: Identifiable, Equatable {
    let id: String
    var name: String
    var platform: Platform
    var host: String
    var port: Int
    var secure: Bool
    var pairing: Bool
    var lastSeen: Date

    var webSocketURL: URL? {
        var components = URLComponents()
        components.scheme = secure ? "wss" : "ws"
        components.host = host
        components.port = port
        components.path = "/ws"
        return components.url
    }
}

/// UDP broadcast discovery on port 47801.
///
/// Receivers broadcast `advertise` every 3 s and answer `probe` unicast. This
/// service binds one UDP socket to 47801, listens for both, and sends a probe
/// every 3 s. Discovery is a convenience: manual IP entry and QR always work,
/// including when Local Network permission is denied.
final class DiscoveryService {
    private let queue = DispatchQueue(label: "io.castflow.discovery", qos: .utility)
    private var fd: Int32 = -1
    private var readSource: DispatchSourceRead?
    private var timer: DispatchSourceTimer?
    private var receivers: [String: DiscoveredReceiver] = [:]
    private var running = false

    var onChange: (([DiscoveredReceiver]) -> Void)?
    var onLog: ((String) -> Void)?
    var onError: ((String) -> Void)?

    func start() {
        queue.async { [weak self] in self?.startLocked() }
    }

    func stop() {
        queue.async { [weak self] in self?.stopLocked() }
    }

    func refresh() {
        queue.async { [weak self] in self?.sendProbeLocked() }
    }

    // MARK: - Socket lifecycle

    private func startLocked() {
        guard !running else { return }
        running = true

        let socketFD = socket(AF_INET, SOCK_DGRAM, 0)
        guard socketFD >= 0 else {
            reportError("Could not open the UDP discovery socket (errno \(errno)).")
            running = false
            return
        }

        var yes: Int32 = 1
        setsockopt(socketFD, SOL_SOCKET, SO_REUSEADDR, &yes, socklen_t(MemoryLayout<Int32>.size))
        setsockopt(socketFD, SOL_SOCKET, SO_BROADCAST, &yes, socklen_t(MemoryLayout<Int32>.size))

        var address = sockaddr_in()
        address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        address.sin_family = sa_family_t(AF_INET)
        address.sin_port = in_port_t(discoveryPort).bigEndian
        address.sin_addr = in_addr(s_addr: INADDR_ANY)

        var bindResult = withUnsafePointer(to: &address) { pointer in
            pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                bind(socketFD, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
            }
        }

        if bindResult != 0 {
            // Another process may own 47801. Probe replies still arrive on an
            // ephemeral port, but unsolicited broadcasts will not.
            log("Discovery port 47801 busy; using an ephemeral port (probe-only discovery).")
            address.sin_port = 0
            bindResult = withUnsafePointer(to: &address) { pointer in
                pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                    bind(socketFD, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
                }
            }
        }
        guard bindResult == 0 else {
            reportError("Could not bind the discovery socket (errno \(errno)).")
            Darwin.close(socketFD)
            running = false
            return
        }

        let flags = fcntl(socketFD, F_GETFL, 0)
        _ = fcntl(socketFD, F_SETFL, flags | O_NONBLOCK)
        fd = socketFD

        let source = DispatchSource.makeReadSource(fileDescriptor: socketFD, queue: queue)
        source.setEventHandler { [weak self] in self?.drainSocket() }
        source.setCancelHandler { Darwin.close(socketFD) }
        source.resume()
        readSource = source

        let probeTimer = DispatchSource.makeTimerSource(queue: queue)
        probeTimer.schedule(deadline: .now(), repeating: 3.0, leeway: .milliseconds(250))
        probeTimer.setEventHandler { [weak self] in
            self?.sendProbeLocked()
            self?.pruneLocked()
        }
        probeTimer.resume()
        timer = probeTimer
    }

    private func stopLocked() {
        guard running else { return }
        running = false
        timer?.cancel()
        timer = nil
        readSource?.cancel()
        readSource = nil
        fd = -1
        receivers.removeAll()
        emit()
    }

    // MARK: - Discovery traffic

    private func sendProbeLocked() {
        guard fd >= 0 else { return }
        guard let data = try? JSONEncoder().encode(DiscoveryProbe()) else { return }

        var address = sockaddr_in()
        address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        address.sin_family = sa_family_t(AF_INET)
        address.sin_port = in_port_t(discoveryPort).bigEndian
        address.sin_addr = in_addr(s_addr: inet_addr("255.255.255.255"))

        let sent: Int = data.withUnsafeBytes { raw in
            withUnsafePointer(to: &address) { pointer in
                pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                    sendto(fd, raw.baseAddress, raw.count, 0, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
                }
            }
        }
        if sent < 0, errno != EAGAIN, errno != EWOULDBLOCK {
            // EPERM / EHOSTUNREACH usually means Local Network permission was denied.
            log("Discovery probe failed (errno \(errno)). Check Local Network permission.")
        }
    }

    private func drainSocket() {
        guard fd >= 0 else { return }
        var buffer = [UInt8](repeating: 0, count: 64 * 1024)

        while true {
            var sourceAddress = sockaddr_in()
            var sourceLength = socklen_t(MemoryLayout<sockaddr_in>.size)
            let count = withUnsafeMutablePointer(to: &sourceAddress) { sourcePointer in
                sourcePointer.withMemoryRebound(to: sockaddr.self, capacity: 1) { addressPointer in
                    buffer.withUnsafeMutableBytes { raw in
                        recvfrom(fd, raw.baseAddress, raw.count, 0, addressPointer, &sourceLength)
                    }
                }
            }

            if count < 0 {
                if errno == EWOULDBLOCK || errno == EAGAIN { return }
                if errno == EINTR { continue }
                log("Discovery receive failed (errno \(errno)).")
                return
            }
            guard count > 0 else { return }

            let data = Data(buffer[0..<count])
            let host = Self.ipv4String(sourceAddress.sin_addr)
            handle(data: data, from: host)
        }
    }

    private func handle(data: Data, from host: String) {
        guard let message = try? JSONDecoder().decode(DiscoveryMessage.self, from: data) else {
            return
        }
        switch message {
        case .advertise(let advertise):
            guard advertise.cf == CastFlowProtocol.version else {
                log("Ignored a receiver advertising protocol \(advertise.cf).")
                return
            }
            let receiver = DiscoveredReceiver(
                id: advertise.id,
                name: advertise.name,
                platform: advertise.platform,
                host: host,
                port: advertise.port,
                secure: advertise.secure,
                pairing: advertise.pairing,
                lastSeen: Date()
            )
            receivers[advertise.id] = receiver
            emit()
        case .probe:
            break // receivers only
        case .unknown(let type):
            log("Ignored unknown discovery message \(type).")
        }
    }

    private func pruneLocked() {
        let cutoff = Date().addingTimeInterval(-12)
        let before = receivers.count
        receivers = receivers.filter { $0.value.lastSeen >= cutoff }
        if receivers.count != before { emit() }
    }

    private func emit() {
        let list = receivers.values.sorted {
            $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending
        }
        DispatchQueue.main.async { [weak self] in
            self?.onChange?(list)
        }
    }

    private func reportError(_ message: String) {
        log(message)
        DispatchQueue.main.async { [weak self] in
            self?.onError?(message)
        }
    }

    private func log(_ message: String) {
        DispatchQueue.main.async { [weak self] in
            self?.onLog?(message)
        }
    }

    private static func ipv4String(_ address: in_addr) -> String {
        var address = address
        var buffer = [CChar](repeating: 0, count: Int(INET_ADDRSTRLEN))
        inet_ntop(AF_INET, &address, &buffer, socklen_t(INET_ADDRSTRLEN))
        return String(cString: buffer)
    }
}
