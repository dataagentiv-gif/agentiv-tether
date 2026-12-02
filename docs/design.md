# Design — Agentiv Tether

> **Sistem:** Agentiv Tether adalah web app single-user (di-dockerize) untuk mengirim pesan follow-up WhatsApp ke banyak client lewat WAHA, dengan jeda acak dan kuota harian.
> **Dokumen ini:** tampilan: brand, token warna, layout per halaman, komponen referensi 21st.dev, teks UI.
> **Dokumen terkait:** [prd.md](prd.md) (fitur F1–F13), [architecture.md](architecture.md) (API yang dipanggil tiap halaman).

---

## 1. Brand

| Aset | File |
|---|---|
| Logo mark (64×64, ikon/favicon) | [`brand/logo-mark.svg`](brand/logo-mark.svg) → salin ke `public/brand/logo-mark.svg` + `src/app/icon.svg` |
| Logo lengkap (mark + wordmark) | [`brand/logo-full.svg`](brand/logo-full.svg) → `public/brand/logo-full.svg` |

Konsep: dua titik jangkar dihubungkan tali melengkung (*tether*), dan dari titik terendah tali turun batang ke bawah sehingga membentuk huruf **T**. Gradien hijau-mint → biru = WhatsApp + AI, tanpa memakai hijau resmi WhatsApp.

## 2. Token

Dark mode default, light mode tersedia (toggle di sidebar bawah). Font: **Geist Sans** (UI), **Geist Mono** (nomor telepon, ID, angka di tabel).

| Token | Dark | Light | Pemakaian |
|---|---|---|---|
| `--bg` | `#0B0F14` | `#FFFFFF` | latar halaman |
| `--surface` | `#11161D` | `#F6F8FA` | sidebar, kartu |
| `--surface-2` | `#18202A` | `#EEF1F4` | input, hover baris |
| `--border` | `#222B36` | `#E2E6EA` | |
| `--text` | `#E6EDF3` | `#0B0F14` | |
| `--muted` | `#7A8794` | `#5B6673` | label, placeholder |
| `--accent` | `#34E8B0` | `#0FB886` | tombol primer, fokus, progress |
| `--accent-2` | `#1FA2FF` | `#0A84D6` | link, gradien logo |
| `--warn` | `#F5B544` | `#B7791F` | status `paused_*` |
| `--danger` | `#F25F5C` | `#D64541` | `failed`, Cancel |

Radius: kartu `16px`, input/tombol `10px`. Tombol primer: latar `--accent`, teks `#0B0F14`.

Badge status (pill, teks 12px):

| Status | Warna | Label |
|---|---|---|
| `queued` | muted | Antre |
| `running` | accent + titik berdenyut | Berjalan |
| `paused_user` | warn | Dijeda |
| `paused_quota` | warn | Kuota habis · lanjut besok |
| `paused_window` | warn | Di luar jam kirim · lanjut `08:00` |
| `paused_waha` | danger | WhatsApp terputus |
| `completed` | accent-2 | Selesai |
| `cancelled` | muted | Dibatalkan |
| item `pending` / `sending` / `sent` / `delivered` / `failed` / `cancelled` | muted / accent pulse / muted ✓ / accent ✓✓ / danger / muted | Menunggu / Mengirim / Terkirim ✓ / Diterima ✓✓ / Gagal / Batal |

## 3. Referensi komponen 21st.dev

Dipakai sebagai acuan gaya & struktur (install via `npx shadcn@latest add "<url>"` lalu sesuaikan token). Jika install gagal, bangun manual dengan shadcn primitives mengikuti screenshot referensi.

