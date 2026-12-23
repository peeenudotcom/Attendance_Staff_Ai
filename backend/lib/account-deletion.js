import { db, must } from './db.js';

export const ERASE_AFTER_DAYS = 30;
const BUCKET = 'selfies';

/** The date (YYYY-MM-DD) by which an account deleted at `requestedAt` is erased. */
export function eraseBy(requestedAt) {
  return new Date(new Date(requestedAt).getTime() + ERASE_AFTER_DAYS * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Erases a person's personal data and keeps the employer's business records (wage and attendance records employers
 * must keep): their name and job title, attendance days, times and hours, leave dates and pay. Removes selfies and the
 * profile photo (files and links), check-in locations and addresses, leave reasons, call logs, notification tokens,
 * sign-in codes, phone, email, date of birth, home address, emergency contact, bank account and UPI.
 */
export async function eraseStaff(staff) {
  must(await db().from('phone_changes').delete().eq('staff_id', staff.id));
  const records = must(await db().from('attendance').select('id, check_in_selfie, check_out_selfie').eq('staff_id', staff.id));
  const files = [...records.flatMap((r) => [r.check_in_selfie, r.check_out_selfie]), staff.face_ref, staff.photo_ref].filter(Boolean);
  for (let i = 0; i < files.length; i += 100) {
    const { error } = await db().storage.from(BUCKET).remove(files.slice(i, i + 100));
    if (error) throw new Error(`Could not remove selfies: ${error.message}`);
  }
  must(await db().from('attendance').update({
    check_in_selfie: null, check_out_selfie: null,
    check_in_lat: null, check_in_lng: null, check_in_address: null, check_in_distance_m: null,
    check_out_lat: null, check_out_lng: null, check_out_address: null, check_out_distance_m: null,
  }).eq('staff_id', staff.id));
  must(await db().from('leave_requests').update({ reason: null }).eq('staff_id', staff.id));
  must(await db().from('pay_adjustments').update({ note: null }).eq('staff_id', staff.id));
  must(await db().from('correction_requests').update({ reason: '(erased)', decision_note: null }).eq('staff_id', staff.id));
  // Closed months keep their saved salary sheet as it is: the name stays on the company's records.
  must(await db().from('call_logs').delete().eq('staff_id', staff.id));
  must(await db().from('push_tokens').delete().eq('staff_id', staff.id));
  if (staff.phone) must(await db().from('otp_codes').delete().eq('phone', staff.phone));
  must(await db().from('staff').update({
    // name, designation and department stay: the company's records still show who worked
    phone: `deleted-${staff.id}`, // phone is required and unique; this can never match a sign-in
    email: null, face_ref: null, face_ref_at: null, photo_ref: null, photo_at: null,
    birth_date: null, home_address: null, emergency_name: null, emergency_phone: null,
    bank_holder: null, bank_account: null, bank_ifsc: null, bank_name: null, upi_id: null,
    active: false, erased_at: new Date().toISOString(),
  }).eq('id', staff.id));
}
