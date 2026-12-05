// واجهة الأرشيف: بحث وتصفية وترتيب من غير ما الصفحة تعمل reload.
// في وضع السيرفر بنسأل الـ API، وفي الوضع الثابت (GitHub Pages) بنقرأ snapshot من JSON.
(function () {
  'use strict';

  var meta = function (name) {
    var el = document.querySelector('meta[name="' + name + '"]');
    return el ? el.getAttribute('content') || '' : '';
  };

  var base = meta('app-base');
  var mode = meta('app-api') || 'server';
  var grid = document.getElementById('grid');
  var input = document.getElementById('q');
  var sortSelect = document.getElementById('sort');
  var chips = Array.prototype.slice.call(document.querySelectorAll('.chip'));
  var counter = document.getElementById('result-count');
  var empty = document.getElementById('empty');

  var CATS = { fraud: 'احتيال مالي', crime: 'جرائم', mystery: 'ألغاز' };
  var CLS = { fraud: 'cat-fraud', crime: 'cat-crime', mystery: 'cat-mystery' };
  var state = { q: '', category: '', sort: 'amount' };
  var snapshot = null;

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function money(usd) {
    if (!usd) return '';
    var b = usd / 1e9;
    var t = b >= 10 ? b.toFixed(0) : b.toFixed(1).replace(/\.0$/, '');
    return t + ' مليار دولار';
  }

  function yearLabel(c) {
    if (!c.yearEnd || c.yearEnd === c.yearStart) return String(c.yearStart);
    return c.yearStart + '–' + c.yearEnd;
  }

  function cardHTML(c) {
    var amount = money(c.amountUsd);
    return '<article class="card">' +
      '<div class="card-top"><span class="badge ' + (CLS[c.category] || '') + '">' + esc(CATS[c.category] || c.category) + '</span>' +
      '<span class="card-year" dir="ltr">' + esc(yearLabel(c)) + '</span></div>' +
      '<h3 class="card-title"><a href="' + base + '/case/' + esc(c.slug) + '/">' + esc(c.title) + '</a></h3>' +
      '<p class="card-summary">' + esc(c.summary) + '</p>' +
      '<div class="card-foot"><span class="card-country">' + esc(c.country) + '</span>' +
      (amount ? '<span class="card-figure"><span class="card-amount">' + esc(amount) + '</span>' +
        '<span class="card-amount-note">' + esc(c.amountLabel || '') + '</span></span>' : '') + '</div>' +
      '</article>';
  }

  function render(list) {
    grid.innerHTML = list.map(cardHTML).join('');
    if (counter) counter.textContent = list.length + ' قضية';
    if (empty) empty.hidden = list.length > 0;
  }

  function filterLocally(list) {
    var q = state.q.trim().toLowerCase();
    var out = list.filter(function (c) {
      if (state.category && c.category !== state.category) return false;
      if (!q) return true;
      var hay = [c.title, c.summary, c.country, CATS[c.category] || ''].join(' ').toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    out.sort(function (a, b) {
      if (state.sort === 'year') return b.yearStart - a.yearStart;
      if (state.sort === 'title') return a.title.localeCompare(b.title, 'ar');
      return (b.amountUsd || 0) - (a.amountUsd || 0);
    });
    return out;
  }

  var timer = null;
  function update() {
    if (mode === 'static') {
      if (snapshot) render(filterLocally(snapshot));
      return;
    }
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category) params.set('category', state.category);
    params.set('sort', state.sort);
    fetch('/api/cases?' + params.toString())
      .then(function (r) { return r.json(); })
      .then(function (data) { render(data.cases || []); })
      .catch(function () { if (snapshot) render(filterLocally(snapshot)); });
  }

  function syncURL() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category) params.set('category', state.category);
    if (state.sort !== 'amount') params.set('sort', state.sort);
    var qs = params.toString();
    history.replaceState(null, '', qs ? '?' + qs : location.pathname);
  }

  function init() {
    // استرجاع الحالة من الرابط
    var params = new URLSearchParams(location.search);
    state.q = params.get('q') || '';
    state.category = params.get('category') || '';
    state.sort = params.get('sort') || 'amount';
    if (input) input.value = state.q;
    if (sortSelect) sortSelect.value = state.sort;
    chips.forEach(function (chip) {
      chip.classList.toggle('is-on', (chip.getAttribute('data-cat') || '') === state.category);
    });

    if (mode === 'static') {
      fetch(base + '/api/cases.json')
        .then(function (r) { return r.json(); })
        .then(function (data) { snapshot = data.cases || []; render(filterLocally(snapshot)); })
        .catch(function () { if (empty) empty.hidden = false; });
    }

    if (input) {
      input.addEventListener('input', function () {
        clearTimeout(timer);
        timer = setTimeout(function () {
          state.q = input.value;
          syncURL();
          update();
        }, 220);
      });
    }
    if (sortSelect) {
      sortSelect.addEventListener('change', function () {
        state.sort = sortSelect.value;
        syncURL();
        update();
      });
    }
    chips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.category = chip.getAttribute('data-cat') || '';
        chips.forEach(function (c) { c.classList.toggle('is-on', c === chip); });
        syncURL();
        update();
      });
    });
  }

  function initAdmin() {
    var form = document.getElementById('case-form');
    if (!form) return;
    var msg = document.getElementById('form-msg');
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var data = new FormData(form);
      var payload = Object.fromEntries(data.entries());
      var token = payload.token;
      delete payload.token;
      if (!payload.yearEnd) delete payload.yearEnd;
      if (!payload.amountUsd) delete payload.amountUsd;
      msg.textContent = 'بيتبعت…';
      fetch('/api/cases', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-admin-token': token },
        body: JSON.stringify(payload),
      })
        .then(function (r) { return r.json().then(function (body) { return { ok: r.ok, body: body }; }); })
        .then(function (res) {
          if (!res.ok) { msg.textContent = 'ماحصلش: ' + (res.body.error || 'خطأ'); return; }
          msg.innerHTML = 'اتضافت. <a href="' + base + '/case/' + esc(res.body.slug) + '/">افتح الصفحة</a>';
          form.reset();
        })
        .catch(function () { msg.textContent = 'مشكلة في الاتصال بالسيرفر.'; });
    });
  }

  if (grid) init(); else initAdmin();
})();
