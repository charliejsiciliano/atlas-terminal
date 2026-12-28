#!/usr/bin/env bash
# Builds the finished site into _site. GitHub runs this now. Cloudflare can run the same line: bash scripts/build_site.sh
set -euo pipefail; cd "$(dirname "$0")/.."
export V="${V:-$(git rev-parse --short HEAD)}"
rm -rf _site; mkdir _site; cp -r index.html manifest.webmanifest css js fonts geo tex data snd icons privacy terms _headers _redirects _site/; touch _site/.nojekyll
# Code goes in a folder named after the release. While a release is spreading, an older copy of the site cannot answer for a folder it does not have,
# so a browser can never store old code under a new address or run two releases at once.
( cd _site
  mkdir -p "v/$V"; mv js css "v/$V/"
  sed -i 's#url(\.\./fonts/#url(../../../fonts/#g' "v/$V/css/app.css"
  sed -i -E "s#\"(css/app\.css|js/app\.js)\"#\"v/$V/\1\"#" index.html
  sed -i "s#const REL = ''#const REL = '?v=$V'#" "v/$V/js/data.js"
  grep -c "$V" index.html "v/$V/js/data.js" )
node scripts/pages.mjs _site /tmp/cards.json
if [ "${CARDS:-1}" = 1 ]; then python3 -c 'import cv2, PIL' 2>/dev/null || pip install -q --break-system-packages opencv-python-headless pillow numpy; python3 scripts/cards.py /tmp/cards.json _site/share; fi
du -sh _site
