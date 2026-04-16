'use strict';

import { TranscribeService } from './api/transcribeService.js';
import { GeminiService } from './api/geminiService.js';
import { PremiereAPI } from './api/premiereAPI.js';
import { AudioExtractor } from './utils/audioExtractor.js';
import { SubtitleFormatter } from './utils/subtitleFormatter.js';
import { FileHandler } from './utils/fileHandler.js';
import { SettingsManager } from './utils/settingsManager.js';
import './index.css';

// ── State ────────────────────────────────────────────────────────────────────
const state = {
  selectedClip: null,
  transcript: '',
  subtitleBlocks: [],
  srtContent: '',
  isProcessing: false,
};

// ── Service instances (lazily initialised after settings load) ────────────────
let transcribeService = null;
let geminiService = null;
let premiereAPI = null;
let audioExtractor = null;

// ── DOM helpers ───────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);

function showToast(message, type = 'info', duration = 3000) {
  const toast = $('toast');
  toast.textContent = message;
  toast.className = `toast ${type}`;
  toast.classList.remove('hidden');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.add('hidden'), duration);
}

function setProgress(pct, label) {
  $('progress-container').classList.remove('hidden');
  $('progress-fill').style.width = `${pct}%`;
  $('progress-pct').textContent = `${pct}%`;
  $('progress-text').textContent = label || 'Memproses...';
}

function hideProgress() {
  $('progress-container').classList.add('hidden');
}

function setButtonsDisabled(disabled) {
  ['btn-transcribe', 'btn-generate-subtitle', 'btn-insert-timeline',
   'btn-export-srt', 'btn-export-vtt', 'btn-get-clip'].forEach((id) => {
    const el = $(id);
    if (el) el.disabled = disabled;
  });
}

function updateWordCount() {
  const text = $('transcript-output').value.trim();
  const count = text ? text.split(/\s+/).length : 0;
  $('word-count').textContent = `${count} kata`;
}

// ── Tab navigation ────────────────────────────────────────────────────────────
function initTabs() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
      btn.classList.add('active');
      $(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });

  $('btn-settings').addEventListener('click', () => {
    document.querySelector('[data-tab="settings"]').click();
  });
}

// ── Settings panel ────────────────────────────────────────────────────────────
function initSettings() {
  // Load saved keys into inputs
  const settings = SettingsManager.load();
  if (settings.googleKey) $('input-google-key').value = settings.googleKey;
  if (settings.geminiKey) $('input-gemini-key').value = settings.geminiKey;
  if (settings.outputDir) $('input-output-dir').value = settings.outputDir;
  if (settings.fontSize) $('select-font-size').value = settings.fontSize;
  if (settings.position) $('select-position').value = settings.position;

  // Show/hide password toggles
  document.querySelectorAll('.btn-show-hide').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = $(btn.dataset.target);
      input.type = input.type === 'password' ? 'text' : 'password';
      btn.textContent = input.type === 'password' ? '👁' : '🙈';
    });
  });

  // Browse output directory
  $('btn-browse-dir').addEventListener('click', async () => {
    try {
      const dir = await FileHandler.browseDirectory();
      if (dir) $('input-output-dir').value = dir;
    } catch (e) {
      showToast('Tidak dapat membuka dialog folder', 'error');
    }
  });

  // Save settings
  $('btn-save-settings').addEventListener('click', () => {
    const cfg = {
      googleKey: $('input-google-key').value.trim(),
      geminiKey: $('input-gemini-key').value.trim(),
      outputDir: $('input-output-dir').value.trim(),
      fontSize: $('select-font-size').value,
      position: $('select-position').value,
    };

    if (!cfg.googleKey && !cfg.geminiKey) {
      showSettingsStatus('Masukkan minimal satu API key', 'error');
      return;
    }

    SettingsManager.save(cfg);
    rebuildServices(cfg);
    showSettingsStatus('Pengaturan berhasil disimpan ✓', 'success');
    showToast('Pengaturan disimpan', 'success');
  });
}

function showSettingsStatus(msg, type) {
  const el = $('settings-status');
  el.textContent = msg;
  el.className = `status-msg ${type}`;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3000);
}

function rebuildServices(cfg) {
  transcribeService = new TranscribeService(cfg.googleKey);
  geminiService = new GeminiService(cfg.geminiKey);
  audioExtractor = new AudioExtractor();
  premiereAPI = new PremiereAPI();
}

// ── Clip selection ────────────────────────────────────────────────────────────
async function handleGetClip() {
  try {
    if (!premiereAPI) premiereAPI = new PremiereAPI();
    const clip = await premiereAPI.getSelectedClip();

    if (!clip) {
      showToast('Pilih sebuah clip di timeline terlebih dahulu', 'warning');
      return;
    }

    state.selectedClip = clip;
    renderClipInfo(clip);
    $('btn-transcribe').disabled = false;
    showToast(`Clip dipilih: ${clip.name}`, 'success');
  } catch (e) {
    showToast(`Gagal mengambil clip: ${e.message}`, 'error');
  }
}

