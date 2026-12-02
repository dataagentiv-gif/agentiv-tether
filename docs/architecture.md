# Architecture — Agentiv Tether

> **Sistem:** Agentiv Tether adalah web app single-user (di-dockerize) untuk mengirim pesan follow-up WhatsApp ke banyak client lewat WAHA, dengan jeda acak dan kuota harian.
> **Dokumen ini:** stack, struktur repo, peta control flow, kontrak antar komponen (API route, tool LLM, payload WAHA), logika worker, deployment.
> **Dokumen terkait:** [prd.md](prd.md) (scope & aturan bisnis), [schema.md](schema.md) (tabel), [acceptance.md](acceptance.md), [design.md](design.md).

---

## 1. Stack

| Lapisan | Pilihan | Catatan |
|---|---|---|
| Framework | Next.js 15 (App Router, TypeScript, `output: "standalone"`) | UI + API route + worker dalam 1 proses Node |
| UI | Tailwind CSS v4 + shadcn/ui + lucide-react | Komponen referensi 21st.dev di [design.md](design.md) |
| DB | SQLite via `better-sqlite3` + Drizzle ORM (`drizzle-kit` untuk migration) | File `/data/tether.db`, `PRAGMA journal_mode=WAL` |
| LLM client | `openai` npm SDK dengan `baseURL` per provider | Semua provider OpenAI-compatible |
| Gambar | `sharp` | Konversi PNG/WebP → JPEG sebelum `sendImage` |
| Validasi | `zod` | Semua body API route & argumen tool LLM |
| Auth cookie | HMAC-SHA256 via Web Crypto (tanpa library) | Lihat §8 |
| WhatsApp | WAHA (`devlikeapro/waha:latest`, engine `GOWS`) | Sejak 2026.6.1 fitur Plus (media, multi-session) sudah masuk Core |

## 2. Peta control flow

| Komponen | Tangga | Pola tempelan | Sifat runtime |
|---|---|---|---|
| Mode Manual (parse → konfirmasi) | P1 workflow | — | — |
| Mode Agent (drafting) | **P2 agent loop**, 1 tool (`propose_campaign`), maks 4 iterasi per giliran user | — | State di DB (`agent_messages`), bukan memori |
| Layar Konfirmasi | P1 | — | **Durable pause** (menunggu klik user, draft disimpan di `agent_sessions.draft_json`) |
| Worker kirim | P1 workflow | — | **Durable** + **event-driven** (tick 5 detik, membaca `next_send_at` dari DB) |
| Webhook ack WAHA | P0 router (by `event`) | — | Event-driven |

Ringkas: *P1 backbone, drafting agent P2, durable pause di Konfirmasi, worker durable + event-driven.* LLM tidak pernah memegang proses kirim.

```
 Manual form ──┐
               ├─► Layar Konfirmasi ──(klik Konfirmasi)──► POST /api/campaigns ──► campaigns(queued)
 Agent chat ───┘        ▲                                                             │
   │ LLM tool call      │ draft_json                                                   ▼
   └─ propose_campaign ─┘                                          Worker (tick 5s) ──► WAHA sendText/Image/File
                                                                          ▲                  │
                                                       campaign_items ────┘    webhook message.ack
                                                                                             ▼
                                                                         POST /api/waha/webhook → status delivered
```

## 3. Struktur repo

