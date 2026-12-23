// The old address on GitHub Pages: every page there sends people to the same page on the new site.
// Usage: node scripts/forward.mjs <built site> <output folder>
import { readFileSync as rd, writeFileSync as wr, mkdirSync, readdirSync, existsSync } from 'node:fs'; import { join, dirname } from 'node:path';
const [src, out] = process.argv.slice(2), site = JSON.parse(rd('site.json')).url, OLD = '/atlas-terminal/';
const page = (tags, to) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
${tags}
<meta name="viewport" content="width=device-width,initial-scale=1">
<script>location.replace(${to} + location.search + location.hash)</script>
<style>body{background:#000;color:#e8edf2;font:16px system-ui;padding:40px}a{color:#8cc4ff}</style>
</head>
<body><p>Atlas Terminal moved to <a href="${site}">${new URL(site).host}</a>.</p></body>
</html>
`;
let n = 0; const list = d => readdirSync(join(src, d), { withFileTypes: true }).filter(e => e.isDirectory()).map(e => `${d}/${e.name}/`);
for (const p of ['', ...['country', 'map', 'stock'].flatMap(list)]) {
  const f = join(src, p, 'index.html'); if (!existsSync(f)) continue; const h = rd(f, 'utf8'), to = site + p; // keep the title and preview, so links already posted still look right
  const tags = [h.match(/<title>.*?<\/title>/)[0], ...h.match(/<link rel="canonical"[^>]*>|<meta (?:property="og:|name="twitter:|name="description")[^>]*>/g), `<noscript><meta http-equiv="refresh" content="0;url=${to}"></noscript>`].join('\n');
  mkdirSync(join(out, p), { recursive: true }); wr(join(out, p, 'index.html'), page(tags, JSON.stringify(to))); n++;
}
wr(join(out, '404.html'), page('<title>Atlas Terminal</title>', `${JSON.stringify(site)} + location.pathname.replace(${JSON.stringify(OLD)}, '')`));
wr(join(out, 'sw.js'), `// The site moved, so drop the copy kept on this device.\nself.addEventListener('install', () => self.skipWaiting());\nself.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('atlas-')).map(n => caches.delete(n)))).then(() => self.registration.unregister())));\n`);
wr(join(out, '.nojekyll'), ''); console.log(n + ' pages forward to ' + site);
