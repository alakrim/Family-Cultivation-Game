#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
cd "$REPO_ROOT"

if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "Node.js was not found on this computer."
  echo "Please install Node.js 22.18 or newer from https://nodejs.org/ and try again."
  echo ""
  read -r -p "Press Enter to close..."
  exit 1
fi

if ! node -e "const [maj, min] = process.versions.node.split('.').map(Number); if (maj < 22 || (maj === 22 && min < 18)) { console.error('\nYour Node.js version is ' + process.version + ', but this game needs Node.js v22.18.0 or newer.\nPlease update Node.js from https://nodejs.org/ and try again.\n'); process.exit(1); }"; then
  read -r -p "Press Enter to close..."
  exit 1
fi

node src/dashboard/cli.mjs --open || {
  echo ""
  echo "The dashboard stopped with an error. See the message above."
  read -r -p "Press Enter to close..."
  exit 1
}
