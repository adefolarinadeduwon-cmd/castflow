import ReplayKit
import WebRTC

final class SampleHandler: RPBroadcastSampleHandler, RTCPeerConnectionDelegate {
    private var socket: URLSessionWebSocketTask?
    private var peer: RTCPeerConnection?
    private lazy var factory = RTCPeerConnectionFactory(encoderFactory: RTCDefaultVideoEncoderFactory(), decoderFactory: RTCDefaultVideoDecoderFactory())
    private lazy var source = factory.videoSource(forScreenCast: true)
    private lazy var capturer = RTCVideoCapturer(delegate: source)
    private var sharing = false
    private var finished = false

    override func broadcastStarted(withSetupInfo setupInfo: [String : NSObject]?) {
        guard let prefs = UserDefaults(suiteName:"group.dev.castflow.sender"),
              let host = prefs.string(forKey:"host"), var parts = URLComponents(string:host),
              parts.scheme == "https", let code = prefs.string(forKey:"code") else { fail(); return }
        prefs.removeObject(forKey:"code")
        parts.scheme = "wss"
        guard let url = parts.url else { fail(); return }
        RTCInitializeSSL()
        socket = URLSession.shared.webSocketTask(with:url)
        socket?.resume()
        send(["type":"join","code":code,"name":"iOS screen"])
        receive()
    }
    func send(_ values:[String:String]) {
        guard let bytes = try? JSONSerialization.data(withJSONObject:values) else {return}
        socket?.send(.string(String(decoding:bytes,as:UTF8.self))) { [weak self] error in
            if error != nil { self?.fail() }
        }
    }
    func receive() {
        socket?.receive { [weak self] result in
            guard let self else {return}
            guard case .success(.string(let text)) = result,
                  let msg = try? JSONDecoder().decode([String:String].self, from:Data(text.utf8)) else {self.fail();return}
            switch msg["type"] {
            case "accept": self.offer(lite: msg["profile"] == "Lite")
            case "answer":
                self.peer?.setRemoteDescription(RTCSessionDescription(type:.answer,sdp:msg["sdp"] ?? "")) { error in
                    if error != nil {self.fail()} else {self.sharing = true}
                }
            default: self.fail(); return
            }
            self.receive()
        }
    }
    func offer(lite: Bool) {
        let config = RTCConfiguration()
        config.sdpSemantics = .unifiedPlan
        let constraints = RTCMediaConstraints(mandatoryConstraints:nil, optionalConstraints:nil)
        peer = factory.peerConnection(with:config,constraints:constraints,delegate:self)
        source.adaptOutputFormat(toWidth:lite ? 540 : 720,height:lite ? 960 : 1280,fps:lite ? 24 : 30)
        peer?.add(factory.videoTrack(with:source,trackId:"display"),streamIds:["cast"])
        peer?.offer(for:constraints) { [weak self] offer,error in
            guard let offer else {self?.fail();return}
            self?.peer?.setLocalDescription(offer) { error in if error != nil {self?.fail()} }
        }
    }
    override func processSampleBuffer(_ sampleBuffer: CMSampleBuffer, with sampleBufferType: RPSampleBufferType) {
        guard sharing, sampleBufferType == .video, let pixel = CMSampleBufferGetImageBuffer(sampleBuffer) else {return}
        let orientation = (CMGetAttachment(sampleBuffer,key:RPVideoSampleOrientationKey as CFString,attachmentModeOut:nil) as? NSNumber)?.intValue
        let rotation: RTCVideoRotation = orientation == 6 ? ._90 : orientation == 8 ? ._270 : orientation == 3 ? ._180 : ._0
        let pts = CMSampleBufferGetPresentationTimeStamp(sampleBuffer)
        source.capturer(capturer,didCapture:RTCVideoFrame(buffer:RTCCVPixelBuffer(pixelBuffer:pixel),rotation:rotation,timeStampNs:CMTimeConvertScale(pts,timescale:1000000000,method:.default).value))
    }
    override func broadcastPaused() { sharing = false; send(["type":"pause"]) }
    override func broadcastResumed() { sharing = peer?.remoteDescription != nil; send(["type":"resume"]) }
    override func broadcastFinished() {
        finished = true
        sharing = false
        socket?.cancel(with:.normalClosure,reason:nil)
        peer?.close()
    }
    func fail() {
        if finished {return}
        broadcastFinished()
        finishBroadcastWithError(NSError(domain:"CastFlow",code:1,userInfo:[NSLocalizedDescriptionKey:"Session ended. Check the receiver and pairing code."]))
    }
    func peerConnection(_ p:RTCPeerConnection,didChange state:RTCIceGatheringState) {
        if state == .complete,let sdp = p.localDescription?.sdp {send(["type":"offer","sdp":sdp])}
    }
    func peerConnection(_ p:RTCPeerConnection,didChange state:RTCIceConnectionState) { if state == .failed {fail()} }
    func peerConnection(_ p:RTCPeerConnection,didChange state:RTCSignalingState) {}
    func peerConnection(_ p:RTCPeerConnection,didAdd stream:RTCMediaStream) {}
    func peerConnection(_ p:RTCPeerConnection,didRemove stream:RTCMediaStream) {}
    func peerConnectionShouldNegotiate(_ p:RTCPeerConnection) {}
    func peerConnection(_ p:RTCPeerConnection,didGenerate candidate:RTCIceCandidate) {}
    func peerConnection(_ p:RTCPeerConnection,didRemove candidates:[RTCIceCandidate]) {}
    func peerConnection(_ p:RTCPeerConnection,didOpen channel:RTCDataChannel) {}
}
