import AudioToolbox
import CoreMedia
import CoreVideo
import Darwin
import Foundation
import ImageIO
import IOSurface

// MARK: - File layout

/// Shared-memory hand-off between the Broadcast Upload Extension (single
/// producer) and the sender app (single consumer).
///
/// The extension receives ReplayKit sample buffers. It cannot send those
/// objects across processes directly, so it writes:
/// - video: metadata plus the `IOSurfaceID` backing the pixel buffer, and keeps
///   the `CMSampleBuffer` alive until the app acknowledges the slot;
/// - audio: the raw PCM payload, copied inline (audio buffers are small).
///
/// The app reconstructs a `CVPixelBuffer` from the IOSurface, copies it into a
/// private pool (ReplayKit recycles its own surfaces), acknowledges the slot and
/// feeds the copy to WebRTC.
///
/// Indexes are 64-bit counters. Only the extension writes `writeIndex` and only
/// the app writes `readIndex`, so no cross-process lock is required. Syscalls
/// (`pread`/`pwrite`) order slot writes before the index update.
public enum BroadcastRingLayout {
    public static let magic: UInt32 = 0x4346_5231 // "CFR1"
    public static let version: UInt32 = 1
    public static let headerRegionSize = 4096
    public static let slotCount = 512
    public static let slotHeaderSize = 128
    public static let audioCapacity = 16 * 1024
    public static let slotSize = slotHeaderSize + audioCapacity
    public static let fileSize = headerRegionSize + slotCount * slotSize

    public enum HeaderOffset {
        public static let magic = 0
        public static let version = 4
        public static let slotCount = 8
        public static let slotSize = 12
        public static let writeIndex = 16
        public static let readIndex = 24
        public static let droppedVideo = 32
        public static let unsupportedVideo = 40
        public static let droppedAudio = 48
        public static let heartbeatUnixMs = 56
        public static let producerPid = 64
        public static let headerBytes = 72
    }

    public enum SlotOffset {
        public static let sequence = 0
        public static let presentationTimeNs = 8
        public static let durationNs = 16
        public static let kind = 24
        public static let orientationRaw = 28
        public static let width = 32
        public static let height = 36
        public static let pixelFormat = 40
        public static let bytesPerRow = 44
        public static let surfaceID = 48
        public static let audioBytes = 52
        public static let audioSampleRate = 56
        public static let audioChannels = 64
        public static let audioBitsPerChannel = 68
        public static let audioFlags = 72
        public static let audioBufferCount = 76
    }

    public static func slotFileOffset(_ index: UInt64) -> off_t {
        off_t(headerRegionSize) + off_t(index % UInt64(slotCount)) * off_t(slotSize)
    }
}

// MARK: - Sample description

public enum BroadcastSampleKind: UInt32 {
    case video = 1
    case appAudio = 2
    case microphoneAudio = 3
}

public enum BroadcastAudioFlag {
    public static let isFloat: UInt32 = 1 << 0
    public static let isInterleaved: UInt32 = 1 << 1
    public static let microphone: UInt32 = 1 << 2
}

public struct BroadcastSlotHeader {
    public var sequence: UInt64 = 0
    public var presentationTimeNs: UInt64 = 0
    public var durationNs: UInt64 = 0
    public var kind: BroadcastSampleKind = .video
    public var orientationRaw: UInt32 = 1 // CGImagePropertyOrientation.up
    public var width: UInt32 = 0
    public var height: UInt32 = 0
    public var pixelFormat: UInt32 = 0
    public var bytesPerRow: UInt32 = 0
    public var surfaceID: UInt32 = 0
    public var audioBytes: UInt32 = 0
    public var audioSampleRate: Double = 0
    public var audioChannels: UInt32 = 0
    public var audioBitsPerChannel: UInt32 = 0
    public var audioFlags: UInt32 = 0
    public var audioBufferCount: UInt32 = 0

    public var isFloatAudio: Bool { audioFlags & BroadcastAudioFlag.isFloat != 0 }
    public var isInterleavedAudio: Bool { audioFlags & BroadcastAudioFlag.isInterleaved != 0 }
    public var isMicrophoneAudio: Bool { audioFlags & BroadcastAudioFlag.microphone != 0 }

