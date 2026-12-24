/**
 * CastFlow AudioMatrix (browser sender, P0 microphone mixing).
 * Mixes an optional microphone stream with the captured display audio without
 * muting the captured source. Fails open: if the mic is denied or AudioContext
 * is unavailable, the caller continues with the display stream untouched.
 */

export function canMixMicrophone(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof AudioContext !== "undefined"
  );
}

export interface MixedAudio {
  stream: MediaStream;
  stop: () => void;
}

export async function mixMicrophone(
  display: MediaStream,
): Promise<MixedAudio | null> {
  if (!canMixMicrophone()) return null;
  const context = new AudioContext();
  const destination = context.createMediaStreamDestination();
  const sources: AudioNode[] = [];
  let mic: MediaStream | null = null;
  try {
    const displayAudio = display.getAudioTracks();
    if (displayAudio.length) {
      const s = context.createMediaStreamSource(
        new MediaStream(displayAudio),
      );
      s.connect(destination);
      sources.push(s);
    }
    try {
      mic = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      const s = context.createMediaStreamSource(mic);
      const gain = context.createGain();
      gain.gain.value = 0.85;
      s.connect(gain).connect(destination);
      sources.push(s);
    } catch {
      // Mic denied or busy: keep whatever display audio was captured.
    }
    if (!sources.length) return null;
    const combined = new MediaStream([
      ...display.getVideoTracks(),
      ...destination.stream.getAudioTracks(),
    ]);
    return {
      stream: combined,
      stop: () => {
        for (const s of sources) s.disconnect();
        displayAudio.forEach((t) => t.stop());
        mic?.getTracks().forEach((t) => t.stop());
        destination.stream.getTracks().forEach((t) => t.stop());
        void context.close();
      },
    };
  } catch {
    void context.close();
    mic?.getTracks().forEach((t) => t.stop());
    return null;
  }
}
