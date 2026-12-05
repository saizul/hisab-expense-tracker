<?php
define('HISAB', 1);
require __DIR__ . '/lib/bootstrap.php';
no_cache();
header("Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; frame-src 'self'");
// This page is a static shell (identical for every visitor, safe for CDN caching).
// Login state and all data are fetched by assets/app.js through POST calls to api.php.
$V = '1.3.0';
$demo = (bool)cfg('demo');
$app = cfg('app_name');
?><!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#f5f5f7">
<title><?= h($app) ?><?= $demo ? ' · Live demo' : '' ?> — Daily expense tracker</title>
<meta name="description" content="Hisab — a calm, private daily expense and income tracker with a live monthly balance.">
<link rel="icon" href="assets/icon.svg" type="image/svg+xml">
<link rel="manifest" href="assets/manifest.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/app.css?v=<?= $V ?>">
<script src="assets/theme.js?v=<?= $V ?>"></script>
</head>
<body class="is-loading">
<div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div>
<main class="login" id="loginView">
  <section class="login-card glass">
    <div class="brand big"><span class="logo"><img src="assets/icon.svg" alt="" width="32" height="32"></span><span><?= h($app) ?><small>হিসাব · money, made calm</small></span></div>
    <h1>Welcome back</h1>
    <p class="muted">Sign in to see where this month's money went.</p>
    <?php if ($demo): ?>
      <div class="demo-hint"><b>Live demo</b> — username <code>admin</code>, password <code>admin</code>. Data resets every day.</div>
    <?php endif; ?>
    <div class="alert" role="alert" id="loginErr" hidden></div>
    <form method="post" autocomplete="on" class="login-form" id="loginForm">
      <label><span>Username</span><input name="username" autocomplete="username" required autofocus value="<?= $demo ? 'admin' : '' ?>"></label>
      <label><span>Password</span><input name="password" type="password" autocomplete="current-password" required></label>
      <label class="remember"><input type="checkbox" name="remember" checked> Keep me signed in on this device</label>
      <button class="btn primary wide" type="submit">Sign in <span aria-hidden="true">→</span></button>
    </form>
    <p class="fine">Private &amp; self-hosted. Built by <a href="https://saizul.com/" rel="noopener">Saizul Amin</a><?php if ($demo): ?> · <a href="https://github.com/saizul/hisab-expense-tracker" rel="noopener">Source on GitHub</a><?php endif; ?></p>
  </section>
</main>
<div id="appView">
<?php if ($demo): ?><div class="demo-bar">Live demo — play freely, everything resets daily. <a href="https://github.com/saizul/hisab-expense-tracker" rel="noopener">Get the source →</a></div><?php endif; ?>
<header class="top">
  <div class="brand"><span class="logo"><img src="assets/icon.svg" alt="" width="32" height="32"></span><span><?= h($app) ?></span></div>
  <div class="month-nav glass-pill">
    <button class="icon-btn" id="prevM" title="Previous month (←)" aria-label="Previous month"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
    <button id="monthLabel" class="month-label" title="Jump to current month">—</button>
    <button class="icon-btn" id="nextM" title="Next month (→)" aria-label="Next month"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>
  </div>
  <div class="top-actions">
    <label class="search glass-pill"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="search" placeholder="Search…  ( / )" aria-label="Search entries"></label>
    <button class="icon-btn glass-pill" id="themeBtn" title="Toggle theme" aria-label="Toggle theme"><svg viewBox="0 0 24 24"><path d="M21 13A9 9 0 1111 3a7 7 0 0010 10z"/></svg></button>
    <div class="menu-wrap">
      <button class="icon-btn glass-pill" id="menuBtn" aria-haspopup="true" aria-label="More"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg></button>
      <div class="menu glass" id="menu" hidden>
        <button data-act="budget">Set monthly budget</button>
        <button data-act="copyIncome">Copy last month's income</button>
        <button data-act="csv">Export this month (CSV)</button>
        <button data-act="backup">Download full backup (JSON)</button>
        <button data-act="import">Restore from backup…</button>
        <button data-act="shortcuts">Keyboard shortcuts</button>
        <hr><button data-act="logout" class="danger">Sign out</button>
      </div>
    </div>
  </div>
