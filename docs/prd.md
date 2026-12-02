# PRD — Agentiv Tether

> **Sistem:** Agentiv Tether adalah web app single-user (di-dockerize) untuk mengirim pesan follow-up WhatsApp ke banyak client lewat WAHA, dengan jeda acak dan kuota harian.
> **Dokumen ini:** kenapa produk ini ada, buat siapa, fitur in/out scope, dan definisi berhasil.
> **Dokumen terkait:** [architecture.md](architecture.md) (flow & kontrak), [schema.md](schema.md) (data), [acceptance.md](acceptance.md) (skenario uji), [design.md](design.md) (UI).

---

## 1. Masalah

Follow-up client lewat WhatsApp dilakukan manual satu per satu. Kirim massal sekaligus berisiko kena ban WA. Menulis pesan yang personal per client makan waktu.

## 2. User

| Atribut | Nilai |
|---|---|
| Jumlah user per instance | 1 (owner instance) |
| Login | 1 password, default `123456`, diganti di Settings › Keamanan |
| Nomor WA pengirim | 1 (sesi WAHA `default`) |
| Bahasa UI | Indonesia |

## 3. Dua jalur pemakaian

| Jalur | Input user | Siapa yang menulis pesan | Output sebelum kirim |
|---|---|---|---|
| **Manual** | Baris `nomor \| pesan` + lampiran opsional | User | Layar Konfirmasi |
| **Agent** | Chat: paste nomor + draft atau konteks | LLM (pesan berbeda per nomor) | Layar Konfirmasi (komponen yang sama) |

Setelah user klik **Konfirmasi & Kirim**, kedua jalur membuat satu **Kampanye** dan dikirim oleh **worker yang sama**. LLM tidak terlibat dalam proses pengiriman.

## 4. Fitur in scope (MVP)

| ID | Fitur |
|---|---|
| F1 | Login 1 password, sesi cookie 30 hari. Password awal `123456` (atau `APP_PASSWORD` env bila diisi), bisa diganti di Settings › Keamanan (disimpan sebagai hash scrypt). Banner peringatan tampil selama masih `123456` |
| F2 | Halaman WhatsApp: status sesi WAHA, tampilkan QR untuk scan, tombol logout/restart sesi |
| F3 | Mode Manual: textarea baris `nomor \| pesan`, parse, normalisasi nomor, buang duplikat, lampiran opsional (1 per kampanye) |
| F4 | Layar Konfirmasi: tabel nomor + pesan (editable per baris, hapus baris), preview lampiran, estimasi durasi & hari selesai |
| F5 | Mode Agent: UI chat, pilih provider + model per sesi, LLM membuat draft pesan per nomor, memanggil tool `propose_campaign` → Layar Konfirmasi muncul di dalam thread chat |
| F6 | Worker kirim: 1 kampanye aktif per waktu (FIFO), jeda acak `[min_delay, max_delay]` detik, kuota harian, jendela jam kirim, durable di SQLite |
| F7 | Status per pesan: `pending → sending → sent → delivered` / `failed` / `cancelled`, dari respons API + webhook ack WAHA |
| F8 | Kontrol kampanye: Pause, Resume, Cancel |
| F9 | Laporan kampanye: jumlah per status + daftar gagal beserta alasan. Untuk kampanye dari agent, laporan diposting sebagai pesan terakhir di thread chat, lalu sesi agent dikunci (read-only) |
| F10 | Settings → Pengiriman: kuota harian (default 100), jeda min/max (default 30/240 detik), jam kirim (default 08:00–20:00), zona waktu (default `Asia/Jakarta`), simulasi mengetik (default nyala) |
| F11 | Settings → Provider AI: CRUD provider OpenAI-compatible (nama, base URL, API key terenkripsi), preset (OpenRouter, DeepSeek, OpenAI, Groq, Together), tombol Sync Models (`GET {base_url}/models`) + tambah model manual |
| F12 | Riwayat Kampanye: daftar semua kampanye (manual & agent) + detail per pesan |
| F13 | Docker: `docker-compose.yml` berisi service `app` + `waha`, volume persisten `./data` |
| F14 | Hapus kampanye (status `queued`, `completed`, `cancelled`; kampanye aktif harus dibatalkan dulu) dan hapus sesi agent (status `active` atau `closed`; sesi `running` ditolak). Hapus kampanye **tidak** menghapus sesi agent-nya, hanya memutus link. Dialog konfirmasi wajib |

