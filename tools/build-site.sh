#!/bin/sh
# Publish only the redirect to GitHub Pages: sh tools/build-site.sh [folder]
set -eu
out=${1:-_site}
page="$(dirname "$0")/redirect.html"
mkdir "$out"   # fail if the folder exists, so stale files are never published
cp "$page" "$out/index.html"
cp "$page" "$out/404.html"
