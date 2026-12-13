'use strict';
// Video/görsel indirme: opgbl/botstickers utils/linkMedia.js dosyasından uyarlandı (MIT, bkz. LICENSE).
// TikTok, Facebook, X, YouTube, Pinterest: yt-dlp · Instagram: instaloader
const { execFile } = require('child_process');
const fsp = require('fs/promises');
const path = require('path');

const MAX_MB = Number(process.env.MAX_MB) || 200;
const MAX_BYTES = MAX_MB * 1024 * 1024;
const MAX_SECONDS = Number(process.env.MAX_SECONDS) || 600;
const TIMEOUT_MS = 4 * 60 * 1000;
const YTDLP = process.env.YTDLP_PATH || 'yt-dlp';
const INSTALOADER = process.env.INSTALOADER_PATH || 'instaloader';

const HOSTS = ['tiktok.com', 'facebook.com', 'fb.com', 'fb.watch', 'x.com', 'twitter.com', 'youtube.com', 'youtu.be', 'youtube-nocookie.com'];
const IG_HOSTS = ['instagram.com', 'instagr.am'];
const PIN_HOSTS = ['com', 'fr', 'de', 'ch', 'jp', 'cl', 'ca', 'it', 'co.uk', 'nz', 'ru', 'com.au', 'at', 'pt', 'co.kr', 'es',
  'com.mx', 'dk', 'ph', 'th', 'com.uy', 'co', 'nl', 'info', 'kr', 'ie', 'vn', 'com.vn', 'ec', 'mx', 'in',
  'pe', 'co.at', 'hu', 'co.in', 'co.nz', 'id', 'com.ec', 'com.py', 'tw', 'be', 'uk', 'com.bo', 'com.pe'].map((t) => `pinterest.${t}`);
const PIN_PATH = /\/pin\/(?:[\w-]+--)?\d+/;
const IG_CODE = /\/(?:p|reels?|tv)\/([A-Za-z0-9_-]{5,})/;
const IMAGES = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif']);

const fail = (msg, status = 422) => Object.assign(new Error(msg), { userMsg: msg, status });

function host(url, list) {
  let h;
  try { h = new URL(url).hostname.toLowerCase(); } catch { return false; }
  return list.some((d) => h === d || h.endsWith(`.${d}`));
}
const allowed = (u) => /^https?:\/\//i.test(u) && (host(u, HOSTS) || host(u, IG_HOSTS) || host(u, PIN_HOSTS) || host(u, ['pin.it']));

function run(bin, args) {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) { err.stderr = String(stderr); err.stdout = String(stdout); return reject(err); }
      resolve(String(stdout));
    });
  });
}

function explain(err) {
  console.error(String(err.stderr || err.message).slice(-500));
  const m = String(err.stderr || '').toLowerCase();
  if (err.code === 'ENOENT') return fail('Sunucuda indirme programı kurulu değil.', 500);
  if (err.code === 101) return fail(`Video çok uzun ya da canlı yayın (en fazla ${Math.round(MAX_SECONDS / 60)} dakika).`);
  if (err.killed) return fail('İndirme çok uzun sürdü.', 504);
  if (m.includes('max-filesize') || m.includes('larger than max')) return fail(`Dosya ${MAX_MB} MB sınırını aşıyor.`);
  if (m.includes('429') || m.includes('403') || m.includes('confirm you')) return fail('Site şu an indirmeyi engelliyor. Biraz sonra tekrar dene.', 429);
  if (m.includes('private') || m.includes('login') || m.includes('cookies')) return fail('İçerik gizli ya da giriş istiyor. Herkese açık bir bağlantı kullan.');
  return fail('İndirilemedi. Bağlantının herkese açık olduğundan emin ol.');
}

async function finalUrl(url) {
  try { return (await fetch(url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(15000) })).url; } catch { return url; }
}

async function instagram(url, dir) {
  if (/\/stories\//i.test(new URL(url).pathname)) throw fail('Hikâyeler giriş istediği için indirilemiyor.');
  let m = new URL(url).pathname.match(IG_CODE);
  if (!m && new URL(url).pathname.startsWith('/share/')) m = new URL(await finalUrl(url)).pathname.match(IG_CODE);
  if (!m) throw fail('Bu bir Instagram gönderisi ya da reel bağlantısı değil.');
  try {
    await run(INSTALOADER, ['--quiet', '--no-metadata-json', '--no-captions', '--no-video-thumbnails', '--no-compress-json',
      '--slide', '1', '--max-connection-attempts', '2', '--request-timeout', '30',
      '--dirname-pattern', dir, '--filename-pattern', 'post', '--', `-${m[1]}`]);
  } catch (err) { throw explain(err); }
  const names = await fsp.readdir(dir);
  const name = names.find((n) => n.endsWith('.mp4')) || names.find((n) => IMAGES.has(path.extname(n).slice(1).toLowerCase()));
  if (!name) throw fail('İndirilemedi.');
  return path.join(dir, name);
}

async function pinImage(imageUrl, dir) {
  if (!imageUrl || !host(imageUrl, ['pinimg.com'])) throw fail('Pinterest pini indirilemedi.');
  let ext = path.extname(new URL(imageUrl).pathname).slice(1).toLowerCase();
  if (!IMAGES.has(ext)) ext = 'jpg';
  const res = await fetch(imageUrl, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw fail('Pinterest görseli indirilemedi.');
  const file = path.join(dir, `media.${ext}`);
  await fsp.writeFile(file, Buffer.from(await res.arrayBuffer()));
  return file;
}

/** Bağlantıyı verilen boş klasöre indirir, dosya yolunu döndürür. */
async function download(url, dir) {
  if (!allowed(url)) throw fail('Desteklenen siteler: TikTok, Instagram, Facebook, X, YouTube, Pinterest.', 400);
  if (host(url, IG_HOSTS)) return checkSize(await instagram(url, dir));
  if (host(url, ['pin.it'])) url = await finalUrl(url);
  const pin = host(url, PIN_HOSTS);
  if (pin && !PIN_PATH.test(new URL(url).pathname)) throw fail('Bu bir Pinterest pini değil.');
  const args = ['--no-playlist', '--no-warnings', '--no-progress',
    '-f', 'b/bv*+ba/bv*', '-S', 'res:720,ext:mp4', '--merge-output-format', 'mp4', '-N', '4',
    '--max-filesize', `${MAX_MB}M`, '--break-match-filters', `duration <=? ${MAX_SECONDS} & !is_live`,
    '-o', path.join(dir, 'media.%(ext)s'),
    ...(pin ? ['--ignore-no-formats-error', '--print', '%(thumbnails.-1.url)s'] : []),
    '--print', 'after_move:filepath', '--no-simulate', '--', url];
  let out;
  try {
    out = await run(YTDLP, args);
  } catch (err) {
    if (pin && /no video formats/i.test(err.stderr)) return checkSize(await pinImage(err.stdout.trim().split('\n').pop(), dir));
    throw explain(err);
  }
  const file = out.trim().split('\n').pop();
  if (!file || !path.resolve(file).startsWith(path.resolve(dir) + path.sep)) {
    if (pin) return checkSize(await pinImage(file, dir));
    throw fail(`Dosya ${MAX_MB} MB sınırını aşıyor.`);
  }
  return checkSize(file);
}

async function checkSize(file) {
  if ((await fsp.stat(file)).size > MAX_BYTES) throw fail(`Dosya ${MAX_MB} MB sınırını aşıyor.`);
  return file;
}

module.exports = { download, allowed };