```
agentiv-tether/
├─ docker-compose.yml
├─ Dockerfile
├─ .env.example
├─ drizzle.config.ts
├─ next.config.ts                     # output: "standalone"
├─ src/
│  ├─ instrumentation.ts              # register(): jalankan migrate + startWorker() (hanya NEXT_RUNTIME=nodejs)
│  ├─ middleware.ts                   # cek cookie auth, redirect ke /login
│  ├─ app/
│  │  ├─ login/page.tsx
│  │  ├─ (app)/layout.tsx             # sidebar + header status WA/kuota
│  │  ├─ (app)/page.tsx               # Beranda: pilih Manual / Agent + ringkasan
│  │  ├─ (app)/manual/page.tsx
│  │  ├─ (app)/agent/page.tsx         # redirect ke sesi aktif terakhir atau tombol "Sesi baru"
│  │  ├─ (app)/agent/[sessionId]/page.tsx
│  │  ├─ (app)/campaigns/page.tsx
│  │  ├─ (app)/campaigns/[id]/page.tsx
│  │  ├─ (app)/settings/page.tsx      # tab: WhatsApp | Pengiriman | Provider AI
│  │  └─ api/                          # lihat §5
│  ├─ components/
│  │  ├─ confirm-table.tsx            # Layar Konfirmasi (dipakai Manual & Agent)
│  │  ├─ chat/                         # thread, composer, model-picker, report-card
│  │  └─ ui/                           # shadcn
│  ├─ db/
│  │  ├─ client.ts                    # better-sqlite3 + drizzle, path dari DATA_DIR
│  │  ├─ schema.ts                    # sumber kebenaran: schema.md
│  │  └─ migrations/
│  ├─ worker/
│  │  ├─ loop.ts                      # startWorker(), tick()
│  │  ├─ gates.ts                     # isInWindow(), quotaLeft(), nextWindowOpen()
│  │  └─ gates.test.ts                # node:test, cek window & kuota lintas tengah malam
│  ├─ waha/
│  │  └─ client.ts                    # sessionStatus(), qr(), start(), logout(), checkExists(), send()
│  ├─ agent/
│  │  ├─ run.ts                       # runTurn(sessionId, userText) → stream
│  │  ├─ prompt.ts                    # system prompt
│  │  └─ tools.ts                     # propose_campaign: schema zod + handler
│  └─ lib/
│     ├─ phone.ts                     # normalizePhone()
│     ├─ phone.test.ts
│     ├─ crypto.ts                    # encrypt()/decrypt() AES-256-GCM
│     ├─ auth.ts                      # signSession()/verifySession()
│     └─ settings.ts                  # getSettings() (cache 5s)
└─ data/                              # volume: tether.db, uploads/
```

Aturan dependency: `worker/` dan `agent/` boleh import `db/`, `waha/`, `lib/`. `waha/` hanya import `lib/`. `app/` tidak memanggil WAHA langsung kecuali via `waha/client.ts`. `agent/` **tidak** import `worker/` (agent hanya menulis draft, tidak mengirim).

## 4. Environment

| Var | Contoh | Wajib |
|---|---|---|
| `APP_PASSWORD` | `ganti-ini-123` | Tidak. Password awal sebelum diganti di UI; kosong = `123456` |
| `APP_SECRET` | 32+ char acak | Ya (kunci cookie + enkripsi API key) |
| `DATA_DIR` | `/data` | Default `/data` |
| `WAHA_URL` | `http://waha:3000` | Default ini |
| `WAHA_API_KEY` | sama dengan env `WAHA_API_KEY` di service waha | Ya |
| `WAHA_HOOK_HMAC_KEY` | 32+ char acak | Ya |

Mengganti `APP_SECRET` membuat semua API key provider tidak bisa didekripsi → user harus input ulang. Tulis peringatan ini di `.env.example`.

## 5. API route (kontrak)

Semua route di bawah `/api/*` kecuali `/api/auth/login` dan `/api/waha/webhook` wajib cookie auth. Error selalu `{"error": "<kode>", "message": "<kalimat Indonesia untuk user>"}`.

