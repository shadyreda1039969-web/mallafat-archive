// بناء نسخة ثابتة (static export) للنشر على GitHub Pages أو أي استضافة ملفات.
// بيولّد نفس الصفحات من نفس طبقة العرض، وبيحوّل الـ API لملفات JSON.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const db = require('./lib/db');
const views = require('./lib/views');

const BASE = (process.env.BASE_PATH || '').replace(/\/$/, '');
const SITE_URL = (process.env.SITE_URL || 'https://example.github.io' + BASE).replace(/\/$/, '');
const OUT = path.join(__dirname, 'dist');

function write(rel, content) {
  const target = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dest);
    else fs.copyFileSync(src, dest);
  }
}

function main() {
  fs.rmSync(OUT, { recursive: true, force: true });
  db.open();
  db.seedIfEmpty();

  const cases = db.listCases();
  const stats = db.stats();

  write('index.html', views.home({ cases, stats, base: BASE, apiMode: 'static' }));
  write('about/index.html', views.about({ stats, base: BASE }));
  write('404.html', views.notFound({ base: BASE }));

  for (const item of cases) {
    const related = db.listCases({ category: item.category }).filter((c) => c.slug !== item.slug);
    write(path.join('case', item.slug, 'index.html'), views.casePage(item, { base: BASE, related }));
  }

  write('api/cases.json', JSON.stringify({ count: cases.length, cases }, null, 2));
  write('api/stats.json', JSON.stringify(stats, null, 2));
  write('.nojekyll', '');

  const urls = ['/', '/about/'].concat(cases.map((c) => `/case/${c.slug}/`));
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE_URL}${u}</loc></url>`).join('\n')}
</urlset>`);

  copyDir(path.join(__dirname, 'public'), OUT);

  console.log(`تم البناء في ${OUT}`);
  console.log(`الصفحات: ${cases.length + 3} · القضايا: ${cases.length} · BASE_PATH: ${BASE || '(جذر)'}`);
}

main();
