import { db, must } from '../../../lib/db.js';
import { route, body, HttpError } from '../../../lib/http.js';
import { assertInTeam } from '../../../lib/team.js';
import { notify } from '../../../lib/push.js';

// POST /api/phone-changes/:id/decide { approve } (Bearer, admin; or a manager with the approve right for their team)
// -> approving changes the person's sign-in number (they sign in with the new one from now on).
export default route({
  async POST(req, { staff: me }) {
    const r = must(await db().from('phone_changes').select('*').eq('id', req.query.id).eq('org_id', me.org_id).maybeSingle());
    if (!r) throw new HttpError(404, 'Request not found');
    await assertInTeam(me, r.staff_id, { notSelf: true, right: 'approve' });
    if (r.status !== 'pending') throw new HttpError(409, 'This request was already decided');
    const approve = body(req).approve === true;
    if (approve) {
      const taken = must(await db().from('staff').select('id').eq('phone', r.new_phone).maybeSingle());
      if (taken) throw new HttpError(409, 'Someone else now has this number in Haazri, so it cannot be used');
      const { error } = await db().from('staff').update({ phone: r.new_phone }).eq('id', r.staff_id);
      if (error?.code === '23505') throw new HttpError(409, 'Someone else now has this number in Haazri, so it cannot be used');
      if (error) throw new Error(error.message);
    }
    must(await db().from('phone_changes').update({ status: approve ? 'approved' : 'rejected', decided_by: me.id, decided_at: new Date().toISOString() }).eq('id', r.id));
    await notify([r.staff_id], approve
      ? { title: 'Phone number changed', body: `Sign in with ${r.new_phone} from now on.`, data: { screen: 'Profile' } }
      : { title: 'Phone number not changed', body: `Your request to use ${r.new_phone} was not approved.`, data: { screen: 'Profile' } });
    return { ok: true, status: approve ? 'approved' : 'rejected' };
  },
}, { team: true });
