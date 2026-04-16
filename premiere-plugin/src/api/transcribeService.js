'use strict';

/**
 * Wrapper around Google Cloud Speech-to-Text REST API.
 * Uses the v1p1beta1 endpoint for word-level timestamps.
 */
export class TranscribeService {
  static ENDPOINT = 'https://speech.googleapis.com/v1p1beta1/speech';
  // Free tier: 60 min/month. Chunk at 55 s to stay under 60-s synchronous limit.
  static CHUNK_SECONDS = 55;

  constructor(apiKey) {
    if (!apiKey) throw new Error('Google Cloud API key diperlukan');
    this.apiKey = apiKey;
  }

  /**
   * @param {string} audioPath  Path to exported WAV/MP3 file on disk
   * @param {object} options
   * @param {string} options.languageCode   e.g. 'id-ID'
   * @param {string} options.model          e.g. 'latest_long'
   * @param {boolean} options.enableWordTimeOffsets
   * @param {Function} options.onProgress   (pct 0-100, message) => void
   * @returns {{ transcript: string, wordTimings: Array }}
   */
  async transcribe(audioPath, options = {}) {
    const {
      languageCode = 'id-ID',
      model = 'latest_long',
      enableWordTimeOffsets = true,
      onProgress,
    } = options;

    const progress = onProgress || (() => {});

    progress(5, 'Membaca file audio...');
    const audioBytes = await this._readFileAsBase64(audioPath);
    const encoding = this._detectEncoding(audioPath);

    progress(20, 'Mengirim ke Google Speech-to-Text...');

    const body = {
      config: {
        languageCode,
        model,
        enableWordTimeOffsets,
        enableAutomaticPunctuation: true,
        useEnhanced: true,
        audioChannelCount: 1,
        encoding,
        sampleRateHertz: 16000,
        speechContexts: [
          {
            phrases: ['ya', 'tidak', 'bagaimana', 'karena', 'dengan', 'untuk', 'yang'],
            boost: 5,
          },
        ],
      },
      audio: { content: audioBytes },
    };

    const response = await this._fetchWithRetry(
      `${TranscribeService.ENDPOINT}:recognize?key=${this.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );

    progress(85, 'Memproses hasil transkripsi...');

    if (!response.results || response.results.length === 0) {
      throw new Error('Tidak ada hasil transkripsi. Pastikan audio dapat didengar dengan jelas.');
    }

    const transcript = response.results
      .map((r) => r.alternatives[0]?.transcript || '')
      .join(' ')
      .trim();

    const wordTimings = this._extractWordTimings(response.results);

    progress(100, 'Transkripsi selesai');
    return { transcript, wordTimings };
  }

  /**
   * Long audio: use LongRunningRecognize and poll until done.
   * Requires Google Cloud Storage URI instead of inline audio.
   */
  async transcribeLong(gcsUri, options = {}) {
    const { languageCode = 'id-ID', model = 'latest_long', onProgress } = options;
    const progress = onProgress || (() => {});

    progress(10, 'Memulai transkripsi async...');

    const startRes = await this._fetchWithRetry(
      `${TranscribeService.ENDPOINT}:longrunningrecognize?key=${this.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config: { languageCode, model, enableWordTimeOffsets: true, enableAutomaticPunctuation: true },
          audio: { uri: gcsUri },
        }),
      },
    );

    const operationName = startRes.name;
    progress(20, 'Menunggu hasil transkripsi...');

    // Poll every 5 seconds, up to 20 minutes
    const maxPolls = 240;
    for (let i = 0; i < maxPolls; i++) {
      await sleep(5000);
      const opRes = await this._fetchWithRetry(
        `https://speech.googleapis.com/v1/operations/${operationName}?key=${this.apiKey}`,
      );

      if (opRes.done) {
        if (opRes.error) throw new Error(`Speech API error: ${opRes.error.message}`);
        const results = opRes.response?.results || [];
        const transcript = results.map((r) => r.alternatives[0]?.transcript || '').join(' ').trim();
        const wordTimings = this._extractWordTimings(results);
        progress(100, 'Transkripsi selesai');
        return { transcript, wordTimings };
      }

      const pct = 20 + Math.round((i / maxPolls) * 75);
      progress(pct, `Memproses... ${Math.round(opRes.metadata?.progressPercent || 0)}%`);
    }

    throw new Error('Transkripsi timeout setelah 20 menit');
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  _extractWordTimings(results) {
    const timings = [];
    for (const result of results) {
      const words = result.alternatives[0]?.words || [];
      for (const w of words) {
        timings.push({
          word: w.word,
          startTime: this._durationToSeconds(w.startTime),
          endTime: this._durationToSeconds(w.endTime),
        });
      }
    }
    return timings;
  }

  _durationToSeconds(duration) {
    if (!duration) return 0;
    if (typeof duration === 'number') return duration;
    // "3.500s" → 3.5
    return parseFloat(String(duration).replace('s', '')) || 0;
  }

  _detectEncoding(filePath) {
    const ext = filePath.split('.').pop().toLowerCase();
    switch (ext) {
      case 'wav':  return 'LINEAR16';
      case 'mp3':  return 'MP3';
      case 'aac':
      case 'm4a':  return 'AAC';
      case 'ogg':  return 'OGG_OPUS';
      case 'flac': return 'FLAC';
      default:     return 'LINEAR16';
    }
  }

  async _readFileAsBase64(filePath) {
    // UXP File API
    const { storage } = require('uxp').storage;
    const file = await storage.localFileSystem.getEntryWithUrl(`file://${filePath}`);
    const buffer = await file.read({ format: storage.formats.binary });
    // Convert ArrayBuffer → base64
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  async _fetchWithRetry(url, init = {}, maxRetries = 3) {
    let lastError;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const res = await fetch(url, init);
        const json = await res.json();
        if (!res.ok) {
          const msg = json.error?.message || `HTTP ${res.status}`;
          if (res.status === 429) {
            // Rate limit – wait and retry
            await sleep(Math.pow(2, attempt) * 1000);
            lastError = new Error(`Rate limit: ${msg}`);
            continue;
          }
          throw new Error(msg);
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
