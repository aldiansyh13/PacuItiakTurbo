# Folder Aset Audio PACU ITIAK TURBO

- `shouts/` — File teriakan penonton & joki bahasa Minang (`.wav`, `.mp3`, `.ogg`, atau `.webm`), otomatis terdeteksi dan diputar oleh `public/js/audio.js` sesuai momen balapan.
- `samples/` — Sampel audio Uda Komentator untuk pengujian pelafalan di `http://localhost:3000/audio-studio.html`.

## Cara Mengisi File Audio
1. **Otomatis via Gemini 3.8 Flash TTS (native Minangkabau Latin):**
   - Isi `GEMINI_API_KEY=...` di `.env`, lalu jalankan `npm run generate-audio` (atau klik tombol **Generate** di `audio-studio.html`).
2. **Rekam Suara Asli Tim (Paling Autentik):**
   - Jalankan `npm start`, buka `http://localhost:3000/audio-studio.html`, lalu klik **🎙️ Rekam** pada setiap baris teriakan—file otomatis tersimpan ke `public/audio/shouts/<id>.webm` dan langsung aktif di dalam game!
