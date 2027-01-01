#!/bin/zsh
# Taps through the demo on a new iPhone in the simulator, which goes away at the end.
# Use: scripts/check-ui.sh
set -e
cd ${0:A:h:h}; scripts/libgit2.sh
phone=$(xcrun simctl create "Mica check" "iPhone 17"); trap 'xcrun simctl delete $phone' EXIT
run=(-project MicaPhone.xcodeproj -scheme MicaUITests -destination id=$phone -derivedDataPath .build/ui)
xcodebuild build-for-testing $run -quiet
# Not quiet: only so it says which step failed.
xcodebuild test-without-building $run -collect-test-diagnostics never
