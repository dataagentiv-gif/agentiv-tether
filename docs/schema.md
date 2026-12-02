# Schema — Agentiv Tether

> **Sistem:** Agentiv Tether adalah web app single-user (di-dockerize) untuk mengirim pesan follow-up WhatsApp ke banyak client lewat WAHA, dengan jeda acak dan kuota harian.
> **Dokumen ini:** data yang disimpan: tabel SQLite, kolom, tipe, constraint, index, retensi. Ini sumber kebenaran untuk `src/db/schema.ts`.
> **Dokumen terkait:** [architecture.md](architecture.md) (payload API & kontrak antar komponen), [prd.md](prd.md) (aturan bisnis).

---

## 1. Umum

| Hal | Nilai |
|---|---|
| Engine | SQLite (`better-sqlite3`), file `${DATA_DIR}/tether.db`, WAL mode, `foreign_keys=ON` |
| ORM / migration | Drizzle, folder `src/db/migrations/` |
| Waktu | `INTEGER` unix ms (UTC). Konversi zona waktu hanya di `lib/settings` & UI |
| ID | `INTEGER PRIMARY KEY AUTOINCREMENT`, kecuali `agent_sessions.id` & `attachments.id` = ULID string berprefix (`ses_`, `att_`) karena tampil di URL |
| Tenant | Tidak ada (single-user, keputusan Jhon) |

## 2. Tabel

### `settings` (selalu 1 baris, `id = 1`)

| Kolom | Tipe | Default | Constraint |
|---|---|---|---|
| `id` | INTEGER PK | 1 | `CHECK (id = 1)` |
| `daily_limit` | INTEGER | 100 | `1..1000` |
| `min_delay_sec` | INTEGER | 30 | `>= 5` |
| `max_delay_sec` | INTEGER | 240 | `>= min_delay_sec`, `<= 3600` |
| `window_start` | TEXT | `'08:00'` | format `HH:MM` |
| `window_end` | TEXT | `'20:00'` | format `HH:MM`, boleh < start (lewat tengah malam). Sama dengan start = 24 jam |
| `timezone` | TEXT | `'Asia/Jakarta'` | IANA tz |
| `typing_enabled` | INTEGER (boolean) | 1 | simulasi "sedang mengetik…" sebelum kirim |
| `password_hash` | TEXT NULL | NULL | `scrypt$<salt>$<hash>`; NULL = pakai `APP_PASSWORD` env / `123456`. Tidak pernah dikirim ke client |
| `updated_at` | INTEGER | now | |

Baris di-seed di migration pertama.

### `providers`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | INTEGER PK | |
| `name` | TEXT NOT NULL | unique |
| `base_url` | TEXT NOT NULL | tanpa trailing `/`, mis. `https://openrouter.ai/api/v1` |
| `api_key_enc` | TEXT NOT NULL | AES-256-GCM base64 (lihat architecture §8) |
| `api_key_hint` | TEXT NOT NULL | `sk-or-...a1b2` |
| `created_at` | INTEGER | |

Preset (hanya mengisi form di UI, **tidak** di-seed ke DB):

| name | base_url |
|---|---|
| OpenRouter | `https://openrouter.ai/api/v1` |
| DeepSeek | `https://api.deepseek.com/v1` |
| OpenAI | `https://api.openai.com/v1` |
| Groq | `https://api.groq.com/openai/v1` |
| Together | `https://api.together.xyz/v1` |
| Custom | (kosong) |

### `models`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | INTEGER PK | |
| `provider_id` | INTEGER NOT NULL | FK → `providers.id` ON DELETE CASCADE |
| `model_id` | TEXT NOT NULL | string yang dikirim ke API, mis. `deepseek/deepseek-chat` |
| `source` | TEXT NOT NULL | `'sync'` \| `'manual'` |
| `created_at` | INTEGER | |

Unique `(provider_id, model_id)`. Sync models = insert-or-ignore (tidak menghapus model manual).

### `attachments`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | TEXT PK | `att_<ulid>` |
| `filename` | TEXT NOT NULL | nama asli (setelah konversi gambar: ext `.jpg`) |
| `mime` | TEXT NOT NULL | |
| `kind` | TEXT NOT NULL | `'image'` \| `'file'` |
| `size` | INTEGER NOT NULL | byte, `<= 16777216` |
| `path` | TEXT NOT NULL | relatif ke `DATA_DIR`, mis. `uploads/att_01JDX4Q1ZK.jpg` |
| `agent_session_id` | TEXT NULL | FK → `agent_sessions.id` ON DELETE SET NULL (diisi kalau diupload dari chat) |
| `created_at` | INTEGER | |

