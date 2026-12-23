import { db, must } from './db.js';
import { HttpError, cleanPhone } from './http.js';
import { emailProblem } from './email-check.js';
import { sendWelcomeEmail } from './email.js';

/**
 * Creates a client company and its first admin, all-or-nothing, and emails the admin how to sign in.
 * Used by the platform admin (/api/companies) and by self sign-up (/api/signup).
 */
export async function createCompany({ name, adminName, adminPhone, adminEmail }) {
  const taken = must(await db().from('staff').select('id').eq('phone', adminPhone).maybeSingle());
  if (taken) throw new HttpError(409, 'This phone number is already registered');

  const org = must(await db().from('organizations').insert({ name }).select('*').single());
  const { data: admin, error } = await db().from('staff')
    .insert({ org_id: org.id, name: adminName, phone: adminPhone, email: adminEmail, role: 'admin', designation: 'Owner', no_attendance: true }) // the owner doesn't mark attendance (they can untick it)
    .select('*').single();
  if (error) {
    await db().from('organizations').delete().eq('id', org.id); // keep company + admin all-or-nothing
    if (error.code === '23505') throw new HttpError(409, 'This phone number is already registered');
    throw new Error(error.message);
  }
  let invited = true;
  try {
    await sendWelcomeEmail({ to: adminEmail, name: adminName, phone: adminPhone, company: name, owner: true });
  } catch (err) {
    invited = false;
    console.error('[companies] welcome email failed:', err.message);
  }
  return { org, admin, invited };
}

const text = (v, max = 120) => (v == null || String(v).trim() === '' ? null : String(v).trim().slice(0, max));

/** Checks the self sign-up form (web /start and the app): { company, name, phone, email }. */
export function signupFields(b) {
  const company = text(b.company);
  const name = text(b.name);
  const phone = cleanPhone(b.phone);
  const email = text(b.email, 200)?.toLowerCase() ?? null;
  if (!company) throw new HttpError(400, 'Enter your company name');
  if (!name) throw new HttpError(400, 'Enter your name');
  if (!phone) throw new HttpError(400, 'Enter your 10-digit mobile number');
  if (!email) throw new HttpError(400, 'Enter your email: sign-in codes are sent there');
  const badEmail = emailProblem(email);
  if (badEmail) throw new HttpError(400, badEmail);
  return { company, name, phone, email };
}

export const isBot = (b) => Boolean(text(b.website)); // a hidden field only bots fill in

/** The otp_codes key for an email address (phones are stored as their 10 digits). */
export const emailKey = (email) => `email:${email}`;

export async function assertPhoneFree(phone) {
  const taken = must(await db().from('staff').select('id').eq('phone', phone).maybeSingle());
  if (taken) throw new HttpError(409, 'This mobile number already has a Haazri account. Go back and sign in with it.');
}
