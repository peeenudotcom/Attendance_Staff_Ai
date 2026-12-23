import { db, must } from '../../lib/db.js';
import { route, body, HttpError } from '../../lib/http.js';
import { emailProblem } from '../../lib/email-check.js';
import { checkCode, createCode, maskEmail } from '../../lib/otp.js';
import { sendEmailChangeCodeEmail } from '../../lib/email.js';

const key = (email) => `newemail:${email}`;

// POST /api/me/email { email } (Bearer) -> sends a code to the new address.
// POST /api/me/email { email, code } -> the code is right: sign-in codes now go to the new address.
// POST /api/me/email { email: '' } -> removes the email (codes then come on WhatsApp only).
export default route({
  async POST(req, { staff }) {
    if (staff.deletion_requested_at) throw new HttpError(409, 'This account is being deleted');
    const b = body(req);
    const email = String(b.email ?? '').trim().toLowerCase();
    if (!email) {
      must(await db().from('staff').update({ email: null }).eq('id', staff.id));
      return { ok: true, email: null };
    }
    const problem = emailProblem(email);
    if (problem) throw new HttpError(400, problem);
    if (email === staff.email) throw new HttpError(400, 'This is already your email');
    if (b.code === undefined) {
      const code = await createCode(key(email));
      await sendEmailChangeCodeEmail({ to: email, name: staff.name, code }).catch((err) => {
        console.error('[me/email] code email failed:', err.message);
        throw new HttpError(502, 'Could not send the code to this email. Check it and try again.');
      });
      return { codeSent: true, sentTo: maskEmail(email) };
    }
    await checkCode(key(email), String(b.code).trim());
    must(await db().from('staff').update({ email }).eq('id', staff.id));
    return { ok: true, email };
  },
});
