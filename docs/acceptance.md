# Acceptance — Agentiv Tether

> **Sistem:** Agentiv Tether adalah web app single-user (di-dockerize) untuk mengirim pesan follow-up WhatsApp ke banyak client lewat WAHA, dengan jeda acak dan kuota harian.
> **Dokumen ini:** skenario konkret + cara verifikasi. Fitur dianggap selesai jika skenario terkait lulus.
> **Dokumen terkait:** [prd.md](prd.md) (F1–F13), [architecture.md](architecture.md), [schema.md](schema.md), [design.md](design.md).

---

## 0. Setup uji

| Hal | Nilai |
|---|---|
| Nomor tujuan uji | 2–3 nomor WA milik Jhon sendiri (`NOMOR_A`, `NOMOR_B`) + 1 nomor tidak terdaftar WA (`NOMOR_X`, mis. `6281100000001`) |
| Setting cepat | Settings › Pengiriman: jeda min 5, maks 10 detik, kuota 3, jam kirim 00:00–00:00 (24 jam) |
| Cek DB | Salin `./data/tether.db` lalu buka dengan sqlite3 / DB Browser di host (image runner tidak membawa `sqlite3` CLI) |
| Unit test | `npm test` → `node --test` menjalankan `src/lib/phone.test.ts` dan `src/worker/gates.test.ts` |

## 1. Unit (wajib lulus sebelum skenario lain)

| ID | Cek | Ekspektasi |
|---|---|---|
| U1 | `normalizePhone` semua baris tabel di architecture §6 | Output persis sama |
| U2 | `isInWindow` jendela `08:00–20:00` Asia/Jakarta pada 07:59, 08:00, 19:59, 20:00 WIB | false, true, true, false |
| U3 | `isInWindow` jendela `20:00–02:00` pada 23:00 dan 03:00 WIB | true, false |
| U4 | `quotaLeft` dengan 3 item `sent_at` 23:59 WIB kemarin + 2 item hari ini, limit 100 | 98 |
| U5 | Parser Manual: input 3 baris dengan baris ke-2 pesan multi-baris dan satu pesan berisi `|` | 2 item, pesan utuh, `\n` dipertahankan |

## 2. Skenario end-to-end

### A1 — Deploy & login (F1, F13)
1. `cp .env.example .env`, isi variabel, `docker compose up -d --build`.
2. Buka `http://localhost:3000` → redirect ke `/login`.
3. Password salah → "Password salah." Password benar → Beranda.
4. `curl -i http://localhost:3000/api/status` tanpa cookie → 401.
5. Port WAHA tidak bisa diakses dari host (`curl localhost:3001` dll. gagal); hanya `3000` terbuka.

### A2 — Hubungkan WhatsApp (F2)
1. Header menampilkan titik merah/kuning. Settings › WhatsApp → klik **Mulai sesi** → QR muncul.
2. Scan dari HP → dalam ≤ 15 detik badge jadi `WORKING`, nomor `me` tampil, titik header hijau.

### A3 — Manual happy path + lampiran PDF (F3, F4, F6, F7)
1. Manual: input
   ```
   <NOMOR_A lokal 08...> | Halo A, ini tes Tether 1
   <NOMOR_B format +62> | Halo B,
   ini baris kedua pesan B
   <NOMOR_A format 62...> | duplikat
   ```
   + upload `proposal.pdf` (< 16 MB).
2. Konfirmasi tampil **2** baris (duplikat dibuang + info "1 duplikat dibuang"), pesan B 2 baris.
3. Edit pesan A di tabel jadi "Halo A (edit)". Konfirmasi & Kirim.
4. **Verifikasi:** A dan B menerima PDF dengan caption sesuai (A berisi "(edit)"). Jarak waktu terima 5–10 detik. Detail kampanye: kedua item ✓✓ `delivered` ≤ 30 detik setelah diterima. `campaigns.status='completed'`.

### A4 — Gambar PNG dikonversi (F3)
Upload `promo.png` → `attachments.mime='image/jpeg'`, `kind='image'`. Terkirim tampil sebagai **gambar** (bukan dokumen) di WA penerima.

### A5 — Nomor tidak terdaftar (F6)
Kampanye `[NOMOR_X, NOMOR_A]`. **Verifikasi:** item X `failed / not_on_whatsapp`, `sent_at` null; A terkirim **tanpa** menunggu jeda setelah X; kuota bertambah 1, bukan 2.

### A6 — Kuota habis lanjut besok (F6, aturan kuota)
1. Kuota 1, belum ada yang terkirim hari ini. Kampanye 2 nomor (`NOMOR_A`, `NOMOR_B`).
2. **Verifikasi:** setelah item pertama terkirim, status `paused_quota`, chip header `1/1`, badge "Kuota habis · lanjut besok", item kedua tetap `pending`.
3. Ubah kuota jadi 10 di Settings → dalam ≤ 10 detik kampanye `running` lagi dan item kedua terkirim (membuktikan gate dibaca ulang tiap tick). Pergantian tanggal sebenarnya diuji oleh U4.

### A7 — Jam kirim (F10)
Set jam kirim ke jendela yang sudah lewat hari ini (mis. sekarang 14:00 → `08:00–09:00`). Buat kampanye. **Verifikasi:** status `paused_window`, 0 pesan terkirim, badge menunjukkan "lanjut 08:00". Kembalikan ke 24 jam → kampanye jalan dalam ≤ 10 detik.

