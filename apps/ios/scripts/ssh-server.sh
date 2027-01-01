# A temporary SSH server for the checks. It needs $tmp, $port and $tool, and sets $server and $print.
# A check can bring its own $tmp/serve, which gets each command.
ssh-keygen -q -t ed25519 -N '' -f $tmp/host
print=$(ssh-keygen -lf $tmp/host.pub | awk '{print $2}' | sed 's/SHA256://')
echo "command=\"$tmp/serve\",restrict $($tool key $tmp/phone.key)" > $tmp/authorized
[[ -e $tmp/serve ]] || cat > $tmp/serve <<'S'
#!/bin/sh
here=$(dirname "$0")
# A key that can only read, as GitHub answers, and a host that does not answer
[ -e "$here/readonly" ] && case "$SSH_ORIGINAL_COMMAND" in git-receive-pack*) echo "ERROR: The key you are authenticating with has been marked as read only." >&2; exit 1;; esac
[ -e "$here/silent" ] && exec sleep 20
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
