'use strict';

/**
 * Wrapper around Google Gemini REST API (generateContent endpoint).
 * Used to refine raw transcripts into properly formatted SRT subtitles.
 */
export class GeminiService {
  static ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
  static MODEL = 'gemini-1.5-flash';

  constructor(apiKey) {
    if (!apiKey) throw new Error('Gemini API key diperlukan');
    this.apiKey = apiKey;
  }

  /**
   * Send transcript + word timings to Gemini; get back an SRT string.
   *
   * @param {string} transcript
   * @param {Array}  wordTimings  [{word, startTime, endTime}]
   * @param {object} options
   * @param {number} options.maxCharsPerLine
   * @param {number} options.maxLinesPerBlock
   * @param {string} options.language  BCP-47 code, default 'id-ID'
   * @param {Function} options.onProgress
   * @returns {string}  SRT content
   */
  async refineTranscriptToSRT(transcript, wordTimings = [], options = {}) {
    const {
      maxCharsPerLine = 40,
      maxLinesPerBlock = 2,
      language = 'id-ID',
      onProgress,
    } = options;

    const progress = onProgress || (() => {});
    progress(10, 'Menyiapkan prompt Gemini...');

    const timingContext = wordTimings.length > 0
      ? `\n\nInformasi timing kata (gunakan sebagai referensi waktu):\n${
          wordTimings.slice(0, 200).map((w) => `${w.startTime.toFixed(2)}s: ${w.word}`).join(', ')
        }`
      : '';

    const prompt = `Kamu adalah ahli subtitle Bahasa Indonesia. Ubah transkrip berikut menjadi format SRT yang baik.

Aturan penting:
1. Perbaiki ejaan dan tanda baca sesuai PUEBI (Pedoman Umum Ejaan Bahasa Indonesia)
2. Pecah kalimat panjang agar mudah dibaca (maks. ${maxCharsPerLine} karakter per baris)
3. Maks. ${maxLinesPerBlock} baris per subtitle block
4. Setiap subtitle tampil sekitar 2-5 detik
5. Gunakan timing yang alami sesuai ritme bicara
6. Format output HANYA SRT murni tanpa penjelasan apapun
7. Bahasa: ${language}

Format SRT yang benar:
1
00:00:01,000 --> 00:00:03,500
Teks subtitle baris pertama
Teks subtitle baris kedua (opsional)

2
00:00:03,600 --> ...

TRANSKRIP:
${transcript}${timingContext}

OUTPUT (SRT murni):`;

    progress(30, 'Mengirim ke Gemini...');

    const body = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        topK: 40,
        topP: 0.95,
        maxOutputTokens: 8192,
      },
      safetySettings: [
        { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
      ],
    };

    const url = `${GeminiService.ENDPOINT}/${GeminiService.MODEL}:generateContent?key=${this.apiKey}`;
    const response = await this._fetchWithRetry(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    progress(80, 'Memproses respons Gemini...');

    const srt = this._extractTextFromResponse(response);
    if (!srt) throw new Error('Gemini tidak mengembalikan konten subtitle');

    progress(100, 'Selesai');
    return this._cleanSRT(srt);
  }

  /**
   * Ask Gemini to clean up / normalize a raw transcript only (no SRT).
   */
  async cleanTranscript(transcript, language = 'id-ID') {
    const prompt = `Perbaiki transkrip berikut dalam Bahasa Indonesia:
- Tambahkan tanda baca yang tepat
- Perbaiki ejaan sesuai PUEBI
- Jangan ubah isi/makna
- Kembalikan HANYA teks yang diperbaiki tanpa penjelasan

TRANSKRIP:
${transcript}`;

    const body = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.1, maxOutputTokens: 4096 },
    };

    const url = `${GeminiService.ENDPOINT}/${GeminiService.MODEL}:generateContent?key=${this.apiKey}`;
    const response = await this._fetchWithRetry(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    return this._extractTextFromResponse(response) || transcript;
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  _extractTextFromResponse(response) {
    try {
      return response.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    } catch {
      return null;
    }
  }

  _cleanSRT(raw) {
    // Strip markdown code fences if Gemini wraps output
    return raw
      .replace(/^```(?:srt)?\s*/i, '')
      .replace(/\s*```\s*$/i, '')
      .trim();
  }

  async _fetchWithRetry(url, init = {}, maxRetries = 3) {
    let lastError;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const res = await fetch(url, init);
        const json = await res.json();
        if (!res.ok) {
          const msg = json.error?.message || `HTTP ${res.status}`;
          if (res.status === 429 || res.status === 503) {
            await sleep(Math.pow(2, attempt + 1) * 1000);
            lastError = new Error(`Gemini rate limit/overload: ${msg}`);
            continue;
          }
          throw new Error(`Gemini API error: ${msg}`);
        }
        return json;
      } catch (e) {
        lastError = e;
        if (attempt < maxRetries) await sleep(Math.pow(2, attempt) * 1000);
      }
    }
    throw lastError;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
