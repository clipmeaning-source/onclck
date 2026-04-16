# Indonesian Transcriber & Auto-Subtitle

Plugin Adobe Premiere Pro untuk transkripsi video berbahasa Indonesia dan pembuatan subtitle otomatis menggunakan Google Speech-to-Text dan Google Gemini AI.

## Fitur

- **Transkripsi otomatis** – Google Speech-to-Text dengan dukungan Bahasa Indonesia (`id-ID`)
- **Generate subtitle** – Gemini AI memperbaiki ejaan, memecah kalimat, dan mengatur timing
- **Integrasi timeline** – Sisipkan subtitle langsung ke caption track Premiere Pro
- **Ekspor SRT & VTT** – Format subtitle standar industri
- **Free tier friendly** – Berjalan di free tier Google Cloud (60 mnt/bln) dan Gemini API

## Instalasi Cepat

```bash
npm install
npm run build
```

Muat `dist/manifest.json` via Adobe UXP Developer Tool. Lihat [docs/INSTALLATION.md](docs/INSTALLATION.md) untuk panduan lengkap.

## Struktur Proyek

```
premiere-plugin/
├── manifest.json           # Plugin definition (UXP)
├── package.json
├── webpack.config.js
├── src/
│   ├── index.html          # Panel UI
│   ├── index.css           # Dark theme styles
│   ├── index.js            # Main controller
│   ├── api/
│   │   ├── transcribeService.js   # Google Speech-to-Text
│   │   ├── geminiService.js       # Google Gemini AI
│   │   └── premiereAPI.js         # Premiere Pro DOM API
│   ├── utils/
│   │   ├── audioExtractor.js      # WAV chunking
│   │   ├── subtitleFormatter.js   # SRT/VTT parsing & generation
│   │   ├── fileHandler.js         # UXP file I/O
│   │   └── settingsManager.js     # localStorage persistence
│   └── ui/
│       └── components.js          # Reusable UI components
└── docs/
    ├── INSTALLATION.md
    ├── USER_MANUAL.md
    ├── TROUBLESHOOTING.md
    └── samples/
        ├── sample.srt
        └── sample.vtt
```

## Penggunaan

1. Pilih clip di timeline Premiere Pro
2. Klik **"Ambil Clip dari Timeline"**
3. Klik **"Ekstrak Audio & Transkripsi"**
4. Klik **"Generate Subtitle dengan Gemini"**
5. Klik **"Sisipkan Subtitle ke Timeline"** atau ekspor SRT/VTT

Lihat [docs/USER_MANUAL.md](docs/USER_MANUAL.md) untuk panduan lengkap.

## API Keys yang Dibutuhkan

| Layanan | Digunakan untuk | Free Tier |
|---|---|---|
| Google Cloud Speech-to-Text | Transkripsi audio | 60 mnt/bulan |
| Google Gemini API | Perbaikan subtitle | 15 req/menit |

## Persyaratan

- Adobe Premiere Pro 2024 (v24.0+)
- Node.js 14+
- Koneksi internet

## Lisensi

MIT