### A8 — Restart di tengah kampanye (durability)
1. Jeda 60–90 detik, kampanye 3 nomor. Setelah item 1 `sent`, jalankan `docker compose restart app`.
2. **Verifikasi:** setelah app hidup, kampanye lanjut ke item 2 (bukan mulai dari awal), item 1 **tidak** terkirim ulang, jeda yang tersisa dihormati (`next_send_at` dari DB).
3. Matikan app tepat saat item `sending` (bisa disimulasikan: `UPDATE campaign_items SET status='sending' WHERE id=<item pending>` lalu restart) → item itu jadi `failed / interrupted`.

### A9 — WhatsApp putus (F6)
Saat kampanye berjalan, klik **Logout** di Settings › WhatsApp. **Verifikasi:** kampanye `paused_waha`, titik header merah, tidak ada item berubah jadi `failed` karena putus. Scan ulang → lanjut otomatis.

### A10 — Kontrol kampanye (F8)
Jeda → status `paused_user`, tidak ada kiriman selama 2 menit. Lanjutkan → jalan. Batalkan (dialog) → sisa item `cancelled`, kampanye `cancelled`.

### A11 — Antrean FIFO (aturan 1 kampanye aktif)
Buat kampanye K1 (3 nomor, jeda 60 detik) lalu K2 (2 nomor). **Verifikasi:** Layar Konfirmasi K2 menampilkan info "Akan diantrekan…". K2 `queued` sampai K1 `completed`, lalu `running`. Tidak pernah ada 2 kampanye `running`/`paused_*` bersamaan.

### A12 — Provider AI (F11)
1. Tambah provider preset OpenRouter dengan API key valid → kartu menampilkan `sk-or-...xxxx`, bukan key utuh. `SELECT api_key_enc FROM providers` bukan plaintext.
2. **Sync models** → model bertambah (toast jumlah). Tambah model manual `deepseek/deepseek-chat` dua kali → kedua kali ditolak (unique).
3. Provider dengan base URL yang tidak punya `/models` → error "Provider ini tidak menyediakan daftar model. Tambahkan model manual."
4. `GET /api/providers` tidak pernah mengandung field `apiKey`/`api_key_enc`.

### A13 — Agent: buat draft dari konteks (F5)
1. Sesi baru, pilih provider + model yang mendukung tool calling.
2. Kirim: "Tolong follow-up 2 orang ini soal proposal website yang aku kirim Senin: Budi <NOMOR_A>, Sari <NOMOR_B>, nada santai sopan."
3. **Verifikasi:** assistant boleh bertanya ≤ 2 hal; setelah dijawab, kartu Konfirmasi muncul inline berisi 2 baris; pesan Budi menyebut "Budi", pesan Sari menyebut "Sari", dua pesan **tidak identik**, tidak ada harga/tanggal karangan.
4. Minta revisi "lebih singkat" → kartu baru menggantikan, kartu lama collapsed.
5. Konfirmasi & Kirim → sesi `running`, composer diganti panel progress, pemilih model disabled.
6. Selesai → kartu laporan muncul, sesi `closed`, composer diganti "Sesi selesai". `POST /api/agent/sessions/:id/messages` → 409 `session_locked`.
7. Sesi baru: tanya "siapa client tadi?" → assistant tidak tahu (konteks tidak terbawa).

### A14 — Agent: user punya draft + lampiran (F5)
Upload gambar via klip, kirim: "Draft: 'Halo {nama}, promo akhir tahun diskon 20% sampai 31 Des.' Nomor: Andi <NOMOR_A>, Rina <NOMOR_B>". **Verifikasi:** kartu Konfirmasi menampilkan lampiran gambar; tiap pesan memakai nama yang benar dan mempertahankan "20%" dan "31 Des".

### A15 — Agent: error provider
Pilih model yang tidak mendukung tools atau isi API key salah. **Verifikasi:** bubble error berbahasa Indonesia (bukan stack trace), pesan user tetap ada, ganti model lalu "Coba lagi" berhasil.

### A16 — Webhook aman
`curl -X POST localhost:3000/api/waha/webhook -d '{"event":"message.ack",...}'` tanpa/salah `X-Webhook-Hmac` → 401 dan status item tidak berubah.

### A18 — Password default & ganti password (F1)
1. Instance baru tanpa `APP_PASSWORD` → login `123456` berhasil, banner kuning "Password login masih 123456" tampil.
2. Settings › Keamanan: password lama salah → "Password lama salah."; password baru `123456` → ditolak.
3. Ganti ke password baru → banner hilang; logout → `123456` ditolak, password baru diterima.
4. `GET /api/settings` tidak mengandung `passwordHash`.

### A17 — Hapus (F14)
1. Hapus kampanye `running` → tombol disabled + tooltip "Batalkan dulu kampanye ini"; API → 409.
2. Hapus kampanye `completed` (dialog) → hilang dari list, `campaign_items`-nya terhapus, sesi agent terkait tetap ada.
3. Hapus sesi agent `closed` dari menu ⋯ di sidebar → hilang, `agent_messages` terhapus, kampanye terkait tetap ada di Riwayat Kampanye.

## 3. Checklist rilis
- [ ] U1–U5 lulus (`npm test`)
- [ ] A1–A16 lulus manual
- [ ] `docker compose down && docker compose up -d` → data, sesi WA, dan provider tetap ada
- [ ] Tidak ada nilai rahasia (`APP_PASSWORD`, API key) muncul di log container (`docker compose logs app | grep -i "sk-"` kosong)