    public var orientation: CGImagePropertyOrientation {
        CGImagePropertyOrientation(rawValue: orientationRaw) ?? .up
    }

    public var presentationTime: CMTime {
        CMTime(value: CMTimeValue(presentationTimeNs), timescale: 1_000_000_000)
    }
}

public struct BroadcastReceivedSample {
    public let header: BroadcastSlotHeader
    public let audioPayload: [UInt8]

    public var kind: BroadcastSampleKind { header.kind }
}

public enum BroadcastWriteResult: Equatable {
    case written(sequence: UInt64)
    case droppedRingFull
    case droppedBackpressure
    case droppedUnsupportedSurface
    case droppedPayloadTooLarge
    case closed
}

public enum BroadcastRingError: LocalizedError {
    case appGroupUnavailable
    case ringNotPrepared
    case ioFailure(Int32)

    public var errorDescription: String? {
        switch self {
        case .appGroupUnavailable:
            return "App Group \(AppGroup.identifier) is not available. Check the entitlements and signing."
        case .ringNotPrepared:
            return "The broadcast hand-off buffer is not ready. Open CastFlow once before starting a broadcast."
        case .ioFailure(let code):
            return "Broadcast hand-off I/O failed (errno \(code))."
        }
    }
}

// MARK: - Header state

public struct BroadcastRingHeaderState {
    public var magic: UInt32
    public var version: UInt32
    public var slotCount: UInt32
    public var slotSize: UInt32
    public var writeIndex: UInt64
    public var readIndex: UInt64
    public var droppedVideo: UInt64
    public var unsupportedVideo: UInt64
    public var droppedAudio: UInt64
    public var heartbeatUnixMs: UInt64
    public var producerPid: Int32

    public var queuedSamples: UInt64 { writeIndex &- readIndex }

    public var heartbeatAge: TimeInterval {
        guard heartbeatUnixMs > 0 else { return .infinity }
        let nowMs = Date().timeIntervalSince1970 * 1000
        return max(0, (nowMs - Double(heartbeatUnixMs)) / 1000)
    }

    public var isBroadcastActive: Bool { heartbeatAge < 3 }
}

// MARK: - Byte helpers

enum RingBytes {
    static func read(fd: Int32, offset: off_t, count: Int) -> [UInt8]? {
        guard count > 0 else { return [] }
        var bytes = [UInt8](repeating: 0, count: count)
        let result = bytes.withUnsafeMutableBytes { buffer in
            pread(fd, buffer.baseAddress, count, offset)
        }
        return result == count ? bytes : nil
    }

    @discardableResult
    static func write(_ bytes: [UInt8], fd: Int32, offset: off_t) -> Bool {
        guard !bytes.isEmpty else { return true }
        let result = bytes.withUnsafeBytes { buffer in
            pwrite(fd, buffer.baseAddress, bytes.count, offset)
        }
        return result == bytes.count
    }

    static func put<T>(_ value: T, into bytes: inout [UInt8], at offset: Int) {
        var copy = value
        withUnsafeBytes(of: &copy) { source in
            bytes.withUnsafeMutableBytes { destination in
                memcpy(
                    destination.baseAddress!.advanced(by: offset),
                    source.baseAddress!,
                    MemoryLayout<T>.size
                )
            }
        }
    }

    static func getUInt32(_ bytes: [UInt8], at offset: Int) -> UInt32 {
        var value: UInt32 = 0
        bytes.withUnsafeBytes { source in
            withUnsafeMutableBytes(of: &value) { destination in
                memcpy(destination.baseAddress!, source.baseAddress!.advanced(by: offset), 4)
            }
        }
        return UInt32(littleEndian: value)
    }

    static func getUInt64(_ bytes: [UInt8], at offset: Int) -> UInt64 {
        var value: UInt64 = 0
        bytes.withUnsafeBytes { source in
            withUnsafeMutableBytes(of: &value) { destination in
                memcpy(destination.baseAddress!, source.baseAddress!.advanced(by: offset), 8)
            }
        }
        return UInt64(littleEndian: value)
    }

