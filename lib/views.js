// طبقة العرض: كل صفحات HTML بتتبني هنا، وبيستخدمها السيرفر والـ build الثابت مع بعض.
'use strict';

const CATEGORIES = {
  fraud: { label: 'احتيال مالي', className: 'cat-fraud' },
  crime: { label: 'جرائم', className: 'cat-crime' },
  mystery: { label: 'ألغاز', className: 'cat-mystery' },
};

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// أرقام لاتينية مع فواصل، لأن الأرقام في الواجهة أوضح كده
function num(n) {
  return Number(n).toLocaleString('en-US');
}

// السنة بتتكتب من غير فواصل الألوف (2,014 غلط)
function year(n) {
  return String(n);
}

// مدى سنين لازم يتعرض LTR عشان الأرقام ما تتقلبش في السياق العربي
function yearRange(c) {
  const a = year(c.yearStart);
  const b = c.yearEnd && c.yearEnd !== c.yearStart ? year(c.yearEnd) : null;
  return b ? `<span dir="ltr">${a}–${b}</span>` : a;
}

function money(usd) {
  if (!usd) return null;
  const b = usd / 1e9;
  const text = b >= 10 ? b.toFixed(0) : b.toFixed(1).replace(/\.0$/, '');
  return `${text} مليار دولار`;
}

function yearLabel(c) {
  if (!c.yearEnd || c.yearEnd === c.yearStart) return String(c.yearStart);
  return `${c.yearStart}–${c.yearEnd}`;
}

function catLabel(key) {
  return (CATEGORIES[key] || { label: key }).label;
}

