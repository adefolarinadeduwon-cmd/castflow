# Contributing to CastFlow

Thanks for helping! CastFlow is free and local-first, and it stays that way.

## Ground rules

- No paywalls, accounts, ads, watermarks or artificial limits.
- No claims without measurements ("zero latency", "guaranteed 240 fps" are forbidden).
- No DRM bypass or fighting OS permission prompts.
- License-compatible dependencies only; add them to `docs/licensing.md`.

## Setup

```bash
npm install
npm run build -w protocol
npm run test -w signaling
```

Android needs Android Studio, SDK 35 and JDK 17. iOS needs macOS, Xcode 16+ and
XcodeGen. Neither can be built on a plain Windows machine; document what you could
not verify.

## Before opening a PR

1. `npm test` passes.
2. New behavior has a test (unit, integration, or a documented real-device test).
3. The compatibility matrix and `docs/DECISIONS.md` are updated when you add or
   change a capability.
4. No secrets, pairing codes, tokens or personal IP addresses in the diff.
5. The PR description says what works, what you verified, and what remains blocked.

## Commit style

Short imperative subject (`signaling: reject expired tokens`), body explains the
"why" and the verification. One logical change per commit.

## Good first issues

Labelled `good first issue` in the tracker: docs fixes, UI polish, test coverage of
the signaling state machine, stats formatting, accessibility labels.
