// Тестовый сервер: приложение на /, образцы файлов на /tdata/. node serve.js <папка_приложения> <порт>
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = process.argv[2], PORT = +process.argv[3], DATA = '/home/claude/samples';
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
global.LOG = [];
http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  const f = u.startsWith('/tdata/') ? path.join(DATA, u.slice(7)) : path.join(ROOT, u.replace(/\/$/, '/index.html'));
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); });
}).listen(PORT, () => console.log('serve', ROOT, PORT));