function layout({ title, description, base = '', body, active = '', og = null, apiMode = 'server' }) {
  const url = og?.url || '';
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:site_name" content="ملفات — أرشيف القضايا">
${url ? `<meta property="og:url" content="${esc(url)}">` : ''}
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='14' fill='%230b0b0f'/><path d='M18 20h28M18 32h20M18 44h24' stroke='%23d9a13b' stroke-width='4' stroke-linecap='round'/></svg>">
<meta name="app-base" content="${base}">
<meta name="app-api" content="${apiMode}">
<link rel="stylesheet" href="${base}/styles.css">
</head>
<body>
<a class="skip" href="#main">تخطَّ إلى المحتوى</a>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="${base}/">
      <span class="brand-mark">ملفات</span>
      <span class="brand-sub">أرشيف القضايا</span>
    </a>
    <nav class="nav">
      <a href="${base}/" class="${active === 'home' ? 'is-active' : ''}">القضايا</a>
      <a href="${base}/about/" class="${active === 'about' ? 'is-active' : ''}">عن الأرشيف</a>
    </nav>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <div class="wrap footer-inner">
    <div>
      <div class="footer-brand">ملفات</div>
      <p class="muted">أرشيف قضايا حقيقية: احتيال مالي، جرائم، وألغاز. المشروع مبني بـ Node.js و SQLite من غير أي مكتبات خارجية.</p>
    </div>
    <div class="footer-links">
      <a href="${base}/about/">عن الأرشيف</a>
      <a href="https://www.youtube.com/@mallafat_eg" rel="noopener">قناة ملفات على يوتيوب</a>
    </div>
  </div>
</footer>
<script src="${base}/app.js" defer></script>
</body>
</html>`;
}

function statBar(stats) {
  return `<section class="stats" aria-label="أرقام الأرشيف">
    <div class="wrap stats-inner">
      <div class="stat"><span class="stat-num">${num(stats.cases)}</span><span class="stat-label">قضية موثّقة</span></div>
      <div class="stat"><span class="stat-num">${num(stats.categories.fraud || 0)}</span><span class="stat-label">قضية احتيال مالي</span></div>
      <div class="stat"><span class="stat-num">${num(stats.lastYear - stats.firstYear)}</span><span class="stat-label">سنة من التاريخ</span></div>
      <div class="stat"><span class="stat-num" dir="ltr">${year(stats.firstYear)}–${year(stats.lastYear)}</span><span class="stat-label">الفترة المغطاة</span></div>
    </div>
  </section>`;
}

function card(c, base) {
  const amount = money(c.amountUsd);
  const amountLabel = c.amountLabel || '';
  const cat = CATEGORIES[c.category] || { label: c.category, className: '' };
  return `<article class="card" data-slug="${esc(c.slug)}" data-category="${esc(c.category)}"
    data-year="${esc(c.yearStart)}" data-amount="${c.amountUsd || 0}"
    data-search="${esc([c.title, c.summary, c.country, catLabel(c.category)].join(' ').toLowerCase())}">
    <div class="card-top">
      <span class="badge ${cat.className}">${esc(cat.label)}</span>
      <span class="card-year">${yearRange(c)}</span>
    </div>
    <h3 class="card-title"><a href="${base}/case/${esc(c.slug)}/">${esc(c.title)}</a></h3>
    <p class="card-summary">${esc(c.summary)}</p>
    <div class="card-foot">
      <span class="card-country">${esc(c.country)}</span>
      ${amount ? `<span class="card-figure"><span class="card-amount">${esc(amount)}</span><span class="card-amount-note">${esc(amountLabel)}</span></span>` : ''}
    </div>
  </article>`;
}

function home({ cases, stats, base = '', apiMode = 'server' }) {
  const cards = cases.map((c) => card(c, base)).join('\n');
  const body = `
<section class="hero">
  <div class="wrap">
    <p class="eyebrow">أرشيف مفتوح للبحث</p>
    <h1>كل قضية في مكان واحد، بمصادرها.</h1>
    <p class="lede">أرشيف قابل للبحث لقضايا الاحتيال المالي والجرائم والألغاز اللي بنحكيها في قناة ملفات. ابحث بالاسم أو البلد أو السنة، وافتح القضية تشوف الأرقام والتسلسل الزمني والمصادر.</p>
    <div class="search-row">
      <label class="sr-only" for="q">ابحث في القضايا</label>
      <input id="q" type="search" placeholder="ابحث: ون كوين، تركيا، 2022…" autocomplete="off">
      <select id="sort" aria-label="ترتيب النتائج">
        <option value="amount">الأكبر خسارة</option>
        <option value="year">الأحدث</option>
        <option value="title">أبجديًا</option>
      </select>
    </div>
    <div class="chips" role="group" aria-label="تصفية حسب النوع">
      <button class="chip is-on" data-cat="">الكل</button>
      <button class="chip" data-cat="fraud">احتيال مالي</button>
      <button class="chip" data-cat="crime">جرائم</button>
      <button class="chip" data-cat="mystery">ألغاز</button>
    </div>
  </div>
</section>
${statBar(stats)}
<section class="wrap list-section">
  <div class="list-head">
    <h2>القضايا</h2>
    <p class="muted" id="result-count">${num(cases.length)} قضية</p>
  </div>
  <div class="grid" id="grid">
${cards}
  </div>
  <p class="empty" id="empty" hidden>مفيش نتائج مطابقة. جرّب كلمة تانية.</p>
</section>`;
  return layout({
    title: 'ملفات — أرشيف القضايا',
    description: 'أرشيف قابل للبحث لقضايا الاحتيال المالي والجرائم والألغاز، بمصادر وتفاصيل وتاريخ لكل قضية.',
    base,
    body,
    active: 'home',
    apiMode,
  });
}

function casePage(c, { base = '', related = [] }) {
  const cat = CATEGORIES[c.category] || { label: c.category, className: '' };
  const amount = money(c.amountUsd);
  const facts = c.keyFacts
    .map((f) => `<div class="fact"><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`)
    .join('');
  const paragraphs = String(c.details || '')
    .split('\n\n')
    .filter(Boolean)
    .map((p) => `<p>${esc(p)}</p>`)
    .join('\n');
  const timeline = c.timeline
    .map((t) => `<li><span class="tl-year">${year(t.year)}</span><span class="tl-event">${esc(t.event)}</span></li>`)
    .join('');
  const sources = c.sources
    .map((s) => `<li><a href="${esc(s.url)}" rel="noopener nofollow">${esc(s.title)}</a></li>`)
    .join('');
  const relatedCards = related.slice(0, 3).map((r) => card(r, base)).join('\n');

  const body = `
<article class="wrap case">
  <nav class="breadcrumb"><a href="${base}/">الأرشيف</a> <span>/</span> <span>${esc(cat.label)}</span></nav>
  <header class="case-head">
    <div class="case-badges">
      <span class="badge ${cat.className}">${esc(cat.label)}</span>
      <span class="card-year">${yearRange(c)}</span>
      <span class="card-country">${esc(c.country)}</span>
    </div>
    <h1>${esc(c.title)}</h1>
    <p class="lede">${esc(c.summary)}</p>
    ${c.status ? `<p class="status-line"><strong>الحالة:</strong> ${esc(c.status)}</p>` : ''}
  </header>

  ${amount ? `<div class="hero-amount"><span class="hero-amount-num">${esc(amount)}</span><span class="hero-amount-label">${esc(c.amountLabel || '')}</span></div>` : ''}

  <div class="case-body">
    <section class="prose">
      <h2>القصة</h2>
      ${paragraphs}
      ${c.videoUrl ? `<p class="video-link"><a class="btn" href="${esc(c.videoUrl)}" rel="noopener">شاهد الحلقة على يوتيوب</a></p>` : ''}
    </section>
    <aside class="case-side">
      <section class="panel">
        <h2>الملف باختصار</h2>
        <dl class="facts">${facts}</dl>
      </section>
    </aside>
  </div>

  <section class="timeline-block">
    <h2>التسلسل الزمني</h2>
    <ol class="timeline">${timeline}</ol>
  </section>

  <section class="sources-block">
    <h2>المصادر</h2>
    <ul class="sources">${sources}</ul>
    <p class="muted small">الأرقام في الصفحة تقديرية ومصدرها الجهات المذكورة فوق، وبتتحدّث مع كل مراجعة للقضية.</p>
  </section>

  ${relatedCards ? `<section class="related"><h2>قضايا قريبة</h2><div class="grid">${relatedCards}</div></section>` : ''}
</article>`;
  return layout({
    title: `${c.title} — ملفات`,
    description: c.summary.slice(0, 155),
    base,
    body,
    og: { url: `${base}/case/${c.slug}/` },
  });
}

function about({ stats, base = '' }) {
  const body = `
<article class="wrap prose about">
  <h1>عن الأرشيف</h1>
  <p>ملفات قناة بتتحكي قصص حقيقية بالعربي المصري. الصفحة دي أرشيف مكتوب للحلقات: كل قضية ليها صفحة فيها ملخص، أرقام، تسلسل زمني، ومصادر تقدر ترجع لها.</p>
  <p>الفايدة إن الحلقة بتخلص وبتغيب، لكن الصفحة بتفضل موجودة وقابلة للبحث، وكل رقم فيها ليه مصدر. ولو لقيت غلط أو عندك مصدر أحسن، ابعتلنا.</p>
  <h2>إزاي بيتبني الأرشيف</h2>
  <ul>
    <li>القضايا محفوظة في قاعدة بيانات SQLite، والواجهة بتقرأ منها عن طريق API بسيط.</li>
    <li>كل صفحة قضية بتتولد من البيانات نفسها، فمفيش صفحات مكتوبة بإيد.</li>
    <li>الأرقام بتتحدّث من المصادر المذكورة في كل قضية، ولو المصدر مش واضح بنكتب إنه تقدير.</li>
  </ul>
  <h2>الأرقام دلوقتي</h2>
  <p>${num(stats.cases)} قضية موثّقة على فترة من ${year(stats.firstYear)} لـ ${year(stats.lastYear)}، منها ${num(stats.categories.fraud || 0)} قضايا احتيال مالي.</p>
  <p>الأرقام في الأرشيف مش من نفس النوع: فيه أموال جمعها المخطط، وخسائر مستثمرين، وقيمة سوقية اتمحيت، وأصول ادّعى وجودها. عشان كده كل رقم مكتوب جنبه إيه اللي بيقيسه، ومفيش مجموع واحد بيجمعهم — جمعهم بيطلع رقم مضلّل.</p>
  <p><a class="btn" href="${base}/">اتصفح القضايا</a></p>
</article>`;
  return layout({
    title: 'عن الأرشيف — ملفات',
    description: 'إزاي بيتبني أرشيف ملفات: بيانات في SQLite، صفحات متولدة، ومصادر لكل رقم.',
    base,
    body,
    active: 'about',
  });
}

function admin({ base = '', hasToken = false }) {
  const body = `
<article class="wrap prose about">
  <h1>إضافة قضية</h1>
  <p>الصفحة دي للاستخدام الداخلي. محتاجة توكن الإدارة (ADMIN_TOKEN) في ملف .env أو في متغيرات البيئة.</p>
  <form id="case-form" class="form">
    <label>التوكن <input name="token" type="password" required autocomplete="off" placeholder="ADMIN_TOKEN"></label>
    <label>العنوان <input name="title" required></label>
    <label>الاسم في الرابط (slug) <input name="slug" required pattern="[a-z0-9-]+" placeholder="onecoin"></label>
    <label>النوع
      <select name="category" required>
        <option value="fraud">احتيال مالي</option>
        <option value="crime">جرائم</option>
        <option value="mystery">ألغاز</option>
      </select>
    </label>
    <label>البلد <input name="country" required></label>
    <label>سنة البداية <input name="yearStart" type="number" required min="1800" max="2100"></label>
    <label>سنة النهاية <input name="yearEnd" type="number" min="1800" max="2100"></label>
    <label>الخسارة بالدولار <input name="amountUsd" type="number" min="0" step="1000"></label>
    <label>الملخص <textarea name="summary" rows="3" required></textarea></label>
    <label>التفاصيل <textarea name="details" rows="8" placeholder="كل فقرة في سطر منفصل"></textarea></label>
    <label>المصدر (لينك) <input name="sourceUrl" type="url" placeholder="https://"></label>
    <button class="btn" type="submit">أضف القضية</button>
    <p id="form-msg" class="muted" role="status"></p>
  </form>
</article>`;
  return layout({ title: 'إضافة قضية — ملفات', description: 'إضافة قضية جديدة للأرشيف.', base, body });
}

function notFound({ base = '' }) {
  const body = `<section class="wrap prose about"><h1>مفيش صفحة بالاسم ده</h1><p>يمكن الرابط قديم أو القضية اتشالت من الأرشيف.</p><p><a class="btn" href="${base}/">رجوع للأرشيف</a></p></section>`;
  return layout({ title: 'مش موجودة — ملفات', description: 'الصفحة المطلوبة غير موجودة.', base, body });
}

module.exports = { layout, home, casePage, about, admin, notFound, esc, money, num, CATEGORIES };
