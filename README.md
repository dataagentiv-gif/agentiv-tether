# Agentiv Tether

Follow-up client WhatsApp lewat [WAHA](https://waha.devlike.pro), dengan jeda acak, kuota harian, jam kirim, dan simulasi mengetik. Dua jalur: **Manual** (tempel nomor + pesan) dan **Agent** (chat dengan AI untuk menyusun pesan per nomor). Ada tutorial video di dalam aplikasi (tombol **▶ Cara pakai**).

Spesifikasi lengkap ada di [`docs/`](docs/): [prd](docs/prd.md) · [architecture](docs/architecture.md) · [schema](docs/schema.md) · [design](docs/design.md) · [acceptance](docs/acceptance.md).

## Pasang (Docker Hub)

Image: [`agentiv/tether`](https://hub.docker.com/r/agentiv/tether). Tidak perlu source code, cukup dua file:

```bash
mkdir tether && cd tether
curl -O https://raw.githubusercontent.com/dataagentiv-gif/agentiv-tether/main/docker-compose.yml
curl -o .env https://raw.githubusercontent.com/dataagentiv-gif/agentiv-tether/main/.env.example
# edit .env: isi APP_SECRET, WAHA_API_KEY, WAHA_HOOK_HMAC_KEY dengan string acak panjang
docker compose up -d
```

Buka `http://localhost:3000` → login dengan `123456` → **Settings › Keamanan** ganti password → **Settings › WhatsApp** → Mulai sesi → scan QR → **Settings › Provider AI** → tambah provider + sync model.

Data (SQLite, upload, sesi WhatsApp) tersimpan di `./data`. Backup = salin folder itu saat container mati.

**Update ke versi terbaru:**

```bash
docker compose pull && docker compose up -d
```

Kunci ke versi tertentu dengan `TETHER_VERSION=1.0.0` di `.env`.

## Development

```bash
npm install
npm run dev          # butuh .env.local: APP_SECRET, WAHA_API_KEY, WAHA_HOOK_HMAC_KEY, WAHA_URL, DATA_DIR=./data
npm test             # unit test normalisasi nomor, gate jam/kuota, durasi mengetik
npm run db:generate  # setelah mengubah src/db/schema.ts
npm run rekam-panduan  # rekam ulang video tutorial (butuh Edge/Chrome + ffmpeg; pakai WAHA & LLM tiruan)
```

Jalankan stack Docker dari source (bukan image Docker Hub):

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

## Rilis versi baru

1. Naikkan `version` di `package.json` (tampil di samping logo), commit, push.
2. Build & push image:

```bash
V=$(node -p "require('./package.json').version")
docker build -t agentiv/tether:$V -t agentiv/tether:latest .
docker push agentiv/tether:$V && docker push agentiv/tether:latest
```
