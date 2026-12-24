import { VIDEO_CODEC_ORDER } from "./flex";

const codecRank = (mime: string) => {
  const index = VIDEO_CODEC_ORDER.findIndex(
    (c) => c.toLowerCase() === mime.toLowerCase(),
  );
  return index < 0 ? VIDEO_CODEC_ORDER.length + 1 : index;
};

export function peer(stream?: MediaStream) {
  const p = new RTCPeerConnection({ iceServers: [] });
  stream?.getTracks().forEach((t) => p.addTrack(t, stream));
  for (const t of p.getTransceivers()) {
    const codecs = RTCRtpReceiver.getCapabilities("video")?.codecs;
    if (t.receiver.track.kind === "video" && codecs && t.setCodecPreferences)
      t.setCodecPreferences(
        [...codecs].sort(
          (a, b) => codecRank(a.mimeType) - codecRank(b.mimeType),
        ),
      );
  }
  return p;
}
export async function describe(p: RTCPeerConnection) {
  await p.setLocalDescription();
  if (p.iceGatheringState !== "complete")
    await new Promise<void>((resolve) => {
      const done = () => {
        if (p.iceGatheringState !== "complete") return;
        p.removeEventListener("icegatheringstatechange", done);
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, 5000);
      p.addEventListener("icegatheringstatechange", done);
    });
  return p.localDescription;
}