### `agent_sessions`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | TEXT PK | `ses_<ulid>` |
| `title` | TEXT NOT NULL | default `'Sesi baru'` |
| `status` | TEXT NOT NULL | `'active'` \| `'running'` \| `'closed'` |
| `provider_id` | INTEGER NULL | FK → `providers.id` ON DELETE SET NULL |
| `model_id` | INTEGER NULL | FK → `models.id` ON DELETE SET NULL |
| `draft_json` | TEXT NULL | format di architecture §9.4 |
| `campaign_id` | INTEGER NULL | FK → `campaigns.id`; unique (1 sesi = maks 1 kampanye) |
| `created_at` / `updated_at` | INTEGER | |

Index: `(updated_at DESC)` untuk sidebar.

### `agent_messages`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | INTEGER PK | |
| `session_id` | TEXT NOT NULL | FK → `agent_sessions.id` ON DELETE CASCADE |
| `role` | TEXT NOT NULL | `'user'` \| `'assistant'` \| `'tool'` \| `'report'` |
| `content` | TEXT NOT NULL | teks; untuk `report` = JSON (architecture §10.3) |
| `tool_calls_json` | TEXT NULL | `assistant` yang memanggil tool: array `tool_calls` format OpenAI |
| `tool_call_id` | TEXT NULL | untuk role `tool` |
| `attachment_id` | TEXT NULL | FK → `attachments.id` (pesan user yang menyertakan lampiran) |
| `created_at` | INTEGER | |

Index: `(session_id, id)`. Role `report` tidak dikirim ke LLM (sesi sudah `closed`).

### `campaigns`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | INTEGER PK | |
| `name` | TEXT NOT NULL | |
| `source` | TEXT NOT NULL | `'manual'` \| `'agent'` |
| `agent_session_id` | TEXT NULL | FK → `agent_sessions.id` ON DELETE SET NULL |
| `attachment_id` | TEXT NULL | FK → `attachments.id` |
| `status` | TEXT NOT NULL | `'queued'` \| `'running'` \| `'paused_user'` \| `'paused_quota'` \| `'paused_window'` \| `'paused_waha'` \| `'completed'` \| `'cancelled'` |
| `total` | INTEGER NOT NULL | jumlah item saat dibuat |
| `next_send_at` | INTEGER NULL | kapan item berikutnya boleh dikirim (durable jeda) |
| `created_at` | INTEGER | |
| `started_at` | INTEGER NULL | |
| `finished_at` | INTEGER NULL | |

Index: `(status, id)`. Invariant (dijaga di worker, bukan constraint): maksimal 1 baris dengan status `running`/`paused_*`.

### `campaign_items`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | INTEGER PK | |
| `campaign_id` | INTEGER NOT NULL | FK → `campaigns.id` ON DELETE CASCADE |
| `position` | INTEGER NOT NULL | urutan kirim, 0-based |
| `phone` | TEXT NOT NULL | sudah dinormalisasi, mis. `6281234567890` |
| `message` | TEXT NOT NULL | teks / caption |
| `status` | TEXT NOT NULL | `'pending'` \| `'sending'` \| `'sent'` \| `'delivered'` \| `'failed'` \| `'cancelled'` |
| `error` | TEXT NULL | kode di architecture §10.4 |
| `error_detail` | TEXT NULL | pesan mentah dari WAHA, maks 500 char |
| `waha_message_id` | TEXT NULL | |
| `sent_at` | INTEGER NULL | diisi hanya saat sukses kirim (dasar hitungan kuota) |
| `delivered_at` | INTEGER NULL | |

Unique `(campaign_id, phone)` → mencegah duplikat dalam 1 kampanye.
Index: `(campaign_id, status, position)` untuk worker, `(waha_message_id)` untuk webhook, `(sent_at)` untuk hitung kuota.

## 3. Relasi

```
providers 1─* models
providers 1─* agent_sessions *─1 models
agent_sessions 1─* agent_messages
agent_sessions 1─0..1 campaigns 1─* campaign_items
attachments 1─* campaigns
```

## 4. Retensi

| Data | Retensi |
|---|---|
| Semua tabel | Disimpan selamanya (tanpa auto-delete) |
| File `uploads/` | Disimpan selamanya |
| Sesi WAHA | `./data/waha` (dikelola WAHA) |

Hapus manual (F14): `DELETE campaigns` cascade ke `campaign_items`; `agent_sessions.campaign_id` di-set NULL oleh app sebelum delete. `DELETE agent_sessions` cascade ke `agent_messages`; `campaigns.agent_session_id` → NULL. File lampiran tidak ikut dihapus.

Backup = salin folder `./data` saat container mati (atau `sqlite3 tether.db ".backup backup.db"` saat hidup).
