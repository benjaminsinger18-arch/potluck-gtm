#!/usr/bin/env bash
# Usage: npm run release -- 0.1.1
# Sets the version, commits, tags v<version> and pushes. GitHub Actions then publishes to npm.
set -euo pipefail
v="${1:?usage: npm run release -- <version>}"
cd "$(dirname "$0")/.."
[ -z "$(git status --porcelain)" ] || { echo "Commit or stash your changes first."; exit 1; }
node -e "const f='packages/cli/package.json',p=require('./'+f);p.version='$v';require('fs').writeFileSync(f,JSON.stringify(p,null,2)+'\n')"
sed -i.bak "s/export const VERSION = \".*\";/export const VERSION = \"$v\";/" apps/web/src/lib/meta.ts && rm apps/web/src/lib/meta.ts.bak
git commit -qam "Release v$v"
git tag "v$v"
git push -q && git push -q origin "v$v"
echo "Pushed v$v. Watch: https://github.com/benjaminsinger18-arch/potluck-gtm/actions"