| Method & path | Request | Response 200 |
|---|---|---|
| `POST /api/auth/login` | `{"password":"..."}` | set cookie `tether_session`; `{"ok":true}`. Salah → 401 `invalid_password` |
| `POST /api/auth/logout` | — | hapus cookie |
| `GET /api/status` | — | `{"waha":"WORKING","me":"6281234567890","quota":{"used":37,"limit":100},"window":{"open":true,"start":"08:00","end":"20:00"},"activeCampaignId":12}` |
| `GET /api/waha/qr` | — | `image/png` (proxy `GET {WAHA}/api/default/auth/qr?format=image`) |
| `POST /api/waha/session` | `{"action":"start"\|"logout"\|"restart"}` | `{"status":"STARTING"}` |
| `POST /api/waha/webhook` | payload WAHA (§7) | `{"ok":true}`. HMAC salah → 401 |
| `POST /api/parse` | `{"raw":"0812... \| Halo Pak..."}` | `{"items":[{"phone":"6281234567890","message":"Halo Pak..."}],"errors":[{"line":3,"raw":"abc","reason":"invalid_phone"}],"duplicates":["6281234567890"]}` |
| `POST /api/attachments` | `multipart/form-data` field `file` | `{"id":"att_01J...","filename":"proposal.pdf","mime":"application/pdf","kind":"file","size":482113}` |
| `POST /api/campaigns` | lihat contoh di bawah | `{"id":12,"status":"queued","total":3,"estimate":{"days":1,"finishAt":"2026-12-02T15:40:00+07:00"}}` |
| `GET /api/campaigns` | `?status=running` opsional | `[{"id":12,"name":"...","source":"agent","status":"running","counts":{...}}]` |
| `GET /api/campaigns/:id` | — | campaign + `items[]` |
| `DELETE /api/campaigns/:id` | — | `{"ok":true}`. Status `running`/`paused_*` → 409 `campaign_active` |
| `DELETE /api/agent/sessions/:id` | — | `{"ok":true}`. Status `running` → 409 `session_running` |
| `POST /api/campaigns/:id/action` | `{"action":"pause"\|"resume"\|"cancel"}` | `{"status":"paused_user"}` |
| `PUT /api/settings/password` | `{"current":"123456","next":"rahasia-baru"}` | `{"ok":true}`. Salah → 403 `wrong_password`; `next` = `123456` → 422 `weak_password` |
| `GET/PUT /api/settings` | PUT: `{"dailyLimit":100,"minDelaySec":30,"maxDelaySec":240,"windowStart":"08:00","windowEnd":"20:00","timezone":"Asia/Jakarta"}` | settings |
| `GET/POST /api/providers` | POST: `{"name":"OpenRouter","baseUrl":"https://openrouter.ai/api/v1","apiKey":"sk-or-..."}` | `[{"id":1,"name":"OpenRouter","baseUrl":"...","apiKeyHint":"sk-or-...a1b2","models":[...]}]` |
| `PUT/DELETE /api/providers/:id` | PUT: field yang berubah; `apiKey` kosong = tidak diubah | provider |
| `POST /api/providers/:id/sync-models` | — | `{"added":42,"models":[{"id":7,"modelId":"deepseek/deepseek-chat"}]}`. Gagal → 502 `models_endpoint_unavailable` |
| `POST /api/providers/:id/models` | `{"modelId":"deepseek-chat"}` | model |
| `DELETE /api/models/:id` | — | `{"ok":true}` |
| `POST /api/agent/sessions` | `{"providerId":1,"modelId":7}` | `{"id":"ses_01J...","status":"active"}` |
| `GET /api/agent/sessions` | — | daftar untuk sidebar: `[{"id","title","status","updatedAt"}]` |
| `GET /api/agent/sessions/:id` | — | sesi + `messages[]` + `draft` + `campaign` |
| `PATCH /api/agent/sessions/:id` | `{"providerId":2,"modelId":11}` | hanya saat `status="active"` |
| `POST /api/agent/sessions/:id/messages` | `{"text":"...","attachmentId":"att_..."}` | **SSE stream** (§9.3). Sesi bukan `active` → 409 `session_locked` |

Contoh `POST /api/campaigns`:

```json
{
  "source": "agent",
  "agentSessionId": "ses_01JDX4N8P2",
  "name": "Follow-up proposal Desember",
  "attachmentId": "att_01JDX4Q1ZK",
  "items": [
    { "phone": "6281234567890", "message": "Halo Pak Budi, mau follow-up proposal website yang saya kirim Senin kemarin. Ada pertanyaan yang bisa saya bantu?" },
    { "phone": "6285711112222", "message": "Halo Bu Sari, gimana kabar? Saya mau cek apakah penawaran paket SEO kemarin sudah sempat dibaca." }
  ]
}
```

Server **wajib** menjalankan ulang `normalizePhone` + dedupe pada `items` (jangan percaya client). Item invalid → 422 `invalid_items` dengan daftar baris. `name` kosong → default `"Kampanye <dd MMM yyyy HH:mm>"`.

## 6. Normalisasi nomor

`src/lib/phone.ts` → `normalizePhone(raw: string): string | null`

| Input | Output |
|---|---|
| `0812-3456-7890` | `6281234567890` |
| `+62 812 3456 7890` | `6281234567890` |
| `6281234567890` | `6281234567890` |
| `812345678901` (diawali 8) | `62812345678901` |
| `+1 415 555 0100` | `14155550100` (nomor non-62 dengan `+` diterima apa adanya) |
| `12345`, `abc`, kosong | `null` |

Aturan: buang semua selain digit dan `+` di depan → jika diawali `0` ganti jadi `62` → jika diawali `8` tambah `62` → panjang digit 10–15 → else `null`. chatId WAHA = `<hasil>@c.us`.

