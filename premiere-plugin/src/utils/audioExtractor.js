'use strict';

/**
 * AudioExtractor – utility for splitting or converting audio data.
 *
 * In the UXP/Premiere context, the actual audio export is handled by
 * PremiereAPI.exportAudio(). This class provides helper methods for:
 *  - Splitting large Base64-encoded audio into 55-second chunks
 *  - Detecting if the audio file needs chunking
 */
export class AudioExtractor {
  // Google Speech-to-Text synchronous limit: 60 s / ~10 MB
  static MAX_INLINE_DURATION_SECONDS = 55;
  static MAX_INLINE_BYTES = 9 * 1024 * 1024; // 9 MB safety margin

  /**
   * Given a path to a WAV file, return an array of base64-encoded chunks.
   * If the file is short enough it returns a single-element array.
   *
   * @param {string} filePath
   * @param {Function} onProgress
   * @returns {Array<{ base64: string, durationSeconds: number }>}
   */
  async splitAudioForAPI(filePath, onProgress) {
    const progress = onProgress || (() => {});

    const { storage } = require('uxp').storage;
    const file = await storage.localFileSystem.getEntryWithUrl(`file://${filePath}`);
    const buffer = await file.read({ format: storage.formats.binary });
    const bytes = new Uint8Array(buffer);

    progress(20, 'Menganalisis file audio...');

    const wavInfo = this._parseWAVHeader(bytes);
    const totalDuration = wavInfo ? wavInfo.durationSeconds : null;

    // Short enough → return as-is
    if (
      bytes.byteLength <= AudioExtractor.MAX_INLINE_BYTES &&
      (totalDuration === null || totalDuration <= AudioExtractor.MAX_INLINE_DURATION_SECONDS)
    ) {
      progress(100, 'Audio siap');
      return [{ base64: uint8ToBase64(bytes), durationSeconds: totalDuration }];
    }

    // Need to split
    progress(30, 'Memecah audio menjadi bagian-bagian...');

    if (!wavInfo) {
      throw new Error(
        'File audio terlalu besar dan tidak dapat dipecah (bukan WAV standar). ' +
        'Gunakan LongRunningRecognize dengan Google Cloud Storage.',
      );
    }

    const chunkDuration = AudioExtractor.MAX_INLINE_DURATION_SECONDS;
    const bytesPerSecond = wavInfo.byteRate;
    const headerBytes = wavInfo.headerSize;
    const chunkPayloadBytes = Math.floor(bytesPerSecond * chunkDuration);

    const chunks = [];
    let offset = headerBytes;
    let chunkIndex = 0;

    while (offset < bytes.byteLength) {
      const end = Math.min(offset + chunkPayloadBytes, bytes.byteLength);
      const payload = bytes.slice(offset, end);

      // Prepend WAV header with updated sizes
      const chunkBytes = this._buildWAVChunk(payload, wavInfo);
      const actualDuration = payload.byteLength / bytesPerSecond;

      chunks.push({ base64: uint8ToBase64(chunkBytes), durationSeconds: actualDuration });
      offset = end;
      chunkIndex++;

      const pct = 30 + Math.round((chunkIndex / Math.ceil((bytes.byteLength - headerBytes) / chunkPayloadBytes)) * 60);
      progress(pct, `Memecah audio: bagian ${chunkIndex}...`);
    }

    progress(100, `${chunks.length} bagian audio siap`);
    return chunks;
  }

  // ── WAV header parsing ────────────────────────────────────────────────────

  _parseWAVHeader(bytes) {
    const view = new DataView(bytes.buffer);
    // RIFF magic
    const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    if (magic !== 'RIFF') return null;

    const fmtOffset = 12;
    const fmtMagic = String.fromCharCode(bytes[fmtOffset], bytes[fmtOffset + 1], bytes[fmtOffset + 2], bytes[fmtOffset + 3]);
    if (fmtMagic !== 'fmt ') return null;

    const numChannels   = view.getUint16(22, true);
    const sampleRate    = view.getUint32(24, true);
    const byteRate      = view.getUint32(28, true);
    const bitsPerSample = view.getUint16(34, true);

    // Find data chunk
    let dataOffset = 36;
    while (dataOffset < bytes.byteLength - 8) {
      const id = String.fromCharCode(bytes[dataOffset], bytes[dataOffset + 1], bytes[dataOffset + 2], bytes[dataOffset + 3]);
      const size = view.getUint32(dataOffset + 4, true);
      if (id === 'data') {
        const headerSize = dataOffset + 8;
        const dataBytes = size;
        const durationSeconds = dataBytes / byteRate;
        return { numChannels, sampleRate, byteRate, bitsPerSample, headerSize, durationSeconds };
      }
      dataOffset += 8 + size;
    }

    return null;
  }

  _buildWAVChunk(payload, wavInfo) {
    const headerSize = 44;
    const totalSize = headerSize + payload.byteLength;
    const out = new Uint8Array(totalSize);
    const view = new DataView(out.buffer);

    // RIFF header
    out.set([82, 73, 70, 70], 0);                         // "RIFF"
    view.setUint32(4, totalSize - 8, true);
    out.set([87, 65, 86, 69], 8);                         // "WAVE"
    out.set([102, 109, 116, 32], 12);                     // "fmt "
    view.setUint32(16, 16, true);                         // chunk size
    view.setUint16(20, 1, true);                          // PCM
    view.setUint16(22, wavInfo.numChannels, true);
    view.setUint32(24, wavInfo.sampleRate, true);
    view.setUint32(28, wavInfo.byteRate, true);
    view.setUint16(32, wavInfo.numChannels * (wavInfo.bitsPerSample / 8), true);
    view.setUint16(34, wavInfo.bitsPerSample, true);
    out.set([100, 97, 116, 97], 36);                      // "data"
    view.setUint32(40, payload.byteLength, true);
    out.set(payload, 44);

    return out;
  }
}

function uint8ToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}
