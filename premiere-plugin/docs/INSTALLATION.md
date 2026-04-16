# Panduan Instalasi – Indonesian Transcriber & Auto-Subtitle

## Persyaratan Sistem

| Komponen | Minimum |
|---|---|
| Adobe Premiere Pro | v24.0 (2024) atau lebih baru |
| Node.js | v14 atau lebih baru |
| OS | Windows 10/11, macOS 12+ |
| Koneksi Internet | Diperlukan untuk API calls |

---

## Langkah 1: Siapkan API Keys

### A. Google Cloud Speech-to-Text

1. Buka [Google Cloud Console](https://console.cloud.google.com)
2. Buat project baru atau pilih project yang ada
3. Aktifkan **Speech-to-Text API**:
   - Navigasi ke **APIs & Services → Library**
   - Cari "Speech-to-Text API"
   - Klik **Enable**
4. Buat API Key:
   - Navigasi ke **APIs & Services → Credentials**
   - Klik **Create Credentials → API Key**
   - **Penting:** Batasi key hanya untuk Speech-to-Text API
   - Salin API Key Anda

> **Free Tier:** 60 menit audio/bulan. Cukup untuk ~20 video pendek.

### B. Google Gemini API

1. Buka [Google AI Studio](https://aistudio.google.com/app/apikey)
2. Sign in dengan akun Google
3. Klik **Create API Key**
4. Salin API Key Anda

> **Free Tier:** 15 request/menit, 1 juta token/hari. Sangat cukup untuk penggunaan normal.

---

## Langkah 2: Build Plugin

```bash
# Clone / download plugin
cd premiere-plugin

# Install dependencies
npm install

# Build untuk production
npm run build
```

Hasil build ada di folder `dist/`.

---

## Langkah 3: Install Plugin di Premiere Pro

### Metode A: UXP Developer Tool (Recommended untuk Development)

1. Download [Adobe UXP Developer Tool](https://developer.adobe.com/photoshop/uxp/2022/guides/devtool/)
2. Buka UXP Developer Tool
3. Klik **Add Plugin**
4. Pilih file `dist/manifest.json` dari folder plugin ini
5. Klik **Load** → Plugin dimuat ke Premiere Pro

### Metode B: Package & Install (.ccx)

```bash
# Build package
npm run package
```

1. Cari file `indonesian-transcriber-v1.0.0.ccx` di folder `dist/`
2. Double-click file `.ccx` untuk install
3. Ikuti wizard instalasi Adobe

---

## Langkah 4: Aktifkan Plugin di Premiere Pro

1. Buka Adobe Premiere Pro
2. Menu **Window → Extensions → Indonesian Transcriber & Auto-Subtitle**
3. Panel plugin akan muncul di interface

---

## Langkah 5: Konfigurasi API Keys

1. Di panel plugin, klik tab **Pengaturan**
2. Masukkan **Google Cloud API Key**
3. Masukkan **Gemini API Key**
4. Pilih **Direktori Output** untuk menyimpan file subtitle
5. Klik **Simpan Pengaturan**

---

## Troubleshooting

### Plugin tidak muncul di menu Window
- Pastikan Premiere Pro versi 24.0+
- Coba restart Premiere Pro
- Periksa UXP Developer Tool: plugin harus berstatus "Loaded"

### Error "API key tidak valid"
- Periksa kembali API key yang dimasukkan (tidak ada spasi)
- Pastikan API Speech-to-Text sudah diaktifkan di Google Cloud Console
- Cek billing account aktif (meskipun menggunakan free tier)

### Audio tidak berhasil diekstrak
- Pastikan ada clip video yang dipilih di timeline
- Klik "Ambil Clip dari Timeline" terlebih dahulu
- Pastikan sequence aktif memiliki audio track

### Transkripsi lambat
- File audio besar (>55 detik) akan dipecah secara otomatis
- Koneksi internet lambat akan memperlambat proses
- Gunakan model "Latest Short" untuk kecepatan lebih tinggi
