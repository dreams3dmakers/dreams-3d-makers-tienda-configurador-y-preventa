#!/bin/sh
# Keeps each email as a file instead of sending it.
dir="$(dirname "$0")/state/mail"; mkdir -p "$dir"
[ -f "$dir/../mail-down" ] && exit 1
cat > "$dir/$(date +%s%N)-$$.eml"
