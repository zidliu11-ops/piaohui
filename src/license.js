// Offline deterministic Pro license verification (zero server cost)
// Format: PHPRO-AAAA-BBBB-CCCC where CCCC is derived checksum of AAAA+BBBB+SALT

const STORAGE_KEY = 'piaohui_pro_license_v1';
const FREE_REAL_LIMIT = 5;
const SALT = 'PH2026-LOCAL-INVOICE-FLOW';

function fnv1aHash(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(8, '0');
}

export function computeChecksum(partA, partB) {
  const digest = fnv1aHash(`${partA}-${partB}-${SALT}`);
  return digest.slice(-4);
}

export function verifyLicenseKey(rawKey) {
  if (!rawKey || typeof rawKey !== 'string') return false;
  const cleaned = rawKey.trim().toUpperCase();
  const match = cleaned.match(/^PHPRO-([A-Z0-9]{4})-([A-Z0-9]{4})-([A-Z0-9]{4})$/);
  if (!match) return false;
  const [, partA, partB, check] = match;
  return computeChecksum(partA, partB) === check;
}

export function isProUnlocked() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return verifyLicenseKey(saved);
  } catch {
    return false;
  }
}

export function saveLicenseKey(rawKey) {
  const cleaned = (rawKey || '').trim().toUpperCase();
  if (!verifyLicenseKey(cleaned)) return false;
  try {
    localStorage.setItem(STORAGE_KEY, cleaned);
  } catch {
    // ignore storage errors in private mode
  }
  return true;
}

export function getFreeLimit() {
  return FREE_REAL_LIMIT;
}
