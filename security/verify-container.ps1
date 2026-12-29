$ErrorActionPreference = 'Stop'
$runtime = Get-Content -Raw "$PSScriptRoot/../backend/runner.js"
$required = '--rm','--network=none','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--cpus=1','--memory=768m','--pids-limit=160','--user=1000:1000'
foreach ($item in $required) { if (!$runtime.Contains($item)) {throw "Missing $item"} }
docker run --rm --network=none --user=1000:1000 --read-only --cap-drop=ALL --security-opt=no-new-privileges --cpus=1 --memory=768m --pids-limit=160 --entrypoint /bin/sh flow-local:1 -c 'set -e; id; grep -e CapEff -e Seccomp -e NoNewPrivs /proc/self/status; ls /sys/class/net; cat /sys/fs/cgroup/cpu.max /sys/fs/cgroup/memory.max /sys/fs/cgroup/pids.max; test ! -e /var/run/docker.sock; test ! -w /opt/bot; test ! -w /tmp'
if ($LASTEXITCODE -ne 0) { throw 'Containment check failed' }

