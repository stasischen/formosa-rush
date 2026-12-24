#!/bin/sh
# Collect only the files the game needs into a folder for GitHub Pages: sh tools/build-site.sh [folder]
set -eu
out=$(realpath -m "${1:-_site}")
cd "$(dirname "$0")/.."
mkdir "$out"   # fails if the folder exists, so stale files are never published
cp -r index.html css js vendor "$out"
rm "$out/js/stage-test.js"   # only used by stage.html, which is not published
