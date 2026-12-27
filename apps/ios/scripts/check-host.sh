#!/bin/zsh
# Checks the whole way with a real host. It adds temporary deploy keys to the project with `gh` or `glab`, and removes them at the end.
# Use: scripts/check-host.sh <address> [--write]
# --write publishes a text and a photo: only for a private test project with the website of Fixture.
set -e
here=${0:A:h:h}; address=$1; name=${address#*/}; tmp=$(mktemp -d); ids=()
[[ $address == github.com/* || $address == gitlab.com/* ]] || { echo "Use: $0 github.com/<owner>/<name> [--write]"; exit 1; }
if [[ $address == github.com/* ]]; then
  [[ $2 != --write || $(gh api repos/$name -q .private) == true ]] || { echo "The project is not private."; exit 1; }
  add() { gh api repos/$name/keys -f title="$1" -f key="$2" -F read_only=$3 -q .id; }
  remove() { gh api -X DELETE repos/$name/keys/$1; }
else
  project=projects/${name//\//%2F}
  [[ $2 != --write || $(glab api $project | python3 -c 'import json,sys;print(json.load(sys.stdin)["visibility"])') == private ]] || { echo "The project is not private."; exit 1; }
  add() { glab api $project/deploy_keys -f title="$1" -f key="$2" -F can_push=$([[ $3 == true ]] && echo false || echo true) | python3 -c 'import json,sys;print(json.load(sys.stdin)["id"])'; }
  remove() { glab api -X DELETE $project/deploy_keys/$1 > /dev/null; }
fi
trap 'for id in $ids; do remove $id && echo "removed the key $id"; done; rm -rf $tmp' EXIT
$here/scripts/libgit2.sh; swift build --package-path $here -q
tool=$here/.build/debug
ids+=$(add "Mica check (temporary, read)" "$($tool/gitcheck key $tmp/reader)" true)
[[ $2 != --write ]] || ids+=$(add "Mica check (temporary, write)" "$($tool/gitcheck key $tmp/writer)" false)
mkdir $tmp/work
$tool/contentcheck host $address $tmp/work $tmp/reader ${2:+$tmp/writer}
