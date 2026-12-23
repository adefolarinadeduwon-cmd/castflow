#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
sh scripts/portable.sh
stage=$(mktemp -d)
cp desktop/native/main.go "$stage/"
cp ../CastFlow-Receiver-0.3.zip "$stage/receiver.zip"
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