    static func getFloat64(_ bytes: [UInt8], at offset: Int) -> Double {
        Double(bitPattern: getUInt64(bytes, at: offset))
    }

    static func readUInt64(fd: Int32, offset: off_t) -> UInt64? {
        guard let bytes = read(fd: fd, offset: offset, count: 8) else { return nil }
        return getUInt64(bytes, at: 0)
    }

    @discardableResult
    static func writeUInt64(_ value: UInt64, fd: Int32, offset: off_t) -> Bool {
        var value = value.littleEndian
        return withUnsafeBytes(of: &value) { buffer in
            pwrite(fd, buffer.baseAddress, 8, offset) == 8
        }
    }

    static func readHeader(fd: Int32) -> BroadcastRingHeaderState? {
        guard let bytes = read(fd: fd, offset: 0, count: BroadcastRingLayout.HeaderOffset.headerBytes) else {
            return nil
        }
        return BroadcastRingHeaderState(
            magic: getUInt32(bytes, at: BroadcastRingLayout.HeaderOffset.magic),
            version: getUInt32(bytes, at: BroadcastRingLayout.HeaderOffset.version),
            slotCount: getUInt32(bytes, at: BroadcastRingLayout.HeaderOffset.slotCount),
            slotSize: getUInt32(bytes, at: BroadcastRingLayout.HeaderOffset.slotSize),
            writeIndex: getUInt64(bytes, at: BroadcastRingLayout.HeaderOffset.writeIndex),
            readIndex: getUInt64(bytes, at: BroadcastRingLayout.HeaderOffset.readIndex),
            droppedVideo: getUInt64(bytes, at: BroadcastRingLayout.HeaderOffset.droppedVideo),
            unsupportedVideo: getUInt64(bytes, at: BroadcastRingLayout.HeaderOffset.unsupportedVideo),
            droppedAudio: getUInt64(bytes, at: BroadcastRingLayout.HeaderOffset.droppedAudio),
            heartbeatUnixMs: getUInt64(bytes, at: BroadcastRingLayout.HeaderOffset.heartbeatUnixMs),
            producerPid: Int32(bitPattern: getUInt32(bytes, at: BroadcastRingLayout.HeaderOffset.producerPid))
        )
    }

    static func initializeHeader(fd: Int32, producerPid: Int32) -> Bool {
        var bytes = [UInt8](repeating: 0, count: 128)
        put(BroadcastRingLayout.magic.littleEndian, into: &bytes, at: BroadcastRingLayout.HeaderOffset.magic)
        put(BroadcastRingLayout.version.littleEndian, into: &bytes, at: BroadcastRingLayout.HeaderOffset.version)
        put(UInt32(BroadcastRingLayout.slotCount).littleEndian, into: &bytes, at: BroadcastRingLayout.HeaderOffset.slotCount)
        put(UInt32(BroadcastRingLayout.slotSize).littleEndian, into: &bytes, at: BroadcastRingLayout.HeaderOffset.slotSize)
        put(UInt32(bitPattern: producerPid).littleEndian, into: &bytes, at: BroadcastRingLayout.HeaderOffset.producerPid)
        return write(bytes, fd: fd, offset: 0)
    }

