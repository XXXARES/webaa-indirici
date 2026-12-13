'use strict';
// GET /indir?url=<bağlantı>&key=<API_KEY>  → dosyayı döndürür. GET /saglik → çalışıyor mu.
const http = require('http');
const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const { download } = require('./indir');

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_KEY || '';
const MAX_JOBS = Number(process.env.MAX_JOBS) || 2;
const TYPES = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };
let jobs = 0;

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length');
  const u = new URL(req.url, 'http://x');
  if (req.method === 'GET' && u.pathname === '/saglik') return json(res, 200, { ok: true });
  if (req.method !== 'GET' || u.pathname !== '/indir') return json(res, 404, { hata: 'Bulunamadı.' });
  if (API_KEY && u.searchParams.get('key') !== API_KEY) return json(res, 401, { hata: 'Anahtar yanlış.' });
  if (jobs >= MAX_JOBS) return json(res, 503, { hata: 'Sunucu meşgul, biraz sonra dene.' });
  jobs++;
  let dir;
  try {
    dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'indir-'));
    const file = await download((u.searchParams.get('url') || '').trim(), dir);
    const ext = path.extname(file).slice(1).toLowerCase();
    res.writeHead(200, {
      'Content-Type': TYPES[ext] || 'application/octet-stream',
      'Content-Length': (await fsp.stat(file)).size,
      'Content-Disposition': `attachment; filename="webaa-${Date.now()}.${ext}"`,
    });
    await new Promise((done) => { const s = fs.createReadStream(file); s.on('error', () => res.destroy()); res.on('close', done); s.pipe(res); });
  } catch (err) {
    if (!err.userMsg) console.error(err);
    if (!res.headersSent) json(res, err.status || 500, { hata: err.userMsg || 'Sunucu hatası.' });
  } finally {
    jobs--;
    if (dir) await fsp.rm(dir, { recursive: true, force: true });
  }
}).listen(PORT, () => console.log(`İndirici hazır: http://localhost:${PORT}${API_KEY ? '' : '  (UYARI: API_KEY yok, herkes kullanabilir)'}`));
