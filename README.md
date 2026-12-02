# Agentiv Tether

Follow-up client WhatsApp lewat [WAHA](https://waha.devlike.pro), dengan jeda acak, kuota harian, dan jam kirim. Dua jalur: **Manual** (tempel nomor + pesan) dan **Agent** (chat dengan AI untuk menyusun pesan per nomor).

Spesifikasi lengkap ada di [`docs/`](docs/): [prd](docs/prd.md) · [architecture](docs/architecture.md) · [schema](docs/schema.md) · [design](docs/design.md) · [acceptance](docs/acceptance.md).

## Jalankan (Docker)

```bash
cp .env.example .env          # isi APP_SECRET, WAHA_API_KEY, WAHA_HOOK_HMAC_KEY
docker compose up -d --build
```

Buka `http://localhost:3000` → login dengan `123456` → **Settings › Keamanan** ganti password → **Settings › WhatsApp** → Mulai sesi → scan QR → **Settings › Provider AI** → tambah provider + sync model.

Data (SQLite, upload, sesi WhatsApp) tersimpan di `./data`. Backup = salin folder itu saat container mati.

## Development

```bash
npm install
npm run dev        # butuh .env.local: APP_PASSWORD, APP_SECRET, WAHA_API_KEY, WAHA_HOOK_HMAC_KEY, WAHA_URL, DATA_DIR=./data
npm test           # unit test normalisasi nomor + gate jam/kuota
npm run db:generate  # setelah mengubah src/db/schema.ts
npm run rekam-panduan  # rekam ulang video tutorial (butuh Edge/Chrome + ffmpeg; pakai WAHA & LLM tiruan)
```