function renderClipInfo(clip) {
  const el = $('clip-info');
  const duration = clip.duration ? formatDuration(clip.duration) : '?';
  el.className = 'clip-info';
  el.innerHTML = `
    <div class="clip-name">${escapeHtml(clip.name)}</div>
    <div class="clip-meta">Durasi: ${duration} &bull; Format: ${clip.mediaType || '?'}</div>
  `;
}

function formatDuration(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ── Transcription ─────────────────────────────────────────────────────────────
async function handleTranscribe() {
  if (state.isProcessing) return;

  const settings = SettingsManager.load();
  if (!settings.googleKey) {
    showToast('API Key Google Cloud belum diatur di Pengaturan', 'error');
    document.querySelector('[data-tab="settings"]').click();
    return;
  }

  if (!state.selectedClip) {
    showToast('Pilih clip terlebih dahulu', 'warning');
    return;
  }

  state.isProcessing = true;
  setButtonsDisabled(true);

  try {
    if (!transcribeService) transcribeService = new TranscribeService(settings.googleKey);
    if (!audioExtractor) audioExtractor = new AudioExtractor();
    if (!premiereAPI) premiereAPI = new PremiereAPI();

    // Step 1: Export audio
    setProgress(10, 'Mengekstrak audio dari clip...');
    const audioPath = await premiereAPI.exportAudio(
      state.selectedClip,
      settings.outputDir || FileHandler.getTempDir(),
    );

    // Step 2: Transcribe
    setProgress(40, 'Mengirim audio ke Speech-to-Text API...');
    const language = $('select-language').value;
    const model = $('select-model').value;

    const result = await transcribeService.transcribe(audioPath, {
      languageCode: language,
      model,
      enableWordTimeOffsets: true,
      onProgress: (pct, msg) => setProgress(40 + Math.round(pct * 0.5), msg),
    });

    // Step 3: Display
    setProgress(95, 'Memformat hasil...');
    state.transcript = result.transcript;
    $('transcript-output').value = state.transcript;
    updateWordCount();

    // Store word timings for subtitle generation
    state.wordTimings = result.wordTimings || [];

    setProgress(100, 'Selesai!');
    setTimeout(hideProgress, 800);

    $('btn-generate-subtitle').disabled = false;
    showToast('Transkripsi selesai!', 'success');

    // Switch to transcript view
    document.querySelector('[data-tab="transcribe"]').click();

    // Clean up temp audio
    FileHandler.deleteFile(audioPath).catch(() => {});
  } catch (e) {
    hideProgress();
    console.error('[Transcribe]', e);
    showToast(`Transkripsi gagal: ${e.message}`, 'error');
  } finally {
    state.isProcessing = false;
    $('btn-get-clip').disabled = false;
    $('btn-transcribe').disabled = !state.selectedClip;
  }
}

// ── Subtitle Generation ───────────────────────────────────────────────────────
async function handleGenerateSubtitle() {
  if (state.isProcessing) return;

  const settings = SettingsManager.load();
  const useGemini = $('toggle-gemini-refine').checked;

  if (useGemini && !settings.geminiKey) {
    showToast('API Key Gemini belum diatur. Nonaktifkan perbaikan ejaan atau atur key.', 'warning');
    document.querySelector('[data-tab="settings"]').click();
    return;
  }

  const transcript = $('transcript-output').value.trim();
  if (!transcript) {
    showToast('Transkripsi kosong. Lakukan transkripsi terlebih dahulu.', 'warning');
    return;
  }

  state.isProcessing = true;
  setButtonsDisabled(true);

  try {
    if (!geminiService) geminiService = new GeminiService(settings.geminiKey);

    setProgress(10, 'Memformat subtitle...');
    const maxChars = parseInt($('input-max-chars').value, 10) || 40;
    const maxLines = parseInt($('select-max-lines').value, 10) || 2;

    let blocks;

    if (useGemini && settings.geminiKey) {
      setProgress(30, 'Mengirim ke Gemini untuk perbaikan...');
      const srt = await geminiService.refineTranscriptToSRT(transcript, state.wordTimings, {
        maxCharsPerLine: maxChars,
        maxLinesPerBlock: maxLines,
        language: $('select-language').value,
        onProgress: (pct, msg) => setProgress(30 + Math.round(pct * 0.6), msg),
      });
      setProgress(95, 'Memparse SRT...');
      blocks = SubtitleFormatter.parseSRT(srt);
      state.srtContent = srt;
    } else {
      setProgress(50, 'Membuat subtitle dari transcript...');
      blocks = SubtitleFormatter.buildFromWordTimings(state.wordTimings, transcript, {
        maxCharsPerLine: maxChars,
        maxLinesPerBlock: maxLines,
      });
      state.srtContent = SubtitleFormatter.blocksToSRT(blocks);
    }

    state.subtitleBlocks = blocks;
    renderSubtitlePreview(blocks);

    setProgress(100, 'Selesai!');
    setTimeout(hideProgress, 800);

    ['btn-insert-timeline', 'btn-export-srt', 'btn-export-vtt'].forEach((id) => {
      $(id).disabled = false;
    });

    showToast(`${blocks.length} subtitle berhasil dibuat!`, 'success');
    document.querySelector('[data-tab="subtitle"]').click();
  } catch (e) {
    hideProgress();
    console.error('[Subtitle]', e);
    showToast(`Gagal membuat subtitle: ${e.message}`, 'error');
  } finally {
    state.isProcessing = false;
    $('btn-get-clip').disabled = false;
    $('btn-transcribe').disabled = !state.selectedClip;
    $('btn-generate-subtitle').disabled = !state.transcript;
  }
}

function renderSubtitlePreview(blocks) {
  const container = $('subtitle-preview');
  if (!blocks || blocks.length === 0) {
    container.innerHTML = '<span class="placeholder-text">Tidak ada subtitle</span>';
    return;
  }

  const html = blocks.map((b) => `
    <div class="srt-block">
      <span class="srt-index">${b.index}</span><br/>
      <span class="srt-time">${b.startTime} --> ${b.endTime}</span><br/>
      <span class="srt-text">${escapeHtml(b.text)}</span>
    </div>
  `).join('');

  container.innerHTML = html;
}

// ── Insert subtitle to timeline ───────────────────────────────────────────────
async function handleInsertTimeline() {
  if (!state.subtitleBlocks.length) {
    showToast('Tidak ada subtitle untuk disisipkan', 'warning');
    return;
  }

  try {
    if (!premiereAPI) premiereAPI = new PremiereAPI();
    const settings = SettingsManager.load();

    setProgress(10, 'Menyisipkan subtitle ke timeline...');
    await premiereAPI.insertSubtitles(state.subtitleBlocks, {
      fontSize: parseInt(settings.fontSize || '32', 10),
      position: settings.position || 'bottom',
      onProgress: (pct, msg) => setProgress(pct, msg),
    });

    setProgress(100, 'Selesai!');
    setTimeout(hideProgress, 800);
    showToast('Subtitle berhasil disisipkan ke timeline!', 'success');
  } catch (e) {
    hideProgress();
    showToast(`Gagal menyisipkan subtitle: ${e.message}`, 'error');
  }
}

// ── Export ────────────────────────────────────────────────────────────────────
async function handleExport(format) {
  if (!state.subtitleBlocks.length) {
    showToast('Tidak ada subtitle untuk diekspor', 'warning');
    return;
  }

  try {
    const settings = SettingsManager.load();
    const clipName = state.selectedClip ? state.selectedClip.name.replace(/\.[^.]+$/, '') : 'subtitle';
    const filename = `${clipName}.${format}`;

    let content;
    if (format === 'srt') {
      content = state.srtContent || SubtitleFormatter.blocksToSRT(state.subtitleBlocks);
    } else {
      content = SubtitleFormatter.blocksToVTT(state.subtitleBlocks);
    }

    const outputDir = settings.outputDir || FileHandler.getTempDir();
    const savedPath = await FileHandler.writeFile(outputDir, filename, content);
    showToast(`Disimpan: ${savedPath}`, 'success', 5000);
  } catch (e) {
    showToast(`Gagal ekspor ${format.toUpperCase()}: ${e.message}`, 'error');
  }
}

// ── Transcript controls ───────────────────────────────────────────────────────
function initTranscriptControls() {
  $('btn-copy-transcript').addEventListener('click', async () => {
    const text = $('transcript-output').value;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast('Disalin ke clipboard', 'success');
    } catch {
      showToast('Gagal menyalin', 'error');
    }
  });

  $('btn-clear-transcript').addEventListener('click', () => {
    $('transcript-output').value = '';
    state.transcript = '';
    state.wordTimings = [];
    updateWordCount();
    $('btn-generate-subtitle').disabled = true;
    showToast('Transkripsi dihapus', 'info');
  });

  $('transcript-output').addEventListener('input', () => {
    state.transcript = $('transcript-output').value;
    updateWordCount();
    $('btn-generate-subtitle').disabled = !state.transcript.trim();
  });
}

// ── App init ──────────────────────────────────────────────────────────────────
function init() {
  initTabs();
  initSettings();
  initTranscriptControls();

  $('btn-get-clip').addEventListener('click', handleGetClip);
  $('btn-transcribe').addEventListener('click', handleTranscribe);
  $('btn-generate-subtitle').addEventListener('click', handleGenerateSubtitle);
  $('btn-insert-timeline').addEventListener('click', handleInsertTimeline);
  $('btn-export-srt').addEventListener('click', () => handleExport('srt'));
  $('btn-export-vtt').addEventListener('click', () => handleExport('vtt'));

  // Bootstrap services from saved settings
  const settings = SettingsManager.load();
  if (settings.googleKey || settings.geminiKey) {
    rebuildServices(settings);
  }

  // Premiere API is always available
  premiereAPI = new PremiereAPI();
}

document.addEventListener('DOMContentLoaded', init);