</header>

<main class="layout">
  <section class="col-left">
    <div class="stats" id="stats"></div>

    <form class="quick glass" id="quickAdd" autocomplete="off">
      <div class="q-title"><input id="qTitle" placeholder="What did you spend on?  e.g. “lunch 250”" required aria-label="Expense title"></div>
      <div class="q-amt"><span class="cur"></span><input id="qAmount" inputmode="decimal" placeholder="0" required aria-label="Amount"></div>
      <div class="combo-field q-cat"><span class="cat-ic" id="qCatIc" aria-hidden="true"></span><input id="qCat" placeholder="Category" aria-label="Category" autocomplete="off"><button type="button" class="combo-btn" id="qCatBtn" tabindex="-1" aria-label="Show all categories"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button></div>
      <input id="qDate" type="date" aria-label="Date">
      <button class="btn primary" type="submit" title="Add (Enter)"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg><span>Add</span></button>
    </form>
    <div class="chips" id="catChips"></div>

    <div class="card glass list-card">
      <div class="card-head">
        <h2>Expenses <span class="count" id="expCount"></span></h2>
        <div class="seg" id="sortSeg"><button data-s="date" class="on">Latest</button><button data-s="amount">Biggest</button></div>
      </div>
      <div id="expList" class="day-list"></div>
    </div>

    <div class="card glass insights">
      <div class="card-head"><h2>Where it goes</h2><span class="muted small" id="catHint"></span></div>
      <div class="insight-grid">
        <div class="donut-wrap"><svg id="donut" viewBox="0 0 120 120"></svg><div class="donut-center" id="donutCenter"></div></div>
        <div class="cat-bars" id="catBars"></div>
      </div>
      <div class="card-head sub"><h3>Daily spending</h3><span class="muted small" id="dailyHint"></span></div>
      <div class="daily" id="daily"></div>
      <div class="card-head sub"><h3>Last 6 months</h3></div>
      <div class="trend" id="trend"></div>
    </div>
  </section>

  <aside class="col-right">
    <div class="sticky">
      <div class="card glass income-card">
        <div class="card-head"><h2>Income <span class="count" id="incCount"></span></h2></div>
        <form class="inc-add" id="incAdd" autocomplete="off">
          <input id="iTitle" placeholder="Source  e.g. Salary" required aria-label="Income source">
          <input id="iAmount" inputmode="decimal" placeholder="Amount" required aria-label="Income amount">
          <input id="iDate" type="date" aria-label="Income date">
          <button class="btn ghost" type="submit" aria-label="Add income"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>
        </form>
        <div id="incList" class="inc-list"></div>
      </div>

      <div class="card summary" id="summary">
        <div class="sum-row"><span>Total income</span><b id="sIncome" class="pos">—</b></div>
        <div class="sum-row"><span>Total expense</span><b id="sExpense" class="neg">—</b></div>
        <div class="sum-divider"></div>
        <div class="sum-balance"><span>Cash in hand</span><b id="sBalance">—</b></div>
        <div class="meter"><i id="sMeter"></i></div>
        <div class="sum-foot" id="sFoot"></div>
      </div>
    </div>
  </aside>
</main>

<nav class="mobile-sum" id="mobileSum" aria-label="Month summary"></nav>
<button class="fab" id="fab" aria-label="Add expense"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>

<dialog id="dlg" class="glass"></dialog>
<div class="toasts" id="toasts" aria-live="polite"></div>
<input type="file" id="importFile" accept="application/json" hidden>
</div>
<form id="dlForm" method="post" target="dlFrame" hidden><input type="hidden" name="csrf"><input type="hidden" name="m"></form>
<iframe name="dlFrame" hidden title="downloads"></iframe>
<script src="assets/app.js?v=<?= $V ?>"></script>
</body>
</html>
