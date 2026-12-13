# Webaa İndirici

Herkese açık TikTok, Instagram, Facebook, X, YouTube ve Pinterest bağlantılarını indiren küçük sunucu.
İndirme mantığı [opgbl/botstickers](https://github.com/opgbl/botstickers) projesinden uyarlanmıştır (MIT).

## Termux (telefonda)
    pkg install nodejs ffmpeg python
    pip install -U "yt-dlp[default]" instaloader
    API_KEY=gizli-bir-sifre node server.js

## Sunucuda (Docker destekleyen bir hizmet: Render, Railway, VPS...)
Depoyu bağla, Dockerfile ile kur, `API_KEY` ortam değişkenini ekle.

## Kullanım
    GET /indir?url=BAĞLANTI&key=API_KEY
    GET /saglik

Hata olursa `{"hata": "..."}` döner.
Ayarlar: `PORT`, `API_KEY`, `MAX_MB` (200), `MAX_SECONDS` (600), `MAX_JOBS` (2).

İndirme hata vermeye başlarsa önce yt-dlp'yi güncelle.
Yalnızca indirme hakkın olan içerikleri indir.
