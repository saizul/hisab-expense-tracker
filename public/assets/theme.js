// Light by default (matches saizul.com); dark only when the user picks it.
try { var t = localStorage.getItem('hisab-theme'); if (t) document.documentElement.dataset.theme = t; } catch (e) {}
