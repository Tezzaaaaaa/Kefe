#!/usr/bin/env bash
# Preserve the command's exit status and surface the tail on the check run.
set -uo pipefail
log=$(mktemp)
trap 'rm -f "$log"' EXIT
"$@" 2>&1 | tee "$log"
status=${PIPESTATUS[0]}
if (( status != 0 )); then
  python3 - "$log" <<'PY'
import pathlib, sys
lines = pathlib.Path(sys.argv[1]).read_text(errors='replace').splitlines()
tail = '\n'.join(lines[-100:])[-12000:]
tail = tail.replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A')
print(f'::error title=Command failure output::{tail}')
PY
fi
exit "$status"
