import { db, must } from '../../lib/db.js';
import { route, body, HttpError } from '../../lib/http.js';
import { assertPhoneFree, createCompany, emailKey, isBot, signupFields } from '../../lib/companies.js';
import { sendSignupNoticeEmail } from '../../lib/email.js';
import { checkCode } from '../../lib/otp.js';
import { whatsappEnabled } from '../../lib/whatsapp.js';
import { issueToken, publicUser } from '../../lib/auth.js';

const MAX_SIGNUPS_PER_HOUR = 20; // across everyone; stops a script from filling the database

export default route({
  // POST /api/signup { company, name, phone, email, emailCode?, phoneCode? } (public)
  // -> a new company with the person signing up as its admin.
  // From the web (/start): no codes; they sign in with their phone afterwards.
  // From the app: the codes sent by /api/signup/codes prove the email (and the phone, on WhatsApp), so they are
  // signed straight in ({ user, token }).
  async POST(req) {
    const b = body(req);
    if (isBot(b)) return { ok: true, invited: true };
    const f = signupFields(b);
    const verified = b.emailCode != null || b.phoneCode != null;
    if (verified) {
      // Check both before creating anything; a wrong code uses up one of the 5 tries for that code.
      await checkCode(emailKey(f.email), String(b.emailCode ?? '').trim());
      if (whatsappEnabled()) await checkCode(f.phone, String(b.phoneCode ?? '').trim());
    }

    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const recent = must(await db().from('organizations').select('id').gte('created_at', since));
    if (recent.length >= MAX_SIGNUPS_PER_HOUR) throw new HttpError(429, 'Too many sign-ups right now. Please try again in an hour.');

    await assertPhoneFree(f.phone);
    let created;
    try {
      created = await createCompany({ name: f.company, adminName: f.name, adminPhone: f.phone, adminEmail: f.email });
    } catch (err) {
      if (err instanceof HttpError && err.status === 409) throw new HttpError(409, 'This mobile number already has a Haazri account. Open the app and sign in with it.');
      throw err;
    }
    if (process.env.EMAIL_REPLY_TO) {
      try {
        await sendSignupNoticeEmail({ to: process.env.EMAIL_REPLY_TO, company: f.company, name: f.name, phone: f.phone, email: f.email, fromApp: verified });
      } catch (err) {
        console.error('[signup] notice email failed:', err.message);
      }
    }
    const out = { ok: true, invited: created.invited, company: { id: created.org.id, name: created.org.name } };
    if (!verified) return out;
    const staff = { ...created.admin, org: created.org, last_login_at: new Date().toISOString() };
    await db().from('staff').update({ last_login_at: staff.last_login_at }).eq('id', staff.id);
    return { ...out, user: publicUser(staff), token: issueToken(staff.id) };
  },
}, { public: true });
