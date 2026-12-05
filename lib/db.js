// طبقة البيانات: كل التعامل مع SQLite في مكان واحد.
// Node 22 فيه SQLite مدمج (node:sqlite) فمش محتاجين أي مكتبة خارجية.
'use strict';

const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'cases.db');
const SEED_PATH = path.join(__dirname, '..', 'data', 'seed.json');

let db;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS cases (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT UNIQUE NOT NULL,
  title       TEXT NOT NULL,
  category    TEXT NOT NULL,
  country     TEXT NOT NULL,
  year_start  INTEGER NOT NULL,
  year_end    INTEGER,
  amount_usd  REAL,
  amount_label TEXT,
  status      TEXT,
  summary     TEXT NOT NULL,
  details     TEXT NOT NULL,
  key_facts   TEXT NOT NULL,
  timeline    TEXT NOT NULL,
  sources     TEXT NOT NULL,
  video_url   TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_cases_category ON cases(category);
CREATE INDEX IF NOT EXISTS idx_cases_year ON cases(year_start);
`;

function rowToCase(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    country: row.country,
    yearStart: row.year_start,
    yearEnd: row.year_end,
    amountUsd: row.amount_usd,
    amountLabel: row.amount_label,
    status: row.status,
    summary: row.summary,
    details: row.details,
    keyFacts: JSON.parse(row.key_facts),
    timeline: JSON.parse(row.timeline),
    sources: JSON.parse(row.sources),
    videoUrl: row.video_url,
    createdAt: row.created_at,
  };
}

function open() {
  if (db) return db;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  // ترقية بسيطة: قاعدة بيانات قديمة من غير عمود وصف الرقم
  const cols = db.prepare('PRAGMA table_info(cases)').all().map((c) => c.name);
  if (!cols.includes('amount_label')) db.exec('ALTER TABLE cases ADD COLUMN amount_label TEXT');
  return db;
}

function seedIfEmpty() {
  const d = open();
  const { n } = d.prepare('SELECT COUNT(*) AS n FROM cases').get();
  if (n > 0) return false;
  const seed = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));
  for (const c of seed) insert(c);
  return true;
}

function insert(c) {
  const d = open();
  const stmt = d.prepare(`
    INSERT INTO cases (slug, title, category, country, year_start, year_end, amount_usd, amount_label, status,
                       summary, details, key_facts, timeline, sources, video_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    c.slug, c.title, c.category, c.country, c.yearStart, c.yearEnd ?? null, c.amountUsd ?? null,
    c.amountLabel ?? null, c.status ?? null, c.summary, c.details ?? '',
    JSON.stringify(c.keyFacts ?? []), JSON.stringify(c.timeline ?? []),
    JSON.stringify(c.sources ?? []), c.videoUrl ?? null
  );
  return getCase(c.slug);
}

function listCases({ q = '', category = '', year = '', sort = 'amount' } = {}) {
  const where = [];
  const params = [];
  if (q) {
    where.push('(title LIKE ? OR summary LIKE ? OR country LIKE ? OR details LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (category) { where.push('category = ?'); params.push(category); }
  if (year) { where.push('(year_start <= ? AND COALESCE(year_end, year_start) >= ?)'); params.push(Number(year), Number(year)); }

  const order = {
    amount: 'amount_usd IS NULL, amount_usd DESC',
    year: 'year_start DESC',
    title: 'title COLLATE NOCASE ASC',
  }[sort] || 'amount_usd IS NULL, amount_usd DESC';

  const sql = `SELECT * FROM cases ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${order}`;
  return open().prepare(sql).all(...params).map(rowToCase);
}

function getCase(slug) {
  return rowToCase(open().prepare('SELECT * FROM cases WHERE slug = ?').get(slug));
}

// ملاحظة: totalAmountUsd بيجمع أرقام من مقاييس مختلفة (أموال جمعها مخطط، خسائر مستثمرين،
// قيمة سوقية) فمينفعش يتعرض كرقم واحد. الباقي منه للاستخدام الداخلي بس.
function stats() {
  const d = open();
  const total = d.prepare('SELECT COUNT(*) AS n FROM cases').get().n;
  const sum = d.prepare('SELECT COALESCE(SUM(amount_usd), 0) AS s FROM cases').get().s;
  const byCategory = d.prepare('SELECT category, COUNT(*) AS n FROM cases GROUP BY category').all();
  const span = d.prepare('SELECT MIN(year_start) AS a, MAX(COALESCE(year_end, year_start)) AS b FROM cases').get();
  return {
    cases: total,
    totalAmountUsd: sum,
    categories: Object.fromEntries(byCategory.map((r) => [r.category, r.n])),
    firstYear: span.a,
    lastYear: span.b,
  };
}

function deleteCase(slug) {
  return open().prepare('DELETE FROM cases WHERE slug = ?').run(slug).changes > 0;
}

function reset() {
  open().exec('DROP TABLE IF EXISTS cases;');
  open().exec(SCHEMA);
  return seedIfEmpty();
}

module.exports = { open, seedIfEmpty, insert, listCases, getCase, stats, deleteCase, reset, DB_PATH };
