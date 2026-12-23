#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
version=$(sed -n 's/^[[:space:]]*"version":[[:space:]]*"\([^"]*\)".*/\1/p' package.json | head -n 1)
[ -n "$version" ]
sh scripts/portable.sh
stage=$(mktemp -d)
cp desktop/native/main.go "$stage/"
cp "../CastFlow-Receiver-$version.zip" "$stage/receiver.zip"
out="$PWD/../launchers"
mkdir -p "$out"
cd "$stage"
build(){
 CGO_ENABLED=0 GOOS="$1" GOARCH="$2" go build -trimpath -ldflags="-s -w" -o "$out/$3" main.go
}
build windows amd64 CastFlow.exe
build darwin amd64 CastFlow-Mac-x64
build darwin arm64 CastFlow-Mac-arm64
build linux amd64 CastFlow-Linux
