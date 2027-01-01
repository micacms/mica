#!/bin/sh
# Taps through the app in the simulator, builds it and sends it to TestFlight. With --local it makes the signed app only and sends nothing.
#
# It uses the Apple account of Xcode, or an App Store Connect key when these variables are set:
#   ASC_KEY_PATH (the .p8 file), ASC_KEY_ID, ASC_ISSUER_ID
# The sign-in with GitHub needs MICA_GITHUB_SECRET. An upload stops without it: the websites of everybody who signed in would not open any more.
set -eu
cd "$(dirname "$0")/.."

destination=upload
[ "${1:-}" = "--local" ] && destination=export
if [ "$destination" = upload ] && [ -z "${MICA_GITHUB_SECRET:-}" ]; then
  echo "Set MICA_GITHUB_SECRET first. Without it, the app has no sign-in with GitHub. Nothing was built or sent." >&2
  exit 1
fi

out="$PWD/.build/testflight"
mkdir -p "$out" .build/tmp
export TMPDIR="$PWD/.build/tmp/"

# App Store Connect accepts each build number once.
build=$(date +%Y%m%d%H%M)
version=$(sed -n 's/.*MARKETING_VERSION = \(.*\);/\1/p' MicaPhone.xcodeproj/project.pbxproj | head -1)
team=$(sed -n 's/.*DEVELOPMENT_TEAM = \(.*\);/\1/p' MicaPhone.xcodeproj/project.pbxproj | head -1)

set -- -allowProvisioningUpdates
if [ -n "${ASC_KEY_PATH:-}" ]; then
  set -- "$@" -authenticationKeyPath "$ASC_KEY_PATH" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID"
fi

cat > "$out/options.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>method</key><string>app-store-connect</string>
	<key>destination</key><string>$destination</string>
	<key>signingStyle</key><string>automatic</string>
	<key>teamID</key><string>$team</string>
	<key>manageAppVersionAndBuildNumber</key><false/>
</dict>
</plist>
PLIST

run() {
  log="$out/$1.log"; shift
  if ! xcodebuild "$@" > "$log" 2>&1; then
    grep -E 'error|FAILED' "$log" | sort -u >&2
    echo "Full log: $log" >&2
    exit 1
  fi
}

if [ "$destination" = upload ]; then
  echo "Tapping through the app in the simulator"
  if ! scripts/check-ui.sh > "$out/ui.log" 2>&1; then
    grep -E 'error:|failed' "$out/ui.log" | sort -u >&2
    echo "Full log: $out/ui.log. Nothing was sent." >&2
    exit 1
  fi
fi

scripts/libgit2.sh
echo "Building $version ($build)"
run archive -project MicaPhone.xcodeproj -scheme MicaPhone -configuration Release \
  -destination 'generic/platform=iOS' -derivedDataPath .build/xcode-release \
  -archivePath "$out/MicaPhone.xcarchive" CURRENT_PROJECT_VERSION="$build" MICA_GITHUB_SECRET="${MICA_GITHUB_SECRET:-}" "$@" archive

echo "Signing ($destination)"
run export -exportArchive -archivePath "$out/MicaPhone.xcarchive" \
  -exportOptionsPlist "$out/options.plist" -exportPath "$out/export" "$@"

echo "Done: $version ($build), $destination"
