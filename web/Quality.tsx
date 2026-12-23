import React, { useEffect, useState } from "react";
import { profiles, plan } from "./plans";
export function Quality({
  name,
  change,
}: {
  name: string;
  change: (s: string) => void;
}) {
  const p = plan(name);
  const [probe, result] = useState("Checking…");
  useEffect(() => {
    let stale = false;
    result("Checking…");
    async function check() {
      try {
        const info = await navigator.mediaCapabilities.decodingInfo({
          type: "webrtc" as any,
          video: {
            contentType: "video/VP9",
            width: p.width,
            height: p.height,
            bitrate: p.mbps * 1e6,
            framerate: p.fps,
          },
        });
        if (!stale)
          result(
            !info.supported
              ? "Unsupported"
              : (info.smooth
                  ? "Smooth decoding predicted"
                  : "May drop frames") +
                  (info.powerEfficient
                    ? " · power efficient"
                    : " · high power possible"),
          );
      } catch {
        if (!stale) result("Browser cannot estimate this mode");
      }
    }
    check();
    return () => {
      stale = true;
    };
  }, [name]);
  return (
    <>
      <p>Browser sender · next session</p>
      <div className="modes">
        {Object.entries(profiles).map(([key, [, height, fps]]) => (
          <button
            key={key}
            aria-pressed={key === name}
            onClick={() => change(key)}
          >
            {key}
            <small>
              {height}p · {fps} fps
            </small>
          </button>
        ))}
      </div>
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
        VP9 decode estimate<p>{probe}</p>
      </div>
      <p>
        Capture, codec, network and display can lower actual rates. Native phone
        senders use their own limits. Check Stream details during playback.
      </p>
    </>
  );
}
