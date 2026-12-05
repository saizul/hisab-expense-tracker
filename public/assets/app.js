/* Hisab — front-end. Vanilla JS, no build step. */
(() => {
  'use strict';
  let BOOT = { currency: '৳', today: new Date().toISOString().slice(0, 10) };
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let CUR = '৳';
  const nf = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
  const money = n => CUR + nf.format(Math.round(n * 100) / 100);
  const moneyShort = n => {
    const a = Math.abs(n);
    if (a >= 1e7) return CUR + (n / 1e7).toFixed(2).replace(/\.?0+$/, '') + 'cr';
    if (a >= 1e5) return CUR + (n / 1e5).toFixed(2).replace(/\.?0+$/, '') + 'L';
    return money(n);
  };

  const CATS = [
    { id: 'food', name: 'Food & dining', ic: '🍛', c: '#ffb547' },
    { id: 'grocery', name: 'Grocery', ic: '🛒', c: '#7ee36b' },
    { id: 'transport', name: 'Transport', ic: '🛺', c: '#5bc8ff' },
    { id: 'bills', name: 'Bills & utilities', ic: '💡', c: '#ffd84d' },
    { id: 'rent', name: 'Rent', ic: '🏠', c: '#a58bff' },
    { id: 'mobile', name: 'Mobile & internet', ic: '📱', c: '#4ee6d0' },
    { id: 'shopping', name: 'Shopping', ic: '🛍️', c: '#ff7ab6' },
    { id: 'health', name: 'Health', ic: '💊', c: '#ff6b6b' },
    { id: 'family', name: 'Family', ic: '👨‍👩‍👧', c: '#f59e7b' },
    { id: 'education', name: 'Education', ic: '📚', c: '#8fb0ff' },
    { id: 'fun', name: 'Entertainment', ic: '🎬', c: '#d78bff' },
    { id: 'personal', name: 'Personal care', ic: '✂️', c: '#c3a3ff' },
    { id: 'other', name: 'Other', ic: '✨', c: '#9aa3b5' },
  ];
  const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));
  // Built-in categories use short ids; anything else is a custom category stored by its own name.
  const hue = t => [...t].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);
  const catOf = id => CAT[id] || (id ? { id, name: id, ic: '🏷️', c: `hsl(${hue(id)} 70% 58%)` } : CAT.other);
  const catIdFromText = text => {
    const t = String(text || '').trim();
    if (!t) return '';
    const hit = CATS.find(c => c.name.toLowerCase() === t.toLowerCase() || c.id === t.toLowerCase());
    if (hit) return hit.id;
    const custom = customCats().find(c => c.toLowerCase() === t.toLowerCase());
    return custom || t.charAt(0).toUpperCase() + t.slice(1);
  };
  function customCats() {
    const set = new Set();
    state.suggest.forEach(x => { if (x.k === 'expense' && x.c && !CAT[x.c]) set.add(x.c); });
    state.entries.forEach(e => { if (e.kind === 'expense' && e.category && !CAT[e.category]) set.add(e.category); });
    return [...set];
  }
  const catItems = () => CATS.concat(customCats().map(catOf)).map(c => ({ value: c.id, label: c.name, icon: c.ic }));
  const titleItems = kind => {
    const seen = new Set(), out = [];
    state.suggest.filter(x => x.k === kind).forEach(x => { const k = x.t.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push({ value: x.t, label: x.t, cat: x.c, sub: kind === 'expense' ? catOf(x.c).name : '' }); } });
    if (kind === 'income') ['Salary', 'Freelance', 'Business', 'Client payment', 'Bonus', 'Rent received'].forEach(t => { if (!seen.has(t.toLowerCase())) out.push({ value: t, label: t }); });
    return out;
  };

  // ---------- Type-ahead combobox ----------
  // Pick from the list or type anything. The list opens only after 1 letter (or via the arrow
  // button / Down key), shows at most a few close matches, and works with touch and keyboard.
  function combo(input, o) {
    const panel = document.createElement('div');
    panel.className = 'combo-panel';
    panel.setAttribute('role', 'listbox');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    let items = [], idx = -1, open = false, showAll = false;
    const q = () => (o.query ? o.query(input.value) : input.value).trim();
    const hl = (label, qq) => {
      const i = qq ? label.toLowerCase().indexOf(qq) : -1;
      return i < 0 ? esc(label) : esc(label.slice(0, i)) + '<b>' + esc(label.slice(i, i + qq.length)) + '</b>' + esc(label.slice(i + qq.length));
    };
    function place() {
      const r = input.getBoundingClientRect(), w = Math.max(r.width, Math.min(260, innerWidth - 16));
      // Inside the (glass) dialog, fixed children are positioned relative to the dialog box (and clipped by it).
      const host = panel.parentElement, d = host && host.tagName === 'DIALOG' ? host.getBoundingClientRect() : { left: 0, top: 0, bottom: innerHeight };
      const below = d.bottom - r.bottom, above = r.top - d.top, up = below < 220 && above > below;
      panel.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) - d.left + 'px';
      panel.style.width = w + 'px';
      panel.style.top = up ? '' : r.bottom + 6 - d.top + 'px';
      panel.style.bottom = up ? d.bottom - r.top + 6 + 'px' : '';
      panel.style.maxHeight = Math.min(300, (up ? above : below) - 16) + 'px';
    }
    function close() { if (open) { panel.remove(); open = false; input.setAttribute('aria-expanded', 'false'); } showAll = false; idx = -1; }
    function refresh() {
      // The arrow button shows the whole list (current value highlighted), typing filters it.
      const text = showAll ? '' : q(), qq = text.toLowerCase(), cur = q().toLowerCase();
      if (!showAll && qq.length < 1) return close();
      const all = o.items();
      let list = all;
      if (qq) {
        const a = [], b = [];
        all.forEach(it => { const l = it.label.toLowerCase(); (l.startsWith(qq) || l.split(/[\s(—-]+/).some(w => w.startsWith(qq)) ? a : (l.includes(qq) ? b : [])).push(it); });
        list = a.concat(b);
      }
      items = list.slice(0, qq ? (o.max || 6) : 60);
      if (o.allowNew && qq && !all.some(it => it.label.toLowerCase() === qq)) items.push({ value: text, label: text, isNew: true });
      if (!items.length || (items.length === 1 && !items[0].isNew && items[0].label.toLowerCase() === qq && !showAll)) return close();
      idx = qq && o.autoHighlight ? 0 : (showAll ? items.findIndex(it => it.label.toLowerCase() === cur) : -1);
      panel.innerHTML = (showAll && !qq && o.allTitle ? `<div class="combo-head">${o.allTitle}</div>` : '') + items.map((it, i) => it.isNew
        ? `<div class="combo-opt new${i === idx ? ' on' : ''}" role="option" data-i="${i}"><span class="ci">＋</span><span class="cl">${o.newLabel ? o.newLabel(esc(it.label)) : 'Add “' + esc(it.label) + '”'}</span></div>`
        : `<div class="combo-opt${i === idx ? ' on' : ''}" role="option" data-i="${i}">${it.icon ? `<span class="ci">${it.icon}</span>` : ''}<span class="cl">${hl(it.label, qq)}</span>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</div>`).join('');
      if (!open) { (input.closest('dialog') || document.body).appendChild(panel); open = true; input.setAttribute('aria-expanded', 'true'); }
      place();
      if (idx > 0) $$('.combo-opt', panel)[idx].scrollIntoView({ block: 'nearest' });
    }
    function pick(i) { const it = items[i]; close(); if (it) o.onPick(it); }
    function move(d) {
      if (!open || !items.length) return;
      idx = (idx + d + items.length) % items.length;
      $$('.combo-opt', panel).forEach((el, i) => el.classList.toggle('on', i === idx));
      $$('.combo-opt', panel)[idx].scrollIntoView({ block: 'nearest' });
    }
    input.addEventListener('input', () => { showAll = false; refresh(); });
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) { showAll = true; refresh(); } else move(1); }
      else if (e.key === 'ArrowUp' && open) { e.preventDefault(); move(-1); }
      else if (e.key === 'Enter' && open && idx >= 0) { e.preventDefault(); e.stopPropagation(); pick(idx); }
      else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'Tab' && open && idx >= 0) pick(idx);
    });
    input.addEventListener('blur', () => setTimeout(close, 120));
    if (input.form) input.form.addEventListener('submit', () => close());
    panel.addEventListener('pointerdown', e => { e.preventDefault(); const el = e.target.closest('.combo-opt'); if (el) pick(+el.dataset.i); });
    addEventListener('resize', () => open && place());
    addEventListener('scroll', e => { if (open && !panel.contains(e.target)) place(); }, true);
    return { toggleAll() { if (open) return close(); input.focus(); showAll = true; refresh(); }, close };
  }
  // A category field = text input + icon + arrow button. Value is read with catIdFromText().
  function setCat(input, iconEl, id) {
    const c = catOf(id || 'other');
    input.value = c.name;
    if (iconEl) { iconEl.textContent = c.ic; iconEl.style.background = c.c + '33'; }
  }
  function catCombo(input, iconEl, btn, onChange) {
    const cb = combo(input, {
      items: catItems, allowNew: true, autoHighlight: true, max: 7, allTitle: 'All categories',
      newLabel: t => `New category “${t}”`,
      onPick: it => { setCat(input, iconEl, it.value); input.dataset.touched = '1'; if (onChange) onChange(it.value); },
    });
    btn.addEventListener('pointerdown', e => e.preventDefault());
    btn.addEventListener('click', () => { if (!input.value || catIdFromText(input.value)) input.select(); cb.toggleAll(); });
    input.addEventListener('focus', () => input.select());
    input.addEventListener('input', () => { input.dataset.touched = '1'; const c = catOf(catIdFromText(input.value)); if (iconEl) { iconEl.textContent = c.ic; iconEl.style.background = c.c + '33'; } });
    input.addEventListener('blur', () => setTimeout(() => setCat(input, iconEl, catIdFromText(input.value) || 'other'), 140));
    return cb;
  }

  // Keyword → category guesses (English + Banglish + Bangla).
  const KEYWORDS = {
    food: 'breakfast lunch dinner nasta nashta cha tea coffee snack snacks restaurant biryani kacchi burger pizza khabar khawa food meal juice fuchka chotpoti sweets mishti foodpanda pathao food খাবার নাস্তা চা দুপুর রাতের',
    grocery: 'grocery bazar bazaar shwapno meena agora vegetable vegetables sobji fish mach mangsho meat chal rice dal oil egg dim milk dudh বাজার সবজি মাছ চাল ডাল তেল ডিম দুধ',
    transport: 'rickshaw riksha cng uber pathao bus metro train launch fuel petrol octane taxi bike ride vara bhara fare parking toll রিকশা বাস ভাড়া সিএনজি',
    bills: 'electricity current bill desco dpdc gas water wasa utility service charge বিদ্যুৎ গ্যাস পানি বিল',
    rent: 'rent house rent basa vara flat বাসা ভাড়া',
    mobile: 'mobile recharge flexiload internet wifi broadband link3 data pack gp robi banglalink airtel teletalk মোবাইল রিচার্জ ইন্টারনেট',
    shopping: 'shopping shirt pant dress shoes clothes aarong daraz cloth jama juta bag watch gift উপহার জামা জুতা',
    health: 'doctor medicine pharmacy hospital test gym medical oshudh ওষুধ ডাক্তার',
    family: 'family ma baba abbu ammu send money parents maid salary bua zakat donation sadaqah পরিবার মা বাবা',
    education: 'course book books tuition school college fee exam udemy rokomari বই কোর্স টিউশন',
    fun: 'movie cinema netflix spotify youtube premium trip tour game outing concert সিনেমা ভ্রমণ',
    personal: 'haircut salon laundry cosmetics parlour parlor চুল',
  };
  function guessCategory(title) {
    const t = title.toLowerCase().trim();
    if (!t) return null;
    const hist = state.suggest.find(s => s.k === 'expense' && s.t.toLowerCase() === t);
    if (hist && hist.c) return hist.c;
    for (const [cat, words] of Object.entries(KEYWORDS)) {
      for (const w of words.split(' ')) if (w && (t === w || t.includes(w))) return cat;
    }
    return null;
  }

  let today = BOOT.today;
  const state = {
    month: today.slice(0, 7), entries: [], trend: [], budget: 0, suggest: [],
    filter: '', query: '', sort: 'date',
  };

  // ---------- API ----------
  // Every call is a POST (the CDN in front of the site caches GETs).
  async function api(action, body = {}) {
    const res = await fetch('api.php?a=' + encodeURIComponent(action), {
      method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'X-CSRF': BOOT.csrf || '' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({ error: 'Server error (' + res.status + ')' }));
    if (res.status === 401 && action !== 'login') { showLogin('You were signed out. Please sign in again.'); throw new Error('Signed out'); }
    if (!res.ok || data.error) throw new Error(data.error || 'Request failed');
    return data;
  }

  async function load(month = state.month, { quiet = false } = {}) {
    state.month = month;
    try {
      const d = await api('month', { m: month });
      Object.assign(state, { entries: d.entries, trend: d.trend, budget: d.budget, suggest: d.suggest });
      render();
    } catch (e) { if (!quiet) toast(e.message, { err: true }); }
  }

  // ---------- Derived ----------
  const monthDate = m => new Date(m + '-01T00:00:00');
  const monthName = m => monthDate(m).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const daysIn = m => { const d = monthDate(m); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); };
  const isCurrent = () => state.month === today.slice(0, 7);
  const isPast = () => state.month < today.slice(0, 7);
  const sum = arr => arr.reduce((s, e) => s + e.amount, 0);
  const shiftMonth = (m, n) => { const d = monthDate(m); d.setMonth(d.getMonth() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  const defaultDate = () => isCurrent() ? today : (isPast() ? state.month + '-' + String(daysIn(state.month)).padStart(2, '0') : state.month + '-01');
  const fmtDay = d => {
    if (d === today) return 'Today';
    const y = new Date(today + 'T00:00:00'); y.setDate(y.getDate() - 1);
    if (d === localISO(y)) return 'Yesterday';
    return new Date(d + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
  };
  function localISO(dt) { return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0'); }

  function matches(e) {
    if (!state.query) return true;
    const q = state.query.toLowerCase();
    return e.title.toLowerCase().includes(q) || (e.note || '').toLowerCase().includes(q) || catOf(e.category).name.toLowerCase().includes(q) || String(e.amount).includes(q);
  }

  // ---------- Render ----------
  function render() {
    const exp = state.entries.filter(e => e.kind === 'expense');
    const inc = state.entries.filter(e => e.kind === 'income');
    const tExp = sum(exp), tInc = sum(inc), bal = tInc - tExp;

    $('#monthLabel').textContent = monthName(state.month);
    $('#monthLabel').classList.toggle('muted', !isCurrent());
    $('#qDate').value = $('#qDate').value && $('#qDate').value.startsWith(state.month) ? $('#qDate').value : defaultDate();
    $('#iDate').value = defaultDate();

    renderStats(exp, tExp, tInc);
    renderChips(exp);
    renderExpenses(exp);
    renderIncome(inc);
    renderSummary(tInc, tExp, bal);
    renderInsights(exp, tExp);
    renderTrend();
  }

  function renderStats(exp, tExp, tInc) {
    const dim = daysIn(state.month);
    const elapsed = isCurrent() ? Number(today.slice(8)) : (isPast() ? dim : 0);
    const avg = elapsed ? tExp / elapsed : 0;
    // Monthly one-off bills (rent, utilities...) are not multiplied by days; only everyday spending is projected.
    const FIXED = ['rent', 'bills', 'mobile', 'family', 'education'];
    const fixed = sum(exp.filter(e => FIXED.includes(e.category)));
    const projected = isCurrent() && elapsed ? fixed + ((tExp - fixed) / elapsed) * dim : tExp;
    const prev = state.trend.length > 1 ? state.trend[state.trend.length - 2].expense : 0;
    const diff = prev ? ((projected - prev) / prev) * 100 : 0;
    const todaySpent = sum(exp.filter(e => e.date === today));
    const biggest = exp.reduce((m, e) => (e.amount > (m ? m.amount : 0) ? e : m), null);
    const rate = tInc ? Math.max(0, ((tInc - tExp) / tInc) * 100) : 0;
    const tiles = [
      isCurrent() ? ['Spent today', moneyShort(todaySpent), `${exp.filter(e => e.date === today).length} entries`] : ['Biggest expense', biggest ? moneyShort(biggest.amount) : '—', biggest ? esc(biggest.title) : 'no entries'],
      ['Daily average', moneyShort(Math.round(avg)), elapsed ? `over ${elapsed} days` : 'month not started'],
      [isCurrent() ? 'Projected month-end' : 'Month total', moneyShort(projected), prev ? `<em class="${diff > 0 ? 'up' : 'down'}">${diff > 0 ? '▲' : '▼'} ${Math.abs(diff).toFixed(0)}%</em> vs last month` : 'no data last month'],
      ['Savings rate', tInc ? rate.toFixed(0) + '%' : '—', tInc ? (rate >= 20 ? 'healthy, keep going' : 'try to save 20%+') : 'add income to see'],
    ];
    $('#stats').innerHTML = tiles.map(([l, v, s]) => `<div class="stat glass"><span>${l}</span><b title="${esc(v)}">${v}</b><em>${s}</em></div>`).join('');
  }

  function renderChips(exp) {
    const totals = {};
    exp.forEach(e => { totals[e.category] = (totals[e.category] || 0) + e.amount; });
    const used = Object.keys(totals).map(catOf).sort((a, b) => totals[b.id] - totals[a.id]);
    if (state.filter && !totals[state.filter]) state.filter = '';
    $('#catChips').innerHTML = used.length > 1 ? [`<button class="chip ${state.filter ? '' : 'on'}" data-f="">All</button>`]
      .concat(used.map(c => `<button class="chip ${state.filter === c.id ? 'on' : ''}" data-f="${c.id}"><span class="dot" style="background:${c.c}"></span>${c.name} <small>${moneyShort(totals[c.id])}</small></button>`)).join('') : '';
  }

  function renderExpenses(exp) {
    let list = exp.filter(e => (!state.filter || e.category === state.filter) && matches(e));
    $('#expCount').textContent = list.length;
    const box = $('#expList');
    if (!list.length) {
      box.innerHTML = state.query || state.filter
        ? `<div class="empty"><b>No matches</b>Try another search or category.</div>`
        : `<div class="empty"><b>No expenses yet for ${monthName(state.month)}</b>Type something like <i>“rickshaw 60”</i> above and press Enter.</div>`;
      return;
    }
    const row = e => {
      const c = catOf(e.category);
      return `<div class="row" data-id="${e.id}" tabindex="0">
        <span class="ic" style="background:${c.c}22">${c.ic}</span>
        <div style="min-width:0"><div class="t">${esc(e.title)}</div><div class="c">${c.name}${e.note ? ' · ' + esc(e.note) : ''}</div></div>
        <span class="a">${money(e.amount)}</span>
        <button class="icon-btn del" data-del="${e.id}" aria-label="Delete ${esc(e.title)}"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3"/></svg></button>
      </div>`;
    };
    if (state.sort === 'amount') {
      list = [...list].sort((a, b) => b.amount - a.amount);
      box.innerHTML = `<div class="day">${list.map(e => row(e).replace('<div class="c">', `<div class="c">${fmtDay(e.date)} · `)).join('')}</div>`;
      return;
    }
    const groups = {};
    list.forEach(e => (groups[e.date] = groups[e.date] || []).push(e));
    box.innerHTML = Object.keys(groups).sort().reverse().map(d =>
      `<div class="day"><div class="day-head"><span>${fmtDay(d)}</span><b>${money(sum(groups[d]))}</b></div>${groups[d].map(row).join('')}</div>`).join('');
  }

  function renderIncome(inc) {
    $('#incCount').textContent = inc.length || '';
    const box = $('#incList');
    if (!inc.length) {
      const prev = state.trend.length > 1 ? state.trend[state.trend.length - 2].income : 0;
      box.innerHTML = `<div class="inc-empty">No income added for this month.${prev ? `<br><button class="btn ghost" data-act="copyIncome" style="padding:8px 14px">Copy last month's income (${moneyShort(prev)})</button>` : ''}</div>`;
      return;
    }
    box.innerHTML = inc.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).map(e => `
      <div class="inc" data-id="${e.id}" tabindex="0">
        <div style="min-width:0"><div class="t">${esc(e.title)}</div><div class="d">${fmtDay(e.date)}${e.note ? ' · ' + esc(e.note) : ''}</div></div>
        <span class="a">+${money(e.amount)}</span>
        <button class="icon-btn del" data-del="${e.id}" aria-label="Delete ${esc(e.title)}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </div>`).join('');
  }

  let lastBal = null;
  function renderSummary(tInc, tExp, bal) {
    animateNum($('#sIncome'), tInc);
    animateNum($('#sExpense'), tExp);
    animateNum($('#sBalance'), bal, lastBal);
    lastBal = bal;
    const neg = bal < 0;
    $('#summary').classList.toggle('negative', neg);
    const base = state.budget || tInc;
    const pct = base ? Math.min(100, (tExp / base) * 100) : (tExp ? 100 : 0);
    $('#sMeter').style.width = pct + '%';
    let left;
    if (state.budget) {
      const remain = state.budget - tExp;
      left = `<span>Budget ${moneyShort(state.budget)}</span><span>${remain >= 0 ? moneyShort(remain) + ' left' : moneyShort(-remain) + ' over budget'}</span>`;
    } else {
      left = `<span>${base ? pct.toFixed(0) + '% of income spent' : 'Add income to track'}</span><span class="link" data-act="budget" style="cursor:pointer;text-decoration:underline">Set budget</span>`;
    }
    if (isCurrent() && bal > 0) {
      const daysLeft = daysIn(state.month) - Number(today.slice(8)) + 1;
      left += `<span style="flex-basis:100%">≈ ${money(Math.floor(bal / daysLeft))} per day for the remaining ${daysLeft} day${daysLeft > 1 ? 's' : ''}</span>`;
    }
    $('#sFoot').innerHTML = left;
    const ms = $('#mobileSum');
    ms.classList.toggle('negative', neg);
    ms.innerHTML = `<div><span>Income</span><b>${moneyShort(tInc)}</b></div><div><span>Expense</span><b>${moneyShort(tExp)}</b></div><div><span>In hand</span><b>${moneyShort(bal)}</b></div>`;
  }

  function animateNum(el, to, from) {
    const start = from ?? parseFloat(el.dataset.v || '0');
    el.dataset.v = to;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || start === to) { el.textContent = money(to); return; }
    const t0 = performance.now(), dur = 600;
    const step = now => {
      const p = Math.min(1, (now - t0) / dur), k = 1 - Math.pow(1 - p, 3);
      el.textContent = money(p < 1 ? Math.round(start + (to - start) * k) : to);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function renderInsights(exp, tExp) {
    const totals = {};
    exp.forEach(e => { totals[e.category] = (totals[e.category] || 0) + e.amount; });
    const rows = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    // Donut
    const R = 48, C = 2 * Math.PI * R;
    let off = 0;
    const segs = rows.map(([id, v]) => {
      const len = tExp ? (v / tExp) * C : 0;
      const s = `<circle cx="60" cy="60" r="${R}" fill="none" stroke="${catOf(id).c}" stroke-width="14" stroke-dasharray="${Math.max(0, len - 1.5)} ${C}" stroke-dashoffset="${-off}"><title>${catOf(id).name}: ${money(v)}</title></circle>`;
      off += len; return s;
    }).join('');
    $('#donut').innerHTML = `<circle cx="60" cy="60" r="${R}" fill="none" stroke="currentColor" stroke-opacity=".07" stroke-width="14"/>` + segs;
    $('#donutCenter').innerHTML = `<b>${moneyShort(tExp)}</b><span>${rows.length} categories</span>`;
    $('#catBars').innerHTML = rows.slice(0, 6).map(([id, v]) => {
      const c = catOf(id), p = tExp ? (v / tExp) * 100 : 0;
      return `<div class="cbar"><span>${c.ic} ${c.name} <small>${p.toFixed(0)}%</small></span><b>${money(v)}</b><div class="track"><i style="width:${p}%;background:${c.c}"></i></div></div>`;
    }).join('') || '<div class="muted">Add expenses to see the breakdown.</div>';
    $('#catHint').textContent = rows.length ? `Top: ${catOf(rows[0][0]).name}` : '';

    // Daily bars
    const dim = daysIn(state.month), per = new Array(dim).fill(0);
    exp.forEach(e => { per[Number(e.date.slice(8)) - 1] += e.amount; });
    const max = Math.max(...per, 1);
    const elapsed = isCurrent() ? Number(today.slice(8)) : (isPast() ? dim : 0);
    const avg = elapsed ? tExp / elapsed : 0;
    const dailyBudget = state.budget ? state.budget / dim : 0;
    $('#daily').innerHTML = per.map((v, i) => {
      const day = i + 1, date = state.month + '-' + String(day).padStart(2, '0');
      const cls = date === today ? 'today' : (date > today ? 'future' : (dailyBudget && v > dailyBudget * 1.5 ? 'over' : ''));
      return `<div class="bar ${cls}" style="height:${(v / max) * 100}%" data-tip="${day} · ${money(v)}" data-day="${date}"></div>`;
    }).join('');
    const axis = $('#dailyAxis') || Object.assign(document.createElement('div'), { id: 'dailyAxis', className: 'daily-axis' });
    axis.innerHTML = `<span>1</span><span>${Math.ceil(dim / 2)}</span><span>${dim}</span>`;
    $('#daily').after(axis);
    $('#dailyHint').textContent = avg ? `avg ${money(Math.round(avg))}/day` + (dailyBudget ? ` · budget ${money(Math.round(dailyBudget))}/day` : '') : '';
  }

  function renderTrend() {
    const max = Math.max(...state.trend.flatMap(t => [t.income, t.expense]), 1);
    $('#trend').innerHTML = state.trend.map(t => `
      <div class="tm ${t.m === state.month ? 'cur' : ''}" data-m="${t.m}" title="${monthName(t.m)} — income ${money(t.income)}, expense ${money(t.expense)}">
        <div class="bars"><i class="in" style="height:${(t.income / max) * 100}%"></i><i class="ex" style="height:${(t.expense / max) * 100}%"></i></div>
        <span>${monthDate(t.m).toLocaleDateString('en-US', { month: 'short' })}</span>
      </div>`).join('');
  }

  // ---------- Actions ----------
  function parseAmount(v) {
    const bn = '০১২৩৪৫৬৭৮৯';
    const s = String(v).replace(/[০-৯]/g, d => bn.indexOf(d)).replace(/[,\s৳tk]/gi, '');
    // allow simple math like 120+80
    // Allow simple sums like 120+80-20 (no eval: CSP forbids it).
    if (/^\d+(\.\d+)?([+\-]\d+(\.\d+)?)+$/.test(s)) return Math.round((s.match(/[+\-]?\d+(\.\d+)?/g) || []).reduce((t, x) => t + parseFloat(x), 0) * 100) / 100;
    return parseFloat(s);
  }

  async function saveEntry(entry, { silent = false } = {}) {
    const d = await api('save', entry);
    if (!silent) toast(entry.id ? 'Updated' : `${entry.kind === 'income' ? 'Income' : 'Expense'} added · ${money(d.entry.amount)}`);
    const m = d.entry.date.slice(0, 7);
    await load(m === state.month ? state.month : state.month, { quiet: true });
    const row = $(`[data-id="${d.entry.id}"]`);
    if (row) row.classList.add('flash');
    return d.entry;
  }

  async function del(id) {
    try {
      const d = await api('delete', { id });
      await load(state.month, { quiet: true });
      const e = d.deleted;
      toast(`Deleted “${e.title}”`, { action: 'Undo', onAction: () => saveEntry({ ...e, id: 0, amount: +e.amount }, { silent: true }).then(() => toast('Restored')) });
    } catch (err) { toast(err.message, { err: true }); }
  }

  $('#qTitle').addEventListener('input', e => {
    const v = e.target.value;
    // "lunch 250" → title "lunch", amount 250
    const m = v.match(/^(.*\S)\s+([৳]?[\d০-৯][\d০-৯,.+]*)$/);
    const title = m ? m[1] : v;
    if (m && !$('#qAmount').dataset.touched) $('#qAmount').value = m[2].replace('৳', '');
    const g = guessCategory(title);
    if (g && !$('#qCat').dataset.touched) setCat($('#qCat'), $('#qCatIc'), g);
  });
  $('#qAmount').addEventListener('input', e => { e.target.dataset.touched = e.target.value ? '1' : ''; });
  const SPLIT = /^(.*\S)\s+([৳]?[\d০-৯][\d০-৯,.+]*)$/;
  combo($('#qTitle'), {
    items: () => titleItems('expense'), max: 6,
    query: v => { const m = v.match(SPLIT); return m ? m[1] : v; },
    onPick: it => {
      const m = $('#qTitle').value.match(SPLIT);
      $('#qTitle').value = it.label + (m ? ' ' + m[2] : '');
      if (it.cat) { setCat($('#qCat'), $('#qCatIc'), it.cat); $('#qCat').dataset.touched = '1'; }
      $(m || $('#qAmount').value ? '#qTitle' : '#qAmount').focus();
    },
  });
  catCombo($('#qCat'), $('#qCatIc'), $('#qCatBtn'));
  combo($('#iTitle'), { items: () => titleItems('income'), max: 6, onPick: it => { $('#iTitle').value = it.label; $('#iAmount').focus(); } });

  $('#quickAdd').addEventListener('submit', async ev => {
    ev.preventDefault();
    let title = $('#qTitle').value.trim();
    const m = title.match(/^(.*\S)\s+([৳]?[\d০-৯][\d০-৯,.+]*)$/);
    if (m) title = m[1];
    const amount = parseAmount($('#qAmount').value || (m ? m[2] : ''));
    if (!title) return $('#qTitle').focus();
    if (!(amount > 0)) { toast('Enter an amount', { err: true }); return $('#qAmount').focus(); }
    const date = $('#qDate').value || defaultDate();
    try {
      await saveEntry({ kind: 'expense', title: title.charAt(0).toUpperCase() + title.slice(1), amount, category: catIdFromText($('#qCat').value) || guessCategory(title) || 'other', date, note: '' });
      $('#qTitle').value = ''; $('#qAmount').value = ''; delete $('#qAmount').dataset.touched; delete $('#qCat').dataset.touched; setCat($('#qCat'), $('#qCatIc'), 'food');
      $('#qTitle').focus();
      if (date.slice(0, 7) !== state.month) toast(`Saved in ${monthName(date.slice(0, 7))}`);
    } catch (e) { toast(e.message, { err: true }); }
  });

  $('#iTitle').addEventListener('focus', () => $('#incAdd').classList.add('more'));
  $('#incAdd').addEventListener('submit', async ev => {
    ev.preventDefault();
    const title = $('#iTitle').value.trim(), amount = parseAmount($('#iAmount').value);
    if (!title) return $('#iTitle').focus();
    if (!(amount > 0)) { toast('Enter an amount', { err: true }); return $('#iAmount').focus(); }
    try {
      await saveEntry({ kind: 'income', title, amount, category: '', date: $('#iDate').value || defaultDate(), note: '' });
      $('#iTitle').value = ''; $('#iAmount').value = ''; $('#incAdd').classList.remove('more');
    } catch (e) { toast(e.message, { err: true }); }
  });

  document.addEventListener('click', ev => {
    const delBtn = ev.target.closest('[data-del]');
    if (delBtn) { ev.stopPropagation(); return del(+delBtn.dataset.del); }
    const row = ev.target.closest('.row, .inc');
    if (row) return openEdit(state.entries.find(e => e.id === +row.dataset.id));
    const chip = ev.target.closest('.chip');
    if (chip) { state.filter = chip.dataset.f; return render(); }
    const tm = ev.target.closest('.tm');
    if (tm) return goMonth(tm.dataset.m);
    const seg = ev.target.closest('#sortSeg button');
    if (seg) { state.sort = seg.dataset.s; $$('#sortSeg button').forEach(b => b.classList.toggle('on', b === seg)); return render(); }
    const bar = ev.target.closest('.daily .bar');
    if (bar && !bar.classList.contains('future')) { $('#qDate').value = bar.dataset.day; $('#qTitle').focus(); toast(`New expenses will go to ${fmtDay(bar.dataset.day)}`); return; }
    const act = ev.target.closest('[data-act]');
    if (act) { $('#menu').hidden = true; return actions[act.dataset.act] && actions[act.dataset.act](); }
    if (!ev.target.closest('.menu-wrap')) $('#menu').hidden = true;
  });
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Enter' && ev.target.matches('.row, .inc')) openEdit(state.entries.find(e => e.id === +ev.target.dataset.id));
  });

  $('#menuBtn').addEventListener('click', ev => { ev.stopPropagation(); $('#menu').hidden = !$('#menu').hidden; });
  // Month change with a directional slide.
  function goMonth(m) {
    if (m === state.month) return;
    const dir = m < state.month ? 'swap-l' : 'swap-r';
    const L = $('.layout');
    L.classList.remove('swap-l', 'swap-r');
    load(m).then(() => { void L.offsetWidth; L.classList.add(dir); setTimeout(() => L.classList.remove(dir), 600); });
  }
  $('#prevM').addEventListener('click', () => goMonth(shiftMonth(state.month, -1)));
  $('#nextM').addEventListener('click', () => goMonth(shiftMonth(state.month, 1)));
  // Liquid-glass highlight follows the pointer (same effect as saizul.com).
  document.addEventListener('pointermove', ev => {
    const g = ev.target.closest && ev.target.closest('.glass');
    if (!g) return;
    const r = g.getBoundingClientRect();
    g.style.setProperty('--gx', ((ev.clientX - r.left) / r.width * 100).toFixed(1) + '%');
    g.style.setProperty('--gy', ((ev.clientY - r.top) / r.height * 100).toFixed(1) + '%');
  }, { passive: true });
  $('#monthLabel').addEventListener('click', () => goMonth(today.slice(0, 7)));
  $('#search').addEventListener('input', e => { state.query = e.target.value.trim(); render(); });
  $('#themeBtn').addEventListener('click', () => {
    const t = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = t;
    $('meta[name=theme-color]').content = t === 'dark' ? '#000000' : '#f5f5f7';
    try { localStorage.setItem('hisab-theme', t); } catch (e) {}
  });
  $('#fab').addEventListener('click', () => openEdit(null));

  // ---------- Dialogs ----------
  const dlg = $('#dlg');
  function openDialog(html, onSubmit) {
    dlg.innerHTML = html;
    dlg.showModal();
    const form = $('form', dlg);
    if (form) form.addEventListener('submit', async ev => {
      ev.preventDefault();
      if (ev.submitter && ev.submitter.value === 'cancel') return dlg.close();
      try { if (await onSubmit(new FormData(form), ev.submitter)) dlg.close(); } catch (e) { toast(e.message, { err: true }); }
    });
    setTimeout(() => { const f = $('[autofocus]', dlg); if (f) f.focus(); }, 30);
  }
  dlg.addEventListener('click', ev => { if (ev.target === dlg) dlg.close(); });

  function openEdit(e) {
    const isNew = !e;
    e = e || { kind: 'expense', title: '', amount: '', category: 'food', date: defaultDate(), note: '' };
    const inc = e.kind === 'income';
    openDialog(`<form class="dlg">
      <h3>${isNew ? 'New entry' : inc ? 'Edit income' : 'Edit expense'}</h3>
      ${isNew ? `<div class="seg" style="justify-self:start"><button type="button" class="on" data-k="expense">Expense</button><button type="button" data-k="income">Income</button></div><input type="hidden" name="kind" value="expense">` : `<input type="hidden" name="kind" value="${e.kind}">`}
      <label class="field"><span>${inc ? 'Source' : 'Title'}</span><input name="title" value="${esc(e.title)}" required maxlength="120" autofocus autocomplete="off"></label>
      <div class="two">
        <label class="field"><span>Amount (${CUR})</span><input name="amount" value="${e.amount}" inputmode="decimal" required></label>
        <label class="field"><span>Date</span><input name="date" type="date" value="${e.date}" required></label>
      </div>
      <div class="field cat-field" ${inc ? 'hidden' : ''}><span>Category</span><div class="combo-field"><span class="cat-ic" aria-hidden="true"></span><input name="category" placeholder="Pick or type a category"><button type="button" class="combo-btn" tabindex="-1" aria-label="Show all categories"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button></div></div>
      <label class="field"><span>Note (optional)</span><textarea name="note" maxlength="500">${esc(e.note || '')}</textarea></label>
      <div class="dlg-actions">
        ${isNew ? '' : `<button type="button" class="btn" data-dlgdel="${e.id}" style="color:var(--rose)">Delete</button>`}
        <div class="r"><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn primary" value="save">Save</button></div>
      </div></form>`, async fd => {
      const amount = parseAmount(fd.get('amount'));
      if (!(amount > 0)) throw new Error('Enter a valid amount');
      const kind = fd.get('kind');
      await saveEntry({ id: e.id || 0, kind, title: fd.get('title'), amount, category: kind === 'income' ? '' : (catIdFromText(fd.get('category')) || 'other'), date: fd.get('date'), note: fd.get('note') });
      return true;
    });
    $$('.seg [data-k]', dlg).forEach(b => b.addEventListener('click', () => {
      $$('.seg [data-k]', dlg).forEach(x => x.classList.toggle('on', x === b));
      $('[name=kind]', dlg).value = b.dataset.k;
      $('.cat-field', dlg).hidden = b.dataset.k === 'income';
      $('.field span', dlg).textContent = b.dataset.k === 'income' ? 'Source' : 'Title';
    }));
    const t = $('[name=title]', dlg);
    const ci = $('[name=category]', dlg), cic = $('.cat-field .cat-ic', dlg);
    setCat(ci, cic, inc ? 'other' : e.category);
    catCombo(ci, cic, $('.cat-field .combo-btn', dlg));
    combo(t, {
      items: () => titleItems($('[name=kind]', dlg).value), max: 6,
      onPick: it => { t.value = it.label; if (it.cat && !ci.dataset.touched) setCat(ci, cic, it.cat); $('[name=amount]', dlg).focus(); },
    });
    t.addEventListener('input', () => { const g = guessCategory(t.value); if (g && isNew && !ci.dataset.touched) setCat(ci, cic, g); });
    const d = $('[data-dlgdel]', dlg);
    if (d) d.addEventListener('click', () => { dlg.close(); del(+d.dataset.dlgdel); });
  }

  const actions = {
    budget() {
      openDialog(`<form class="dlg"><h3>Monthly budget</h3>
        <p class="muted" style="margin:0">Set how much you want to spend at most each month. Hisab warns you on days you overspend and shows what is left. Use 0 to turn it off.</p>
        <label class="field"><span>Budget (${CUR})</span><input name="budget" inputmode="decimal" value="${state.budget || ''}" autofocus placeholder="e.g. 60000"></label>
        <div class="dlg-actions"><div class="r"><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn primary">Save</button></div></div></form>`,
        async fd => { const b = parseAmount(fd.get('budget') || '0') || 0; await api('budget', { budget: b }); toast(b ? 'Budget set to ' + money(b) : 'Budget turned off'); await load(); return true; });
    },
    async copyIncome() {
      const prevM = shiftMonth(state.month, -1);
      if (!confirm(`Copy every income from ${monthName(prevM)} into ${monthName(state.month)}?`)) return;
      try { const d = await api('copy_income', { to: state.month }); toast(d.copied ? `Copied ${d.copied} income entr${d.copied > 1 ? 'ies' : 'y'}` : 'Nothing to copy from last month'); load(); } catch (e) { toast(e.message, { err: true }); }
    },
    csv() { download('export'); },
    backup() { download('backup'); },
    import() { $('#importFile').click(); },
    shortcuts() {
      openDialog(`<form class="dlg"><h3>Keyboard shortcuts</h3><div class="kbd-list">
        <kbd>N</kbd><span>Add an expense (focus quick add)</span><kbd>I</kbd><span>Add income</span><kbd>/</kbd><span>Search</span>
        <kbd>←</kbd><span>Previous month</span><kbd>→</kbd><span>Next month</span><kbd>T</kbd><span>Jump to this month</span><kbd>Esc</kbd><span>Close / clear</span></div>
        <p class="muted small" style="margin:0">Tip: type “lunch 250” in one go. Amounts can be maths too, like “120+80”, and Bangla digits work (২৫০).</p>
        <div class="dlg-actions"><div class="r"><button class="btn primary" value="cancel">Got it</button></div></div></form>`, async () => true);
    },
    async logout() { try { await api('logout'); } catch (e) {} location.reload(); },
  };
  function download(action) {
    const f = $('#dlForm');
    f.action = 'api.php?a=' + action;
    f.csrf.value = BOOT.csrf; f.m.value = state.month;
    f.submit();
  }

  $('#importFile').addEventListener('change', async ev => {
    const f = ev.target.files[0]; ev.target.value = '';
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.app !== 'hisab') throw new Error('Not a Hisab backup file');
      const replace = confirm(`Backup has ${data.entries.length} entries.\n\nOK = replace ALL current data with the backup\nCancel = add them to what you have`);
      const d = await api('import', { ...data, replace });
      toast(`Imported ${d.imported} entries`); load();
    } catch (e) { toast(e.message, { err: true }); }
  });

  document.addEventListener('keydown', ev => {
    if (dlg.open) return;
    const typing = ev.target.matches('input, textarea, select');
    if (ev.key === 'Escape') {
      if (typing) { ev.target.blur(); if (ev.target.id === 'search') { ev.target.value = ''; state.query = ''; render(); } }
      $('#menu').hidden = true; return;
    }
    if (typing || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const k = ev.key.toLowerCase();
    if (k === 'n') { ev.preventDefault(); innerWidth <= 900 ? openEdit(null) : $('#qTitle').focus(); }
    else if (k === 'i') { ev.preventDefault(); $('#iTitle').focus(); }
    else if (k === '/') { ev.preventDefault(); $('#search').focus(); }
    else if (k === 't') goMonth(today.slice(0, 7));
    else if (ev.key === 'ArrowLeft') goMonth(shiftMonth(state.month, -1));
    else if (ev.key === 'ArrowRight') goMonth(shiftMonth(state.month, 1));
  });

  // ---------- Toast ----------
  function toast(msg, { err = false, action, onAction, ms = 4200 } = {}) {
    const t = document.createElement('div');
    t.className = 'toast' + (err ? ' err' : '');
    t.innerHTML = `<span>${esc(msg)}</span>`;
    if (action) {
      const b = document.createElement('button'); b.textContent = action;
      b.onclick = () => { t.remove(); onAction(); }; t.appendChild(b); ms = 7000;
    }
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  // ---------- Boot / login ----------
  function showLogin(msg) {
    document.body.className = 'is-login';
    const e = $('#loginErr');
    e.hidden = !msg; e.textContent = msg || '';
    setTimeout(() => { const p = $('#loginForm [name=password]'); if (p) p.focus(); }, 50);
  }
  let started = false;
  function startApp() {
    document.body.className = 'is-app';
    if (started) return load();
    started = true;
    // Staggered entrance for the main blocks.
    $$('.stats, .quick, .chips, .list-card, .insights, .income-card, .summary').forEach((el, i) => { el.classList.add('reveal'); el.style.setProperty('--i', i); });
    $('.q-amt .cur').textContent = CUR;
    setCat($('#qCat'), $('#qCatIc'), 'food');
    load();
    // Refresh when the tab comes back (e.g. added from phone).
    document.addEventListener('visibilitychange', () => { if (!document.hidden && document.body.classList.contains('is-app')) load(state.month, { quiet: true }); });
  }
  $('#loginForm').addEventListener('submit', async ev => {
    ev.preventDefault();
    const f = ev.target, btn = $('button[type=submit]', f);
    btn.disabled = true;
    try {
      const d = await api('login', { username: f.username.value.trim(), password: f.password.value, remember: f.remember.checked });
      BOOT.csrf = d.csrf; f.password.value = '';
      startApp();
    } catch (e) { showLogin(e.message); }
    btn.disabled = false;
  });
  (async () => {
    try {
      const s = await api('session');
      BOOT = { ...BOOT, ...s }; CUR = s.currency || CUR; today = s.today;
      state.month = today.slice(0, 7);
      s.logged ? startApp() : showLogin();
    } catch (e) { showLogin('Could not reach the server. Check your connection and reload.'); }
  })();
})();
