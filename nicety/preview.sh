#!/bin/zsh
# Writes Nicety's pages again and puts them where `wrangler dev` (launch.json: worker) serves them, without a full build.
cd "$(dirname "$0")/.." && node nicety/build.mjs && rsync -a --delete public/nicety/ dist/client/nicety/
