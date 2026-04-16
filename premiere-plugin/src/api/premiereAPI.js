'use strict';

/**
 * Adapter for Adobe Premiere Pro UXP APIs.
 * Wraps ppro (Premiere Pro DOM) and uxp modules.
 */
export class PremiereAPI {
  constructor() {
    // In UXP, these globals are injected at runtime
    this._ppro = typeof ppro !== 'undefined' ? ppro : null;
    this._uxp = typeof require !== 'undefined' ? require('uxp') : null;
  }

  // ── Clip selection ────────────────────────────────────────────────────────

  /**
   * Return info about the currently selected clip in the active sequence.
   * @returns {{ name, path, duration, mediaType, startTime } | null}
   */
  async getSelectedClip() {
    this._assertPpro();

    const app = this._ppro.app;
    const project = app.project;
    const sequence = project.activeSequence;
    if (!sequence) throw new Error('Tidak ada sequence aktif di timeline');

    const selection = sequence.getSelection();
    if (!selection || selection.numItems === 0) return null;

    const item = selection.getItemAt(0);
    const clip = item.projectItem;

    return {
      name: clip.name,
      path: clip.getMediaPath ? clip.getMediaPath() : null,
      duration: item.duration ? item.duration.seconds : null,
      mediaType: clip.type === 1 ? 'Video' : 'Audio',
      startTime: item.start ? item.start.seconds : 0,
      sequenceItem: item,
    };
  }

  // ── Audio export ──────────────────────────────────────────────────────────

  /**
   * Export audio track of a clip to a WAV file.
   * @param {object} clip       from getSelectedClip()
   * @param {string} outputDir  directory path
   * @returns {string}  path to exported WAV file
   */
  async exportAudio(clip, outputDir) {
    this._assertPpro();

    const app = this._ppro.app;
    const encoder = app.encoder;

    const outputPath = `${outputDir}/${sanitiseFilename(clip.name)}_audio_${Date.now()}.wav`;

    // Build export preset for PCM WAV mono 16kHz
    const preset = encoder.createExportPreset({
      format: 'WAV',
      audioSampleRate: 16000,
      audioChannels: 1,
      audioBitDepth: 16,
      videoEnabled: false,
      audioEnabled: true,
    });

    await new Promise((resolve, reject) => {
      const job = encoder.exportSequenceAudio(
        app.project.activeSequence,
        outputPath,
        preset,
      );
      job.addEventListener('success', resolve);
      job.addEventListener('error', (e) => reject(new Error(`Export gagal: ${e.message || 'unknown'}`)));
    });

    return outputPath;
  }

  // ── Subtitle insertion ────────────────────────────────────────────────────

  /**
   * Create a captions track and insert subtitle blocks into the active sequence.
   * @param {Array}  blocks    [{index, startTime, endTime, text}]
   * @param {object} options   {fontSize, position}
   */
  async insertSubtitles(blocks, options = {}) {
    this._assertPpro();

    const { fontSize = 32, position = 'bottom', onProgress } = options;
    const progress = onProgress || (() => {});

    const sequence = this._ppro.app.project.activeSequence;
    if (!sequence) throw new Error('Tidak ada sequence aktif');

    // Create or find a captions track
    progress(20, 'Membuat caption track...');
    const captionsTrack = await this._getOrCreateCaptionsTrack(sequence);

    progress(40, 'Menyisipkan subtitle...');
    const total = blocks.length;

    for (let i = 0; i < total; i++) {
      const block = blocks[i];
      await this._insertCaptionBlock(captionsTrack, block, { fontSize, position });

      if (i % 10 === 0) {
        progress(40 + Math.round((i / total) * 55), `Menyisipkan subtitle ${i + 1}/${total}...`);
      }
    }

    progress(100, 'Selesai');
  }

  // ── Private helpers ───────────────────────────────────────────────────────

  async _getOrCreateCaptionsTrack(sequence) {
    // Check existing caption tracks
    const trackCount = sequence.videoTracks.numTracks;
    for (let i = 0; i < trackCount; i++) {
      const track = sequence.videoTracks[i];
      if (track.isCaptionTrack && track.name.includes('Transcriber')) return track;
    }

    // Add new caption track
    sequence.videoTracks.insertCaptionTrack();
    const newTrack = sequence.videoTracks[sequence.videoTracks.numTracks - 1];
    newTrack.name = 'Transcriber Subtitles';
    return newTrack;
  }

  async _insertCaptionBlock(track, block, style) {
    const startTick = secondsToTicks(block.startSeconds);
    const endTick = secondsToTicks(block.endSeconds);
    const clip = track.insertCaptionClip(startTick, endTick - startTick);

    if (clip) {
      clip.captionText = block.text;
      if (clip.style) {
        if (style.fontSize) clip.style.fontSize = style.fontSize;
        if (style.position === 'top') {
          clip.style.verticalAlignment = 'top';
        } else if (style.position === 'center') {
          clip.style.verticalAlignment = 'center';
        } else {
          clip.style.verticalAlignment = 'bottom';
        }
      }
    }
  }

  _assertPpro() {
    if (!this._ppro) {
      throw new Error(
        'Adobe Premiere Pro API tidak tersedia. Pastikan plugin dijalankan di dalam Premiere Pro.',
      );
    }
  }
}

// ── Utilities ─────────────────────────────────────────────────────────────────

function sanitiseFilename(name) {
  return name.replace(/[^\w\s-]/g, '').replace(/\s+/g, '_').slice(0, 60);
}

// Premiere Pro uses 254016000000 ticks per second (254016000 * 1000)
const TICKS_PER_SECOND = 254016000000;

function secondsToTicks(seconds) {
  return Math.round(seconds * TICKS_PER_SECOND);
}
