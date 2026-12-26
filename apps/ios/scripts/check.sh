#!/bin/zsh
# Checks the way from a form to the host, with the website in Fixture and a temporary SSH server on this Mac.
# Use: scripts/check.sh
set -e
here=${0:A:h:h}; tmp=$(mktemp -d); port=2299
trap '[[ -n $server ]] && kill $server; rm -rf $tmp' EXIT
swift build --package-path $here -q
tool=$here/.build/debug/gitcheck

# Two commits: a clone of one commit is not a shallow one
git init -q -b main $tmp/start; cp -R $here/Fixture/content $tmp/start/
start() { git -C $tmp/start -c user.name=Start -c user.email=start@example.invalid "$@"; }
start commit -q --allow-empty -m Start; start add -A; start commit -qm Content
git clone -q --bare $tmp/start $tmp/site.git
git clone -q $tmp/site.git $tmp/other
git -C $tmp/other config user.name "Somebody Else"; git -C $tmp/other config user.email "else@example.invalid"

ssh-keygen -q -t ed25519 -N '' -f $tmp/host
print=$(ssh-keygen -lf $tmp/host.pub | awk '{print $2}' | sed 's/SHA256://')
echo "command=\"$tmp/serve\",restrict $($tool key $tmp/phone.key)" > $tmp/authorized
cat > $tmp/serve <<'S'
#!/bin/sh
exec git shell -c "$SSH_ORIGINAL_COMMAND"
S
chmod +x $tmp/serve
cat > $tmp/sshd.conf <<S
ListenAddress 127.0.0.1:$port
HostKey $tmp/host
AuthorizedKeysFile $tmp/authorized
PidFile none
StrictModes no
UsePAM no
PasswordAuthentication no
KbdInteractiveAuthentication no
S
/usr/sbin/sshd -D -f $tmp/sshd.conf -E $tmp/sshd.log &
server=$!
sleep 1
url=ssh://$USER@127.0.0.1:$port$tmp/site.git
# An empty home folder, as in the app: no Git settings and no known hosts
mkdir $tmp/home
HOME=$tmp/home $tool run $tmp/phone.key $url ${url/$port/2298} $print $tmp/site.git $tmp/other $tmp/phone || { tail -20 $tmp/sshd.log; exit 1; }
git -C $tmp/other pull -q --rebase
HOME=$tmp/home $here/.build/debug/contentcheck run $tmp/phone.key $url ${url/$port/2298} $print $tmp/site.git $tmp/other $tmp/phone2
# The result, for a check with Mica itself
[[ -z $KEEP ]] || git clone -q $tmp/site.git $KEEP