## 5. Out of scope (MVP)

| Tidak dikerjakan | Alasan |
|---|---|
| Multi-user / multi-tenant | Diputuskan single-user |
| Multi nomor WA pengirim | 1 sesi WAHA `default` |
| Membaca/membalas pesan masuk, inbox | Tool hanya untuk kirim follow-up |
| Status "dibaca" (centang biru) | Diputuskan cukup sampai centang 2 (ack READ dicatat sebagai `delivered`) |
| Template + variabel `{nama}` / import CSV | Manual = pesan utuh per nomor |
| Lampiran berbeda per nomor | 1 lampiran per kampanye |
| Penjadwalan kampanye di tanggal tertentu | Kampanye mulai segera setelah konfirmasi (tunduk pada jam kirim & kuota) |
| Retry otomatis pesan gagal | Pesan gagal ditampilkan di laporan; user buat kampanye baru jika ingin kirim ulang |
| Kompresi konteks chat agent | Sesi agent sekali pakai dan pendek |

## 6. Aturan bisnis

| Aturan | Nilai |
|---|---|
| Kampanye aktif bersamaan | Maksimal 1 (status `running`/`paused_*`). Kampanye lain `queued` FIFO |
| Kuota harian | Dihitung dari jumlah item `sent_at` pada tanggal hari ini di zona waktu setting. Berlaku global lintas kampanye |
| Kuota habis | Kampanye → `paused_quota`, lanjut otomatis 00:00 berikutnya (zona setting), tetap tunduk jam kirim |
| Di luar jam kirim | Kampanye → `paused_window`, lanjut otomatis saat jendela buka |
| Jeda | Acak uniform integer detik di `[min_delay_sec, max_delay_sec]`, dihitung setelah tiap pesan dikirim (berhasil maupun gagal). Pesan pertama dikirim tanpa jeda |
| WAHA tidak `WORKING` | Kampanye → `paused_waha`, lanjut otomatis saat status WAHA kembali `WORKING` |
| Normalisasi nomor | Lihat [architecture.md §6](architecture.md#6-normalisasi-nomor) |
| Lampiran | Maks 1 per kampanye, maks 16 MB. Gambar (jpg/png/webp) dikirim via `sendImage`, lainnya (pdf, docx, xlsx, zip, dll) via `sendFile`. Pesan teks jadi caption |
| Sesi agent | 1 sesi = maks 1 kampanye. Setelah kampanye `completed`/`cancelled`, sesi `closed` (read-only). Konteks tidak dibawa ke sesi lain |

## 7. Definisi berhasil

| Metrik | Target |
|---|---|
| Kampanye 100 nomor jalan sampai selesai tanpa intervensi | Ya, termasuk melewati restart container |
| Tidak ada pesan terkirim 2x ke nomor yang sama dalam 1 kampanye | 0 duplikat |
| Tidak ada pesan terkirim di luar jam kirim atau melebihi kuota | 0 pelanggaran |
| Waktu dari buka Mode Agent → Layar Konfirmasi (10 nomor, punya konteks) | < 3 menit |
| Semua skenario di [acceptance.md](acceptance.md) | Lulus |

## 8. Asumsi

Semua asumsi sebelumnya sudah divalidasi Jhon (2026-12-02):
- Lampiran berlaku sama untuk semua nomor di satu kampanye.
- Pesan gagal tidak di-retry otomatis.
- Jeda default min 30 detik, max 240 detik.
- Model di Mode Agent harus mendukung tool calling; model yang tidak mendukung menampilkan error jelas.
