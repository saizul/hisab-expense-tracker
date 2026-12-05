<?php
// Hisab JSON API. All calls need a logged-in session; writes also need the CSRF token.
define('HISAB', 1);
require __DIR__ . '/lib/bootstrap.php';
no_cache();

function out($data, int $code = 200): void {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function fail(string $msg, int $code = 400): void { out(['error' => $msg], $code); }

// Every call is POST: the site sits behind a CDN that caches GET responses,
// and POST responses are never cached, so private data can never leak into a cache.
$a = $_GET['a'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
if ($method !== 'POST') fail('POST only', 405);
start_session();
$ctype = $_SERVER['CONTENT_TYPE'] ?? '';
if (str_starts_with($ctype, 'application/json')) {
    $body = json_decode(file_get_contents('php://input') ?: '[]', true) ?: [];
    $tok = $_SERVER['HTTP_X_CSRF'] ?? '';
} else {
    $body = $_POST; // plain form posts (file downloads)
    $tok = (string)($_POST['csrf'] ?? '');
}

if ($a === 'session') {
    // Starts the session (sets the cookie) and hands the page its CSRF token.
    out(['logged' => is_logged_in(), 'csrf' => $_SESSION['csrf'], 'demo' => (bool)cfg('demo'),
         'currency' => cfg('currency'), 'app' => cfg('app_name'), 'today' => date('Y-m-d'),
         'user' => is_logged_in() ? cfg('username') : null]);
}
if (!hash_equals($_SESSION['csrf'], $tok)) fail('Session expired — reload the page', 403);
if ($a === 'login') {
    [$ok, $msg] = attempt_login(trim((string)($body['username'] ?? '')), (string)($body['password'] ?? ''));
    if (!$ok) fail($msg, 401);
    if (empty($body['remember'])) {
        // Not remembered: turn the session cookie into a browser-session cookie.
        $p = session_get_cookie_params();
        setcookie(session_name(), session_id(), ['expires' => 0, 'path' => $p['path'], 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);
    }
    out(['ok' => true, 'csrf' => $_SESSION['csrf']]);
}
if (!is_logged_in()) fail('Not logged in', 401);
session_write_close();
$_GET['m'] = $body['m'] ?? $_GET['m'] ?? null;

function valid_month(string $m): string {
    if (!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $m)) fail('Bad month');
    return $m;
}
function valid_date(string $d): string {
    $dt = DateTime::createFromFormat('Y-m-d', $d);
    if (!$dt || $dt->format('Y-m-d') !== $d) fail('Bad date');
    return $d;
}
function clean_entry(array $e): array {
    $kind = $e['kind'] ?? '';
    if (!in_array($kind, ['expense', 'income'], true)) fail('Bad kind');
    $title = trim(preg_replace('/\s+/u', ' ', (string)($e['title'] ?? '')));
    if ($title === '' || mb_strlen($title) > 120) fail('Title is required (max 120 characters)');
    $amount = round((float)($e['amount'] ?? 0), 2);
    if ($amount <= 0 || $amount > 1e10) fail('Amount must be more than 0');
    // Built-in categories are short ids (food, transport...); custom ones are kept as typed.
    $cat = mb_substr(trim(preg_replace('/[\x00-\x1F<>]+|\s+/u', ' ', (string)($e['category'] ?? ''))), 0, 40);
    if ($kind === 'expense' && $cat === '') $cat = 'other';
    return [
        'kind' => $kind, 'title' => $title, 'amount' => $amount, 'category' => $kind === 'income' ? '' : $cat,
        'date' => valid_date((string)($e['date'] ?? '')), 'note' => mb_substr(trim((string)($e['note'] ?? '')), 0, 500),
    ];
}
function month_rows(string $m): array {
    $st = db()->prepare("SELECT id, kind, title, amount, category, date, note FROM entries WHERE substr(date,1,7) = ? ORDER BY date DESC, id DESC");
    $st->execute([$m]);
    $rows = $st->fetchAll();
    foreach ($rows as &$r) { $r['id'] = (int)$r['id']; $r['amount'] = (float)$r['amount']; }
    return $rows;
}

switch ($a) {
case 'month': {
    $m = valid_month((string)($_GET['m'] ?? date('Y-m')));
    $rows = month_rows($m);
    // Six-month trend ending at this month.
    $end = new DateTimeImmutable($m . '-01');
    $trend = [];
    $st = db()->prepare("SELECT kind, SUM(amount) s FROM entries WHERE substr(date,1,7) = ? GROUP BY kind");
    for ($i = 5; $i >= 0; $i--) {
        $mm = $end->modify("-$i month")->format('Y-m');
        $st->execute([$mm]);
        $t = ['m' => $mm, 'income' => 0, 'expense' => 0];
        foreach ($st->fetchAll() as $r) $t[$r['kind']] = (float)$r['s'];
        $trend[] = $t;
    }
    // Title memory for autocomplete: most used titles with their latest category.
    $sug = db()->query("SELECT kind, title, category, COUNT(*) n, MAX(date) last FROM entries GROUP BY kind, lower(title) ORDER BY n DESC, last DESC LIMIT 400")->fetchAll();
    out([
        'month' => $m, 'entries' => $rows, 'trend' => $trend,
        'budget' => (float)setting('budget', '0'),
        'suggest' => array_map(fn($r) => ['k' => $r['kind'], 't' => $r['title'], 'c' => $r['category'], 'n' => (int)$r['n']], $sug),
    ]);
}
case 'save': {
    $e = clean_entry($body);
    $id = (int)($body['id'] ?? 0);
    if ($id > 0) {
        $st = db()->prepare("UPDATE entries SET kind=?, title=?, amount=?, category=?, date=?, note=?, updated_at=datetime('now') WHERE id=?");
        $st->execute([$e['kind'], $e['title'], $e['amount'], $e['category'], $e['date'], $e['note'], $id]);
        if (!$st->rowCount()) fail('Entry not found', 404);
    } else {
        db()->prepare('INSERT INTO entries(kind, title, amount, category, date, note) VALUES(?,?,?,?,?,?)')
            ->execute([$e['kind'], $e['title'], $e['amount'], $e['category'], $e['date'], $e['note']]);
        $id = (int)db()->lastInsertId();
    }
    out(['ok' => true, 'entry' => ['id' => $id] + $e]);
}
case 'delete': {
    $id = (int)($body['id'] ?? 0);
    $st = db()->prepare('SELECT id, kind, title, amount, category, date, note FROM entries WHERE id = ?');
    $st->execute([$id]);
    $row = $st->fetch();
    if (!$row) fail('Entry not found', 404);
    db()->prepare('DELETE FROM entries WHERE id = ?')->execute([$id]);
    out(['ok' => true, 'deleted' => $row]);
}
case 'budget': {
    $b = max(0, round((float)($body['budget'] ?? 0)));
    set_setting('budget', (string)$b);
    out(['ok' => true, 'budget' => $b]);
}
case 'copy_income': {
    // Copy every income of the previous month into this month (same day, capped to month length).
    $to = valid_month((string)($body['to'] ?? ''));
    $from = (new DateTimeImmutable($to . '-01'))->modify('-1 month')->format('Y-m');
    $days = (int)(new DateTimeImmutable($to . '-01'))->format('t');
    $n = 0;
    $ins = db()->prepare("INSERT INTO entries(kind, title, amount, category, date, note) VALUES('income',?,?,'',?,?)");
    foreach (month_rows($from) as $r) {
        if ($r['kind'] !== 'income') continue;
        $d = min((int)substr($r['date'], 8, 2), $days);
        $ins->execute([$r['title'], $r['amount'], $to . '-' . sprintf('%02d', $d), $r['note']]);
        $n++;
    }
    out(['ok' => true, 'copied' => $n]);
}
case 'export': {
    $m = valid_month((string)($_GET['m'] ?? date('Y-m')));
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="hisab-' . $m . '.csv"');
    $f = fopen('php://output', 'w');
    fwrite($f, "\xEF\xBB\xBF"); // BOM so Excel reads UTF-8 (Bangla) correctly
    fputcsv($f, ['Date', 'Type', 'Title', 'Category', 'Amount', 'Note'], ',', '"', '');
    foreach (array_reverse(month_rows($m)) as $r) {
        fputcsv($f, [$r['date'], $r['kind'], $r['title'], $r['category'], $r['amount'], $r['note']], ',', '"', '');
    }
    exit;
}
case 'backup': {
    header('Content-Type: application/json; charset=utf-8');
    header('Content-Disposition: attachment; filename="hisab-backup-' . date('Y-m-d') . '.json"');
    $rows = db()->query('SELECT kind, title, amount, category, date, note FROM entries ORDER BY date, id')->fetchAll();
    echo json_encode(['app' => 'hisab', 'version' => 1, 'exported_at' => date('c'),
        'budget' => (float)setting('budget', '0'), 'entries' => $rows], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    exit;
}
case 'import': {
    if (($body['app'] ?? '') !== 'hisab' || !is_array($body['entries'] ?? null)) fail('Not a Hisab backup file');
    $pdo = db();
    $pdo->beginTransaction();
    if (!empty($body['replace'])) $pdo->exec('DELETE FROM entries');
    $ins = $pdo->prepare('INSERT INTO entries(kind, title, amount, category, date, note) VALUES(?,?,?,?,?,?)');
    $n = 0;
    foreach ($body['entries'] as $e) {
        $c = clean_entry((array)$e);
        $ins->execute([$c['kind'], $c['title'], $c['amount'], $c['category'], $c['date'], $c['note']]);
        $n++;
    }
    if (isset($body['budget'])) set_setting('budget', (string)max(0, (float)$body['budget']));
    $pdo->commit();
    out(['ok' => true, 'imported' => $n]);
}
case 'logout': {
    session_start();
    $_SESSION = [];
    session_destroy();
    out(['ok' => true]);
}
default:
    fail('Unknown action', 404);
}
