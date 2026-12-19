# 📋 Pembagian Tugas Tim 4 Orang (Workflow Gemini) — PACU ITIAK TURBO

Dokumen ini disusun sebagai panduan kerja paralel **Hackathon 24 Jam** untuk proyek game **PACU ITIAK TURBO** (Node.js + HTML5 Canvas 2D + Google Gemini 2.5 Flash) agar setiap anggota tim memiliki tanggung jawab jelas, tidak bentrok saat mengedit file, dan dapat langsung menggunakan **Gemini** secara optimal.

---

## 🎯 Ringkasan Pembagian Peran

| No | Nama | Peran Utama | Fokus Area & File Tanggung Jawab |
| :--- | :--- | :--- | :--- |
| 1 | **Azmi** | **Asset, Audio & Kurasi Budaya** | Aset visual, gambar Ensiklopedia Mini (`public/images/encyclopedia/`), referensi visual (`docs/references/`), SFX/BGM, & akurasi budaya Minang |
| 2 | **Aldi** | **Gameplay, Fisika & Canvas 2D** | Mekanik balapan, fisika statistik itik, animasi pajoki/penonton/rintangan (`public/js/game.js`, `public/js/renderer.js`, `public/js/audio.js`) |
| 3 | **Upi** | **Backend Node.js & Gemini AI** | Server HTTP, integrasi Gemini 2.5 Flash JSON terstruktur, prompt engineering, & papan skor (`server.js`, `.env.example`, `data/leaderboard.json`) |
| 4 | **Mifta** | **UI/UX, Integrasi Fitur, QA & Pitch** | Tampilan 3 layar & modal, Ensiklopedia Mini 1-per-1, voice/touch control, QA end-to-end, & materi presentasi (`public/index.html`, `public/style.css`, `public/js/main.js`, `public/js/ai-client.js`) |

---

## ✅ Aturan Wajib Centang Progress Per Fitur (Perintah untuk Gemini)

Setiap anggota tim yang menggunakan **Gemini / Antigravity** **WAJIB** mematuhi alur pelacakan fitur berikut:

1. **Kerjakan satu fitur per satu fitur** sesuai daftar tugas milik anggota yang sedang aktif (**Azmi**, **Aldi**, **Upi**, atau **Mifta**).
2. **Setiap kali 1 fitur selesai dikerjakan dan diverifikasi**, Gemini **WAJIB langsung mengedit file `docs/PEMBAGIAN_TUGAS_TIM.md` dan mengubah `- [ ]` menjadi `- [x]`** tepat pada baris fitur yang telah dikerjakan.
3. **Dilarang mencentang fitur** yang baru direncanakan, setengah jadi, atau belum diverifikasi/dites.
4. **Dilarang mengubah status centang milik anggota lain** — hanya ubah checkbox pada daftar tugas milik sendiri (serta baris milik sendiri di bagian `Checklist Final Sebelum Demo ke Juri`).
5. **Setiap selesai mencentang `[x]`**, berikan ringkasan singkat berisi:
   - Fitur yang baru dicentang `[x]`
   - File yang diubah / dibuat
   - Fitur berikutnya yang masih `- [ ]` pada daftar anggota tersebut.

---

## 👤 Rincian Tugas Masing-Masing Anggota

### 1. Azmi — Asset, Audio & Kurasi Budaya Minangkabau
**Fokus Utama:** Memastikan seluruh visual, gambar ilustrasi/foto, aset suara, dan representasi budaya Minangkabau tampil memukau dan akurat.

**Folder / File Tanggung Jawab:**
- `public/images/encyclopedia/` (aset gambar 7+ topik Ensiklopedia Mini)
- `docs/references/` (referensi konsep visual & sprite sheet)
- Materi budaya & palet warna adat (*Marawa* Hitam–Merah–Kuning, *Pucuak Rabuang*, *Rumah Gadang* atap *gonjong*, *deta/saluak* Minang)

