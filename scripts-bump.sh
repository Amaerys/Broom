#!/bin/sh
# Before every deploy: write every file of the app with the start of its SHA-256 into the service worker, and name its cache after them.
# The worker takes a release over only when each file it fetched matches (docs/sw.js), so this must run after the last edit.
cd "$(dirname "$0")" || exit 1
LIST=$(cd docs && for f in css/app.css $(ls js/*.js) $(ls icons/*) manifest.webmanifest; do printf "'./%s': '%s', " "$f" "$(sha256sum "$f" | cut -c1-16)"; done)
H=$( (cat docs/js/*.js docs/css/app.css docs/manifest.webmanifest docs/icons/*; grep -v 'name="release"' docs/index.html) | sha256sum | cut -c1-10)
sed -i "s|<meta name=\"release\" content=\"[^\"]*\">|<meta name=\"release\" content=\"$H\">|" docs/index.html
sed -i "s|^const FILES = {.*};|const FILES = { './': 'has:content=\"$H\"', ${LIST%, } };|" docs/sw.js
sed -i "s/^const CACHE = 'calamansi-[^']*';/const CACHE = 'calamansi-$H';/" docs/sw.js
echo "sw cache: calamansi-$H"
