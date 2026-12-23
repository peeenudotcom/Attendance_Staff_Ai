import { db, must } from '../../lib/db.js';
import { route, body, HttpError } from '../../lib/http.js';
import { text } from '../../lib/staff-fields.js';
import { bankChanged, detailsFields, detailsView, tellAdminsBank } from '../../lib/details.js';
import { selfieUrl } from '../../lib/attendance.js';

async function view(s) {
  const pending = must(await db().from('phone_changes').select('new_phone, created_at').eq('staff_id', s.id).eq('status', 'pending').maybeSingle());
  return {
    name: s.name, phone: s.phone, email: s.email ?? null,
    photoUrl: s.photo_ref ? await selfieUrl(s.photo_ref) : null,
    ...detailsView(s), // their own bank details: always shown to them
    phoneChange: pending ? { newPhone: pending.new_phone, askedAt: pending.created_at } : null,
  };
}

export default route({
  // GET /api/me/details (Bearer) -> the signed-in person's own details (You → My details)
  async GET(req, { staff }) { return view(staff); },

  // PATCH /api/me/details { name?, birthDate?, homeAddress?, emergencyName?, emergencyPhone?, bankHolder?, bankAccount?,
  //   bankIfsc?, bankName?, upi? } (Bearer) -> saves them. Email and phone have their own steps (codes, approval).
  // A change to bank account or UPI is dated and the company's admins are told.
  async PATCH(req, { staff }) {
    if (staff.deletion_requested_at) throw new HttpError(409, 'This account is being deleted');
    const b = body(req);
    const patch = detailsFields(b);
    if (b.name !== undefined) {
      const name = text(b.name);
      if (!name || name.length < 2) throw new HttpError(400, 'Enter your name');
      patch.name = name;
    }
    if (!Object.keys(patch).length) throw new HttpError(400, 'Nothing to update');
    const bank = bankChanged(staff, patch);
    if (bank) patch.bank_changed_at = new Date().toISOString();
    const row = must(await db().from('staff').update(patch).eq('id', staff.id).select('*').single());
    if (bank) await tellAdminsBank(row, staff);
    return { ok: true, details: await view(row) };
  },
});