**Daftar Tugas Detail:**
- [ ] Menyiapkan dan menyempurnakan gambar/ilustrasi untuk **Ensiklopedia Mini** (`pacu-itiak.svg`, `itiak-dareh.svg`, `marawa.svg`, `lembah-harau.svg`, `rumah-gadang.svg`, `pucuak-rabuang.svg`, `alam-takambang.svg`) atau menggantinya dengan ilustrasi/foto beresolusi tinggi bertema Minangkabau.
- [ ] Memeriksa akurasi budaya di seluruh aset visual (pastikan pajoki memakai *deta/saluak* bersudut khas Minang—bukan blangkon Jawa—bendera *Marawa* 3 warna vertikal, dan atap *Rumah Gadang* melengkung *gonjong*).
- [ ] Menyiapkan daftar palet warna, referensi pose itik terbang, pajoki melempar, dan penonton pematang sawah untuk diserahkan ke **Aldi**.
- [ ] Mencari/merapikan referensi efek suara (kepakan sayap, kwek itik, teriakan sorak *ondai*, tabrakan, musik suasana *talempong/saluang* ringan) bila ingin menambah variasi pada Web Audio di `public/js/audio.js`.
- [ ] Menyusun teks narasi & foto budaya tambahan untuk fitur **Tambah Info** di Ensiklopedia Mini serta catatan presentasi nilai budaya bagi **Mifta**.

**Output / Deliverable:**
- Paket gambar siap pakai di `public/images/encyclopedia/` (rasio 16:10, tajam & ringan).
- Panduan gaya visual & budaya Minangkabau untuk gameplay dan UI.

**Prompt Siap-Salin untuk Gemini (Azmi):**
```text
Halo Gemini, saya Azmi (Asset, Audio & Kurasi Budaya Minangkabau) di proyek "PACU ITIAK TURBO".
Baca file docs/PEMBAGIAN_TUGAS_TIM.md dan fokus hanya pada bagian tugas milik Azmi.

Aturan kerja wajib:
1. Kerjakan tugas Azmi SATU FITUR PER SATU FITUR, fokus di public/images/encyclopedia/ dan docs/references/.
2. Jaga akurasi budaya Minangkabau: pajoki memakai deta/saluak bersudut (JANGAN blangkon), baju Taluak Balango, bendera Marawa 3 warna vertikal Hitam-Merah-Kuning, atap gonjong Rumah Gadang, dan motif Pucuak Rabuang.
3. SETIAP KALI 1 fitur selesai dikerjakan dan file asetnya sudah terverifikasi ada/valid, WAJIB langsung ubah `- [ ]` menjadi `- [x]` pada baris fitur tersebut di docs/PEMBAGIAN_TUGAS_TIM.md. Jangan centang fitur yang belum selesai, dan jangan sentuh centang milik Aldi, Upi, atau Mifta.
4. Setelah itu, laporkan fitur yang baru dicentang [x], file yang berubah, dan tanya apakah ingin lanjut ke fitur [ ] berikutnya.
```

---

### 2. Aldi — Gameplay, Fisika & Canvas 2D Programmer
**Fokus Utama:** Membangun mesin balapan 60 FPS yang seru, responsif, menantang, dan menampilkan animasi lapangan Payakumbuh secara mulus.

**File Tanggung Jawab:**
- `public/js/game.js`
- `public/js/renderer.js`
- `public/js/audio.js` (penyesuaian SFX & BGM Web Audio API)

**Daftar Tugas Detail:**
- [x] Menjaga dan menyempurnakan siklus fase balapan (`launching` → `throwing` → `racing` → `finished` / `eliminated`).
- [x] Mengkalibrasi **4 statistik itik** (`launchPower`, `wingAgility`, `stamina`, `windResist`) di `computePhysicsProfile()` agar terasa signifikan di gameplay, termasuk aturan kapasitas kepak (`maxFlaps = stamina + 2`).
- [x] Menyempurnakan mekanik rintangan & pickup: stun **1 detik** saat menabrak orang-orangan sawah/layangan, eliminasi saat jatuh ke tanah, pemulihan stamina dari **Padi Emas** & **Updraft**, serta 3 efek **Turbo** (`speed`, `shield`, `lift`).
- [x] Merawat kualitas visual Canvas 2D di `renderer.js`: panggung start & 4 *pajoki* (`PAJOKI KAMU` terlihat jelas), penonton pematang sawah dengan variasi karakter & animasi gerak yang hidup, tebing Lembah Harau, *Rumah Gadang*, dan garis *FINISH* *Marawa*.
- [x] Menjalankan uji runtime render (`node --check` dan simulasi `RaceEngine` di semua fase) agar bebas `ReferenceError` sebelum digabung ke tim.

