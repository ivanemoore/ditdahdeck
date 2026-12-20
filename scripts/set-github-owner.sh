#!/bin/sh
# Usage: sh scripts/set-github-owner.sh your-github-username
# Puts your GitHub username into the README badges and package.json (they say OWNER until then).
[ -z "$1" ] && { echo "Usage: sh scripts/set-github-owner.sh your-github-username"; exit 1; }
sed -i.bak "s#OWNER/ditdahdeck#$1/ditdahdeck#g" README.md package.json docs/store/play-listing.md && rm -f README.md.bak package.json.bak docs/store/play-listing.md.bak
echo "Done: README.md and package.json now point at github.com/$1/ditdahdeck"