    static func encode(_ header: BroadcastSlotHeader) -> [UInt8] {
        var bytes = [UInt8](repeating: 0, count: BroadcastRingLayout.slotHeaderSize)
        put(header.sequence.littleEndian, into: &bytes, at: BroadcastRingLayout.SlotOffset.sequence)
        put(header.presentationTimeNs.littleEndian, into: &bytes, at: BroadcastRingLayout.SlotOffset.presentationTimeNs)
        put(header.durationNs.littleEndian, into: &bytes, at: BroadcastRingLayout.SlotOffset.durationNs)
        put(header.kind.rawValue.littleEndian, into: &bytes, at: BroadcastRingLayout.SlotOffset.kind)
        put(header.orientationRaw.littleEndian, into: &bytes, at: BroadcastRingLayout.SlotOffset.orientationRaw)
        put(header.width.littleEndian, into: &bytes, at: BroadcastRingLayout.SlotOffset.width)
        put(header.height.littleEndian, into: &bytes, at: BroadcastRingLayout.SlotOffset.height)
        put(header.pixelFormat.littleEndian, into: &bytes, at: BroadcastRingLayout.SlotOffset.pixelFormat)
        put(header.bytesPerRow.littleEndian, into: &bytes, at: BroadcastRingLayout.SlotOffset.bytesPerRow)
        put(header.surfaceID.littleEndian, into: &bytes, at: BroadcastRingLayout.SlotOffset.surfaceID)
        put(header.audioBytes.littleEndian, into: &bytes, at: BroadcastRingLayout.SlotOffset.audioBytes)
        put(header.audioSampleRate.bitPattern.littleEndian, into: &bytes, at: BroadcastRingLayout.SlotOffset.audioSampleRate)
        put(header.audioChannels.littleEndian, into: &bytes, at: BroadcastRingLayout.SlotOffset.audioChannels)
        put(header.audioBitsPerChannel.littleEndian, into: &bytes, at: BroadcastRingLayout.SlotOffset.audioBitsPerChannel)
        put(header.audioFlags.littleEndian, into: &bytes, at: BroadcastRingLayout.SlotOffset.audioFlags)
        put(header.audioBufferCount.littleEndian, into: &bytes, at: BroadcastRingLayout.SlotOffset.audioBufferCount)
        return bytes
    }

    static func decodeSlotHeader(_ bytes: [UInt8]) -> BroadcastSlotHeader {
        BroadcastSlotHeader(
            sequence: getUInt64(bytes, at: BroadcastRingLayout.SlotOffset.sequence),
            presentationTimeNs: getUInt64(bytes, at: BroadcastRingLayout.SlotOffset.presentationTimeNs),
            durationNs: getUInt64(bytes, at: BroadcastRingLayout.SlotOffset.durationNs),
            kind: BroadcastSampleKind(rawValue: getUInt32(bytes, at: BroadcastRingLayout.SlotOffset.kind)) ?? .video,
            orientationRaw: getUInt32(bytes, at: BroadcastRingLayout.SlotOffset.orientationRaw),
            width: getUInt32(bytes, at: BroadcastRingLayout.SlotOffset.width),
            height: getUInt32(bytes, at: BroadcastRingLayout.SlotOffset.height),
            pixelFormat: getUInt32(bytes, at: BroadcastRingLayout.SlotOffset.pixelFormat),
            bytesPerRow: getUInt32(bytes, at: BroadcastRingLayout.SlotOffset.bytesPerRow),
            surfaceID: getUInt32(bytes, at: BroadcastRingLayout.SlotOffset.surfaceID),
            audioBytes: getUInt32(bytes, at: BroadcastRingLayout.SlotOffset.audioBytes),
            audioSampleRate: getFloat64(bytes, at: BroadcastRingLayout.SlotOffset.audioSampleRate),
            audioChannels: getUInt32(bytes, at: BroadcastRingLayout.SlotOffset.audioChannels),
            audioBitsPerChannel: getUInt32(bytes, at: BroadcastRingLayout.SlotOffset.audioBitsPerChannel),
            audioFlags: getUInt32(bytes, at: BroadcastRingLayout.SlotOffset.audioFlags),
            audioBufferCount: getUInt32(bytes, at: BroadcastRingLayout.SlotOffset.audioBufferCount)
        )
    }
}

// MARK: - Writer (extension side)

/// Single-producer writer. Used by `SampleHandler` inside the broadcast
/// extension. Retains at most `maxPendingVideoBuffers` sample buffers so the
/// 50 MB extension budget is respected.
public final class BroadcastRingWriter {
    private let fd: Int32
    private let lock = NSLock()
    private var pendingVideo: [UInt64: CMSampleBuffer] = [:]
    private let maxPendingVideoBuffers = 2
    private var closed = false
    private var lastHeartbeatMs: UInt64 = 0
    private var lastNotification = Date.distantPast