**Output / Deliverable:**
- Gameplay `60 FPS` yang seimbang, adiktif, bebas bug render, dan cocok untuk dimainkan juri dalam 1–2 menit.

**Prompt Siap-Salin untuk Gemini (Aldi):**
```text
Halo Gemini, saya Aldi (Gameplay, Fisika & Canvas 2D Programmer) di proyek "PACU ITIAK TURBO".
Baca file docs/PEMBAGIAN_TUGAS_TIM.md dan fokus hanya pada bagian tugas milik Aldi.

Aturan kerja wajib:
1. Kerjakan tugas Aldi SATU FITUR PER SATU FITUR, fokus hanya pada public/js/game.js, public/js/renderer.js, dan public/js/audio.js.
2. Jaga mekanik inti: fase launching -> throwing -> racing -> finished/eliminated, rumus maxFlaps = stamina + 2, stun 1.0 detik saat menabrak rintangan, eliminasi jika jatuh ke tanah, 4 pajoki di garis start, serta animasi penonton pematang.
3. SETIAP KALI 1 fitur selesai dikerjakan dan sudah lolos uji `node --check` serta tes runtime render tanpa ReferenceError, WAJIB langsung ubah `- [ ]` menjadi `- [x]` pada baris fitur tersebut di docs/PEMBAGIAN_TUGAS_TIM.md. Jangan sentuh centang milik Azmi, Upi, atau Mifta.
4. Setelah mencentang [x], tampilkan ringkasan fitur yang selesai, file yang diubah, dan fitur [ ] berikutnya.
```

---

### 3. Upi — Backend Node.js & Gemini AI Engineer
**Fokus Utama:** Memastikan integrasi **Google Gemini (`gemini-2.5-flash`)** berjalan cepat, menghasilkan JSON terstruktur yang valid, dan memiliki fallback lokal anti-gagal saat demo.

**File Tanggung Jawab:**
- `server.js`
- `.env.example` (dan konfigurasi `.env` lokal saat demo — *jangan pernah dibagikan*)
- `data/leaderboard.json`

**Daftar Tugas Detail:**
- [x] Merawat 4 endpoint utama di `server.js`:
  - `GET /api/config` (status mode AI aktif: `gemini`, `openai`, atau `local-ai`)
  - `POST /api/racik-itiak` (mengubah resep bebas pemain → JSON statistik itik, skill Turbo, cuaca Harau, kutipan pelatih, & **Rival Nemesis AI**)
  - `POST /api/komentator` (mengubah telemetri akhir balapan → komentar jenaka Bahasa Indonesia + logat Minang, judul gelar, & tips *Tuo Itiak*)
  - `GET / POST /api/leaderboard` (menyimpan Top 5 rekor tercepat ke `data/leaderboard.json`)
- [x] Mengoptimalkan *system prompt* dan skema JSON Gemini agar respons cepat (< 3 detik), tidak pernah menghasilkan nilai di luar batas (`clampInt`, `normalizeStats`), dan aman dari karakter aneh.
- [x] Menguji skenario kegagalan jaringan / API timeout (`AI_TIMEOUT_MS`) sehingga server otomatis jatuh dengan mulus ke mesin fallback lokal (`local-ai`) tanpa membuat layar pemain hang.
- [x] Memastikan `serveStatic` di `server.js` melayani semua aset termasuk `.svg`, `.png`, `.jpg`, `.webp` di `public/images/encyclopedia/` dengan header `Content-Type` yang tepat.

**Output / Deliverable:**
- Backend Node.js tanpa dependensi eksternal (`npm start`), integrasi Gemini Live yang terverifikasi lewat `curl`/`Invoke-RestMethod`, dan papan skor persisten.

