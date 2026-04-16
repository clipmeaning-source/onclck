/* Indonesian Transcriber & Auto-Subtitle — plugin.js
   Single-file build: tidak membutuhkan npm install atau webpack.
   Muat folder ini di Adobe UXP Developer Tool langsung. */

'use strict';

/* ═══════════════════════════════════════════════════════════
   SETTINGS MANAGER
═══════════════════════════════════════════════════════════ */
const SettingsManager = {
  KEY: 'id_transcriber_v1',
  load() {
    try { return JSON.parse(localStorage.getItem(this.KEY) || '{}'); } catch { return {}; }
  },
  save(data) {
    try {
      localStorage.setItem(this.KEY, JSON.stringify({ ...this.load(), ...data }));
    } catch (e) { console.error('Settings save failed', e); }
  },
  get(key, def = null) {
    const s = this.load(); return key in s ? s[key] : def;
  }
};

/* ═══════════════════════════════════════════════════════════
   SUBTITLE FORMATTER
═══════════════════════════════════════════════════════════ */
const SubtitleFormatter = {
  /** seconds → "00:01:23,456" */
  toSRTTime(sec) {
    const ms  = Math.round((sec % 1) * 1000);
    const s   = Math.floor(sec) % 60;
    const m   = Math.floor(sec / 60) % 60;
    const h   = Math.floor(sec / 3600);
    return `${p2(h)}:${p2(m)}:${p2(s)},${p3(ms)}`;
  },
  /** "00:01:23,456" → seconds */
  fromSRTTime(t) {
    const [hms, ms] = t.replace('.', ',').split(',');
    const [h, m, s] = hms.split(':').map(Number);
    return h * 3600 + m * 60 + s + (parseInt(ms, 10) || 0) / 1000;
  },
  /** Parse SRT string → blocks array */
  parseSRT(srt) {
    if (!srt) return [];
    const blocks = [];
    for (const raw of srt.trim().split(/\n\s*\n/)) {
      const lines = raw.trim().split('\n');
      if (lines.length < 3) continue;
      const tm = lines[1].match(/(\d{2}:\d{2}:\d{2}[,\.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,\.]\d{3})/);
      if (!tm) continue;
      const st = tm[1].replace('.', ','), et = tm[2].replace('.', ',');
      blocks.push({
        index: parseInt(lines[0], 10) || blocks.length + 1,
        startTime: st, endTime: et,
        startSec: SubtitleFormatter.fromSRTTime(st),
        endSec:   SubtitleFormatter.fromSRTTime(et),
        text: lines.slice(2).join('\n').trim()
      });
    }
    return blocks.map((b, i) => ({ ...b, index: i + 1 }));
  },
  /** blocks → SRT string */
  toSRT(blocks) {
    return blocks.map(b => `${b.index}\n${b.startTime} --> ${b.endTime}\n${b.text}`).join('\n\n');
  },
  /** blocks → VTT string */
  toVTT(blocks) {
    return 'WEBVTT\n\n' + blocks.map(b =>
      `${b.index}\n${b.startTime.replace(',', '.')} --> ${b.endTime.replace(',', '.')}\n${b.text}`
    ).join('\n\n');
  },
  /** Build blocks from word timings (no Gemini) */
  fromWordTimings(words, transcript, opts = {}) {
    const { maxChars = 40, maxLines = 2 } = opts;
    if (!words || !words.length) return this._splitNoTimings(transcript, opts);
    const blocks = [];
    let cur = { words: [], start: null, end: null };
    const flush = () => {
      if (!cur.words.length) return;
      const text = this._wrap(cur.words.join(' '), maxChars, maxLines);
      blocks.push({
        index: blocks.length + 1,
        startTime: SubtitleFormatter.toSRTTime(cur.start),
        endTime:   SubtitleFormatter.toSRTTime(cur.end),
        startSec: cur.start, endSec: cur.end, text
      });
      cur = { words: [], start: null, end: null };
    };
    for (const w of words) {
      if (cur.start === null) cur.start = w.startTime;
      cur.end = w.endTime;
      cur.words.push(w.word);
      if (cur.words.join(' ').length >= maxChars * maxLines || (cur.end - cur.start) >= 5) flush();
    }
    flush();
    return blocks;
  },
  _wrap(text, maxChars, maxLines) {
    const words = text.split(/\s+/); const lines = []; let line = '';
    for (const w of words) {
      if (line.length + w.length + 1 > maxChars && line) {
        lines.push(line.trim()); line = '';
        if (lines.length >= maxLines) break;
      }
      line += (line ? ' ' : '') + w;
    }
    if (line && lines.length < maxLines) lines.push(line.trim());
    return lines.join('\n');
  },
  _splitNoTimings(transcript, opts = {}) {
    const { maxChars = 40, maxLines = 2 } = opts;
    const sentences = transcript.match(/[^.!?]+[.!?]?/g) || [transcript];
    const blocks = []; let t = 1;
    for (const sent of sentences) {
      const text = this._wrap(sent.trim(), maxChars, maxLines);
      if (!text) continue;
      const dur = Math.max(2, Math.min(5, text.length / 10));
      blocks.push({
        index: blocks.length + 1,
        startTime: SubtitleFormatter.toSRTTime(t),
        endTime:   SubtitleFormatter.toSRTTime(t + dur),
        startSec: t, endSec: t + dur, text
      });
      t += dur + 0.1;
    }
    return blocks;
  }
};