    public init(appGroupID: String) throws {
        guard let url = AppGroup.fileURL(named: AppGroup.broadcastRingFileName) else {
            throw BroadcastRingError.appGroupUnavailable
        }
        let fd = open(url.path, O_RDWR)
        guard fd >= 0 else { throw BroadcastRingError.ringNotPrepared }

        guard let header = RingBytes.readHeader(fd: fd),
              header.magic == BroadcastRingLayout.magic,
              header.version == BroadcastRingLayout.version,
              header.slotCount == UInt32(BroadcastRingLayout.slotCount),
              header.slotSize == UInt32(BroadcastRingLayout.slotSize)
        else {
            close(fd)
            throw BroadcastRingError.ringNotPrepared
        }
        self.fd = fd
        setProducerPid()
    }

    deinit {
        close()
    }

    public func close() {
        lock.lock()
        defer { lock.unlock() }
        guard !closed else { return }
        closed = true
        pendingVideo.removeAll()
        RingBytes.writeUInt64(0, fd: fd, offset: off_t(BroadcastRingLayout.HeaderOffset.heartbeatUnixMs))
        Darwin.close(fd)
        DarwinNotification.post(AppGroup.broadcastStateNotification)
    }

    public func writeVideo(
        _ sampleBuffer: CMSampleBuffer,
        orientationRaw: UInt32
    ) -> BroadcastWriteResult {
        lock.lock()
        defer { lock.unlock() }
        guard !closed else { return .closed }

        guard let header = RingBytes.readHeader(fd: fd) else { return .closed }
        purgeAcknowledgedLocked(readIndex: header.readIndex)

        guard pendingVideo.count < maxPendingVideoBuffers else {
            incrementCounter(at: BroadcastRingLayout.HeaderOffset.droppedVideo)
            return .droppedBackpressure
        }
        guard header.writeIndex &- header.readIndex < UInt64(BroadcastRingLayout.slotCount) else {
            incrementCounter(at: BroadcastRingLayout.HeaderOffset.droppedVideo)
            return .droppedRingFull
        }
        guard let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else {
            incrementCounter(at: BroadcastRingLayout.HeaderOffset.unsupportedVideo)
            return .droppedUnsupportedSurface
        }
        guard let unmanagedSurface = CVPixelBufferGetIOSurface(pixelBuffer) else {
            // Not backed by an IOSurface: there is no way to hand it to the app
            // without copying the whole frame through the ring.
            incrementCounter(at: BroadcastRingLayout.HeaderOffset.unsupportedVideo)
            return .droppedUnsupportedSurface
        }
        let surface = unmanagedSurface.takeUnretainedValue()

        let index = header.writeIndex
        let presentation = CMSampleBufferGetPresentationTimeStamp(sampleBuffer)
        let duration = CMSampleBufferGetDuration(sampleBuffer)
        var slot = BroadcastSlotHeader(
            sequence: index,
            presentationTimeNs: Self.nanoseconds(presentation),
            durationNs: Self.nanoseconds(duration),
            kind: .video,
            orientationRaw: orientationRaw,
            width: UInt32(CVPixelBufferGetWidth(pixelBuffer)),
            height: UInt32(CVPixelBufferGetHeight(pixelBuffer)),
            pixelFormat: CVPixelBufferGetPixelFormatType(pixelBuffer),
            bytesPerRow: UInt32(CVPixelBufferGetBytesPerRow(pixelBuffer)),
            surfaceID: IOSurfaceGetID(surface)
        )
        slot.kind = .video

        guard writeSlotLocked(slot, audioPayload: []) else { return .closed }
        pendingVideo[index] = sampleBuffer
        advanceWriteIndexLocked(to: index + 1)
        touchHeartbeatLocked()
        postFramesNotificationLocked()
        return .written(sequence: index)
    }

