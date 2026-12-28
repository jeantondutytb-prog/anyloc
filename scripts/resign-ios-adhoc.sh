#!/usr/bin/env bash
# Re-signe une IPA avec un profil ad hoc et le certificat Apple Distribution du trousseau.
# Usage: resign-ios-adhoc.sh <in.ipa> <profile.mobileprovision> <out.ipa> [<tunnel.mobileprovision>]
# The last profile signs the app's VPN extension (PlugIns/AnylocTunnel.appex).
set -euo pipefail

IN_IPA="$1"
PROFILE="$2"
OUT_IPA="$(cd "$(dirname "$3")" && pwd)/$(basename "$3")"
IDENTITY="${IOS_SIGN_IDENTITY:-Apple Distribution}"
TUNNEL_PROFILE="${4:-}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

unzip -q "$IN_IPA" -d "$WORK"
APP="$(find "$WORK/Payload" -maxdepth 1 -name '*.app' | head -1)"

if [[ -z "$APP" ]]; then
  echo "Aucun .app dans $IN_IPA" >&2
  exit 1
fi

# Une app signée avec le profil d'une autre, ou sans droit au VPN, serait inutilisable chez tout le monde.
check_profile() { # <profile.plist> <bundle>
  local allowed bundle_id vpn
  allowed="$(/usr/libexec/PlistBuddy -c "Print :Entitlements:application-identifier" "$1")"
  bundle_id="$(/usr/libexec/PlistBuddy -c "Print :CFBundleIdentifier" "$2/Info.plist")"
  if [[ "${allowed#*.}" != "$bundle_id" ]]; then
    echo "Le profil est fait pour ${allowed#*.}, pas pour $bundle_id." >&2
    exit 1
  fi
  if [[ -d "$APP/PlugIns/AnylocTunnel.appex" ]]; then
    vpn="$(/usr/libexec/PlistBuddy -c "Print :Entitlements:com.apple.developer.networking.networkextension" "$1" 2>/dev/null || true)"
    if [[ "$vpn" != *packet-tunnel-provider* ]]; then
      echo "Le profil de $bundle_id n'autorise pas le VPN." >&2
      exit 1
    fi
  fi
}

security cms -D -i "$PROFILE" > "$WORK/profile.plist"
check_profile "$WORK/profile.plist" "$APP"
/usr/libexec/PlistBuddy -x -c "Print :Entitlements" "$WORK/profile.plist" > "$WORK/entitlements.plist"

cp "$PROFILE" "$APP/embedded.mobileprovision"
rm -rf "$APP/_CodeSignature"

if [[ -d "$APP/Frameworks" ]]; then
  find "$APP/Frameworks" -maxdepth 1 \( -name '*.framework' -o -name '*.dylib' \) -print0 |
    while IFS= read -r -d '' framework; do
      codesign --force --sign "$IDENTITY" --timestamp=none "$framework" >&2
    done
fi

# Inside out: the app's signature covers its extension.
TUNNEL="$APP/PlugIns/AnylocTunnel.appex"
if [[ -d "$TUNNEL" ]]; then
  if [[ ! -f "$TUNNEL_PROFILE" ]]; then
    echo "Profil de l'extension VPN manquant : l'app ne s'installerait pas." >&2
    exit 1
  fi
  security cms -D -i "$TUNNEL_PROFILE" > "$WORK/tunnel-profile.plist"
  check_profile "$WORK/tunnel-profile.plist" "$TUNNEL"
  /usr/libexec/PlistBuddy -x -c "Print :Entitlements" "$WORK/tunnel-profile.plist" > "$WORK/tunnel-entitlements.plist"
  cp "$TUNNEL_PROFILE" "$TUNNEL/embedded.mobileprovision"
  codesign --force --sign "$IDENTITY" --entitlements "$WORK/tunnel-entitlements.plist" --timestamp=none "$TUNNEL" >&2
fi

codesign --force --sign "$IDENTITY" --entitlements "$WORK/entitlements.plist" --timestamp=none "$APP" >&2
codesign --verify --deep --strict "$APP" >&2

rm -f "$OUT_IPA"
(cd "$WORK" && zip -qry "$OUT_IPA" Payload)

/usr/libexec/PlistBuddy -c "Print :CFBundleVersion" "$APP/Info.plist"