/* ═══════════════════════════════════════════════════════════
   FILE HANDLER (UXP Storage API)
═══════════════════════════════════════════════════════════ */
const FileHandler = {
  async browseDirectory() {
    const { storage } = require('uxp').storage;
    const folder = await storage.localFileSystem.getFolder();
    return folder ? folder.nativePath : null;
  },
  async writeFile(dir, filename, content) {
    const { storage } = require('uxp').storage;
    let folder;
    if (dir) {
      folder = await storage.localFileSystem.getEntryWithUrl(`file://${dir}`);
    } else {
      folder = await storage.localFileSystem.getTemporaryFolder();
    }
    const file = await folder.createFile(filename, { overwrite: true });
    await file.write(content, { format: storage.formats.utf8 });
    return file.nativePath;
  },
  async deleteFile(path) {
    try {
      const { storage } = require('uxp').storage;
      const f = await storage.localFileSystem.getEntryWithUrl(`file://${path}`);
      await f.delete();
    } catch { /* ignore */ }
  },
  async readBinary(path) {
    const { storage } = require('uxp').storage;
    const f = await storage.localFileSystem.getEntryWithUrl(`file://${path}`);
    return f.read({ format: storage.formats.binary });
  },
  tempDir() {
    try {
      return require('uxp').storage.localFileSystem.getTemporaryFolder().nativePath || '/tmp';
    } catch { return '/tmp'; }
  }
};

