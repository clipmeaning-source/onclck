'use strict';

/**
 * Reusable UI component factories.
 * All functions return DOM elements that can be appended wherever needed.
 */

/**
 * Create a spinner overlay that can be shown/hidden.
 * @param {string} message
 * @returns {{ el: HTMLElement, setMessage: Function, show: Function, hide: Function }}
 */
export function createSpinner(message = 'Memproses...') {
  const el = document.createElement('div');
  el.className = 'spinner-overlay';
  el.innerHTML = `
    <div class="spinner-box">
      <div class="spinner-ring"></div>
      <span class="spinner-msg">${escapeHtml(message)}</span>
    </div>
  `;
  el.style.display = 'none';

  return {
    el,
    setMessage(msg) {
      el.querySelector('.spinner-msg').textContent = msg;
    },
    show() { el.style.display = 'flex'; },
    hide() { el.style.display = 'none'; },
  };
}

/**
 * Create a subtitle block editor row (index, times, text).
 * @param {object} block  { index, startTime, endTime, text }
 * @param {Function} onChange  (updatedBlock) => void
 */
export function createSubtitleEditorRow(block, onChange) {
  const row = document.createElement('div');
  row.className = 'subtitle-edit-row';
  row.dataset.index = block.index;

  row.innerHTML = `
    <div class="sub-row-header">
      <span class="sub-index">${block.index}</span>
      <input class="sub-time sub-start" type="text" value="${block.startTime}" placeholder="00:00:00,000" />
      <span class="sub-arrow">→</span>
      <input class="sub-time sub-end" type="text" value="${block.endTime}" placeholder="00:00:00,000" />
    </div>
    <textarea class="sub-text">${escapeHtml(block.text)}</textarea>
  `;

  const emitChange = () => {
    onChange({
      ...block,
      startTime: row.querySelector('.sub-start').value,
      endTime: row.querySelector('.sub-end').value,
      text: row.querySelector('.sub-text').value,
    });
  };

  row.querySelectorAll('.sub-time, .sub-text').forEach((el) => {
    el.addEventListener('change', emitChange);
  });

  return row;
}

/**
 * Inject component styles into the document <head> (called once at startup).
 */
export function injectComponentStyles() {
  if (document.getElementById('component-styles')) return;
  const style = document.createElement('style');
  style.id = 'component-styles';
  style.textContent = `
    /* Spinner */
    .spinner-overlay {
      align-items: center;
      background: rgba(0,0,0,0.6);
      bottom: 0; left: 0; right: 0; top: 0;
      display: flex;
      justify-content: center;
      position: fixed;
      z-index: 999;
    }
    .spinner-box {
      align-items: center;
      background: #2d2d2d;
      border: 1px solid #4a4a4a;
      border-radius: 8px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 24px 32px;
    }
    .spinner-ring {
      animation: spin 0.8s linear infinite;
      border: 3px solid #4a4a4a;
      border-top-color: #4a9eff;
      border-radius: 50%;
      height: 32px;
      width: 32px;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .spinner-msg {
      color: #a0a0a0;
      font-size: 12px;
    }

    /* Subtitle editor rows */
    .subtitle-edit-row {
      background: #2d2d2d;
      border: 1px solid #3a3a3a;
      border-radius: 4px;
      margin-bottom: 6px;
      padding: 8px;
    }
    .sub-row-header {
      align-items: center;
      display: flex;
      gap: 6px;
      margin-bottom: 4px;
    }
    .sub-index {
      color: #4a9eff;
      font-size: 10px;
      font-weight: 600;
      min-width: 18px;
    }
    .sub-time {
      background: #3a3a3a;
      border: 1px solid #4a4a4a;
      border-radius: 3px;
      color: #ff9800;
      font-family: monospace;
      font-size: 10px;
      padding: 2px 4px;
      width: 100px;
    }
    .sub-arrow { color: #707070; font-size: 10px; }
    .sub-text {
      background: #3a3a3a;
      border: 1px solid #4a4a4a;
      border-radius: 3px;
      color: #e0e0e0;
      font-size: 11px;
      min-height: 36px;
      padding: 4px 6px;
      resize: vertical;
      width: 100%;
    }
  `;
  document.head.appendChild(style);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
