#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
version=$(sed -n 's/^[[:space:]]*"version":[[:space:]]*"\([^"]*\)".*/\1/p' package.json | head -n 1)
[ -n "$version" ]
npm run build
folder=$(mktemp -d)
mkdir -p "$folder/CastFlow/node_modules"
cp -R dist desktop signaling README.md docs "$folder/CastFlow/"
cp -R node_modules/node-forge node_modules/bonjour-service node_modules/fast-deep-equal node_modules/multicast-dns node_modules/dns-packet node_modules/@leichtgewicht node_modules/thunky node_modules/ws "$folder/CastFlow/node_modules/"
printf '%s\r\n' '@echo off' 'cd /d "%~dp0"' 'node desktop/launch.mjs' 'pause' > "$folder/CastFlow/Start.cmd"
printf '%s\n' '#!/bin/sh' 'cd "$(dirname "$0")"' 'node desktop/launch.mjs' > "$folder/CastFlow/Start.sh"
chmod +x "$folder/CastFlow/Start.sh"
cp scripts/firewall.ps1 "$folder/CastFlow/"
sed 's/launch.mjs/launch.mjs --https --mdns/' "$folder/CastFlow/Start.cmd" > "$folder/CastFlow/Phone.cmd"
sed 's/launch.mjs/launch.mjs --https --mdns/' "$folder/CastFlow/Start.sh" > "$folder/CastFlow/Phone.sh"
chmod +x "$folder/CastFlow/Phone.sh"
dest=$PWD/../CastFlow-Receiver-$version.zip
(cd "$folder" && zip -qr "$dest" CastFlow)
echo "receiver bundle: $dest"
