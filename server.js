// سيرفر الأرشيف: Node.js خالص، من غير Express ولا أي مكتبة خارجية.
// المسؤوليات: صفحات HTML من lib/views + API تحت /api + ملفات public.
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const db = require('./lib/db');
const views = require('./lib/views');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const PUBLIC_DIR = path.join(__dirname, 'public');
const SITE_URL = process.env.SITE_URL || `http://localhost:${PORT}`;

const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  });
  res.end(body);
}

function sendHtml(res, status, html) {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'content-length': Buffer.byteLength(html),
    'cache-control': 'public, max-age=60',
  });
  res.end(html);
}

function readBody(req, limit = 100_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('body too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  const rel = pathname.replace(/^\/+/, '');
  const filePath = path.join(PUBLIC_DIR, rel);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) return false;
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return false;
  const ext = path.extname(filePath).toLowerCase();
  const body = fs.readFileSync(filePath);
  res.writeHead(200, {
    'content-type': MIME[ext] || 'application/octet-stream',
    'content-length': body.length,
    'cache-control': 'public, max-age=3600',
  });
  res.end(body);
  return true;
}

function sitemap() {
  const base = SITE_URL.replace(/\/$/, '');
  const urls = ['/', '/about/'].concat(db.listCases().map((c) => `/case/${c.slug}/`));
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${base}${u}</loc></url>`).join('\n')}
</urlset>`;
}

async function handleApi(req, res, url) {
  const { pathname, searchParams } = url;

  if (pathname === '/api/health') return sendJson(res, 200, { ok: true, uptime: Math.round(process.uptime()) });

  if (pathname === '/api/stats' && req.method === 'GET') return sendJson(res, 200, db.stats());

  if (pathname === '/api/cases' && req.method === 'GET') {
    const cases = db.listCases({
      q: searchParams.get('q') || '',
      category: searchParams.get('category') || '',
      year: searchParams.get('year') || '',
      sort: searchParams.get('sort') || 'amount',
    });
    return sendJson(res, 200, { count: cases.length, cases });
  }

  if (pathname === '/api/cases' && req.method === 'POST') {
    if (!ADMIN_TOKEN) return sendJson(res, 403, { error: 'الإضافة متقفلة: عرّف ADMIN_TOKEN الأول.' });
    if (req.headers['x-admin-token'] !== ADMIN_TOKEN) return sendJson(res, 401, { error: 'توكن غير صحيح.' });
    let payload;
    try {
      payload = JSON.parse(await readBody(req));
    } catch (err) {
      return sendJson(res, 400, { error: 'JSON غير صالح.' });
    }
    const required = ['slug', 'title', 'category', 'country', 'yearStart', 'summary'];
    const missing = required.filter((k) => !payload[k]);
    if (missing.length) return sendJson(res, 400, { error: `حقول ناقصة: ${missing.join(', ')}` });
    if (!/^[a-z0-9-]{2,60}$/.test(payload.slug)) return sendJson(res, 400, { error: 'الـ slug لازم حروف إنجليزي صغيرة وأرقام وشرطات.' });
    if (!['fraud', 'crime', 'mystery'].includes(payload.category)) return sendJson(res, 400, { error: 'نوع غير معروف.' });
    if (db.getCase(payload.slug)) return sendJson(res, 409, { error: 'في قضية بنفس الـ slug.' });
    const created = db.insert({
      ...payload,
      yearStart: Number(payload.yearStart),
      yearEnd: payload.yearEnd ? Number(payload.yearEnd) : null,
      amountUsd: payload.amountUsd ? Number(payload.amountUsd) : null,
      sources: payload.sourceUrl ? [{ title: payload.sourceTitle || 'المصدر', url: payload.sourceUrl }] : [],
    });
    return sendJson(res, 201, created);
  }

  const caseMatch = pathname.match(/^\/api\/cases\/([a-z0-9-]+)$/);
  if (caseMatch) {
    const item = db.getCase(caseMatch[1]);
    if (!item) return sendJson(res, 404, { error: 'قضية غير موجودة.' });
    if (req.method === 'GET') return sendJson(res, 200, item);
    if (req.method === 'DELETE') {
      if (!ADMIN_TOKEN || req.headers['x-admin-token'] !== ADMIN_TOKEN) return sendJson(res, 401, { error: 'توكن غير صحيح.' });
      db.deleteCase(caseMatch[1]);
      return sendJson(res, 200, { deleted: true });
    }
  }

  return sendJson(res, 404, { error: 'مسار API غير معروف.' });
}

async function handle(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const { pathname } = url;

  try {
    if (pathname.startsWith('/api/')) return await handleApi(req, res, url);

    if (pathname === '/sitemap.xml') {
      const body = sitemap();
      res.writeHead(200, { 'content-type': 'application/xml; charset=utf-8' });
      return res.end(body);
    }

    if (pathname === '/' || pathname === '/index.html') {
      return sendHtml(res, 200, views.home({ cases: db.listCases(), stats: db.stats() }));
    }

    if (pathname === '/about' || pathname === '/about/') {
      return sendHtml(res, 200, views.about({ stats: db.stats() }));
    }

    if (pathname === '/admin' || pathname === '/admin/') {
      return sendHtml(res, 200, views.admin({}));
    }

    const caseMatch = pathname.match(/^\/case\/([a-z0-9-]+)\/?$/);
    if (caseMatch) {
      const item = db.getCase(caseMatch[1]);
      if (!item) return sendHtml(res, 404, views.notFound({}));
      const related = db.listCases({ category: item.category }).filter((c) => c.slug !== item.slug);
      return sendHtml(res, 200, views.casePage(item, { related }));
    }

    if (serveStatic(req, res, pathname)) return;

    return sendHtml(res, 404, views.notFound({}));
  } catch (err) {
    console.error('[error]', req.method, pathname, err);
    if (!res.headersSent) sendJson(res, 500, { error: 'خطأ في السيرفر.' });
  }
}

function createServer() {
  db.open();
  db.seedIfEmpty();
  return http.createServer((req, res) => {
    const started = Date.now();
    res.on('finish', () => {
      console.log(`${req.method} ${req.url} ${res.statusCode} ${Date.now() - started}ms`);
    });
    handle(req, res);
  });
}

if (require.main === module) {
  const server = createServer();
  server.listen(PORT, HOST, () => {
    console.log(`ملفات — أرشيف القضايا شغال على http://${HOST}:${PORT}`);
    console.log(`API: http://${HOST}:${PORT}/api/cases`);
  });
}

module.exports = { createServer };