    public func writeAudio(
        _ sampleBuffer: CMSampleBuffer,
        kind: BroadcastSampleKind
    ) -> BroadcastWriteResult {
        precondition(kind == .appAudio || kind == .microphoneAudio)
        lock.lock()
        defer { lock.unlock() }
        guard !closed else { return .closed }
        guard let header = RingBytes.readHeader(fd: fd) else { return .closed }
        purgeAcknowledgedLocked(readIndex: header.readIndex)
        guard header.writeIndex &- header.readIndex < UInt64(BroadcastRingLayout.slotCount) else {
            incrementCounter(at: BroadcastRingLayout.HeaderOffset.droppedAudio)
            return .droppedRingFull
        }
        guard let audio = Self.copyAudio(from: sampleBuffer, kind: kind) else {
            incrementCounter(at: BroadcastRingLayout.HeaderOffset.droppedAudio)
            return .droppedPayloadTooLarge
        }

        let index = header.writeIndex
        var slot = BroadcastSlotHeader(
            sequence: index,
            presentationTimeNs: Self.nanoseconds(CMSampleBufferGetPresentationTimeStamp(sampleBuffer)),
            durationNs: Self.nanoseconds(CMSampleBufferGetDuration(sampleBuffer)),
            kind: kind,
            orientationRaw: CGImagePropertyOrientation.up.rawValue,
            audioBytes: UInt32(audio.payload.count),
            audioSampleRate: audio.sampleRate,
            audioChannels: audio.channels,
            audioBitsPerChannel: audio.bitsPerChannel,
            audioFlags: audio.flags,
            audioBufferCount: audio.bufferCount
        )
        slot.kind = kind

        guard writeSlotLocked(slot, audioPayload: audio.payload) else { return .closed }
        advanceWriteIndexLocked(to: index + 1)
        touchHeartbeatLocked()
        postFramesNotificationLocked()
        return .written(sequence: index)
    }

    // MARK: Private

    private func setProducerPid() {
        var pid = UInt32(bitPattern: getpid()).littleEndian
        withUnsafeBytes(of: &pid) { buffer in
            pwrite(fd, buffer.baseAddress, 4, off_t(BroadcastRingLayout.HeaderOffset.producerPid))
        }
    }

    private func purgeAcknowledgedLocked(readIndex: UInt64) {
        guard !pendingVideo.isEmpty else { return }
        pendingVideo = pendingVideo.filter { $0.key >= readIndex }
    }

    private func writeSlotLocked(_ slot: BroadcastSlotHeader, audioPayload: [UInt8]) -> Bool {
        guard audioPayload.count <= BroadcastRingLayout.audioCapacity else { return false }
        let offset = BroadcastRingLayout.slotFileOffset(slot.sequence)
        if !audioPayload.isEmpty {
            guard RingBytes.write(audioPayload, fd: fd, offset: offset + off_t(BroadcastRingLayout.slotHeaderSize)) else {
                return false
            }
        }
        return RingBytes.write(RingBytes.encode(slot), fd: fd, offset: offset)
    }

    private func advanceWriteIndexLocked(to next: UInt64) {
        RingBytes.writeUInt64(next, fd: fd, offset: off_t(BroadcastRingLayout.HeaderOffset.writeIndex))
    }

    private func incrementCounter(at offset: Int) {
        guard let current = RingBytes.readUInt64(fd: fd, offset: off_t(offset)) else { return }
        RingBytes.writeUInt64(current + 1, fd: fd, offset: off_t(offset))
    }

    private func touchHeartbeatLocked() {
        let nowMs = UInt64(Date().timeIntervalSince1970 * 1000)
        guard nowMs &- lastHeartbeatMs >= 250 || lastHeartbeatMs == 0 else { return }
        lastHeartbeatMs = nowMs
        RingBytes.writeUInt64(nowMs, fd: fd, offset: off_t(BroadcastRingLayout.HeaderOffset.heartbeatUnixMs))
    }

    private func postFramesNotificationLocked() {
        let now = Date()
        guard now.timeIntervalSince(lastNotification) >= 0.2 else { return }
        lastNotification = now
        DarwinNotification.post(AppGroup.framesAvailableNotification)
    }

    private static func nanoseconds(_ time: CMTime) -> UInt64 {
        let seconds = CMTimeGetSeconds(time)
        guard seconds.isFinite, seconds > 0 else { return 0 }
        return UInt64(seconds * 1_000_000_000)
    }