/* ═══════════════════════════════════════════════════════════
   AUDIO EXTRACTOR (WAV chunking helper)
═══════════════════════════════════════════════════════════ */
const AudioExtractor = {
  MAX_SECS: 55,
  MAX_BYTES: 9 * 1024 * 1024,

  async toBase64Chunks(path, onProgress) {
    const prog = onProgress || (() => {});
    prog(10, 'Membaca file audio...');
    const buf = await FileHandler.readBinary(path);
    const bytes = new Uint8Array(buf);
    prog(25, 'Menganalisis header WAV...');
    const info = this._parseWAV(bytes);
    const small = bytes.byteLength <= this.MAX_BYTES &&
                  (!info || info.dur <= this.MAX_SECS);
    if (small) { prog(100, 'Audio siap'); return [{ b64: u8ToB64(bytes), dur: info ? info.dur : null }]; }
    if (!info) throw new Error('File audio terlalu besar untuk dikirim langsung (bukan WAV standar). Potong video terlebih dahulu.');
    prog(30, 'Memecah audio...');
    const chunkBytes = Math.floor(info.byteRate * this.MAX_SECS);
    const chunks = []; let offset = info.headerSize; let idx = 0;
    const total = Math.ceil((bytes.byteLength - info.headerSize) / chunkBytes);
    while (offset < bytes.byteLength) {
      const payload = bytes.slice(offset, Math.min(offset + chunkBytes, bytes.byteLength));
      chunks.push({ b64: u8ToB64(this._buildWAV(payload, info)), dur: payload.byteLength / info.byteRate });
      offset += payload.byteLength; idx++;
      prog(30 + Math.round((idx / total) * 65), `Bagian ${idx}/${total}...`);
    }
    prog(100, `${chunks.length} bagian siap`);
    return chunks;
  },

  _parseWAV(b) {
    if (String.fromCharCode(b[0],b[1],b[2],b[3]) !== 'RIFF') return null;
    const v = new DataView(b.buffer);
    const byteRate = v.getUint32(28, true);
    const numCh    = v.getUint16(22, true);
    const sr       = v.getUint32(24, true);
    const bps      = v.getUint16(34, true);
    let off = 36;
    while (off < b.byteLength - 8) {
      const id = String.fromCharCode(b[off],b[off+1],b[off+2],b[off+3]);
      const sz = v.getUint32(off + 4, true);
      if (id === 'data') return { byteRate, numCh, sr, bps, headerSize: off + 8, dur: sz / byteRate };
      off += 8 + sz;
    }
    return null;
  },

  _buildWAV(payload, info) {
    const out = new Uint8Array(44 + payload.byteLength);
    const v   = new DataView(out.buffer);
    out.set([82,73,70,70],  0);   v.setUint32(4,  36 + payload.byteLength, true);
    out.set([87,65,86,69],  8);   out.set([102,109,116,32], 12);
    v.setUint32(16, 16,  true);   v.setUint16(20, 1,        true);
    v.setUint16(22, info.numCh,   true);
    v.setUint32(24, info.sr,      true);
    v.setUint32(28, info.byteRate,true);
    v.setUint16(32, info.numCh * (info.bps / 8), true);
    v.setUint16(34, info.bps,     true);
    out.set([100,97,116,97], 36); v.setUint32(40, payload.byteLength, true);
    out.set(payload, 44);
    return out;
  }
};

/* ═══════════════════════════════════════════════════════════
   TRANSCRIBE SERVICE (Google Cloud Speech-to-Text REST)
═══════════════════════════════════════════════════════════ */
class TranscribeService {
  constructor(apiKey) {
    if (!apiKey) throw new Error('Google Cloud API key belum diatur di Pengaturan.');
    this.key = apiKey;
    this.EP  = 'https://speech.googleapis.com/v1p1beta1/speech:recognize';
  }

  async transcribe(audioPath, opts = {}) {
    const { languageCode = 'id-ID', model = 'latest_long', onProgress } = opts;
    const prog = onProgress || (() => {});

    prog(5, 'Membaca file audio...');
    const chunks = await AudioExtractor.toBase64Chunks(audioPath, (p, m) => prog(5 + p * 0.3, m));

    const transcripts = [], wordTimings = [];
    for (let i = 0; i < chunks.length; i++) {
      prog(35 + Math.round((i / chunks.length) * 55),
           chunks.length > 1 ? `Mentranskrip bagian ${i+1}/${chunks.length}...` : 'Mengirim ke Speech-to-Text...');
      const res = await this._request({
        config: {
          languageCode, model,
          encoding: this._encoding(audioPath),
          sampleRateHertz: 16000,
          audioChannelCount: 1,
          enableWordTimeOffsets: true,
          enableAutomaticPunctuation: true,
          useEnhanced: true
        },
        audio: { content: chunks[i].b64 }
      });
      if (res.results) {
        for (const r of res.results) {
          transcripts.push(r.alternatives[0]?.transcript || '');
          for (const w of r.alternatives[0]?.words || []) {
            wordTimings.push({
              word: w.word,
              startTime: parseFloat(String(w.startTime).replace('s','')),
              endTime:   parseFloat(String(w.endTime).replace('s',''))
            });
          }
        }
      }
    }

    prog(100, 'Transkripsi selesai');
    return { transcript: transcripts.join(' ').trim(), wordTimings };
  }

