#!/usr/bin/env bash
# Fabrique l'IPA de base, sans signature : ios-adhoc-resign.yml la signe ensuite
# pour les iPhone des clients (scripts/resign-ios-adhoc.sh).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IOS_DIR="$ROOT/apps/ios"
OUT="$IOS_DIR/dist/Anyloc.ipa"
ARCHIVE_PATH="$IOS_DIR/build/Anyloc.xcarchive"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "Le build iOS nécessite macOS + Xcode."
  exit 1
fi
if ! command -v xcodegen >/dev/null 2>&1; then
  echo "xcodegen introuvable — brew install xcodegen"
  exit 1
fi

"$ROOT/scripts/build-idevice-ios.sh"

cd "$IOS_DIR"
xcodegen generate

echo "→ Archive Anyloc (Release, sans signature)"
xcodebuild \
  -project Anyloc.xcodeproj \
  -scheme Anyloc \
  -configuration Release \
  -destination "generic/platform=iOS" \
  -archivePath "$ARCHIVE_PATH" \
  archive \
  CODE_SIGNING_ALLOWED=NO

APP="$ARCHIVE_PATH/Products/Applications/Anyloc.app"
if [[ ! -d "$APP/PlugIns/AnylocTunnel.appex" ]]; then
  echo "App incomplète : l'extension VPN manque." >&2
  exit 1
fi

# Built aside, then moved: zip would add to an IPA left by an earlier build.
WORK="$(mktemp -d)"
mkdir -p "$WORK/Payload" "$(dirname "$OUT")"
cp -R "$APP" "$WORK/Payload/"
(cd "$WORK" && zip -qry Anyloc.ipa Payload)
mv -f "$WORK/Anyloc.ipa" "$OUT"
echo "✓ $OUT"
