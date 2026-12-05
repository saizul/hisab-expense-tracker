<?php
// Re-seed a demo install with fresh sample data. Run from cron, e.g. daily:
//   0 4 * * *  php /path/to/public/../scripts/reset-demo.php /path/to/public
define('HISAB', 1);
$public = rtrim($argv[1] ?? (__DIR__ . '/../public'), '/');
chdir($public);
require $public . '/lib/bootstrap.php';
if (!cfg('demo')) { fwrite(STDERR, "Refusing: config 'demo' is false (this is not a demo install).\n"); exit(1); }
require_once $public . '/lib/seed.php';
$pdo = db();
hisab_seed_demo($pdo);
$n = $pdo->query('SELECT COUNT(*) FROM entries')->fetchColumn();
echo "Demo reset: $n entries\n";
