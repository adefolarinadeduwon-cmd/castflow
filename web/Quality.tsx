import React, { useState } from "react";
import { profiles, plan } from "./plans";
import { browserRegistry } from "./flex";
import {
  recommendProfile,
  type DecodeEstimate,
  type DeviceFacts,
  type ProfileFacts,
  type Recommendation,
} from "./optimize";

const CHANNELS = ["Stable", "Beta", "Experimental"] as const;

export function Quality({
  name,
  change,
}: {
  name: string;
  change: (s: string) => void;
}) {
  const p = plan(name);
  const [channel, setChannel] = useState<string>(
    () => localStorage.channel || "Stable",
  );
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<Recommendation | null>(null);
  const list: ProfileFacts[] = Object.entries(profiles).map(
    ([id, [, height, fps]]) => ({
      id,
      width: height ? plan(id).width : 0,
      height,
      fps,
      experimental: plan(id).experimental,
    }),
  );

  function chooseChannel(next: string) {
    localStorage.channel = next;
    setChannel(next);
  }

  async function optimize() {
    setBusy(true);
    try {
      const registry = browserRegistry();
      const codec = registry.select("video-codec");
      const facts: DeviceFacts = {
        codecs: codec ? [codec.id] : [],
        hardwareConcurrency: navigator.hardwareConcurrency || 4,
        deviceMemoryGb: (navigator as any).deviceMemory ?? null,
        webgl2: registry.select("motion-render")?.id === "webgl2",
        secureContext: window.isSecureContext,
      };
      const estimates: Record<string, DecodeEstimate> = {};
      await Promise.all(
        list.map(async (profile) => {
          if (!facts.codecs.length) return;
          try {
            const info = await navigator.mediaCapabilities.decodingInfo({
              type: "webrtc",
              video: {
                contentType: facts.codecs[0],
                width: profile.width,
                height: profile.height,
                bitrate: plan(profile.id).mbps * 1e6,
                framerate: profile.fps,
              },
            } as any);
            estimates[profile.id] = !info.supported
              ? "unsupported"
              : info.smooth
                ? "smooth"
                : "ok";
          } catch {
            estimates[profile.id] = "unknown";
          }
        }),
      );
      setReport(
        recommendProfile(
          facts,
          list,
          (profile) => estimates[profile.id] ?? "unknown",
          { allowExperimental: channel === "Experimental" },
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p>Browser sender · next session</p>
      <div className="modes">
        {Object.entries(profiles).map(([key, [, height, fps]]) => {
          const locked = plan(key).experimental && channel !== "Experimental";
          return (
            <button
              key={key}
              aria-pressed={key === name}
              disabled={locked}
              title={
                locked
                  ? "Experimental modes are opt-in. Switch the release channel to Experimental."
                  : undefined
              }
              onClick={() => change(key)}
            >
              {key}
              <small>
                {height}p · {fps} fps{locked ? " · locked" : ""}
              </small>
            </button>
          );
        })}
      </div>
      <div className="row channels">
        <span>Release channel</span>
        {CHANNELS.map((c) => (
          <button
            key={c}
            aria-pressed={c === channel}
            onClick={() => chooseChannel(c)}
          >
            {c}
          </button>
        ))}
      </div>
      {channel !== "Stable" && (
        <p className="notice">
          {channel} channel: these are requested targets only and are not
          verified on your hardware. The live dashboard shows the actual
          captured, decoded and presented rates.
        </p>
      )}
      <div className="row">
        <button className="primary" disabled={busy} onClick={optimize}>
          {busy ? "Testing…" : "Optimize now"}
        </button>
        {report?.profileId && (
          <button onClick={() => change(report.profileId!)}>
            Apply {report.profileId}
          </button>
        )}
      </div>
      {report && (
        <div className="report">
          <strong>
            {report.profileId
              ? `Recommended: ${report.profileId}`
              : "No recommendation"}
          </strong>
          <ul>
            {report.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
          {report.estimates[name] && (
            <p>
              Browser estimate for {name}: {report.estimates[name]}
            </p>
          )}
        </div>
      )}
      <div className="report">
        <strong>
          {p.experimental ? "Experimental target" : "Capture target"}
        </strong>
        <p>
          {p.width} × {p.height} at up to {p.fps} fps
          <br />
          {p.mbps} Mbps limit · {p.jitter} ms buffer target
          <br />
          {p.hint === "text" ? "Text priority" : "Motion priority"} · stats{" "}
          {p.hz} Hz
        </p>
      </div>
      <p>
        Capture, codec, network and display can lower actual rates. Native phone
        senders use their own limits. Check Stream details during playback.
      </p>
    </>
  );
}
