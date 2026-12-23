import { db, must } from '../../../lib/db.js';
import { route, HttpError } from '../../../lib/http.js';
import { createGivenCode, GIVEN_TTL_MS, isReviewPhone } from '../../../lib/otp.js';
import { inTeam, isManager } from '../../../lib/team.js';

// POST /api/staff/:id/sign-in-code (Bearer, admin; or a manager for a staff member of their team)
// -> { code, validMinutes }: a one-time sign-in code to read out to someone who gets no WhatsApp or email.
// Valid 10 minutes, one use; asking the app for a WhatsApp code doesn't cancel it. Every code given is recorded.
export default route({
  async POST(req, { staff: me }) {
    const s = must(await db().from('staff').select('*').eq('id', req.query.id).eq('org_id', me.org_id).maybeSingle());
    if (!s || (isManager(me) && !inTeam(me, s))) throw new HttpError(404, 'Staff member not found');
    if (s.id === me.id) throw new HttpError(400, "You can't give yourself a sign-in code");
    if (isManager(me) && s.role !== 'staff') throw new HttpError(403, 'Only an admin can give this person a code');
    if (!s.active || s.deletion_requested_at) throw new HttpError(400, 'Switch this person back on first');
    if (isReviewPhone(s.phone)) throw new HttpError(400, 'This demo account uses its fixed review code');
    const code = await createGivenCode(s.phone);
    must(await db().from('sign_in_codes_given').insert({ org_id: me.org_id, staff_id: s.id, given_by: me.id, created_at: new Date().toISOString() }));
    return { code, validMinutes: GIVEN_TTL_MS / 60_000, name: s.name };
  },
}, { team: true });
