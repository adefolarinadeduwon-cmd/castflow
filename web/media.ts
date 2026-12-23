export function peer(stream?: MediaStream) {
  const p = new RTCPeerConnection({ iceServers: [] });
  stream?.getTracks().forEach((t) => p.addTrack(t, stream));
  for (const t of p.getTransceivers()) {
    const codecs = RTCRtpReceiver.getCapabilities("video")?.codecs;
    if (t.receiver.track.kind === "video" && codecs && t.setCodecPreferences)
      t.setCodecPreferences(
        [...codecs].sort(
          (a, b) =>
            Number(b.mimeType === "video/H264") -
            Number(a.mimeType === "video/H264"),
        ),
      );
  }
  return p;
}
export async function describe(p: RTCPeerConnection) {
  await p.setLocalDescription();
  if (p.iceGatheringState !== "complete")
    await new Promise<void>((resolve) => {
      p.onicegatheringstatechange = () => {
        if (p.iceGatheringState === "complete") resolve();
      };
      setTimeout(resolve, 5000);
    });
  return p.localDescription;
}
