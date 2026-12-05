<?php
// Hisab — shared bootstrap: config, database, session, auth helpers.
if (!defined('HISAB')) { http_response_code(404); exit; }

$cfgFile = __DIR__ . '/../config.php';
if (!is_file($cfgFile)) {
    http_response_code(500);
    exit('Missing config.php — copy config.sample.php to config.php and edit it.');
}
$CFG = require $cfgFile;
$CFG += [
    'app_name'      => 'Hisab',
    'username'      => 'admin',
    'password_hash' => '',
    'db_path'       => __DIR__ . '/../../data/hisab.sqlite',
    'demo'          => false,
    'currency'      => '৳',
    'timezone'      => 'Asia/Dhaka',
    'cookie_name'   => 'hisab_sid',
];
date_default_timezone_set($CFG['timezone']);

function cfg(string $k) { global $CFG; return $CFG[$k] ?? null; }

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $path = cfg('db_path');
    $dir = dirname($path);
    if (!is_dir($dir)) mkdir($dir, 0770, true);
    $fresh = !is_file($path);
    $pdo = new PDO('sqlite:' . $path, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $pdo->exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;');
    $pdo->exec("CREATE TABLE IF NOT EXISTS entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL CHECK (kind IN ('expense','income')),
        title TEXT NOT NULL,
        amount REAL NOT NULL CHECK (amount >= 0),
        category TEXT NOT NULL DEFAULT '',
        date TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_entries_date ON entries(date);
    CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS login_attempts (ip TEXT NOT NULL, ts INTEGER NOT NULL);");
    if (cfg('demo')) {
        // Demo installs re-seed themselves once a day (no cron needed).
        $st = $pdo->query("SELECT v FROM settings WHERE k = 'seeded_at'");
        $at = $st ? $st->fetchColumn() : false;
        if ($fresh || !$at || strtotime($at) < time() - 86400) {
            require_once __DIR__ . '/seed.php';
            $pdo->beginTransaction();
            hisab_seed_demo($pdo);
            $pdo->commit();
        }
    }
    return $pdo;
}

function setting(string $k, $default = null) {
    $st = db()->prepare('SELECT v FROM settings WHERE k = ?');
    $st->execute([$k]);
    $v = $st->fetchColumn();
    return $v === false ? $default : $v;
}
function set_setting(string $k, string $v): void {
    db()->prepare('INSERT INTO settings(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v')->execute([$k, $v]);
}

function start_session(): void {
    if (session_status() === PHP_SESSION_ACTIVE) return;
    $path = rtrim(dirname($_SERVER['SCRIPT_NAME']), '/') . '/';
    session_name(cfg('cookie_name'));
    session_set_cookie_params([
        'lifetime' => 60 * 60 * 24 * 30,
        'path'     => $path,
        'secure'   => true,
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    ini_set('session.gc_maxlifetime', (string)(60 * 60 * 24 * 30));
    ini_set('session.use_strict_mode', '1');
    // Keep sessions inside the app's data dir so they survive the system's short GC.
    $sdir = dirname(cfg('db_path')) . '/sessions';
    if (!is_dir($sdir)) mkdir($sdir, 0770, true);
    session_save_path($sdir);
    session_start();
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
}

function is_logged_in(): bool {
    start_session();
    return !empty($_SESSION['uid']) && $_SESSION['uid'] === cfg('username');
}

function client_ip(): string {
    return $_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['HTTP_X_REAL_IP'] ?? $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
}

/** Returns [ok, message]. Max 6 failed tries per IP per 15 minutes. */
function attempt_login(string $user, string $pass): array {
    $ip = client_ip();
    $since = time() - 900;
    $pdo = db();
    $pdo->prepare('DELETE FROM login_attempts WHERE ts < ?')->execute([time() - 86400]);
    $st = $pdo->prepare('SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND ts > ?');
    $st->execute([$ip, $since]);
    if ((int)$st->fetchColumn() >= 6) return [false, 'Too many attempts. Try again in 15 minutes.'];
    $ok = hash_equals((string)cfg('username'), $user) && password_verify($pass, (string)cfg('password_hash'));
    if (!$ok) {
        $pdo->prepare('INSERT INTO login_attempts(ip, ts) VALUES(?, ?)')->execute([$ip, time()]);
        usleep(400000);
        return [false, 'Wrong username or password.'];
    }
    $pdo->prepare('DELETE FROM login_attempts WHERE ip = ?')->execute([$ip]);
    start_session();
    session_regenerate_id(true);
    $_SESSION['uid'] = cfg('username');
    $_SESSION['csrf'] = bin2hex(random_bytes(16));
    return [true, ''];
}

function no_cache(): void {
    header('Cache-Control: no-store, private, max-age=0');
    header('X-Robots-Tag: noindex, nofollow');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: same-origin');
}

function h($s): string { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