| Kebutuhan | Referensi |
|---|---|
| Composer chat agent + pemilih model | [AI Prompt Composer with Model Selector](https://21st.dev/@hellocloud.webdev/components/ai-prompt-composer-with-model-selector) |
| Sidebar app (nav + daftar sesi) | [Dashboard Sidebar](https://21st.dev/@arunjdass/components/dashboard-sidebar) |
| Tabel konfirmasi & detail kampanye | [Interactive Logs Table (shadcn)](https://21st.dev/@moumensoliman/components/interactive-logs-table-shadcnui) |
| Primitives (Button, Input, Tabs, Dialog, Select, Badge, Progress, Toast/Sonner) | shadcn/ui bawaan |

## 4. Layout global

```
┌──────────────┬─────────────────────────────────────────────────────────┐
│ [logo]Tether │  Header: judul halaman        ● WA terhubung  37/100 hari ini │
│              ├─────────────────────────────────────────────────────────┤
│ ⌂ Beranda    │                                                         │
│ ✎ Manual     │                     konten halaman                      │
│ ✦ Agent      │                                                         │
│ ▤ Kampanye   │                                                         │
│ ⚙ Settings   │                                                         │
│ ──────────── │                                                         │
│ SESI AGENT   │                                                         │
│ + Sesi baru  │                                                         │
│ • Follow-up… │  (badge kecil: Aktif / Berjalan / Selesai)              │
│ • Proposal…  │                                                         │
│ ──────────── │                                                         │
│ ☾ tema  ⎋    │                                                         │
└──────────────┴─────────────────────────────────────────────────────────┘
```

- Sidebar lebar 260px, collapsible ke 64px (ikon saja). Mobile (<768px): sidebar jadi drawer.
- Header kanan: indikator WA (titik hijau `WORKING`, kuning `STARTING/SCAN_QR_CODE`, merah lainnya → klik ke Settings › WhatsApp) + chip kuota `used/limit hari ini`. Data dari `GET /api/status`, polling tiap 10 detik.
- Bila ada kampanye aktif: bar tipis di bawah header "Kampanye *<nama>* · 23/100 · berikutnya dalam 1:42" → klik ke detail.

## 5. Halaman

### 5.1 `/login`
Kartu tengah 360px: logo-full, satu field password, tombol **Masuk**. Error: "Password salah." / "Terlalu banyak percobaan, coba lagi 15 menit lagi."

### 5.2 `/` Beranda
Dua kartu besar berdampingan (stack di mobile):

| Kartu | Isi | Aksi |
|---|---|---|
| **Manual** | "Tempel nomor dan pesan sendiri. Cocok kalau pesannya sudah siap." | → `/manual` |
| **Agent** | "Ngobrol dengan AI untuk menyusun pesan per client." | → sesi agent baru |

Di bawahnya: 5 kampanye terakhir (nama, sumber, badge status, progress `x/total`).
Jika WAHA bukan `WORKING`: banner merah di atas kartu "WhatsApp belum terhubung. [Hubungkan]".

### 5.3 `/manual`
1. Textarea monospace tinggi 320px, placeholder:
   ```
   08123456789 | Halo Pak Budi, mau follow-up proposal kemarin...
   0857-1111-2222 | Halo Bu Sari, ...
   ```
   Hint di bawah: "Satu baris satu nomor. Pisahkan nomor dan pesan dengan | . Pesan boleh lebih dari satu baris."
2. Dropzone lampiran (opsional, 1 file, maks 16 MB) — preview thumbnail gambar / ikon + nama file.
3. Tombol **Lanjut ke konfirmasi** → `POST /api/parse` → tampil Layar Konfirmasi di bawah (scroll otomatis). Error parse ditampilkan sebagai daftar merah: "Baris 3: nomor tidak valid (abc)".

### 5.4 Layar Konfirmasi (`confirm-table.tsx`, dipakai Manual & Agent)

```
┌ Konfirmasi kampanye ─────────────────────────────────────────────┐
│ Nama: [Follow-up proposal Desember      ]   📎 proposal.pdf  ✕   │
│ 10 nomor · ±20 menit · selesai hari ini ±09:21                    │
│ ⚠ 1 nomor tidak valid dilewati: 12345                             │
├────┬────────────────┬──────────────────────────────────────┬─────┤
│ #  │ Nomor          │ Pesan                                 │     │
│ 1  │ 6281234567890  │ Halo Pak Budi, mau follow-up…  (edit) │ 🗑  │
│ 2  │ 6285711112222  │ Halo Bu Sari, gimana kabar?…   (edit) │ 🗑  │
├────┴────────────────┴──────────────────────────────────────┴─────┤
│                                  [Batal]  [Konfirmasi & Kirim →] │
└──────────────────────────────────────────────────────────────────┘
```

- Klik sel pesan → textarea inline (auto-grow), simpan saat blur. Counter karakter.
- Estimasi: `durasi = (n-1) × (min+max)/2`, dibagi per hari sesuai kuota & jam kirim; teks: "±3 jam · selesai hari ini ±16:10" atau "150 nomor · 2 hari (kuota 100/hari) · selesai besok ±11:30".
- Jika ada kampanye lain aktif: info "Akan diantrekan setelah *<nama>* selesai."
- **Konfirmasi & Kirim** → dialog kecil "Kirim 10 pesan sekarang? Tindakan ini tidak bisa dibatalkan untuk pesan yang sudah terkirim." [Batal] [Kirim] → `POST /api/campaigns` → redirect `/campaigns/:id` (Manual) atau tetap di thread (Agent).

### 5.5 `/agent/[sessionId]`

```
┌─────────────────────────────────────────────── [OpenRouter ▾][deepseek/deepseek-chat ▾] ┐
│                                                                                    │
│   (kosong) logo-mark besar + "Tempel nomor WA client, lalu bilang sudah punya      │
│   draft atau minta dibuatkan."  + 3 chip contoh:                                   │
│   [Saya punya draft]  [Buatkan pesan follow-up proposal]  [Follow-up invoice]       │
│                                                                                    │
│   User bubble (kanan)          Assistant (kiri, tanpa bubble, markdown)            │
│   ┌ Kartu Konfirmasi (confirm-table versi compact) muncul inline saat SSE "draft" ┐│
│                                                                                    │
├────────────────────────────────────────────────────────────────────────────────────┤
│ [📎] Tulis pesan…                                                       [ ↑ ]      │
└────────────────────────────────────────────────────────────────────────────────────┘
```

- Composer mengikuti referensi *AI Prompt Composer*: textarea auto-grow, Enter kirim, Shift+Enter baris baru, tombol klip untuk lampiran (chip nama file di atas textarea).
- Pemilih provider & model di kanan atas; disabled saat sesi `running`/`closed`. Model list dari provider terpilih, searchable. Jika belum ada provider: tombol "Tambah provider AI" → Settings › Provider AI.
- Streaming teks assistant token-by-token; indikator "mengetik…" sebelum token pertama.
- Hanya draft **terbaru** yang tampil, sebagai kartu di akhir thread. Draft lama tidak disimpan (`agent_sessions.draft_json` ditimpa).
- Status `running`: composer diganti panel progress kampanye (progress bar, hitungan per status, tombol Jeda / Batalkan) — data dari `GET /api/campaigns/:id` polling 5 detik.
- Status `closed`: kartu laporan (role `report`) di akhir thread: angka per status (Diterima ✓✓, Terkirim ✓, Gagal), daftar gagal + alasan, tombol "Lihat detail kampanye". Composer diganti teks "Sesi selesai. [+ Mulai sesi baru]".
- Error SSE → bubble merah kecil berisi `message` + tombol "Coba lagi".

### 5.6 `/campaigns` dan `/campaigns/[id]`
- List: tabel (nama, sumber Manual/Agent, badge status, progress `delivered+sent / total`, dibuat). Filter tab: Semua · Aktif · Selesai.
- Detail: header nama + badge + tombol **Jeda / Lanjutkan / Batalkan** (Batalkan pakai dialog konfirmasi). 4 stat: Total · Diterima ✓✓ · Terkirim ✓ · Gagal. Tabel item mengikuti referensi *Interactive Logs Table*: posisi, nomor (mono), cuplikan pesan (expand on click), badge status, waktu kirim, alasan gagal. Polling 5 detik saat kampanye belum final.

### 5.7 `/settings` (tabs)

| Tab | Isi |
|---|---|
| **WhatsApp** | Status sesi (badge), nomor terhubung (`me`). `SCAN_QR_CODE` → gambar QR (`/api/waha/qr`, refresh tiap 15 detik) + langkah "Buka WhatsApp › Perangkat tertaut › Tautkan perangkat". Tombol **Mulai sesi** (`STOPPED`), **Restart**, **Logout** (dialog konfirmasi) |
| **Pengiriman** | Kuota harian (number), Jeda min & maks (detik, tampil juga dalam menit), Jam mulai & selesai (`<input type="time">`), Zona waktu (select, default Asia/Jakarta). Tombol Simpan. Validasi inline: "Jeda maks harus ≥ jeda min." |
| **Provider AI** | Daftar provider (kartu: nama, base URL, key hint, jumlah model). **Tambah provider** → dialog: pilih preset (mengisi nama & base URL) → API key (password field) → Simpan. Per provider: tombol **Sync models**, input "Tambah model manual", daftar model (hapus per model), Edit, Hapus |

## 6. Tutorial & brand (pola CAPIO)

| Elemen | Perilaku |
|---|---|
| Brand sidebar | `[logo] Tether │ by [agentiv]` + `v<versi>` kecil di bawahnya (`src/components/brand.tsx`). Login: semua satu baris. Versi diambil dari `package.json` → `NEXT_PUBLIC_APP_VERSION` |
| Logo Agentiv | `public/brand/agentiv.png` (tema terang) / `agentiv-light.png` (tema gelap, teks diputihkan) |
| Tombol **▶ Cara pakai** | Di header samping judul halaman. Membuka modal berisi langkah + video untuk halaman itu (`halaman` di `panduan.json`). Berdenyut sampai panduan pernah dibuka (`localStorage tether-panduan-dilihat`) |
| Tombol bantuan melayang | Kanan bawah: **Panduan** (`/panduan`, semua langkah) + **Laporkan masalah** (GitHub issues). Disembunyikan di chat Agent agar tidak menutupi tombol kirim |
| Sumber data | `public/panduan/panduan.json` + `public/panduan/*.webm` |
| Rekam ulang video | `npm run rekam-panduan [adegan…]` → `scripts/rekam-panduan.mjs` menjalankan WAHA & LLM tiruan + `next dev :3200` dengan data sementara, merekam via Playwright (Edge/Chrome terpasang, kursor hijau), lalu ffmpeg → VP9 1024px. Jalankan ulang setiap UI berubah |

## 7. Teks & nada
- Bahasa Indonesia baku-santai, kalimat pendek. Pakai "kamu" untuk user.
- Tidak pernah menampilkan stack trace. Semua error dari API memakai field `message`.
- Toast (Sonner) untuk aksi sukses: "Kampanye dibuat", "Pengaturan disimpan", "23 model ditambahkan".