Cek terdaftar di WA dilakukan **worker saat mau kirim** (bukan saat parse, supaya parse 100 nomor tidak memanggil WAHA 100x): `GET {WAHA}/api/contacts/check-exists?phone=<nomor>&session=default` → `{"numberExists":false}` → item `failed`, `error="not_on_whatsapp"`, **tidak memakai kuota dan tidak memicu jeda**.

Parser baris Manual (`POST /api/parse`): satu baris = `nomor | pesan`. Pemisah `|` pertama saja (pesan boleh berisi `|`). Pesan multi-baris: baris yang **tidak** diawali pola nomor + `|` digabung ke pesan baris sebelumnya dengan `\n`. Pesan kosong → error `empty_message`.

## 7. Integrasi WAHA

### 7.1 Service

```yaml
# docker-compose.yml (potongan)
services:
  waha:
    image: devlikeapro/waha:latest
    restart: unless-stopped
    environment:
      WHATSAPP_DEFAULT_ENGINE: GOWS
      WAHA_API_KEY: ${WAHA_API_KEY}
      WHATSAPP_HOOK_URL: http://app:3000/api/waha/webhook
      WHATSAPP_HOOK_EVENTS: message.ack,session.status
      WHATSAPP_HOOK_HMAC_KEY: ${WAHA_HOOK_HMAC_KEY}
      WAHA_PRINT_QR: "false"
    volumes:
      - ./data/waha:/app/.sessions
    # tidak expose port ke host; hanya diakses app lewat network internal
  app:
    build: .
    restart: unless-stopped
    env_file: .env
    environment:
      WAHA_URL: http://waha:3000
      DATA_DIR: /data
    volumes:
      - ./data:/data
    ports:
      - "3000:3000"
    depends_on: [waha]
```

### 7.2 Panggilan yang dipakai (`src/waha/client.ts`)

Header semua request: `X-Api-Key: ${WAHA_API_KEY}`, timeout 60 detik (upload media).

| Fungsi | Request WAHA |
|---|---|
| `sessionStatus()` | `GET /api/sessions/default` → `.status` ∈ `STOPPED, STARTING, SCAN_QR_CODE, WORKING, FAILED`; `.me.id` |
| `start()` | `GET /api/sessions/default`: 404 → `POST /api/sessions` `{"name":"default","start":true}`; `STOPPED` → `POST /api/sessions/default/start`; selain itu (mis. `FAILED`) → `restart()` (start pada sesi FAILED dibalas 2xx tapi no-op) |
| `restart()` | `POST /api/sessions/default/restart` (dipakai juga saat QR kedaluwarsa → status `FAILED`) |
| `logout()` | `POST /api/sessions/default/logout` |
| `qr()` | `GET /api/default/auth/qr?format=image` |
| `typing(phone, on)` | `POST /api/startTyping` / `POST /api/stopTyping` `{"session":"default","chatId":"..@c.us"}`; error diabaikan + `console.warn` |
| `checkExists(phone)` | `GET /api/contacts/check-exists?phone=..&session=default` |
| `sendText` | `POST /api/sendText` `{"session":"default","chatId":"6281234567890@c.us","text":"..."}` |
| `sendImage` | `POST /api/sendImage` `{"session":"default","chatId":"..","file":{"mimetype":"image/jpeg","filename":"promo.jpg","data":"<base64>"},"caption":"<pesan>"}` |
| `sendFile` | `POST /api/sendFile` `{"session":"default","chatId":"..","file":{"mimetype":"application/pdf","filename":"proposal.pdf","data":"<base64>"},"caption":"<pesan>"}` |

ID pesan dari respons: `res.id?._serialized ?? res.id ?? res.key?.id` → simpan ke `campaign_items.waha_message_id`. Lampiran dikirim sebagai base64 (`data`), bukan URL, supaya WAHA tidak perlu akses ke app.

### 7.3 Webhook

Verifikasi: header `X-Webhook-Hmac` = HMAC-SHA512(rawBody, `WAHA_HOOK_HMAC_KEY`) hex. Router by `event`:

```json
{ "event": "message.ack", "session": "default",
  "payload": { "id": "true_6281234567890@c.us_3EB0C767D26A1D1C5A1F", "ack": 2, "ackName": "DEVICE" } }
```

