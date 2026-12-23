# Technology stack decisions

Status: **In use** · **Planned** · **Reference only** (ideas, no code) · **Blocked here**
(no toolchain/hardware/credentials). Licenses must be re-audited before any binary release.

| Technology | Purpose | CastFlow use | Status | License note |
| --- | --- | --- | --- | --- |
| scrcpy | Android USB/wireless casting | Behaviour and performance reference | Reference only | Apache-2.0 - can be reused with notices, but CastFlow uses its own app flow |
| FFmpeg | Video processing/recording | Media QA and future native recording | Planned | LGPL/GPL depending on build flags - use an LGPL build |
| GStreamer | Multimedia pipelines | Future native capture/render | Planned | LGPL |
| WebRTC | Real-time streaming | Media transport today | In use | BSD |
| Pion WebRTC | Alternative WebRTC | Server-side alternative if a Go service is added | Planned | MIT |
| MediaMTX | Self-hosted streaming server | Optional CloudCast relay | Planned | MIT |
| coturn | TURN relay | Optional remote casting | Planned | BSD-style |
| libimobiledevice | iOS device communication | iOS discovery on desktop | Planned | LGPL |
| OBS Studio | Recording/streaming integration | Clean output today; native source later | Partial | GPL-2.0 - a plugin must comply |
| Real-ESRGAN | Experimental AI upscaling | Optional, labelled enhancement | Planned | BSD-3 |
| RIFE | Experimental interpolation | Optional, off in competitive mode | Planned | MIT |
| SDL | Native rendering/input | Native low-latency renderer | Planned | zlib |
| Tauri | Installable desktop app | Alternative to Electron (much smaller) | Blocked here | MIT/Apache-2.0 - needs Rust |
| PipeWire | Linux audio/video routing | Linux capture output | Planned | MIT |
| ONNX Runtime | Local AI acceleration | On-device enhancement | Planned | MIT |
| SRT | Reliable remote transport | Long-distance CloudCast input | Planned | MPL-2.0 |

Principles: local first, no paid service required, no GPL/AGPL code copied into
permissive modules, and every optional component must fail gracefully (see
`web/flex.ts`).
