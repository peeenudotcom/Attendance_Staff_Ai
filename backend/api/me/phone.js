import { db, must } from '../../lib/db.js';
import { route, body, cleanPhone, HttpError } from '../../lib/http.js';
import { checkCode, createCode, isReviewPhone } from '../../lib/otp.js';
import { assertPhoneFree } from '../../lib/companies.js';
import { maskPhone, sendOtpWhatsApp, whatsappEnabled } from '../../lib/whatsapp.js';
import { leadsOf } from '../../lib/team.js';
import { notify } from '../../lib/push.js';
import { sendPhoneChangeRequestEmail } from '../../lib/email.js';

// The phone number is how someone signs in, so a change needs the owner's (or their manager's) approval.
// POST /api/me/phone { phone } (Bearer) -> a WhatsApp code to the new number, proving it is theirs.
// POST /api/me/phone { phone, code } -> asks for the change (one waiting at a time); admins and their manager are told.
// DELETE /api/me/phone -> withdraws the waiting request.
const key = (phone) => `newphone:${phone}`;

export default route({
  async POST(req, { staff }) {
    if (staff.deletion_requested_at) throw new HttpError(409, 'This account is being deleted');
    if (isReviewPhone(staff.phone)) throw new HttpError(400, "The demo account's number can't be changed");
    const b = body(req);
    const phone = cleanPhone(b.phone);
    if (!phone) throw new HttpError(400, 'Enter a valid 10-digit phone number');
    if (phone === staff.phone) throw new HttpError(400, 'This is already your number');
    await assertPhoneFree(phone);
    const waiting = must(await db().from('phone_changes').select('id').eq('staff_id', staff.id).eq('status', 'pending').maybeSingle());
    if (waiting) throw new HttpError(409, 'You already asked to change your number. Withdraw it first to ask again.');
    const verify = whatsappEnabled();
    if (verify && b.code === undefined) {
      const code = await createCode(key(phone));
      await sendOtpWhatsApp({ phone, code }).catch((err) => {
        console.error('[me/phone] WhatsApp code failed:', err.message);
        throw new HttpError(502, 'Could not send a WhatsApp code to this number. Check it and try again.');
      });
      return { codeSent: true, sentTo: `WhatsApp ${maskPhone(phone)}` };
    }
    if (verify) await checkCode(key(phone), String(b.code).trim());
    const row = must(await db().from('phone_changes').insert({ org_id: staff.org_id, staff_id: staff.id, old_phone: staff.phone, new_phone: phone, status: 'pending', created_at: new Date().toISOString() }).select('*').single());
    const leads = (await leadsOf(staff)).filter((p) => p.id !== staff.id);
    await notify(leads.map((p) => p.id), { title: 'Phone number change', body: `${staff.name} asked to change their number to ${phone}`, data: { screen: 'Requests' } });
    await Promise.all(leads.filter((p) => p.email).map((p) => sendPhoneChangeRequestEmail({ to: p.email, adminName: p.name, staffName: staff.name, oldPhone: staff.phone, newPhone: phone })
      .catch((err) => console.error('[me/phone] email failed:', err.message))));
    return { ok: true, phoneChange: { newPhone: row.new_phone, askedAt: row.created_at } };
  },
  async DELETE(req, { staff }) {
    must(await db().from('phone_changes').update({ status: 'cancelled' }).eq('staff_id', staff.id).eq('status', 'pending'));
    return { ok: true };
  },
});
