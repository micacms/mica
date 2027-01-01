#!/bin/zsh
# Measures each step with a large website. Without a folder, it invents one from Fixture: 2,000 people, 500 price lists, 5,000 images.
# Use: scripts/check-speed.sh [<folder of a website with Mica>]
set -e
here=${0:A:h:h}; tmp=$(mktemp -d); trap 'rm -rf $tmp' EXIT
$here/scripts/libgit2.sh; swift build --package-path $here --product contentcheck -c release -q
mkdir $tmp/site
if [[ -n $1 ]]; then (cd $1 && git ls-files -z . | xargs -0 tar -cf - ) | tar -xf - -C $tmp/site
else python3 - $here/Fixture/content $tmp/site <<'PY'
import json, pathlib, shutil, sys
start, site = map(pathlib.Path, sys.argv[1:])
shutil.copytree(start, site, dirs_exist_ok=True)
def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n")
for n in range(5000): (site / f"media/photo-{n}.jpg").write_bytes(b"\xff\xd8\xff" + str(n).encode())
people = [f"person-{n}" for n in range(2000)]
for n, name in enumerate(people):
    write(site / f"team/{name}/index.json", {"name": f"Person {n}", "id": name, "role": ["Barber", "Owner", "Guest"][n % 3], "photo": {"path": f"/media/photo-{n}.jpg", "alt": f"Person {n}"}})
write(site / "team/_order.json", ["anna", "ben", *people])
men = json.loads((start / "pricing/men/index.json").read_text())
for n in range(500): write(site / f"pricing/list-{n}/index.json", {**men, "title": f"List {n}", "id": f"list-{n}"})
PY
fi
# No clean-up in the background: it would change the repository while the clone reads it
git -C $tmp/site init -q -b main; git -C $tmp/site config maintenance.auto false; git -C $tmp/site config gc.auto 0; git -C $tmp/site add -A
git -C $tmp/site -c user.name=T -c user.email=t@example.invalid commit -qm Copy
git clone -q --no-hardlinks $tmp/site $tmp/phone
$here/.build/release/contentcheck speed $tmp/phone
