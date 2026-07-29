#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"
out="${1:-duldul-latest.zip}"
rm -f "$out"
zip -r "$out" . \
  -x "node_modules/*" ".git/*" ".wrangler/*" ".sites-runtime/*" ".next/*" "dist/*" \
     ".env" ".env.*" ".dev.vars" "*.zip" "*.log"
echo "완료: $root/$out"
