# Hisab — calm daily expense tracker

**Hisab** (হিসাব, "the account") is a small, private, self-hosted money tracker for everyday life.
Write what you spent in the list on the left. Add where your money came from on the right. The sticky card under it always shows **total income, total expense and the cash you have left** for the month.

**Live demo:** <https://saizul.com/hisab-demo/> (username `admin`, password `admin`; the demo data resets every day)

![Hisab desktop](docs/desktop.png)

<p align="center"><img src="docs/mobile.jpg" alt="Hisab on a phone" width="320"></p>

## Features

**Daily use**
- Quick add in one line: type `lunch 250` and press Enter. The amount is split out automatically.
- Amounts can be simple sums (`120+80`), and Bangla digits work (`২৫০`).
- Hisab guesses the category from the title (English, Banglish or Bangla: *rickshaw, bazar, বিদ্যুৎ বিল*…) and learns from your own history.
- Type-ahead dropdowns for title, category and income source: type 1–2 letters and only the close matches appear, or tap the arrow to see the full list. You can also type a brand-new category or source and it is saved for next time.
- Expenses are grouped by day with a total for each day. Click any row to edit it; deletes can be undone.

**Income and balance**
- Income table per month (source + amount), with one click to copy last month's income.
- Sticky summary card: total income, total expense, cash in hand, budget meter, and "≈ X per day for the remaining N days".
- On phones the summary becomes a bar fixed at the bottom of the screen.

**Insights**
- Spent today, daily average, projected month-end (monthly bills are not multiplied by days) and savings rate.
- Category donut and bars, daily spending chart (days over budget turn red), 6-month income vs expense trend.
- Monthly budget with what is left.

**Comfort**
- Month navigation with smooth transitions, search, category filter, sort by biggest.
- Keyboard shortcuts: `N` new expense, `I` income, `/` search, `←` `→` months, `T` this month.
- Light (default) and dark theme with Apple-style liquid glass.
- Installable as an app on your phone (PWA).
- CSV export (opens in Excel with Bangla text intact) and full JSON backup / restore.

## Security

- Single user. The password is stored only as a bcrypt hash in `config.php`.
- Session cookie is `HttpOnly`, `Secure` and `SameSite=Strict`; every write needs a CSRF token.
- Six failed logins from one IP lock that IP out for 15 minutes.
- The API is POST-only. That keeps private data out of CDN caches (for example a Cloudflare "cache everything" rule), because CDNs do not cache POST responses.
- Strict Content-Security-Policy, `noindex`, no third-party scripts.
- Keep the SQLite database outside the public web folder (see `db_path`).

## Install

Requirements: PHP 8.1+ with `pdo_sqlite`. There is no build step and nothing else to install.

```bash
git clone https://github.com/saizul/hisab-expense-tracker.git
cd hisab-expense-tracker
cp public/config.sample.php public/config.php
php -r 'echo password_hash("your-password", PASSWORD_DEFAULT), "\n";'   # paste the hash into config.php
php -S 127.0.0.1:8080 -t public                                          # local test
```

To put it online, copy the contents of `public/` to any folder on your server (for example `example.com/hisab/`) and point `db_path` in `config.php` to a folder outside the web root that PHP can write to.

### Demo mode

Set `'demo' => true` in `config.php` to fill the app with six months of realistic sample data and show the demo banner. A demo install re-seeds itself every 24 hours. You can also reset it by hand:

```bash
php scripts/reset-demo.php /path/to/public
```

## Project layout

```
public/
  index.php            page shell (static, CDN-safe)
  api.php              JSON API (session, login, month, save, delete, budget, export, backup, import)
  lib/bootstrap.php    config, SQLite, sessions, auth
  lib/seed.php         demo data
  assets/              app.js, app.css, icons, PWA manifest
scripts/reset-demo.php
```

## License

MIT © [Saizul Amin](https://saizul.com/)
