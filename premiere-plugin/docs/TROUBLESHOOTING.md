# Panduan Troubleshooting

## Error: "Adobe Premiere Pro API tidak tersedia"
**Penyebab:** Plugin dijalankan di luar Premiere Pro (misalnya, dibuka langsung di browser).  
**Solusi:** Pastikan plugin dimuat melalui UXP Developer Tool dan dijalankan di dalam Premiere Pro.

---

## Error: "Rate limit: ..."
**Penyebab:** Terlalu banyak request ke Google API dalam waktu singkat.  
**Solusi:** Plugin secara otomatis retry dengan exponential backoff. Tunggu beberapa saat dan coba lagi.

---

## Error: "Transkripsi timeout setelah 20 menit"
**Penyebab:** File audio sangat panjang dan Google API membutuhkan waktu lebih lama.  
**Solusi:**
- Potong video menjadi segmen yang lebih pendek (<30 menit)
- Periksa koneksi internet
- Coba lagi di waktu lain (server Google mungkin sibuk)

---

## Hasil Transkripsi Tidak Akurat
**Penyebab umum:**
- Kualitas audio rendah / banyak noise
- Aksen regional yang kuat
- Bahasa campuran (code-switching Indonesia/Inggris/daerah)

**Solusi:**
- Edit transkrip secara manual sebelum generate subtitle
- Gunakan mikrofon yang lebih baik saat perekaman
- Aktifkan Gemini untuk perbaikan ejaan

---

## Gemini Tidak Mengembalikan Format SRT
**Penyebab:** Respons Gemini berformat berbeda (markdown, plain text).  
**Solusi:** Plugin secara otomatis membersihkan respons Gemini. Jika masih gagal:
- Nonaktifkan "Perbaiki Ejaan (Gemini)" dan generate subtitle tanpa AI
- Edit subtitle secara manual di panel preview

---

## Subtitle Tidak Muncul di Timeline
**Penyebab:** Premiere Pro tidak mendukung penyisipan caption track via UXP di versi tertentu.  
**Solusi:**
- Ekspor sebagai SRT dan import manual: **File → Import** → pilih file .srt
- Gunakan Premiere Pro **Captions panel** untuk import subtitle

---

## File Audio Tidak Dapat Diekstrak
**Penyebab:** Clip menggunakan codec yang tidak didukung untuk export.  
**Solusi:**
- Coba dengan format video lain (MP4 H.264 lebih kompatibel)
- Export audio secara manual: **File → Export → Media** → pilih format WAV
- Gunakan file WAV hasil export manual, drag ke timeline lalu pilih

---

## API Key Tersimpan Tetapi Tidak Berfungsi
**Penyebab:** localStorage di UXP mungkin ter-reset setelah update plugin.  
**Solusi:**
- Masukkan kembali API key di tab Pengaturan
- Klik "Simpan Pengaturan"
