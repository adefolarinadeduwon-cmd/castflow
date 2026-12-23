#!/bin/sh
cd "$(dirname "$0")"
node desktop/launch.mjs --https --mdns
