# Panduan Pengguna – Indonesian Transcriber & Auto-Subtitle

## Gambaran Umum

Plugin ini memungkinkan Anda untuk:
- **Mentranskrip** audio/video berbahasa Indonesia secara otomatis
- **Membuat subtitle** dalam format SRT/VTT menggunakan AI (Gemini)
- **Menyisipkan subtitle** langsung ke timeline Premiere Pro

---

## Alur Kerja Dasar

```
Pilih Clip → Ekstrak Audio → Transkripsi → Generate Subtitle → Sisipkan/Ekspor
```

---

## Tab Transkripsi

### 1. Pilih Clip dari Timeline

1. Di Premiere Pro timeline, **klik satu kali** pada clip video/audio yang ingin ditranskrip
2. Di panel plugin, klik **"Ambil Clip dari Timeline"**
3. Informasi clip (nama, durasi, format) akan tampil di panel

> **Tip:** Plugin mengambil clip yang sedang dipilih di sequence aktif.

### 2. Konfigurasi Transkripsi

| Pengaturan | Keterangan |
|---|---|
| Bahasa Audio | Pilih "Bahasa Indonesia" untuk konten berbahasa Indonesia |
| Model Transkripsi | "Latest Long" untuk akurasi terbaik; "Latest Short" untuk kecepatan |

**Model yang tersedia:**
- **Latest Long** – Akurasi tertinggi, cocok untuk video panjang
- **Latest Short** – Lebih cepat, cocok untuk klip pendek (<60 detik)
- **Video Optimized** – Dioptimalkan untuk audio dari video
- **Phone Call** – Untuk audio berkualitas rendah/telepon

### 3. Mulai Transkripsi

Klik **"Ekstrak Audio & Transkripsi"**. Proses berlangsung dalam 3 tahap:
1. **Ekstraksi Audio** – Premiere Pro mengekspor track audio ke file WAV sementara
2. **Kirim ke API** – File dikirim ke Google Speech-to-Text
3. **Tampilkan Hasil** – Transkrip muncul di area teks

**Progress bar** menunjukkan tahap yang sedang berjalan.

### 4. Edit Transkrip (Opsional)

Area teks dapat langsung diedit. Anda bisa:
- Memperbaiki kata-kata yang salah dikenali
- Menambahkan tanda baca
- Menghapus bagian yang tidak relevan

Klik **"Salin"** untuk menyalin transkrip ke clipboard.

---

## Tab Subtitle

### 5. Konfigurasi Subtitle

| Pengaturan | Default | Keterangan |
|---|---|---|
| Maks. karakter/baris | 40 | Panjang maksimal satu baris subtitle |
| Maks. baris/subtitle | 2 | Jumlah baris per subtitle block |
| Perbaiki Ejaan (Gemini) | Aktif | Gunakan Gemini untuk perbaikan otomatis |

### 6. Generate Subtitle

Klik **"Generate Subtitle dengan Gemini"**.

Jika Gemini diaktifkan, AI akan:
- Memperbaiki ejaan sesuai PUEBI
- Memecah kalimat panjang menjadi subtitle yang mudah dibaca
- Mengatur timing berdasarkan ritme bicara
- Menambahkan tanda baca yang tepat

Hasil ditampilkan di panel **Preview Subtitle** dalam format SRT yang dapat dibaca.

### 7. Sisipkan ke Timeline

Klik **"Sisipkan Subtitle ke Timeline"** untuk:
- Membuat caption track baru bernama "Transcriber Subtitles"
- Menyisipkan semua subtitle block sesuai timing-nya
- Menerapkan style (ukuran font, posisi) dari pengaturan

### 8. Ekspor File

| Tombol | Output |
|---|---|
| **Ekspor SRT** | File `.srt` standar (kompatibel dengan semua player) |
| **Ekspor VTT** | File `.vtt` (untuk web player HTML5) |

File disimpan di direktori output yang sudah dikonfigurasi.

---

## Tab Pengaturan

### API Keys
Masukkan API key Google Cloud dan Gemini. Klik ikon mata (👁) untuk tampilkan/sembunyikan key.

### Direktori Output
Folder untuk menyimpan:
- File audio sementara (dihapus otomatis setelah transkripsi)
- File subtitle yang diekspor

### Preferensi Subtitle
| Pengaturan | Keterangan |
|---|---|
| Ukuran Font | Ukuran font caption di Premiere (24–48px) |
| Posisi | Posisi vertikal subtitle (Bawah/Atas/Tengah) |

---

## Format Output

### SRT (SubRip Subtitle)
```
1
00:00:01,000 --> 00:00:03,500
Halo, selamat datang di
saluran YouTube kami.

2
00:00:03,600 --> 00:00:06,200
Hari ini kita akan membahas
tentang teknologi AI.
```

### VTT (WebVTT)
```
WEBVTT

1
00:00:01.000 --> 00:00:03.500
Halo, selamat datang di
saluran YouTube kami.
```

---

## Tips & Trik

### Meningkatkan Akurasi Transkripsi
- Pastikan audio jelas dan minim noise latar
- Gunakan model "Video Optimized" untuk konten video
- Jika ada aksen daerah, pertimbangkan mengedit transkrip secara manual

### Optimasi Subtitle
- Gunakan maks. 40 karakter/baris untuk keterbacaan optimal di layar penuh
- Subtitle 2-5 detik per block adalah standar industri
- Aktifkan Gemini untuk perbaikan ejaan otomatis

### Batasan Free Tier
| Layanan | Batas Gratis |
|---|---|
| Google Speech-to-Text | 60 menit/bulan |
| Gemini API | 15 request/menit, 1 juta token/hari |

### File Audio Panjang
Untuk video >55 detik, plugin secara otomatis memecah audio menjadi chunk dan menggabungkan hasilnya.

---

## Keyboard Shortcuts

Plugin tidak mendaftarkan shortcut keyboard kustom. Gunakan shortcut Premiere Pro bawaan untuk memilih clip di timeline.