**Prompt Siap-Salin untuk Gemini (Upi):**
```text
Halo Gemini, saya Upi (Backend Node.js & Gemini AI Engineer) di proyek "PACU ITIAK TURBO".
Baca file docs/PEMBAGIAN_TUGAS_TIM.md dan fokus hanya pada bagian tugas milik Upi.

Aturan kerja wajib:
1. Kerjakan tugas Upi SATU FITUR PER SATU FITUR, fokus hanya pada server.js, .env.example, dan data/leaderboard.json (jangan bocorkan atau bagikan file .env).
2. Jaga kontrak endpoint GET /api/config, POST /api/racik-itiak, POST /api/komentator, GET/POST /api/leaderboard, serta fallback local-ai dan MIME types aset gambar di serveStatic.
3. SETIAP KALI 1 fitur selesai dikerjakan dan sudah diuji lewat `node --check server.js` serta probe HTTP endpoint terkait, WAJIB langsung ubah `- [ ]` menjadi `- [x]` pada baris fitur tersebut di docs/PEMBAGIAN_TUGAS_TIM.md. Jangan sentuh centang milik Azmi, Aldi, atau Mifta.
4. Setelah mencentang [x], laporkan fitur yang selesai, hasil uji endpoint, dan fitur [ ] berikutnya.
```

---

### 4. Mifta — UI/UX Frontend, Integrasi Fitur, QA & Pitching Lead
**Fokus Utama:** Menghubungkan frontend dengan backend/game engine, memoles antarmuka bertema *Marawa*, memverifikasi kualitas keseluruhan game, serta memimpin presentasi demo ke juri.

**File Tanggung Jawab:**
- `public/index.html`
- `public/style.css`
- `public/js/main.js`
- `public/js/ai-client.js`
- `README.md` (catatan demo & presentasi)

**Daftar Tugas Detail:**
- [x] Merawat alur 3 layar utama (`#screen-prep`, `#screen-race`, `#screen-podium`) beserta HUD atas/bawah, kontrol sentuh mobile (`KEPAK` & `TURBO`), dan kontrol suara mic (`Bicara Resep` & teriak `TURBO`).
- [x] Menyempurnakan tampilan modal interaktif: **Inspektor `🔍 JSON AI`**, **Top 5 Papan Skor**, dan **Ensiklopedia Mini 1-per-1** (termasuk alur upload/drag-drop/URL gambar hasil kolaborasi dengan **Azmi**).
- [x] Menjaga ketahanan `showPodium()` dan `ai-client.js` agar telemetri, komentar AI, dan papan skor selalu tampil utuh baik saat menang, kalah, maupun tereliminasi.
- [x] Melakukan **QA End-to-End** lintas ukuran layar (desktop 1280×720 & mobile) serta memeriksa tidak ada error di DevTools Console.
- [ ] Menyiapkan **skenario demo 3 menit untuk juri**: contoh resep unik untuk mengetes AI secara langsung, menunjukkan tab `🔍 JSON AI` sebagai bukti *AI-driven physics*, memperlihatkan Ensiklopedia Mini bergambar, dan membagi peran bicara saat presentasi.

**Output / Deliverable:**
- Antarmuka web yang responsif, bebas error JS/DOM, serta *pitch deck*/alur demo live yang meyakinkan.

**Prompt Siap-Salin untuk Gemini (Mifta):**
```text
Halo Gemini, saya Mifta (UI/UX Frontend, Integrasi Fitur, QA & Pitching Lead) di proyek "PACU ITIAK TURBO".
Baca file docs/PEMBAGIAN_TUGAS_TIM.md dan fokus hanya pada bagian tugas milik Mifta.

Aturan kerja wajib:
1. Kerjakan tugas Mifta SATU FITUR PER SATU FITUR, fokus pada public/index.html, public/style.css, public/js/main.js, public/js/ai-client.js, dan README.md.
2. Jaga alur 3 layar (#screen-prep, #screen-race, #screen-podium), modal Ensiklopedia Mini 1-per-1, Inspektor JSON AI, Top 5 Papan Skor, kontrol mobile/suara, dan kesiapan demo 3 menit.
3. SETIAP KALI 1 fitur selesai dikerjakan dan sudah lolos pengecekan ID DOM, sintaks JS, serta simulasi/QA antarmuka, WAJIB langsung ubah `- [ ]` menjadi `- [x]` pada baris fitur tersebut di docs/PEMBAGIAN_TUGAS_TIM.md. Jangan sentuh centang milik Azmi, Aldi, atau Upi.
4. Setelah mencentang [x], laporkan fitur yang baru dicentang, file yang diubah, dan fitur [ ] berikutnya.
```

