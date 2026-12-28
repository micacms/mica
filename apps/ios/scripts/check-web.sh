#!/bin/zsh
# Checks the sign-in with GitHub and Git over HTTPS, with the website in Fixture and a temporary server on this Mac. It needs git-lfs.
# Use: scripts/check-web.sh
set -e
here=${0:A:h:h}; tmp=$(mktemp -d); port=2294; servers=()
trap 'kill $servers 2> /dev/null; rm -rf $tmp' EXIT
$here/scripts/libgit2.sh; swift build --package-path $here -q
export GIT_CONFIG_GLOBAL=$tmp/gitconfig GIT_CONFIG_NOSYSTEM=1
git config --global user.name Start; git config --global user.email start@example.invalid

# plain: for the Git part. large: with the images in Git LFS, for all of the way.
for one in plain large; do
  mkdir -p $tmp/$one/lfs; start=$tmp/$one/start
  git init -q -b main $start; cp -R $here/Fixture/content $start/
  if [[ $one == large ]]; then
    git -C $start lfs install --local > /dev/null
    echo 'content/media/** filter=lfs diff=lfs merge=lfs -text' > $start/.gitattributes
  fi
  git -C $start commit -q --allow-empty -m Start; git -C $start add -A; git -C $start commit -qm Content
  git clone -q --bare $start $tmp/$one/site.git; git -C $tmp/$one/site.git config http.receivepack true
  [[ $one == plain ]] || find $start/.git/lfs/objects -type f -exec cp {} $tmp/$one/lfs/ \;
done
git clone -q $tmp/plain/site.git $tmp/other
git -C $tmp/other config user.name "Somebody Else"
python3 $here/scripts/web-server.py $port $tmp/plain & servers+=$!
python3 $here/scripts/web-server.py $((port + 1)) $tmp/large & servers+=$!
sleep 1

mkdir $tmp/home; export HOME=$tmp/home
$here/.build/debug/gitcheck run ghu_check http://127.0.0.1:$port/alex/site.git http://127.0.0.1:2293/alex/site.git - $tmp/plain/site.git $tmp/other $tmp/phone
$here/.build/debug/contentcheck account http://127.0.0.1:$((port + 1)) $tmp/large $tmp/phone2
