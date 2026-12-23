import { db, must } from '../../../lib/db.js';
import { route, body, HttpError } from '../../../lib/http.js';
import { assertInTeam } from '../../../lib/team.js';

// PUT /api/attendance/:id/reject { reason } (Bearer, admin or the person's branch manager)
export default route({
  async PUT(req, { staff }) {
    const rec = must(await db().from('attendance').select('staff_id').eq('id', req.query.id).eq('org_id', staff.org_id).maybeSingle());
    if (!rec) throw new HttpError(404, 'Attendance record not found');
    await assertInTeam(staff, rec.staff_id, { notSelf: true, right: 'attendance' });
    const reason = String(body(req).reason || '').trim().slice(0, 500) || null;
    const rows = must(await db().from('attendance')
      .update({ approval: 'rejected', reject_reason: reason, reviewed_by: staff.id })
      .eq('id', req.query.id).eq('org_id', staff.org_id).select('id'));
    if (!rows.length) throw new HttpError(404, 'Attendance record not found');
    return { ok: true };
  },
}, { team: true });
