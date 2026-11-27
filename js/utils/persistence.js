/**
 * Local settings persistence. A URL hash always wins over saved settings,
 * so shared links reproduce the exact world the sender saw.
 */

const STORAGE_KEY = 'terrain-explorer.settings.v1';

export function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveSettings(snapshot) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Storage can be disabled or full; exploration must still work.
  }
}
