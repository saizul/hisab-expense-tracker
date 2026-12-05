<?php
// Demo data: six months of realistic Dhaka daily-life expenses and incomes,
// generated relative to today so the demo always looks current.
if (!defined('HISAB')) { http_response_code(404); exit; }

function hisab_seed_demo(PDO $pdo): void {
    mt_srand(4207);
    $pdo->exec('DELETE FROM entries; DELETE FROM settings;');
    $ins = $pdo->prepare('INSERT INTO entries(kind, title, amount, category, date, note) VALUES(?,?,?,?,?,?)');

    $daily = [
        ['Breakfast', 'food', 60, 140], ['Lunch', 'food', 120, 320], ['Tea & snacks', 'food', 30, 90],
        ['Rickshaw', 'transport', 40, 120], ['CNG ride', 'transport', 150, 380], ['Uber', 'transport', 220, 520],
        ['Metro rail', 'transport', 40, 100], ['Dinner out', 'food', 350, 900], ['Grocery (Shwapno)', 'grocery', 600, 2400],
        ['Vegetables & fish', 'grocery', 300, 1100], ['Coffee', 'food', 180, 380], ['Pharmacy', 'health', 120, 900],
    ];
    $monthly = [
        [1, 'House rent', 'rent', 18000], [3, 'Electricity bill (DESCO)', 'bills', 1850], [4, 'Internet (Link3)', 'bills', 1200],
        [5, 'Gas bill', 'bills', 1080], [6, 'Mobile recharge', 'mobile', 499], [8, 'Send money to family', 'family', 8000],
        [12, 'Gym membership', 'health', 2500], [15, 'Netflix + Spotify', 'fun', 980], [20, 'Maid salary', 'family', 4000],
    ];
    $extras = [
        ['New shirt (Aarong)', 'shopping', 1890], ['Daraz order — headphones', 'shopping', 2450], ['Movie at Star Cineplex', 'fun', 900],
        ['Doctor visit', 'health', 1000], ['Online course', 'education', 1500], ['Gift for friend', 'shopping', 1200],
        ['Haircut', 'personal', 300], ['Books (Rokomari)', 'education', 860], ['Weekend trip — Sajek', 'fun', 6500],
        ['Shoes (Bata)', 'shopping', 2990], ['Laundry', 'personal', 450], ['Zakat / donation', 'family', 2000],
    ];
    $incomes = [
        [1, 'Salary — Office', 85000], [3, 'Freelance — Upwork client', 0], [18, 'Website project payment', 0], [25, 'YouTube / AdSense', 0],
    ];

    $today = new DateTimeImmutable('today');
    for ($back = 5; $back >= 0; $back--) {
        $m = $today->modify('first day of this month')->modify("-$back month");
        $days = (int)$m->format('t');
        $last = $back === 0 ? (int)$today->format('j') : $days;
        foreach ($monthly as [$d, $t, $c, $a]) {
            if ($d > $last) continue;
            $ins->execute(['expense', $t, $a, $c, $m->format('Y-m-') . sprintf('%02d', $d), '']);
        }
        for ($d = 1; $d <= $last; $d++) {
            $date = $m->format('Y-m-') . sprintf('%02d', $d);
            $n = mt_rand(2, 4);
            $picked = (array)array_rand($daily, $n);
            foreach ($picked as $i) {
                [$t, $c, $lo, $hi] = $daily[$i];
                $ins->execute(['expense', $t, round(mt_rand($lo, $hi) / 10) * 10, $c, $date, '']);
            }
            if (mt_rand(1, 9) === 1) {
                [$t, $c, $a] = $extras[array_rand($extras)];
                $ins->execute(['expense', $t, $a, $c, $date, '']);
            }
        }
        foreach ($incomes as $k => [$d, $t, $a]) {
            if ($d > $last) continue;
            if ($k > 0) {
                if ($back > 0 && mt_rand(1, 3) === 1) continue;
                $a = [0, 22000, 35000, 4200][$k] + mt_rand(-3, 6) * 1000;
                if ($k === 3) $a = mt_rand(28, 61) * 100;
            }
            $ins->execute(['income', $t, $a, '', $m->format('Y-m-') . sprintf('%02d', $d), '']);
        }
    }
    $pdo->prepare("INSERT INTO settings(k, v) VALUES('budget', '75000')")->execute();
    $pdo->prepare("INSERT INTO settings(k, v) VALUES('seeded_at', ?)")->execute([date('c')]);
}
