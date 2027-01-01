#!/bin/zsh
# Formats the Swift files with the formatter of Xcode and the rules in .swift-format.
# Use: scripts/format.sh [--check]. With --check it changes nothing, and fails when a file is not in this form.
set -e
cd ${0:A:h:h}
if [[ $1 == --check ]]; then
  xcrun swift-format lint --strict -r -p App Share Shared Sources UITests
else
  xcrun swift-format format -i -r -p App Share Shared Sources UITests
fi
