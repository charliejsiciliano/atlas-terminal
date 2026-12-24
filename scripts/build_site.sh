#!/usr/bin/env bash
# Builds the finished site into _site. GitHub runs this now. Cloudflare can run the same line: bash scripts/build_site.sh
set -euo pipefail; cd "$(dirname "$0")/.."
export V="${V:-$(git rev-parse --short HEAD)}"
rm -rf _site; mkdir _site; cp -r index.html manifest.webmanifest css js fonts geo tex data snd icons privacy terms _headers _site/; touch _site/.nojekyll
( cd _site
  sed -i -E "s#(from '\./[a-z]+\.js)'#\1?v=$V'#g; s#import\('(\./[a-z]+\.js)'\)#import('\1?v=$V')#g" js/*.js
  sed -i -E "s#(css/app\.css|js/app\.js)\"#\1?v=$V\"#" index.html
  sed -i "s#const REL = ''#const REL = '?v=$V'#" js/data.js
  grep -c "v=$V" index.html js/app.js js/data.js )
node scripts/pages.mjs _site /tmp/cards.json
if [ "${CARDS:-1}" = 1 ]; then python3 -c 'import cv2, PIL' 2>/dev/null || pip install -q --break-system-packages opencv-python-headless pillow numpy; python3 scripts/cards.py /tmp/cards.json _site/share; fi
du -sh _site
