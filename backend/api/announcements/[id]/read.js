import { db, must } from '../../../lib/db.js';
import { route } from '../../../lib/http.js';

// POST /api/announcements/:id/read (Bearer) -> "Got it": marks an announcement sent to me as seen.
export default route({
  async POST(req, { staff }) {
    must(await db().from('announcement_reads').update({ read_at: new Date().toISOString() })
      .eq('announcement_id', String(req.query.id)).eq('staff_id', staff.id).is('read_at', null));
    return { ok: true };
  },
});