    private struct CapturedAudio {
        var sampleRate: Double
        var channels: UInt32
        var bitsPerChannel: UInt32
        var flags: UInt32
        var bufferCount: UInt32
        var payload: [UInt8]
    }

    private static func copyAudio(
        from sampleBuffer: CMSampleBuffer,
        kind: BroadcastSampleKind
    ) -> CapturedAudio? {
        guard let format = CMSampleBufferGetFormatDescription(sampleBuffer),
              let asbd = CMAudioFormatDescriptionGetStreamBasicDescription(format)?.pointee
        else { return nil }

        var needed = 0
        let probe = CMSampleBufferGetAudioBufferListWithRetainedBlockBuffer(
            sampleBuffer,
            bufferListSizeNeededOut: &needed,
            bufferListOut: nil,
            bufferListSize: 0,
            blockBufferAllocator: nil,
            blockBufferMemoryAllocator: nil,
            flags: 0,
            blockBufferOut: nil
        )
        guard probe == noErr, needed > 0 else { return nil }

        let raw = UnsafeMutableRawPointer.allocate(byteCount: needed, alignment: 16)
        defer { raw.deallocate() }
        var blockBuffer: CMBlockBuffer?
        let status = CMSampleBufferGetAudioBufferListWithRetainedBlockBuffer(
            sampleBuffer,
            bufferListSizeNeededOut: nil,
            bufferListOut: raw.assumingMemoryBound(to: AudioBufferList.self),
            bufferListSize: needed,
            blockBufferAllocator: nil,
            blockBufferMemoryAllocator: nil,
            flags: 0,
            blockBufferOut: &blockBuffer
        )
        guard status == noErr else { return nil }

        let list = UnsafeMutableAudioBufferListPointer(raw.assumingMemoryBound(to: AudioBufferList.self))
        var descriptors: [(channels: UInt32, size: UInt32)] = []
        var audioData: [[UInt8]] = []
        var total = 0

        for buffer in list {
            guard let data = buffer.mData, buffer.mDataByteSize > 0 else { continue }
            let size = Int(buffer.mDataByteSize)
            descriptors.append((UInt32(buffer.mNumberChannels), UInt32(size)))
            audioData.append([UInt8](UnsafeRawBufferPointer(start: data, count: size)))
            total += size
        }
        guard !descriptors.isEmpty else { return nil }
        let descriptorBytes = descriptors.count * 8
        guard total + descriptorBytes <= BroadcastRingLayout.audioCapacity else { return nil }

        var payload = [UInt8](repeating: 0, count: descriptorBytes)
        for (index, descriptor) in descriptors.enumerated() {
            RingBytes.put(descriptor.channels.littleEndian, into: &payload, at: index * 8)
            RingBytes.put(descriptor.size.littleEndian, into: &payload, at: index * 8 + 4)
        }
        for part in audioData { payload.append(contentsOf: part) }

        var flags: UInt32 = 0
        if asbd.mFormatFlags & kAudioFormatFlagIsFloat != 0 { flags |= BroadcastAudioFlag.isFloat }
        if asbd.mFormatFlags & kAudioFormatFlagIsNonInterleaved == 0 { flags |= BroadcastAudioFlag.isInterleaved }
        if kind == .microphoneAudio { flags |= BroadcastAudioFlag.microphone }

        return CapturedAudio(
            sampleRate: asbd.mSampleRate,
            channels: asbd.mChannelsPerFrame,
            bitsPerChannel: asbd.mBitsPerChannel,
            flags: flags,
            bufferCount: UInt32(descriptors.count),
            payload: payload
        )
    }
}

// MARK: - Reader (app side)

/// Single-consumer reader used by the sender app.
///
/// `nextSample()` does not advance the read index; call `acknowledge()` once the
/// frame has been copied out of the ReplayKit IOSurface. This keeps the
/// extension's sample buffer alive until the copy is finished.
public final class BroadcastRingReader {
    private let fd: Int32
    private let lock = NSLock()

