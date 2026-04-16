# Cara Install — Indonesian Transcriber & Auto-Subtitle

## Persyaratan
- Adobe Premiere Pro 2024 (v24.0) atau lebih baru
- Koneksi internet (untuk API calls)
- **Tidak perlu** npm, Node.js, atau build step

---

## Langkah Instalasi

### 1. Download Adobe UXP Developer Tool
https://developer.adobe.com/photoshop/uxp/2022/guides/devtool/

### 2. Buka UXP Developer Tool
- Klik **Add Plugin**
- Pilih file **`manifest.json`** yang ada di folder ini
- Klik **Load**

### 3. Buka Premiere Pro
- Menu **Window → Extensions → Indonesian Transcriber & Auto-Subtitle**
- Panel plugin akan muncul

### 4. Isi API Keys (tab Pengaturan)

| API | Link Gratis | Batas Free |
|-----|-------------|------------|
| Google Cloud Speech-to-Text | https://console.cloud.google.com | 60 mnt/bulan |
| Google Gemini | https://aistudio.google.com/app/apikey | 15 req/menit |

---

## Cara Pakai

1. Pilih clip di timeline Premiere Pro
2. Klik **"Ambil Clip dari Timeline"** di panel
3. Klik **"Ekstrak Audio & Transkripsi"**
4. Klik **"Generate Subtitle dengan Gemini"**
5. Klik **"Sisipkan Subtitle ke Timeline"** atau **"Ekspor SRT/VTT"**

---

## Isi Folder Ini

```
IndonesianTranscriber/
├── manifest.json   ← Definisi plugin (dibaca UXP Developer Tool)
├── index.html      ← Tampilan panel (UI + CSS)
├── plugin.js       ← Semua logika plugin (satu file)
└── CARA_INSTALL.md ← File ini
```

Tidak ada dependency eksternal. Cukup 3 file untuk berjalan.