---

## 🔒 Matriks Kepemilikan File (Anti-Konflik Kerja)

Untuk mencegah tabrakan kode saat menggabungkan pekerjaan tim:

| File / Folder | Pemilik Utama | Kolaborator | Aturan Edit |
| :--- | :--- | :--- | :--- |
| `public/images/encyclopedia/*` & `docs/references/*` | **Azmi** | Mifta | Azmi upload/ganti aset gambar; beri tahu Mifta jika ada nama file baru |
| `public/js/game.js`, `public/js/renderer.js`, `public/js/audio.js` | **Aldi** | Azmi | Hanya Aldi yang ubah logika fisika & Canvas; kontrak fungsi ke `main.js` tetap dijaga |
| `server.js`, `.env.example`, `data/leaderboard.json` | **Upi** | Mifta | Hanya Upi yang ubah API & prompt Gemini; struktur JSON response tidak diubah sepihak |
| `public/index.html`, `public/style.css`, `public/js/main.js`, `public/js/ai-client.js` | **Mifta** | Aldi, Upi | Mifta menjaga ID elemen HTML dan pemanggilan ke `PacuItiak.Game` & `PacuItiak.AIClient` |

---

## ⏱️ Timeline Kerja Paralel (24 Jam Hackathon)

| Fase & Waktu | Azmi (Aset & Budaya) | Aldi (Gameplay & Canvas) | Upi (Backend & Gemini AI) | Mifta (UI/UX, QA & Pitch) |
| :--- | :--- | :--- | :--- | :--- |
| **Jam 0–4**<br>*Setup & Fondasi* | Finalisasi palet warna Minang & daftar gambar 7 topik budaya | Cek `RaceEngine` & `renderer.js` berjalan mulus di canvas 1280×720 | Siapkan `.env` berisi `GEMINI_API_KEY` & uji `/api/config` = `gemini` | Pastikan semua layar, modal, & font tema *Marawa* tampil rapi |
| **Jam 4–12**<br>*Produksi Inti* | Buat/kurasi seluruh gambar di `public/images/encyclopedia/` | Tuning fisika statistik, 4 pajoki start, & animasi penonton | Tuning prompt `/api/racik-itiak` & `/api/komentator` + skor | Integrasi UI Ensiklopedia 1-per-1, preview efek statistik, & touch/voice |
| **Jam 12–19**<br>*Integrasi Penuh* | Verifikasi akurasi budaya di layar game & Ensiklopedia Mini | Integrasi feedback visual turbo/stun + sinkronisasi audio | Uji stres API Gemini & fallback `local-ai` + simpan Top 5 | Uji penuh siklus Persiapan → Balap → Podium → Ulang (desktop & HP) |
| **Jam 19–24**<br>*Polish & Demo* | Tambah aset foto/ilustrasi cadangan & bantu cek visual slide | Freeze perubahan fisika besar; fokus perbaikan bug minor | Freeze `server.js`; siapkan kuota/key Gemini cadangan | Latihan *live demo* 3 menit, siapkan resep demo & buka `🔍 JSON AI` |

---

## ✅ Checklist Final Sebelum Demo ke Juri

- [ ] **Upi:** Server `npm start` menyala tanpa error, `GET /api/config` menunjukkan `"mode": "gemini"` (atau siap fallback `local-ai`).
- [ ] **Azmi:** Seluruh 7 gambar di `public/images/encyclopedia/` tampil tajam di modal Ensiklopedia Mini tanpa ikon rusak.
- [ ] **Aldi:** Pada garis start terlihat 4 *pajoki* (`PAJOKI KAMU` jelas), penonton di pematang aktif bergerak, stun 1 detik & eliminasi berjalan sesuai aturan.
- [ ] **Mifta:** Hard refresh browser (`Ctrl + F5`), uji 1 resep baru dengan AI, buka modal `🔍 JSON AI`, mainkan 1 ronde sampai Podium untuk memastikan Komentator AI & Top 5 Papan Skor terisi penuh.
