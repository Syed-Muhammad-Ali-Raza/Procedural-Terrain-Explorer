/**
 * URL hash encoder/decoder for shareable worlds.
 * Backwards compatible with the original short keys (s, b, o, f, h, r, w, i, t, wl).
 */

const KEY_MAP = {
  s: 'seed',
  b: 'biome',
  o: 'octaves',
  f: 'frequency',
  p: 'persistence',
  l: 'lacunarity',
  h: 'heightScale',
  r: 'ridged',
  w: 'warp',
  i: 'island',
  ir: 'islandRadius',
  wl: 'waterLevel',
  wh: 'waveHeight',
  ws: 'waveSpeed',
  wf: 'waterFoam',
  vd: 'vegetationDensity',
  wd: 'windSpeed',
  wg: 'windStrength',
  t: 'timeOfDay',
  ts: 'timeSpeed',
  at: 'autoTime',
  ce: 'cloudsEnabled',
  si: 'starsIntensity',
  q: 'quality',
  wi: 'wireframe',
  sh: 'shadows',
  pp: 'postprocessing',
  bi: 'bloomIntensity',
  fv: 'fov',
  cm: 'cameraMode',
  fs: 'flySpeed',
  wk: 'walkSpeed'
};

const REV_KEY_MAP = Object.entries(KEY_MAP).reduce((acc, [short, full]) => {
  acc[full] = short;
  return acc;
}, {});

const BOOLEAN_KEYS = new Set(['island', 'waterFoam', 'autoTime', 'cloudsEnabled', 'wireframe', 'shadows', 'postprocessing']);
const NUMERIC_KEYS = new Set(
  [
    'octaves', 'frequency', 'persistence', 'lacunarity', 'heightScale', 'ridged', 'warp',
    'islandRadius', 'waterLevel', 'waveHeight', 'waveSpeed', 'vegetationDensity', 'windSpeed',
    'windStrength', 'timeOfDay', 'timeSpeed', 'starsIntensity', 'bloomIntensity', 'fov',
    'flySpeed', 'walkSpeed'
  ].filter((key) => !BOOLEAN_KEYS.has(key))
);

export function encodeUrlState(stateSnapshot) {
  const params = new URLSearchParams();
  for (const [fullKey, shortKey] of Object.entries(REV_KEY_MAP)) {
    const val = stateSnapshot[fullKey];
    if (val === undefined || val === null) continue;
    if (typeof val === 'boolean') {
      params.set(shortKey, val ? '1' : '0');
    } else if (typeof val === 'number') {
      params.set(shortKey, Number.isInteger(val) ? String(val) : val.toFixed(3));
    } else {
      params.set(shortKey, String(val));
    }
  }
  return '#' + params.toString();
}

export function decodeUrlState() {
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash) return {};

  const params = new URLSearchParams(hash);
  const result = {};
  for (const [shortKey, fullKey] of Object.entries(KEY_MAP)) {
    if (!params.has(shortKey)) continue;
    const raw = params.get(shortKey);
    if (BOOLEAN_KEYS.has(fullKey)) {
      result[fullKey] = raw === '1' || raw === 'true';
    } else if (NUMERIC_KEYS.has(fullKey)) {
      const num = parseFloat(raw);
      if (!Number.isNaN(num)) result[fullKey] = num;
    } else if (fullKey === 'quality' || fullKey === 'cameraMode') {
      if (/^[a-z]+$/i.test(raw)) result[fullKey] = raw;
    } else {
      result[fullKey] = raw;
    }
  }
  return result;
}

export function updateUrlHash(stateSnapshot) {
  const hash = encodeUrlState(stateSnapshot);
  if (window.location.hash !== hash) {
    history.replaceState(null, '', hash);
  }
}

export function buildShareUrl(stateSnapshot, href = window.location.href) {
  const url = new URL(href);
  url.hash = encodeUrlState(stateSnapshot).slice(1);
  return url.toString();
}