| `ack` | Aksi pada item dengan `waha_message_id = payload.id` |
|---|---|
| `-1` (ERROR) | `status=failed`, `error="ack_error"` |
| `1` (SERVER) | tidak berubah (sudah `sent`) |
| `2` (DEVICE), `3` (READ), `4` (PLAYED) | `status=delivered`, `delivered_at=now` (jangan turunkan status yang sudah `delivered`) |

`session.status` → update cache status WAHA in-memory (worker tetap juga polling `sessionStatus()` tiap tick sebagai sumber kebenaran).

ID tidak ditemukan → abaikan, balas 200.

## 8. Auth

- `POST /api/auth/login` → `checkPassword()` (`src/lib/password.ts`): bila `settings.password_hash` ada, verifikasi scrypt (`scrypt$<salt hex>$<hash hex>`); bila null, bandingkan `timingSafeEqual` dengan `APP_PASSWORD` env atau `123456`.
- `PUT /api/settings/password` `{"current","next"}` → verifikasi `current`, `next` min 6 karakter dan bukan `123456`, simpan hash. Cookie lain tidak dicabut (single-user).
- `GET /api/status` menyertakan `defaultPassword: true` selama login masih `123456` → UI menampilkan banner.
- `GET /api/settings` tidak pernah mengirim `password_hash`.
- Cookie `tether_session` = `<exp_unix>.<hmac_sha256(exp_unix, APP_SECRET) base64url>`, `HttpOnly`, `SameSite=Lax`, `Secure` jika request https, umur 30 hari.
- `middleware.ts` verifikasi cookie untuk semua path kecuali `/login`, `/api/auth/login`, `/api/waha/webhook`, `/_next/*`, `/brand/*`.
- Rate limit login: 5 gagal / 15 menit per IP (Map in-memory). `// ponytail: in-memory, hilang saat restart; cukup untuk single-user`.

Enkripsi API key (`src/lib/crypto.ts`): AES-256-GCM, key = SHA-256(`APP_SECRET`), simpan `base64(iv[12] || tag[16] || ciphertext)`. `apiKeyHint` = 6 char pertama + `...` + 4 char terakhir.

## 9. Mode Agent

### 9.1 Siklus hidup sesi

| `agent_sessions.status` | Masuk ketika | Input chat |
|---|---|---|
| `active` | Sesi dibuat | Aktif |
| `running` | User klik Konfirmasi & Kirim (kampanye dibuat) | Terkunci, tampil progress kampanye live |
| `closed` | Kampanye sesi ini `completed` atau `cancelled` → worker posting pesan laporan (role `report`) | Terkunci permanen (read-only) |

Title sesi = 40 char pertama pesan user pertama.

### 9.2 Tool `propose_campaign`

Satu-satunya tool. Didefinisikan sebagai OpenAI `tools[]` function:

```json
{
  "type": "function",
  "function": {
    "name": "propose_campaign",
    "description": "Tampilkan daftar nomor + pesan final ke user untuk dikonfirmasi. Panggil HANYA setelah semua pesan siap. Setiap pemanggilan menggantikan draft sebelumnya.",
    "parameters": {
      "type": "object",
      "properties": {
        "name": { "type": "string", "description": "Nama kampanye singkat" },
        "items": {
          "type": "array",
          "minItems": 1,
          "maxItems": 500,
          "items": {
            "type": "object",
            "properties": {
              "phone": { "type": "string" },
              "message": { "type": "string", "minLength": 1, "maxLength": 4000 }
            },
            "required": ["phone", "message"]
          }
        }
      },
      "required": ["items"]
    }
  }
}
```

Handler (`src/agent/tools.ts`): validasi zod → `normalizePhone` + dedupe → simpan ke `agent_sessions.draft_json` (format §9.4) dengan `attachmentId` = lampiran terakhir yang diupload di sesi ini (kalau ada) → kembalikan ke LLM:

```json
{ "ok": true, "valid": 9, "invalid": [{ "phone": "12345", "reason": "invalid_phone" }], "duplicatesRemoved": 1,
  "note": "Draft sudah tampil di layar user untuk dikonfirmasi. Jangan ulangi isi pesan, cukup ringkas singkat." }
```

### 9.3 Loop per giliran user (`src/agent/run.ts`)

