import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { HttpError } from './http.js';

// The kiosk's QR code changes every 20 seconds. A scan is accepted for 2 minutes, which leaves time to take the
// selfie and send it on a slow connection, but a photo of the code passed around stops working quickly.
export const WINDOW_MS = 20_000;
const ACCEPT_WINDOWS = 6;
const KIOSK_TTL_MS = 180 * 86_400_000; // an unlocked kiosk stays signed in for 6 months (or until the PIN changes)
const MAX_FAILS = 10; // wrong PINs in a row before the kiosk waits 15 minutes
const LOCK_MS = 15 * 60_000;

function key() {
  const s = process.env.AUTH_TOKEN_SECRET;
  if (!s || s.length < 32) throw new Error('AUTH_TOKEN_SECRET must be set (32+ characters)');
  return s;
}
const mac = (text) => createHmac('sha256', key()).update(text).digest('base64url');
const same = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

/** Checks a PIN form value: exactly 6 digits. */
export function cleanPin(v) {
  const pin = String(v ?? '').trim();
  if (!/^\d{6}$/.test(pin)) throw new HttpError(400, 'The kiosk PIN must be 6 digits');
  if (/^(\d)\1{5}$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) throw new HttpError(400, 'Choose a PIN that is harder to guess');
  return pin;
}

export function hashPin(pin) {
  const salt = randomBytes(16).toString('base64url');
  return `${salt}:${scryptSync(pin, salt, 32).toString('base64url')}`;
}
export function pinMatches(pin, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  return same(scryptSync(String(pin), salt, 32).toString('base64url'), hash);
}

/** Refuses while the branch is waiting after too many wrong PINs. */
export function assertNotLocked(branch, now = Date.now()) {
  if ((branch.kiosk_fails ?? 0) >= MAX_FAILS && branch.kiosk_fail_at && now - Date.parse(branch.kiosk_fail_at) < LOCK_MS) {
    throw new HttpError(429, 'Too many wrong PINs. Wait 15 minutes, or ask the owner for the PIN.');
  }
}
export const failPatch = (branch, now = Date.now()) => {
  const recent = branch.kiosk_fail_at && now - Date.parse(branch.kiosk_fail_at) < LOCK_MS;
  return { kiosk_fails: (recent ? branch.kiosk_fails ?? 0 : 0) + 1, kiosk_fail_at: new Date(now).toISOString() };
};

/** A signed kiosk session for one branch (not a staff token: it can only fetch that branch's code). */
export function issueKioskToken(branch, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ b: branch.id, v: branch.kiosk_version ?? 0, iat: now })).toString('base64url');
  return `k.${payload}.${mac(`kiosk:${payload}`)}`;
}
/** { branchId, version } from a kiosk token, or null. */
export function readKioskToken(token, now = Date.now()) {
  const [k, payload, sig] = String(token || '').split('.');
  if (k !== 'k' || !payload || !sig || !same(sig, mac(`kiosk:${payload}`))) return null;
  try {
    const { b, v, iat } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!b || !Number.isFinite(iat) || iat > now + 60_000 || now - iat > KIOSK_TTL_MS) return null;
    return { branchId: b, version: v };
  } catch {
    return null;
  }
}

const windowOf = (now) => Math.floor(now / WINDOW_MS);
const codeFor = (branch, w) => `HZK1.${branch.id}.${w}.${mac(`qr:${branch.id}:${branch.kiosk_version ?? 0}:${w}`).slice(0, 22)}`;

/** The code the kiosk shows right now, and how long until it changes. */
export function currentCode(branch, now = Date.now()) {
  const w = windowOf(now);
  return { code: codeFor(branch, w), refreshInMs: (w + 1) * WINDOW_MS - now };
}

/** Is `code` a fresh scan of this branch's kiosk? */
export function qrValid(branch, code, now = Date.now()) {
  if (!branch?.kiosk_pin_hash || typeof code !== 'string') return false;
  const m = /^HZK1\.([^.]+)\.(\d+)\.([\w-]+)$/.exec(code.trim());
  if (!m || m[1] !== branch.id) return false;
  const w = Number(m[2]);
  const age = windowOf(now) - w;
  if (age < 0 || age >= ACCEPT_WINDOWS) return false;
  return same(code.trim(), codeFor(branch, w));
}

export const kioskView = (b) => ({ on: !!b.kiosk_pin_hash, qrRequired: !!b.kiosk_pin_hash && !!b.qr_required });
