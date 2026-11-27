/**
 * Minimal transient notification helper (no globals, no dependencies).
 */

let container = null;

function ensureContainer() {
  if (container && container.isConnected) return container;
  container = document.createElement('div');
  container.className = 'toast-stack';
  container.setAttribute('role', 'status');
  container.setAttribute('aria-live', 'polite');
  document.body.appendChild(container);
  return container;
}

export function showToast(message, duration = 2600) {
  const host = ensureContainer();
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  host.appendChild(el);

  window.setTimeout(() => {
    el.classList.add('toast-out');
    window.setTimeout(() => el.remove(), 300);
  }, duration);

  return el;
}

export function showFatalError(message) {
  const overlay = document.createElement('div');
  overlay.className = 'fatal-overlay';
  const card = document.createElement('div');
  card.className = 'fatal-card';

  const title = document.createElement('h2');
  title.textContent = 'Unable to start the 3D explorer';

  const detail = document.createElement('p');
  detail.textContent = message;

  const hint = document.createElement('p');
  hint.className = 'fatal-hint';
  hint.textContent = 'Try a modern browser with WebGL enabled, then reload the page.';

  card.append(title, detail, hint);
  overlay.appendChild(card);
  document.body.appendChild(overlay);
}