```
1. simpan pesan user (role=user) ke agent_messages
2. history = semua agent_messages sesi ini (role user/assistant/tool), urut waktu
3. for i in 0..3:
     res = openai.chat.completions.create({ model, messages:[system, ...history], tools:[propose_campaign], stream:true })
     stream token teks ke client (SSE event "delta")
     if res tanpa tool_calls: simpan assistant message, break
     untuk tiap tool_call: jalankan handler, simpan assistant(tool_calls) + tool(result),
       kirim SSE event "draft" berisi draft_json
4. jika i mencapai 4 tanpa selesai: kirim SSE "error" {"error":"agent_loop_limit"}
5. SSE "done"
```

SSE event: `delta` `{"text":"..."}` · `draft` `{draft_json}` · `error` `{"error","message"}` · `done` `{}`.

Error provider (401, 404 model, 429, timeout 60 detik, context length) → SSE `error` dengan `message` Indonesia, mis. `"Model tidak mendukung tool calling. Pilih model lain di pojok kanan atas."`. Pesan user tetap tersimpan; user bisa ganti model lalu kirim ulang.

Tidak ada kompresi konteks. Jika provider mengembalikan error context length → pesan: `"Percakapan terlalu panjang untuk model ini. Mulai sesi baru."`

### 9.4 Format `draft_json`

```json
{
  "name": "Follow-up proposal Desember",
  "attachmentId": "att_01JDX4Q1ZK",
  "items": [
    { "phone": "6281234567890", "message": "Halo Pak Budi, ..." },
    { "phone": "6285711112222", "message": "Halo Bu Sari, ..." }
  ],
  "invalid": [{ "phone": "12345", "reason": "invalid_phone" }]
}
```

UI merender `draft_json` dengan komponen `confirm-table.tsx` yang sama dengan Manual. Edit user di tabel tidak dikirim balik ke LLM; yang dikirim ke `POST /api/campaigns` adalah isi tabel final.

### 9.5 System prompt (`src/agent/prompt.ts`)

```
Kamu asisten follow-up WhatsApp di Agentiv Tether. Tugasmu HANYA menyiapkan daftar nomor + pesan, lalu memanggil tool propose_campaign. Kamu tidak mengirim pesan sendiri.

Alur:
1. Minta user menempelkan nomor WA (boleh beserta nama/konteks per nomor).
2. Tanya: sudah punya draft pesan, atau mau dibuatkan?
   - Punya draft: pakai draft itu. Jika ada nama per nomor, sesuaikan sapaan per nomor tanpa mengubah inti pesan.
   - Belum: tanya konteks (siapa client-nya, follow-up soal apa, tujuan pesan, gaya bahasa formal/santai). Maksimal 2 pertanyaan per balasan.
3. Tulis pesan BERBEDA per nomor: sesuaikan sapaan/nama dan variasikan susunan kalimat supaya tidak ada dua pesan identik, tanpa mengubah fakta, harga, tanggal, atau link dari user.
4. Panggil propose_campaign dengan semua nomor + pesan.
5. Setelah tool dipanggil, balas 1-2 kalimat: berapa pesan siap, nomor mana yang invalid. Arahkan user cek tabel dan klik "Konfirmasi & Kirim".

Aturan:
- Jangan mengarang nama, harga, tanggal, atau janji yang tidak diberikan user.
- Pesan maksimal 600 karakter kecuali user minta lebih panjang.
- Bahasa pesan mengikuti bahasa draft/konteks user (default Indonesia).
- Jika user minta revisi setelah draft tampil, panggil propose_campaign lagi dengan versi baru.
- Lampiran diurus oleh UI (tombol klip). Jika user menyebut lampiran tapi belum upload, ingatkan untuk upload via tombol klip.
```

## 10. Worker (`src/worker/loop.ts`)

Dijalankan dari `instrumentation.ts` sekali per proses (guard `globalThis.__tetherWorker`). Interval tick 5 detik, tick berikutnya tidak mulai sebelum tick sekarang selesai (`setTimeout` rekursif, bukan `setInterval`).

### 10.1 Saat boot

```
UPDATE campaign_items SET status='failed', error='interrupted' WHERE status='sending';
```
Item yang sedang dikirim saat crash ditandai gagal (tidak dikirim ulang → mencegah duplikat).

### 10.2 tick()

