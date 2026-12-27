#!/bin/zsh
# Gets the source of libgit2 at one fixed commit. Xcode and SwiftPM build it as a part of the app (Vendor/libgit2).
# Use: scripts/libgit2.sh — once after a clone, and after a change of the version. The other scripts call it too.
set -e
version=v1.9.8 commit=22ebbe6b04048de51b74d4735de48503f9f3a7b6
place=${0:A:h:h}/Vendor/libgit2/upstream
if [[ $(git -C $place rev-parse HEAD 2> /dev/null) != $commit ]]; then
  rm -rf $place; git init -q $place
  # The commit is the checksum: Git refuses files that do not fit.
  git -C $place fetch -q --depth 1 https://github.com/libgit2/libgit2 $commit
  git -C $place -c advice.detachedHead=false checkout -q FETCH_HEAD
  echo "libgit2 $version"
fi
cmp -s $place/../config/module.modulemap $place/include/module.modulemap || cp $place/../config/module.modulemap $place/include/
