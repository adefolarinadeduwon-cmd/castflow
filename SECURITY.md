# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Use GitHub's private
advisory flow: *Security → Report a vulnerability* on this repository, or email the
maintainer once a contact is published.

Include: affected component, steps to reproduce, impact, and any logs (remove pairing
codes, tokens and IP addresses). You can expect an acknowledgement within 7 days.

## Threat model (summary)

CastFlow is a local-network product. The full threat model lives in
`docs/threat-model.md` once written; this is the short version.

In scope:
- a hostile device on the same LAN (brute force, replay, session hijack, malformed messages),
- a malicious web page trying to reach the receiver,
- pairing-code leakage and token theft,
- path traversal and XSS in the receiver UI,
- privacy: hidden capture, background capture, logs containing secrets.

Out of scope:
- a compromised sender or receiver device itself,
- physical access to an unlocked machine,
- DRM-protected content (CastFlow never bypasses it),
- denial of service by flooding the LAN interface (mitigated by limits, not eliminated).

## Design rules

- Pairing requires a valid rotating one-time code; 5 failures per IP then lockout.
- Session tokens are HMAC-signed, short-lived, bound to session + client, revocable.
- Media uses DTLS-SRTP; optional E2EE is documented, never silently downgraded.
- Casting is always visible, stoppable locally, and never happens before consent.
- Logs redact codes, tokens and IP addresses by default.

## Supported versions

Pre-1.0: only the latest commit of `main` is supported.
