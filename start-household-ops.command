#!/bin/zsh
set -euo pipefail

SCRIPT_DIR="${0:A:h}"
cd "$SCRIPT_DIR"

if [[ ! -d node_modules ]]; then
  echo "Installing project dependencies..."
  npm install
fi

export PORT="${PORT:-8787}"
export HOST="${HOST:-127.0.0.1}"
echo "Building Household Ops..."
npm run build
npm start
