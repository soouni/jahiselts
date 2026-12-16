#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
platform="${1:-}"
case "$platform" in
  android) if [[ ! -d android ]]; then npx --no-install cap add android; fi ;;
  ios) if [[ ! -d ios ]]; then
    # Generate before Vite's output exists so add doesn't invoke the pre-SPM sync path.
    [[ ! -d dist ]] || { echo 'Prepare iOS from a clean checkout without dist first.' >&2; exit 1; }
    npx --no-install cap add ios --packagemanager SPM
  fi ;;
  *) echo 'Usage: bash native/prepare.sh android|ios' >&2; exit 2 ;;
esac
npm run build
npx --no-install cap sync "$platform"
python3 native/configure.py "$platform"
