#!/usr/bin/env bash
# Films the TikTok scenes in the iPhone simulator (Mac only):
#   anyloc-<ville>.mp4  the Anyloc app teleporting from Paris
#   plans-<ville>.mp4   Apple Maps following the simulated position, then the messages
# Usage: ./scripts/film-simulator.sh <output folder>
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$(mkdir -p "$1" && cd "$1" && pwd)"
SIGNALS=/tmp/anyloc-filming
NOTIFS="$ROOT/apps/video/scripts/notifs.json"
DERIVED="$ROOT/apps/ios/build/filming"

rm -rf "$SIGNALS"
mkdir -p "$SIGNALS/ask"
touch "$SIGNALS/events.txt"

"$ROOT/scripts/build-idevice-ios.sh"
cd "$ROOT/apps/ios"
xcodegen generate --spec filming.yml

# A dedicated simulator: the ones already on the Mac are left alone.
TYPE="$(xcrun simctl list devicetypes -j | jq -r '[.devicetypes[] | select(.name | test("^iPhone [0-9]+ Pro$"))] | sort_by(.name | capture("(?<n>[0-9]+)").n | tonumber) | last | .identifier')"
RUNTIME="$(xcrun simctl list runtimes -j | jq -r '[.runtimes[] | select(.platform == "iOS" and .isAvailable)] | last | .identifier')"
echo "→ $TYPE / $RUNTIME"
UDID="$(xcrun simctl create "Anyloc tournage" "$TYPE" "$RUNTIME")"
WATCHER=
cleanup() {
  [[ -n "$WATCHER" ]] && kill "$WATCHER" 2>/dev/null || true
  xcrun simctl shutdown "$UDID" 2>/dev/null || true
  xcrun simctl delete "$UDID" || true
  rm -rf "$ROOT/apps/ios/AnylocFilming.xcodeproj"
}
trap cleanup EXIT

xcrun simctl bootstatus "$UDID" -b >/dev/null
xcrun simctl spawn "$UDID" defaults write "Apple Global Domain" AppleLanguages -array fr-FR
xcrun simctl spawn "$UDID" defaults write "Apple Global Domain" AppleLocale -string fr_FR
xcrun simctl shutdown "$UDID"
xcrun simctl bootstatus "$UDID" -b >/dev/null
xcrun simctl status_bar "$UDID" override --time 18:14 --dataNetwork wifi --wifiBars 3 \
  --cellularBars 4 --batteryState discharging --batteryLevel 76

xcodebuild build-for-testing -project AnylocFilming.xcodeproj -scheme Filming -configuration Debug \
  -destination "id=$UDID" -derivedDataPath "$DERIVED" CODE_SIGNING_ALLOWED=NO -quiet
xcrun simctl install "$UDID" "$DERIVED/Build/Products/Debug-iphonesimulator/Anyloc.app"
for app in io.anyloc.app com.apple.Maps; do
  xcrun simctl privacy "$UDID" grant location "$app" || true
done

# The first launches are very slow on a fresh simulator: do them off camera.
for app in io.anyloc.app com.apple.Maps; do
  xcrun simctl launch "$UDID" "$app" -UIPreviewHome || true
  sleep 25
  xcrun simctl terminate "$UDID" "$app" || true
done

# Answers the requests of FilmingTests.swift.
watch_requests() {
  local recorder="" file request
  while true; do
    for file in "$SIGNALS"/ask/*; do
      [[ -e "$file" ]] || continue
      request="$(basename "$file")"
      case "$request" in
        record-*)
          local log="$SIGNALS/${request#record-}.log"
          xcrun simctl io "$UDID" recordVideo --codec h264 --force "$SIGNALS/${request#record-}.mov" 2>"$log" &
          recorder=$!
          for _ in $(seq 100); do grep -q "Recording started" "$log" && break; sleep 0.1; done
          ;;
        stop-*)
          kill -INT "$recorder" && wait "$recorder" || true
          ;;
        push-*)
          local rest="${request#push-}"
          jq --arg city "${rest%-*}" --argjson n "${rest##*-}" \
            '.[$city][$n - 1] | {aps: {alert: {title: .from, body: .text}, sound: "default"}}' "$NOTIFS" > "$SIGNALS/push.json"
          xcrun simctl push "$UDID" com.apple.MobileSMS "$SIGNALS/push.json" >>"$SIGNALS/push.log" 2>&1 || true
          ;;
      esac
      rm -f "$file"
    done
    sleep 0.05
  done
}
watch_requests &
WATCHER=$!

STATUS=0
xcodebuild test-without-building -project AnylocFilming.xcodeproj -scheme Filming -configuration Debug \
  -destination "id=$UDID" -derivedDataPath "$DERIVED" > "$SIGNALS/test.log" 2>&1 || STATUS=$?
tail -n 40 "$SIGNALS/test.log"

for clip in "$SIGNALS"/*.mov; do
  [[ -e "$clip" ]] || continue
  ffmpeg -v error -y -i "$clip" -vf "fps=30,scale=1080:-2" -c:v libx264 -crf 24 -preset slow \
    -pix_fmt yuv420p -an "$OUT/$(basename "${clip%.mov}").mp4"
done
cp "$SIGNALS/events.txt" "$OUT/"
cp "$SIGNALS"/{test.log,push.log,plans-ui.txt} "$OUT/" 2>/dev/null || true
exit "$STATUS"