    public init(appGroupID: String) throws {
        guard let url = AppGroup.fileURL(named: AppGroup.broadcastRingFileName) else {
            throw BroadcastRingError.appGroupUnavailable
        }
        let fd = open(url.path, O_RDWR | O_CREAT, 0o644)
        guard fd >= 0 else { throw BroadcastRingError.ioFailure(errno) }

        var fileStat = stat()
        guard fstat(fd, &fileStat) == 0 else {
            Darwin.close(fd)
            throw BroadcastRingError.ioFailure(errno)
        }
        if fileStat.st_size < off_t(BroadcastRingLayout.fileSize) {
            guard ftruncate(fd, off_t(BroadcastRingLayout.fileSize)) == 0 else {
                Darwin.close(fd)
                throw BroadcastRingError.ioFailure(errno)
            }
        }

        guard let header = RingBytes.readHeader(fd: fd) else {
            Darwin.close(fd)
            throw BroadcastRingError.ioFailure(errno)
        }

        let layoutMatches = header.magic == BroadcastRingLayout.magic
            && header.version == BroadcastRingLayout.version
            && header.slotCount == UInt32(BroadcastRingLayout.slotCount)
            && header.slotSize == UInt32(BroadcastRingLayout.slotSize)
        let broadcastLive = header.heartbeatUnixMs > 0 && header.heartbeatAge < 5

        if !layoutMatches {
            guard !broadcastLive else {
                // Do not clobber a live broadcast written with a different layout.
                Darwin.close(fd)
                throw BroadcastRingError.ringNotPrepared
            }
            guard RingBytes.initializeHeader(fd: fd, producerPid: 0) else {
                Darwin.close(fd)
                throw BroadcastRingError.ioFailure(errno)
            }
        }
        self.fd = fd
    }

    deinit {
        lock.lock()
        Darwin.close(fd)
        lock.unlock()
    }

    public func headerState() -> BroadcastRingHeaderState? {
        lock.lock()
        defer { lock.unlock() }
        return RingBytes.readHeader(fd: fd)
    }

    /// Returns the next unacknowledged sample without advancing the read index.
    public func nextSample() -> BroadcastReceivedSample? {
        lock.lock()
        defer { lock.unlock() }
        guard let header = RingBytes.readHeader(fd: fd), header.writeIndex > header.readIndex else {
            return nil
        }
        let slotOffset = BroadcastRingLayout.slotFileOffset(header.readIndex)
        guard let slotBytes = RingBytes.read(
            fd: fd,
            offset: slotOffset,
            count: BroadcastRingLayout.slotHeaderSize
        ) else { return nil }
        let slot = RingBytes.decodeSlotHeader(slotBytes)

        var audio: [UInt8] = []
        if slot.audioBytes > 0, slot.audioBytes <= UInt32(BroadcastRingLayout.audioCapacity) {
            audio = RingBytes.read(
                fd: fd,
                offset: slotOffset + off_t(BroadcastRingLayout.slotHeaderSize),
                count: Int(slot.audioBytes)
            ) ?? []
        }
        return BroadcastReceivedSample(header: slot, audioPayload: audio)
    }

    /// Releases the slot returned by `nextSample()`.
    public func acknowledge() {
        lock.lock()
        defer { lock.unlock() }
        guard let header = RingBytes.readHeader(fd: fd), header.writeIndex > header.readIndex else {
            return
        }
        RingBytes.writeUInt64(
            header.readIndex + 1,
            fd: fd,
            offset: off_t(BroadcastRingLayout.HeaderOffset.readIndex)
        )
    }

    /// Resets indexes after the user explicitly stops a broadcast. Never call
    /// this while the extension is still writing.
    public func resetIfIdle() {
        lock.lock()
        defer { lock.unlock() }
        guard let header = RingBytes.readHeader(fd: fd), !header.isBroadcastActive else { return }
        RingBytes.writeUInt64(0, fd: fd, offset: off_t(BroadcastRingLayout.HeaderOffset.writeIndex))
        RingBytes.writeUInt64(0, fd: fd, offset: off_t(BroadcastRingLayout.HeaderOffset.readIndex))
    }
}
