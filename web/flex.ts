/**
 * CastFlow FlexEngine - one capability, several implementations.
 *
 * Every feature declares an ordered chain: primary, secondary, compatibility,
 * low-resource. Selection is based on real probes, never on the existence of a
 * setting in the UI. Unsupported implementations are skipped with a reason.
 */

export type EngineKind = "primary" | "secondary" | "compatibility" | "low-resource";

export interface FlexImplementation {
  id: string;
  kind: EngineKind;
  /** Honest, cheap capability check. Must never prompt the user. */
  probe: () => boolean;
  note?: string;
}

export interface Capability {
  name: string;
  implementations: FlexImplementation[];
}

export interface Selection {
  capability: string;
  id: string;
  kind: EngineKind;
  skipped: Array<{ id: string; reason: string }>;
}

export class FlexEngineRegistry {
  private readonly capabilities: Capability[];

  constructor(capabilities: Capability[]) {
    const names = new Set<string>();
    for (const capability of capabilities) {
      if (names.has(capability.name)) {
        throw new Error(`duplicate capability "${capability.name}"`);
      }
      names.add(capability.name);
      const ids = new Set<string>();
      for (const implementation of capability.implementations) {
        if (ids.has(implementation.id)) {
          throw new Error(
            `duplicate implementation "${implementation.id}" in "${capability.name}"`,
          );
        }
        ids.add(implementation.id);
      }
    }
    this.capabilities = capabilities;
  }

  select(capabilityName: string): Selection | null {
    const capability = this.capabilities.find((c) => c.name === capabilityName);
    if (!capability) return null;
    const skipped: Selection["skipped"] = [];
    for (const implementation of capability.implementations) {
      let available = false;
      try {
        available = implementation.probe();
      } catch (error) {
        skipped.push({
          id: implementation.id,
          reason: error instanceof Error ? error.message : "probe failed",
        });
        continue;
      }
      if (available) {
        return { capability: capabilityName, id: implementation.id, kind: implementation.kind, skipped };
      }
      skipped.push({ id: implementation.id, reason: "unsupported on this device" });
    }
    return null;
  }

  /** Full matrix for the diagnostics report and the settings UI. */
  report(): Array<{
    capability: string;
    selected: Selection | null;
    implementations: Array<{ id: string; kind: EngineKind; available: boolean; note?: string }>;
  }> {
    return this.capabilities.map((capability) => ({
      capability: capability.name,
      selected: this.select(capability.name),
      implementations: capability.implementations.map((implementation) => {
        let available = false;
        try {
          available = implementation.probe();
        } catch {
          available = false;
        }
        return {
          id: implementation.id,
          kind: implementation.kind,
          available,
          note: implementation.note,
        };
      }),
    }));
  }
}

/* ------------------------------------------------------------------ */
/* Codec ladder                                                        */
/* ------------------------------------------------------------------ */

export const VIDEO_CODEC_ORDER = [
  "video/H264",
  "video/H265",
  "video/AV1",
  "video/VP9",
  "video/VP8",
] as const;

/** First supported codec in preference order, or null. Case-insensitive. */
export function pickCodec(supported: readonly string[]): string | null {
  const set = new Set(supported.map((codec) => codec.toLowerCase()));
  for (const codec of VIDEO_CODEC_ORDER) {
    if (set.has(codec.toLowerCase())) return codec;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Recording formats                                                   */
/* ------------------------------------------------------------------ */

export const RECORDING_ORDER: ReadonlyArray<readonly [string, string]> = [
  ['video/mp4;codecs="avc1.42E01E,mp4a.40.2"', "mp4"],
  ['video/x-matroska;codecs="avc1.42E01E,opus"', "mkv"],
  ['video/webm;codecs="vp9,opus"', "webm"],
  ['video/webm;codecs="vp8,opus"', "webm"],
  ["video/webm", "webm"],
];

/** Best supported recording [mimeType, extension], or null. */
export function pickRecordingFormat(
  isSupported: (type: string) => boolean,
): readonly [string, string] | null {
  for (const entry of RECORDING_ORDER) {
    try {
      if (isSupported(entry[0])) return entry;
    } catch {
      /* a broken MediaRecorder probe counts as unsupported */
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Default browser registry                                            */
/* ------------------------------------------------------------------ */

function hasWebGL2(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!canvas.getContext("webgl2");
  } catch {
    return false;
  }
}

/**
 * The real chains for the browser receiver. Probes are synchronous and never
 * ask the user for permission, so building this registry is safe at startup.
 */
export function browserRegistry(): FlexEngineRegistry {
  const videoCodecs =
    typeof RTCRtpReceiver !== "undefined"
      ? (RTCRtpReceiver.getCapabilities("video")?.codecs.map((c) => c.mimeType) ?? [])
      : [];
  const canRecord = typeof MediaRecorder !== "undefined";
  return new FlexEngineRegistry([
    {
      name: "video-codec",
      implementations: VIDEO_CODEC_ORDER.map((mime, index) => ({
        id: mime,
        kind: index === 0 ? "primary" : index === 1 ? "secondary" : "compatibility",
        probe: () => videoCodecs.some((c) => c.toLowerCase() === mime.toLowerCase()),
        note: mime === "video/H264" ? "hardware-friendly and most widely supported" : undefined,
      })),
    },
    {
      name: "recording",
      implementations: RECORDING_ORDER.map(([type, ext], index) => ({
        id: ext + ":" + type,
        kind: index === 0 ? "primary" : index < 3 ? "secondary" : "compatibility",
        probe: () => canRecord && MediaRecorder.isTypeSupported(type),
      })),
    },
    {
      name: "capture",
      implementations: [
        {
          id: "getDisplayMedia",
          kind: "primary",
          probe: () => typeof navigator.mediaDevices?.getDisplayMedia === "function",
        },
        {
          id: "native-companion",
          kind: "compatibility",
          probe: () => false,
          note: "use the CastFlow Android/iOS app when the browser cannot capture",
        },
      ],
    },
    {
      name: "transport",
      implementations: [
        { id: "webrtc-direct", kind: "primary", probe: () => typeof RTCPeerConnection !== "undefined" },
        {
          id: "local-server",
          kind: "compatibility",
          probe: () => typeof WebSocket !== "undefined",
          note: "server can read the stream - only on a trusted server",
        },
      ],
    },
    {
      name: "motion-render",
      implementations: [
        { id: "webgl2", kind: "primary", probe: hasWebGL2 },
        { id: "css", kind: "low-resource", probe: () => true },
      ],
    },
  ]);
}
