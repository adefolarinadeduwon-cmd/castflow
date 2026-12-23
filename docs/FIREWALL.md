# Firewall, network profile and "just works" behavior

CastFlow is local-first. It never needs a public port, a relay account or an
internet connection for LAN casting.

## Default: no prompt at all

The desktop receiver starts its local server on `127.0.0.1` (loopback only).
Windows does not show a firewall prompt for loopback traffic, so watching on the
same PC, recording, OBS output and the browser receiver work with **zero**
firewall setup.

## Phone casting: one allowance, then it is done

For a phone to reach the PC, the server must listen on the LAN interface. Windows
Firewall will then ask once (or silently block). No application can bypass that -
it is an operating-system security boundary, and CastFlow never tries to.

Choose one:

1. **In-app button** (recommended): *Menu → Allow phone casting*. CastFlow asks
   for administrator consent once, then adds a rule scoped to
   `CastFlow.exe`, private networks, local subnet only. Reboots do not ask again.
2. **Script**: `powershell -ExecutionPolicy Bypass -File scripts/firewall-app.ps1 -Exe "C:\path\to\CastFlow.exe"`
   from an elevated prompt. `-Remove` revokes it.
3. **Manual**: allow the app on *Private networks* when Windows asks. Never allow
   it on Public networks and never disable the firewall.

The rule is program-scoped (not port-scoped), so the receiver can pick any free
port and still work.

## If the phone still cannot connect

- Make sure the network profile is **Private** (Settings → Network → Wi-Fi →
  Properties), not Public.
- Some routers isolate clients (AP isolation). Turn it off on networks you
  administer, or use the phone's hotspot / USB tethering instead - there is no
  router in the path then.
- Both devices must be on the same subnet. A VPN on the PC can steal the route;
  disable it for the test.
- Corporate/guest Wi-Fi often blocks device-to-device traffic. Hotspot is the
  reliable fallback.

## macOS and Linux

- macOS: the first LAN bind triggers an "allow incoming connections" prompt; click
  Allow. The firewall stays on.
- Linux: if `ufw`/`firewalld` is active, allow TCP 4173-4199 on the local subnet
  (e.g. `sudo ufw allow proto tcp from 192.168.0.0/16 to any port 4173:4199`), or use
  the hotspot path.

## What CastFlow never does

- It never disables the firewall, changes the network profile silently, opens a
  port to the internet, or runs a public relay by default.
- It never asks for admin rights unless you press the firewall button.
