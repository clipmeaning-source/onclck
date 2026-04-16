'use strict';

/**
 * Build, parse, and serialise subtitle blocks.
 *
 * A "block" is:
 *   { index, startTime, endTime, startSeconds, endSeconds, text }
 */
export class SubtitleFormatter {

  // ── SRT Serialisation ────────────────────────────────────────────────────

  static blocksToSRT(blocks) {
    return blocks
      .map((b) => `${b.index}\n${b.startTime} --> ${b.endTime}\n${b.text}`)
      .join('\n\n')
      .trim();
  }

  // ── VTT Serialisation ────────────────────────────────────────────────────

  static blocksToVTT(blocks) {
    const header = 'WEBVTT\n\n';
    const body = blocks
      .map((b) => {
        const start = b.startTime.replace(',', '.');
        const end = b.endTime.replace(',', '.');
        return `${b.index}\n${start} --> ${end}\n${b.text}`;
      })
      .join('\n\n');
    return header + body;
  }

  // ── SRT Parsing ───────────────────────────────────────────────────────────

  /** Parse an SRT string into an array of blocks. */
  static parseSRT(srt) {
    if (!srt || typeof srt !== 'string') return [];

    const blocks = [];
    // Split on one or more blank lines
    const rawBlocks = srt.trim().split(/\n\s*\n/);

    for (const raw of rawBlocks) {
      const lines = raw.trim().split('\n');
      if (lines.length < 3) continue;

      const indexLine = lines[0].trim();
      const timeLine = lines[1].trim();
      const textLines = lines.slice(2).join('\n').trim();

      const timeMatch = timeLine.match(
        /(\d{2}:\d{2}:\d{2}[,\.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,\.]\d{3})/,
      );
      if (!timeMatch) continue;

      const startTime = timeMatch[1].replace('.', ',');
      const endTime = timeMatch[2].replace('.', ',');

      blocks.push({
        index: parseInt(indexLine, 10) || blocks.length + 1,
        startTime,
        endTime,
        startSeconds: SubtitleFormatter.srtTimeToSeconds(startTime),
        endSeconds: SubtitleFormatter.srtTimeToSeconds(endTime),
        text: textLines,
      });
    }

    // Re-index sequentially
    return blocks.map((b, i) => ({ ...b, index: i + 1 }));
  }

  // ── Build from word timings ───────────────────────────────────────────────

  /**
   * Group word timings into subtitle blocks without calling Gemini.
   */
  static buildFromWordTimings(wordTimings, fallbackTranscript, options = {}) {
    const { maxCharsPerLine = 40, maxLinesPerBlock = 2 } = options;

    if (!wordTimings || wordTimings.length === 0) {
      return SubtitleFormatter._splitTranscriptNoTimings(fallbackTranscript, options);
    }

    const blocks = [];
    let current = { words: [], startTime: null, endTime: null };

    const flush = () => {
      if (current.words.length === 0) return;
      const text = SubtitleFormatter._wrapText(
        current.words.join(' '),
        maxCharsPerLine,
        maxLinesPerBlock,
      );
      blocks.push({
        index: blocks.length + 1,
        startTime: SubtitleFormatter.secondsToSRTTime(current.startTime),
        endTime: SubtitleFormatter.secondsToSRTTime(current.endTime),
        startSeconds: current.startTime,
        endSeconds: current.endTime,
        text,
      });
      current = { words: [], startTime: null, endTime: null };
    };

    for (const w of wordTimings) {
      if (current.startTime === null) current.startTime = w.startTime;
      current.endTime = w.endTime;
      current.words.push(w.word);

      const joined = current.words.join(' ');
      const duration = current.endTime - current.startTime;

      // Flush when too long or duration exceeds 5 seconds
      if (joined.length >= maxCharsPerLine * maxLinesPerBlock || duration >= 5) {
        flush();
      }
    }
    flush();

    return blocks;
  }

  // ── Time conversion helpers ───────────────────────────────────────────────

  /** "00:01:23,456" → 83.456 */
  static srtTimeToSeconds(srtTime) {
    const clean = srtTime.replace(',', '.');
    const parts = clean.split(':');
    const h = parseInt(parts[0], 10) || 0;
    const m = parseInt(parts[1], 10) || 0;
    const s = parseFloat(parts[2]) || 0;
    return h * 3600 + m * 60 + s;
  }

  /** 83.456 → "00:01:23,456" */
  static secondsToSRTTime(totalSeconds) {
    const ms = Math.round((totalSeconds % 1) * 1000);
    const secs = Math.floor(totalSeconds);
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return [
      String(h).padStart(2, '0'),
      String(m).padStart(2, '0'),
      String(s).padStart(2, '0'),
    ].join(':') + ',' + String(ms).padStart(3, '0');
  }

  // ── Private ───────────────────────────────────────────────────────────────

  static _wrapText(text, maxCharsPerLine, maxLines) {
    const words = text.split(/\s+/);
    const lines = [];
    let line = '';

    for (const word of words) {
      if (line.length + word.length + 1 > maxCharsPerLine && line.length > 0) {
        lines.push(line.trim());
        line = '';
        if (lines.length >= maxLines) break;
      }
      line += (line ? ' ' : '') + word;
    }

    if (line && lines.length < maxLines) lines.push(line.trim());
    return lines.join('\n');
  }

  static _splitTranscriptNoTimings(transcript, options) {
    const { maxCharsPerLine = 40, maxLinesPerBlock = 2 } = options;

    // Fallback: uniform 3-second blocks when we have no timings
    const sentences = transcript.match(/[^.!?]+[.!?]?/g) || [transcript];
    const blocks = [];
    let time = 1;

    for (const sentence of sentences) {
      const text = SubtitleFormatter._wrapText(sentence.trim(), maxCharsPerLine, maxLinesPerBlock);
      if (!text) continue;

      const duration = Math.max(2, Math.min(5, text.length / 10));
      blocks.push({
        index: blocks.length + 1,
        startTime: SubtitleFormatter.secondsToSRTTime(time),
        endTime: SubtitleFormatter.secondsToSRTTime(time + duration),
        startSeconds: time,
        endSeconds: time + duration,
        text,
      });
      time += duration + 0.1;
    }

    return blocks;
  }
}
