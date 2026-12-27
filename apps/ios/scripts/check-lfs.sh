#!/bin/zsh
# Checks the images in Git LFS, with the website in Fixture and temporary SSH and LFS servers on this Mac. It needs git-lfs.
# Use: scripts/check-lfs.sh
set -e
here=${0:A:h:h}; tmp=$(mktemp -d); port=2297; web=2296
trap '[[ -n $server ]] && kill $server; [[ -n $large ]] && kill $large; rm -rf $tmp' EXIT
$here/scripts/libgit2.sh; swift build --package-path $here -q
tool=$here/.build/debug/gitcheck

mkdir $tmp/lfs
python3 $here/scripts/lfs-server.py $web $tmp/lfs 2> $tmp/lfs.log &
large=$!
cat > $tmp/serve <<S
#!/bin/sh
case "\$SSH_ORIGINAL_COMMAND" in
  git-lfs-authenticate*) echo asked >> $tmp/lfs/asks; [ -e $tmp/lfs/deny ] && { echo No >&2; exit 1; }; echo '{"href":"http://127.0.0.1:$web/lfs","header":{"Authorization":"Basic check"},"expires_in":3600}' ;;
  *) exec git shell -c "\$SSH_ORIGINAL_COMMAND" ;;
esac
S
. $here/scripts/ssh-server.sh

# Every other clone uses the real git-lfs
export GIT_CONFIG_GLOBAL=$tmp/gitconfig GIT_CONFIG_NOSYSTEM=1
git lfs install --skip-repo > /dev/null
git config --global lfs.url http://127.0.0.1:$web/lfs
git config --global http.extraheader "Authorization: Basic check"
git config --global lfs.locksverify false
git config --global user.name Start; git config --global user.email start@example.invalid

git init -q -b main $tmp/start; cp -R $here/Fixture/content $tmp/start/
echo 'content/media/** filter=lfs diff=lfs merge=lfs -text' > $tmp/start/.gitattributes
git -C $tmp/start commit -q --allow-empty -m Start; git -C $tmp/start add -A; git -C $tmp/start commit -qm Content
git init -q --bare -b main $tmp/site.git
git -C $tmp/start remote add origin $tmp/site.git; git -C $tmp/start push -qu origin main

mkdir $tmp/home
HOME=$tmp/home $here/.build/debug/contentcheck large $tmp/phone.key ssh://$USER@127.0.0.1:$port$tmp/site.git $print $tmp/site.git $tmp/start $tmp/lfs $tmp/phone || { tail -5 $tmp/lfs.log $tmp/sshd.log; exit 1; }