  _encoding(p) {
    const e = p.split('.').pop().toLowerCase();
    return e === 'mp3' ? 'MP3' : e === 'aac' ? 'AAC' : e === 'ogg' ? 'OGG_OPUS' : 'LINEAR16';
  }

  async _request(body) {
    return fetchRetry(`${this.EP}?key=${this.key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  }
}

/* ═══════════════════════════════════════════════════════════
   GEMINI SERVICE
═══════════════════════════════════════════════════════════ */
class GeminiService {
  constructor(apiKey) {
    if (!apiKey) throw new Error('Gemini API key belum diatur di Pengaturan.');
    this.key = apiKey;
    this.EP  = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent';
  }

  async refineToSRT(transcript, wordTimings = [], opts = {}) {
    const { maxChars = 40, maxLines = 2, language = 'id-ID', onProgress } = opts;
    const prog = onProgress || (() => {});
    prog(10, 'Menyiapkan prompt Gemini...');

    const timingCtx = wordTimings.length
      ? '\n\nTiming kata (detik): ' + wordTimings.slice(0, 150).map(w => `${w.startTime.toFixed(1)}s:${w.word}`).join(' ')
      : '';

    const prompt =
`Kamu adalah ahli subtitle Bahasa Indonesia. Ubah transkrip berikut menjadi format SRT.

ATURAN:
1. Perbaiki ejaan dan tanda baca (PUEBI)
2. Maks. ${maxChars} karakter per baris
3. Maks. ${maxLines} baris per subtitle block
4. Setiap subtitle tampil 2–5 detik
5. Bahasa: ${language}
6. Output HANYA SRT murni tanpa markdown atau penjelasan

Format SRT:
1
00:00:01,000 --> 00:00:03,500
Teks baris pertama

TRANSKRIP:
${transcript}${timingCtx}

OUTPUT (SRT):`;

    prog(30, 'Mengirim ke Gemini...');
    const res = await fetchRetry(`${this.EP}?key=${this.key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, topK: 40, topP: 0.95, maxOutputTokens: 8192 },
        safetySettings: [
          'HARM_CATEGORY_HARASSMENT','HARM_CATEGORY_HATE_SPEECH',
          'HARM_CATEGORY_SEXUALLY_EXPLICIT','HARM_CATEGORY_DANGEROUS_CONTENT'
        ].map(c => ({ category: c, threshold: 'BLOCK_NONE' }))
      })
    });

    prog(90, 'Memproses respons...');
    const text = res.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) throw new Error('Gemini tidak mengembalikan konten. Coba lagi.');
    prog(100, 'Selesai');
    return text.replace(/^```(?:srt)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
  }
}

/* ═══════════════════════════════════════════════════════════
   PREMIERE API (UXP / ppro DOM)
═══════════════════════════════════════════════════════════ */
const PremiereAPI = {
  _pp() {
    if (typeof ppro === 'undefined') throw new Error('Premiere Pro API tidak tersedia. Jalankan plugin dari dalam Premiere Pro.');
    return ppro;
  },

  async getSelectedClip() {
    const app = this._pp().app;
    const seq = app.project.activeSequence;
    if (!seq) throw new Error('Tidak ada sequence aktif.');
    const sel = seq.getSelection();
    if (!sel || sel.numItems === 0) return null;
    const item = sel.getItemAt(0);
    const pi   = item.projectItem;
    return {
      name:      pi.name,
      path:      pi.getMediaPath ? pi.getMediaPath() : null,
      duration:  item.duration?.seconds ?? null,
      mediaType: pi.type === 1 ? 'Video' : 'Audio',
      startSec:  item.start?.seconds ?? 0
    };
  },

  async exportAudio(clip, outDir) {
    const app     = this._pp().app;
    const encoder = app.encoder;
    const safe    = clip.name.replace(/[^\w\s-]/g,'').replace(/\s+/g,'_').slice(0,50);
    const outPath = `${outDir}/${safe}_${Date.now()}.wav`;

    await new Promise((res, rej) => {
      const preset = encoder.createExportPreset({
        format: 'WAV', audioSampleRate: 16000, audioChannels: 1,
        audioBitDepth: 16, videoEnabled: false, audioEnabled: true
      });
      const job = encoder.exportSequenceAudio(app.project.activeSequence, outPath, preset);
      job.addEventListener('success', res);
      job.addEventListener('error', e => rej(new Error('Export audio gagal: ' + (e.message || 'unknown'))));
    });
    return outPath;
  },

  async insertSubtitles(blocks, opts = {}) {
    const { fontSize = 32, position = 'bottom', onProgress } = opts;
    const prog = onProgress || (() => {});
    const seq  = this._pp().app.project.activeSequence;
    if (!seq) throw new Error('Tidak ada sequence aktif.');

    prog(20, 'Membuat caption track...');
    const track = await this._getOrCreateCaptionTrack(seq);

    const TICKS = 254016000000;
    prog(40, 'Menyisipkan subtitle...');
    for (let i = 0; i < blocks.length; i++) {
      const b   = blocks[i];
      const clip = track.insertCaptionClip(
        Math.round(b.startSec * TICKS),
        Math.round((b.endSec - b.startSec) * TICKS)
      );
      if (clip) {
        clip.captionText = b.text;
        if (clip.style) {
          clip.style.fontSize = fontSize;
          clip.style.verticalAlignment =
            position === 'top' ? 'top' : position === 'center' ? 'center' : 'bottom';
        }
      }
      if (i % 10 === 0) prog(40 + Math.round((i / blocks.length) * 55), `${i+1}/${blocks.length} subtitle...`);
    }
    prog(100, 'Selesai');
  },

  async _getOrCreateCaptionTrack(seq) {
    for (let i = 0; i < seq.videoTracks.numTracks; i++) {
      const t = seq.videoTracks[i];
      if (t.isCaptionTrack && t.name.includes('Transcriber')) return t;
    }
    seq.videoTracks.insertCaptionTrack();
    const t = seq.videoTracks[seq.videoTracks.numTracks - 1];
    t.name = 'Transcriber Subtitles';
    return t;
  }
};

/* ═══════════════════════════════════════════════════════════
   UTILITIES
═══════════════════════════════════════════════════════════ */
function p2(n)  { return String(n).padStart(2, '0'); }
function p3(n)  { return String(n).padStart(3, '0'); }
function esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function u8ToB64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}
async function fetchRetry(url, init = {}, max = 3) {
  let err;
  for (let i = 0; i <= max; i++) {
    try {
      const r = await fetch(url, init);
      const j = await r.json();
      if (!r.ok) {
        const msg = j.error?.message || `HTTP ${r.status}`;
        if ((r.status === 429 || r.status === 503) && i < max) { await sleep(Math.pow(2, i+1) * 1000); err = new Error(msg); continue; }
        throw new Error(msg);
      }
      return j;
    } catch (e) { err = e; if (i < max) await sleep(Math.pow(2, i) * 1000); }
  }
  throw err;
}
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function $(id)     { return document.getElementById(id); }

/* ═══════════════════════════════════════════════════════════
   TOAST
═══════════════════════════════════════════════════════════ */
let _toastTimer;
function toast(msg, type = 'info', dur = 3200) {
  const el = $('toast');
  el.textContent = msg;
  el.className = `toast ${type === 'success' ? 'ok' : type === 'error' ? 'er' : type === 'warning' ? 'wn' : ''}`;
  el.classList.remove('hidden');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.add('hidden'), dur);
}

/* ═══════════════════════════════════════════════════════════
   PROGRESS
═══════════════════════════════════════════════════════════ */
function setProgress(pct, lbl) {
  $('progBox').classList.remove('hidden');
  $('progFill').style.width = pct + '%';
  $('progPct').textContent  = pct + '%';
  $('progLbl').textContent  = lbl || 'Memproses...';
}
function hideProgress() { $('progBox').classList.add('hidden'); }

/* ═══════════════════════════════════════════════════════════
   APP STATE
═══════════════════════════════════════════════════════════ */
const state = {
  clip: null,
  transcript: '',
  wordTimings: [],
  blocks: [],
  srt: '',
  busy: false
};

/* ═══════════════════════════════════════════════════════════
   TAB NAVIGATION
═══════════════════════════════════════════════════════════ */
function initTabs() {
  document.querySelectorAll('.tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(b  => b.classList.remove('on'));
      document.querySelectorAll('.pane').forEach(p => p.classList.remove('on'));
      btn.classList.add('on');
      $('pane-' + btn.dataset.tab).classList.add('on');
    });
  });
  $('btnCog').addEventListener('click', () => document.querySelector('[data-tab="c"]').click());
}

/* ═══════════════════════════════════════════════════════════
   SETTINGS PANEL
═══════════════════════════════════════════════════════════ */
function initSettings() {
  const s = SettingsManager.load();
  if (s.googleKey) $('inGoogle').value  = s.googleKey;
  if (s.geminiKey) $('inGemini').value  = s.geminiKey;
  if (s.outDir)    $('inOutDir').value  = s.outDir;
  if (s.fontSize)  $('selFont').value   = s.fontSize;
  if (s.position)  $('selPos').value    = s.position;

  // Show / hide password
  document.querySelectorAll('.eye').forEach(btn => {
    btn.addEventListener('click', () => {
      const inp = $(btn.dataset.t);
      inp.type = inp.type === 'password' ? 'text' : 'password';
      btn.textContent = inp.type === 'password' ? '👁' : '🙈';
    });
  });

  // Browse directory
  $('btnBrowse').addEventListener('click', async () => {
    try {
      const dir = await FileHandler.browseDirectory();
      if (dir) $('inOutDir').value = dir;
    } catch { toast('Tidak dapat membuka dialog folder', 'error'); }
  });

  // Save
  $('btnSave').addEventListener('click', () => {
    const gk = $('inGoogle').value.trim();
    const gm = $('inGemini').value.trim();
    if (!gk && !gm) { showStat('Masukkan minimal satu API key', 'er'); return; }
    SettingsManager.save({
      googleKey: gk, geminiKey: gm,
      outDir:    $('inOutDir').value.trim(),
      fontSize:  $('selFont').value,
      position:  $('selPos').value
    });
    showStat('Pengaturan berhasil disimpan ✓', 'ok');
    toast('Pengaturan disimpan', 'success');
  });
}

function showStat(msg, type) {
  const el = $('saveStatus');
  el.textContent = msg;
  el.className = 'stat ' + type;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3000);
}

/* ═══════════════════════════════════════════════════════════
   GET CLIP
═══════════════════════════════════════════════════════════ */
async function handleGetClip() {
  try {
    const clip = await PremiereAPI.getSelectedClip();
    if (!clip) { toast('Pilih sebuah clip di timeline terlebih dahulu', 'warning'); return; }
    state.clip = clip;
    const dur  = clip.duration != null ? fmtDur(clip.duration) : '?';
    $('clipBox').className = 'clip-box';
    $('clipBox').innerHTML =
      `<div class="clip-name">${esc(clip.name)}</div>` +
      `<div class="clip-meta">Durasi: ${dur} &bull; ${clip.mediaType}</div>`;
    $('btnTranscribe').disabled = false;
    toast(`Clip dipilih: ${clip.name}`, 'success');
  } catch (e) { toast('Gagal mengambil clip: ' + e.message, 'error'); }
}

function fmtDur(sec) {
  const h = Math.floor(sec/3600), m = Math.floor(sec%3600/60), s = Math.floor(sec%60);
  return h > 0 ? `${h}:${p2(m)}:${p2(s)}` : `${m}:${p2(s)}`;
}

/* ═══════════════════════════════════════════════════════════
   TRANSCRIBE
═══════════════════════════════════════════════════════════ */
async function handleTranscribe() {
  if (state.busy) return;
  const s = SettingsManager.load();
  if (!s.googleKey) {
    toast('API Key Google Cloud belum diatur', 'error');
    document.querySelector('[data-tab="c"]').click(); return;
  }
  if (!state.clip) { toast('Pilih clip terlebih dahulu', 'warning'); return; }

  state.busy = true;
  $('btnTranscribe').disabled = true;
  $('btnGetClip').disabled    = true;

  try {
    const svc = new TranscribeService(s.googleKey);

    setProgress(8, 'Mengekstrak audio dari Premiere Pro...');
    const dir  = s.outDir || FileHandler.tempDir();
    const path = await PremiereAPI.exportAudio(state.clip, dir);

    const res = await svc.transcribe(path, {
      languageCode: $('selLang').value,
      model: $('selModel').value,
      onProgress: (p, m) => setProgress(8 + Math.round(p * 0.88), m)
    });

    state.transcript  = res.transcript;
    state.wordTimings = res.wordTimings || [];
    $('taResult').value = state.transcript;
    updateWC();
    $('btnGenSub').disabled = false;

    setProgress(100, 'Selesai!');
    setTimeout(hideProgress, 700);
    toast('Transkripsi selesai!', 'success');

    FileHandler.deleteFile(path).catch(() => {});
    $('taResult').removeAttribute('readonly');
  } catch (e) {
    hideProgress();
    toast('Transkripsi gagal: ' + e.message, 'error');
    console.error('[Transcribe]', e);
  } finally {
    state.busy = false;
    $('btnTranscribe').disabled = !state.clip;
    $('btnGetClip').disabled    = false;
  }
}

/* ═══════════════════════════════════════════════════════════
   GENERATE SUBTITLE
═══════════════════════════════════════════════════════════ */
async function handleGenSub() {
  if (state.busy) return;
  const transcript = $('taResult').value.trim();
  if (!transcript) { toast('Transkripsi kosong', 'warning'); return; }

  const s         = SettingsManager.load();
  const useGemini = $('togGemini').checked;
  if (useGemini && !s.geminiKey) {
    toast('API Key Gemini belum diatur. Nonaktifkan perbaikan ejaan atau isi di Pengaturan.', 'warning');
    document.querySelector('[data-tab="c"]').click(); return;
  }

  state.busy = true;
  $('btnGenSub').disabled = true;

  const maxChars = parseInt($('maxChars').value, 10) || 40;
  const maxLines = parseInt($('maxLines').value, 10) || 2;

  try {
    let blocks;
    if (useGemini && s.geminiKey) {
      setProgress(5, 'Mengirim ke Gemini...');
      const svc = new GeminiService(s.geminiKey);
      const srt = await svc.refineToSRT(transcript, state.wordTimings, {
        maxChars, maxLines,
        language: $('selLang').value,
        onProgress: (p, m) => setProgress(5 + Math.round(p * 0.9), m)
      });
      blocks = SubtitleFormatter.parseSRT(srt);
      state.srt = srt;
    } else {
      setProgress(30, 'Membuat subtitle dari timing...');
      blocks = SubtitleFormatter.fromWordTimings(state.wordTimings, transcript, { maxChars, maxLines });
      state.srt = SubtitleFormatter.toSRT(blocks);
      setProgress(100, 'Selesai');
    }

    state.blocks = blocks;
    renderPreview(blocks);
    setTimeout(hideProgress, 700);

    ['btnInsert','btnSRT','btnVTT'].forEach(id => $(id).disabled = false);
    toast(`${blocks.length} subtitle berhasil dibuat!`, 'success');
    document.querySelector('[data-tab="s"]').click();
  } catch (e) {
    hideProgress();
    toast('Gagal generate subtitle: ' + e.message, 'error');
    console.error('[GenSub]', e);
  } finally {
    state.busy = false;
    $('btnGenSub').disabled = !transcript;
  }
}

function renderPreview(blocks) {
  const box = $('subPrev');
  if (!blocks.length) { box.innerHTML = '<span class="ph">Tidak ada subtitle</span>'; return; }
  box.innerHTML = blocks.map(b =>
    `<span class="si">${b.index}</span>\n` +
    `<span class="st">${esc(b.startTime)} --> ${esc(b.endTime)}</span>\n` +
    `${esc(b.text)}\n`
  ).join('\n');
}

/* ═══════════════════════════════════════════════════════════
   INSERT TO TIMELINE
═══════════════════════════════════════════════════════════ */
async function handleInsert() {
  if (!state.blocks.length) { toast('Tidak ada subtitle untuk disisipkan', 'warning'); return; }
  try {
    const s = SettingsManager.load();
    setProgress(5, 'Menyisipkan subtitle ke timeline...');
    await PremiereAPI.insertSubtitles(state.blocks, {
      fontSize: parseInt(s.fontSize || '32', 10),
      position: s.position || 'bottom',
      onProgress: setProgress
    });
    setTimeout(hideProgress, 700);
    toast('Subtitle berhasil disisipkan ke timeline!', 'success');
  } catch (e) {
    hideProgress();
    toast('Gagal menyisipkan: ' + e.message, 'error');
  }
}

/* ═══════════════════════════════════════════════════════════
   EXPORT SRT / VTT
═══════════════════════════════════════════════════════════ */
async function handleExport(fmt) {
  if (!state.blocks.length) { toast('Tidak ada subtitle untuk diekspor', 'warning'); return; }
  try {
    const s    = SettingsManager.load();
    const base = state.clip ? state.clip.name.replace(/\.[^.]+$/, '') : 'subtitle';
    const content = fmt === 'srt'
      ? (state.srt || SubtitleFormatter.toSRT(state.blocks))
      : SubtitleFormatter.toVTT(state.blocks);
    const saved = await FileHandler.writeFile(s.outDir || null, `${base}.${fmt}`, content);
    toast(`Disimpan: ${saved}`, 'success', 5000);
  } catch (e) { toast('Ekspor gagal: ' + e.message, 'error'); }
}

/* ═══════════════════════════════════════════════════════════
   TRANSCRIPT CONTROLS
═══════════════════════════════════════════════════════════ */
function updateWC() {
  const t = $('taResult').value.trim();
  $('wc').textContent = (t ? t.split(/\s+/).length : 0) + ' kata';
}
function initTranscriptControls() {
  $('btnCopy').addEventListener('click', async () => {
    const t = $('taResult').value;
    if (!t) return;
    try { await navigator.clipboard.writeText(t); toast('Disalin ke clipboard', 'success'); }
    catch { toast('Gagal menyalin', 'error'); }
  });
  $('btnClear').addEventListener('click', () => {
    $('taResult').value = ''; state.transcript = ''; state.wordTimings = [];
    updateWC(); $('btnGenSub').disabled = true; toast('Transkripsi dihapus');
  });
  $('taResult').addEventListener('input', () => {
    state.transcript = $('taResult').value;
    updateWC();
    $('btnGenSub').disabled = !state.transcript.trim();
  });
}

/* ═══════════════════════════════════════════════════════════
   INIT
═══════════════════════════════════════════════════════════ */
function init() {
  initTabs();
  initSettings();
  initTranscriptControls();

  $('btnGetClip').addEventListener('click', handleGetClip);
  $('btnTranscribe').addEventListener('click', handleTranscribe);
  $('btnGenSub').addEventListener('click', handleGenSub);
  $('btnInsert').addEventListener('click', handleInsert);
  $('btnSRT').addEventListener('click', () => handleExport('srt'));
  $('btnVTT').addEventListener('click', () => handleExport('vtt'));
}

document.addEventListener('DOMContentLoaded', init);
