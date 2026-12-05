// اختبارات الـ API: بتشغّل السيرفر على بورت عشوائي وتتأكد من الردود.
'use strict';

process.env.DB_PATH = ':memory:';
process.env.ADMIN_TOKEN = 'test-token';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../server.js');

let server;
let baseUrl;

before(async () => {
  server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

test('health check بيرد ok', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
});

test('قائمة القضايا فيها البيانات الأولية', async () => {
  const res = await fetch(`${baseUrl}/api/cases`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(body.count >= 8, 'المفروض 8 قضايا على الأقل');
  assert.ok(body.cases[0].slug, 'كل قضية ليها slug');
});

test('البحث بالكلمة بيرجّع نتائج مطابقة', async () => {
  const res = await fetch(`${baseUrl}/api/cases?q=${encodeURIComponent('ون كوين')}`);
  const body = await res.json();
  assert.ok(body.cases.some((c) => c.slug === 'onecoin'));
});

test('التصفية بالنوع شغالة', async () => {
  const res = await fetch(`${baseUrl}/api/cases?category=mystery`);
  const body = await res.json();
  assert.ok(body.cases.length >= 1);
  assert.ok(body.cases.every((c) => c.category === 'mystery'));
});

test('صفحة قضية موجودة بترجع 200، وغير موجودة 404', async () => {
  const ok = await fetch(`${baseUrl}/case/onecoin/`);
  assert.equal(ok.status, 200);
  const text = await ok.text();
  assert.match(text, /ون كوين/);
  const missing = await fetch(`${baseUrl}/case/no-such-case/`);
  assert.equal(missing.status, 404);
});

test('الإضافة من غير توكن مرفوضة', async () => {
  const res = await fetch(`${baseUrl}/api/cases`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ slug: 'x', title: 'x', category: 'fraud', country: 'x', yearStart: 2020, summary: 'x' }),
  });
  assert.equal(res.status, 401);
});

test('الإضافة بتوكن صحيح بتشتغل مرة واحدة بس', async () => {
  const payload = {
    slug: 'test-case',
    title: 'قضية تجريبية',
    category: 'fraud',
    country: 'مصر',
    yearStart: 2020,
    summary: 'ملخص تجريبي',
  };
  const first = await fetch(`${baseUrl}/api/cases`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-admin-token': 'test-token' },
    body: JSON.stringify(payload),
  });
  assert.equal(first.status, 201);
  const dup = await fetch(`${baseUrl}/api/cases`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-admin-token': 'test-token' },
    body: JSON.stringify(payload),
  });
  assert.equal(dup.status, 409);
});

test('sitemap.xml بيرجّع روابط', async () => {
  const res = await fetch(`${baseUrl}/sitemap.xml`);
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.match(text, /\/case\/onecoin\//);
});
