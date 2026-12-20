// Кроссплатформенная замена `NEWS_MODE=... node server.js`: в cmd и PowerShell такой синтаксис не работает.
process.env.NEWS_MODE = process.argv[2] ?? 'live';
await import('../server.js');
