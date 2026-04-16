'use strict';

const STORAGE_KEY = 'indonesian_transcriber_settings';

/**
 * Persist/load plugin settings using UXP localStorage (SecureStorage not
 * available in all UXP versions, so we use localStorage with a note that
 * API keys should be treated with care on shared machines).
 */
export class SettingsManager {
  static load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  static save(settings) {
    try {
      const existing = SettingsManager.load();
      const merged = { ...existing, ...settings };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    } catch (e) {
      console.error('[SettingsManager] Could not save settings:', e);
    }
  }

  static clear() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  static get(key, defaultValue = null) {
    const settings = SettingsManager.load();
    return key in settings ? settings[key] : defaultValue;
  }
}