```
c = kampanye dengan status IN (running, paused_quota, paused_window, paused_waha) ORDER BY id LIMIT 1
if !c: c = kampanye status='queued' ORDER BY id LIMIT 1; if c: set running, started_at=now
if !c or c.status in (paused_user): return

s = getSettings()
if waha.sessionStatus() != WORKING:            set c.status=paused_waha; return
if !isInWindow(now, s):                        set c.status=paused_window; return
if quotaLeft(now, s) <= 0:                      set c.status=paused_quota; return
set c.status=running
if c.next_send_at && now < c.next_send_at:     return

item = campaign_items WHERE campaign_id=c.id AND status='pending' ORDER BY position LIMIT 1
if !item: finish(c); return

set item.status=sending
if !waha.checkExists(item.phone).numberExists:
    item.status=failed, error=not_on_whatsapp; return          # tanpa jeda, tanpa kuota
if s.typing_enabled: startTyping → tunggu typingMs(pesan) → stopTyping   # 2 dtk + 1 dtk/20 karakter, maks 8 dtk, ±20%; gagal diabaikan
try  send (text / image / file sesuai attachment)
     item.status=sent, sent_at=now, waha_message_id=...
catch item.status=failed, error=<kode §10.4>, sent_at=null
c.next_send_at = now + randomInt(s.min_delay_sec, s.max_delay_sec + 1) detik
```

`finish(c)`: `status=completed`, `finished_at=now`. Jika `c.agent_session_id` → insert `agent_messages` role `report` (format §10.3) dan set sesi `closed`. `cancel` dari user: item `pending` → `cancelled`, kampanye `cancelled`, laporan sama dikirim ke sesi.

`paused_user` hanya keluar lewat aksi `resume` (→ `running`). Status `paused_quota/window/waha` keluar otomatis di tick berikutnya yang lolos gate.

`quotaLeft` = `s.daily_limit - COUNT(campaign_items WHERE sent_at` di tanggal hari ini menurut `s.timezone`)`. Item `failed` dengan `sent_at` null tidak dihitung.

Jendela melewati tengah malam (mis. `20:00–02:00`) wajib didukung oleh `isInWindow`. Diuji di `gates.test.ts`.

### 10.3 Pesan laporan (role `report`, `content` JSON)

```json
{
  "campaignId": 12,
  "status": "completed",
  "total": 10,
  "counts": { "delivered": 7, "sent": 1, "failed": 2, "cancelled": 0 },
  "failed": [
    { "phone": "6281299990000", "error": "not_on_whatsapp" },
    { "phone": "6281388887777", "error": "waha_error" }
  ],
  "startedAt": "2026-12-02T09:00:12+07:00",
  "finishedAt": "2026-12-02T09:21:40+07:00"
}
```

Item `sent` yang kemudian ter-ack akan tetap ter-update di halaman detail kampanye; pesan laporan adalah snapshot saat selesai.

### 10.4 Kode error item

| `error` | Arti (teks UI) |
|---|---|
| `not_on_whatsapp` | Nomor tidak terdaftar di WhatsApp |
| `waha_error` | WAHA menolak pengiriman (detail di `error_detail`) |
| `timeout` | WAHA tidak merespons dalam 60 detik |
| `ack_error` | WhatsApp melaporkan pesan gagal |
| `interrupted` | Aplikasi restart saat pesan sedang dikirim |
| `attachment_missing` | File lampiran tidak ditemukan di disk |

## 11. Lampiran

- Upload: `POST /api/attachments`, maks 16 MB, simpan ke `${DATA_DIR}/uploads/<id><ext>`.
- `kind = image` jika mime `image/jpeg|png|webp` → dikonversi `sharp(...).jpeg({quality:85})` saat upload, disimpan sebagai `.jpg`. Selain itu `kind = file`.
- Mime ditolak: `video/*`, `audio/*` (di luar scope) → 415 `unsupported_type`.
- File tidak dihapus otomatis. `// ponytail: tanpa retensi; tambahkan cleanup kalau folder uploads > 1 GB`.

## 12. Docker

`Dockerfile` multi-stage: `node:22-bookworm-slim` (bukan alpine — `better-sqlite3` & `sharp` butuh glibc) → `npm ci` → `next build` → stage runner salin `.next/standalone`, `.next/static`, `public`, `src/db/migrations` → `CMD ["node","server.js"]`. Migration dijalankan di `instrumentation.ts` (`drizzle-orm/better-sqlite3/migrator`) sebelum worker start.

Jalankan:
```
cp .env.example .env   # isi APP_PASSWORD, APP_SECRET, WAHA_API_KEY, WAHA_HOOK_HMAC_KEY
docker compose up -d --build
# buka http://localhost:3000 → login → Settings → WhatsApp → scan QR
```
