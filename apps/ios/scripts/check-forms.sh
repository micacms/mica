#!/bin/zsh
# Opens and saves every document of a website: a save without a change must change no file.
# Use: scripts/check-forms.sh <folder of a website with Mica>
set -e
here=${0:A:h:h}; tmp=$(mktemp -d); trap 'rm -rf $tmp' EXIT
$here/scripts/libgit2.sh; swift build --package-path $here --product contentcheck -q
mkdir $tmp/site; (cd $1 && git ls-files -z . | xargs -0 tar -cf - ) | tar -xf - -C $tmp/site
git -C $tmp/site init -q -b main; git -C $tmp/site add -A
git -C $tmp/site -c user.name=T -c user.email=t@example.invalid commit -qm Copy
git clone -q --no-hardlinks $tmp/site $tmp/phone
$here/.build/debug/contentcheck forms $tmp/phone
