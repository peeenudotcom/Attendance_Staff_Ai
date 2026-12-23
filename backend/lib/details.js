import { cleanPhone, HttpError } from './http.js';
import { db, must } from './db.js';
import { notify } from './push.js';
import { sendBankChangedEmail } from './email.js';
const text = (v, max = 120) => (v == null || String(v).trim() === '' ? null : String(v).trim().slice(0, max));

/**
 * Personal details staff fill in themselves (You → My details), and admins can change too.
 * Bank account and UPI are seen only by admins and managers with the pay right; every change is dated
 * (bank_changed_at) and the company's admins are told.
 */
export const BANK_COLS = ['bank_holder', 'bank_account', 'bank_ifsc', 'bank_name', 'upi_id'];

const MAP = {
  birthDate: 'birth_date', homeAddress: 'home_address', emergencyName: 'emergency_name', emergencyPhone: 'emergency_phone',
  bankHolder: 'bank_holder', bankAccount: 'bank_account', bankIfsc: 'bank_ifsc', bankName: 'bank_name', upi: 'upi_id',
};

/** Validates the details present in a body; returns database columns. Empty values clear a field. */
export function detailsFields(b) {
  const out = {};
  const has = (k) => b[k] !== undefined;
  if (has('birthDate')) {
    const d = text(b.birthDate, 10);
    if (d && (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)) || d < '1900-01-01' || d > new Date().toISOString().slice(0, 10))) {
      throw new HttpError(400, 'Enter a valid date of birth');
    }
    out.birth_date = d;
  }
  if (has('homeAddress')) out.home_address = text(b.homeAddress, 300);
  if (has('emergencyName')) out.emergency_name = text(b.emergencyName);
  if (has('emergencyPhone')) {
    const raw = text(b.emergencyPhone, 20);
    const p = raw ? cleanPhone(raw) : null;
    if (raw && !p) throw new HttpError(400, 'Enter a valid 10-digit emergency contact number');
    out.emergency_phone = p;
  }
  if (has('bankHolder')) out.bank_holder = text(b.bankHolder);
  if (has('bankAccount')) {
    const a = text(b.bankAccount, 30)?.replace(/\s/g, '') ?? null;
    if (a && !/^\d{6,18}$/.test(a)) throw new HttpError(400, 'Enter a valid bank account number (6 to 18 digits)');
    out.bank_account = a;
  }
  if (has('bankIfsc')) {
    const i = text(b.bankIfsc, 20)?.replace(/\s/g, '').toUpperCase() ?? null;
    if (i && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(i)) throw new HttpError(400, 'Enter a valid IFSC code, e.g. HDFC0001234');
    out.bank_ifsc = i;
  }
  if (has('bankName')) out.bank_name = text(b.bankName);
  if (has('upi')) {
    const u = text(b.upi, 100)?.replace(/\s/g, '').toLowerCase() ?? null;
    if (u && !/^[a-z0-9._-]{2,256}@[a-z][a-z0-9]{1,63}$/.test(u)) throw new HttpError(400, 'Enter a valid UPI ID, e.g. name@okhdfcbank');
    out.upi_id = u;
  }
  return out;
}

/** Did this patch change bank account or UPI compared with the row? */
export const bankChanged = (row, patch) => BANK_COLS.some((c) => patch[c] !== undefined && (patch[c] ?? null) !== (row[c] ?? null));

/** Details as the API shows them (camelCase). */
export function detailsView(s, { bank = true } = {}) {
  const out = {};
  for (const [k, c] of Object.entries(MAP)) if (bank || !BANK_COLS.includes(c)) out[k] = s[c] ?? null;
  if (bank) out.bankChangedAt = s.bank_changed_at ?? null;
  return out;
}

/** Tells the company's admins (not the person themself) that bank details changed. */
export async function tellAdminsBank(person, by) {
  const admins = must(await db().from('staff').select('id, name, email').eq('org_id', person.org_id).eq('role', 'admin').eq('active', true))
    .filter((a) => a.id !== by.id);
  await notify(admins.map((a) => a.id), { title: 'Bank details changed', body: `${person.name} changed their bank account or UPI. Check before paying.`, data: { screen: 'Staff' } });
  await Promise.all(admins.filter((a) => a.email).map((a) => sendBankChangedEmail({ to: a.email, adminName: a.name, staffName: person.name, by: by.name })
    .catch((err) => console.error('[details] bank email failed:', err.message))));
}

