<?php
// Copy this file to config.php and edit it. config.php is git-ignored.
// Make a password hash with:  php -r 'echo password_hash("your-password", PASSWORD_DEFAULT), "\n";'
return [
    'app_name'      => 'Hisab',
    'username'      => 'admin',
    'password_hash' => '$2y$10$replace.this.with.your.own.hash.................',
    // Keep the database OUTSIDE the public web folder.
    'db_path'       => __DIR__ . '/../data/hisab.sqlite',
    // Demo mode: seeds realistic sample data on first run and shows the demo banner.
    'demo'          => false,
    'currency'      => '৳',
    'timezone'      => 'Asia/Dhaka',
    // Use a different cookie name for each install on the same domain.
    'cookie_name'   => 'hisab_sid',
];
