import { db, must } from '../../lib/db.js';
import { route } from '../../lib/http.js';
import { teamIds } from '../../lib/team.js';

// GET /api/phone-changes (Bearer, admin or manager) -> { pending, recent }: requests to change a sign-in phone number
// (a manager: their team's only).
export default route({
  async GET(req, { staff: me }) {
    const team = await teamIds(me);
    const rows = must(await db().from('phone_changes').select('*').eq('org_id', me.org_id).order('created_at', { ascending: false }))
      .filter((r) => (!team || team.has(r.staff_id)) && !(team && r.staff_id === me.id)); // a manager's own request is for an admin
    const people = new Map(must(await db().from('staff').select('id, name').eq('org_id', me.org_id)).map((p) => [p.id, p.name]));
    const view = (r) => ({ id: r.id, staffId: r.staff_id, staffName: people.get(r.staff_id) ?? '—', oldPhone: r.old_phone, newPhone: r.new_phone,
      status: r.status, askedAt: r.created_at, decidedAt: r.decided_at ?? null });
    return { pending: rows.filter((r) => r.status === 'pending').map(view), recent: rows.filter((r) => r.status !== 'pending').slice(0, 20).map(view) };
  },
}, { team: true });
