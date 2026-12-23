import { db, must } from '../../lib/db.js';
import { route, body, HttpError } from '../../lib/http.js';
import { assertPhoneFree, emailKey, isBot, signupFields } from '../../lib/companies.js';
import { sendSignupCodeEmail } from '../../lib/email.js';
import { createCode, isReviewPhone, maskEmail } from '../../lib/otp.js';
import { whatsappEnabled, sendOtpWhatsApp, maskPhone } from '../../lib/whatsapp.js';

const MAX_PER_15_MIN = 40; // sign-up emails across everyone; stops a script from using us to send mail

// POST /api/signup/codes { company, name, phone, email } (public, from the app's "Create your business")
// -> sends a code to the email and, when WhatsApp is set up, another to the phone on WhatsApp. Both are needed by
// POST /api/signup, so nothing is created until both contacts are proven. Codes expire in 5 minutes.
export default route({
  async POST(req) {
    const b = body(req);
    if (isBot(b)) return { ok: true, phone: null, email: 'your email' };
    const f = signupFields(b);
    if (isReviewPhone(f.phone)) throw new HttpError(409, 'This mobile number already has a Haazri account. Go back and sign in with it.');
    await assertPhoneFree(f.phone);

    const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const recent = must(await db().from('otp_codes').select('phone').like('phone', 'email:%').gte('window_started_at', since));
    if (recent.length >= MAX_PER_15_MIN) throw new HttpError(429, 'Too many sign-ups right now. Please try again in 15 minutes.');

    const useWhatsApp = whatsappEnabled();
    const [emailCode, phoneCode] = await Promise.all([createCode(emailKey(f.email)), useWhatsApp ? createCode(f.phone) : null]);
    const [mail, wa] = await Promise.all([
      sendSignupCodeEmail({ to: f.email, name: f.name, company: f.company, code: emailCode }).then(() => true, (err) => { console.error('[signup] code email failed:', err.message); return false; }),
      useWhatsApp ? sendOtpWhatsApp({ phone: f.phone, code: phoneCode }).then(() => true, (err) => { console.error('[signup] WhatsApp code failed:', err.message); return false; }) : null,
    ]);
    if (!mail) throw new HttpError(502, 'Could not send the code to this email. Check the address and try again.');
    if (wa === false) throw new HttpError(502, 'Could not send the WhatsApp code to this number. Check it is on WhatsApp and try again.');
    return { ok: true, email: maskEmail(f.email), phone: useWhatsApp ? maskPhone(f.phone) : null };
  },
}, { public: true });
