import { db, must } from '../../../lib/db.js';
import { route, body, HttpError } from '../../../lib/http.js';
import { staffFields, adminView, managerView, assertManagerHasBranch } from '../../../lib/staff-fields.js';
import { inTeam, isManager } from '../../../lib/team.js';
import { assertShiftInOrg } from '../../../lib/shifts.js';
import { assertBranchInOrg } from '../../../lib/branches.js';
import { istDay } from '../../../lib/attendance.js';

async function findInCompany(id, orgId) {
  const s = must(await db().from('staff').select('*').eq('id', id).eq('org_id', orgId).maybeSingle());
  if (!s) throw new HttpError(404, 'Staff member not found');
  return s;
}

export default route({
  // GET /api/staff/:id (Bearer, admin, or a branch manager for their branch: without pay)
  async GET(req, { staff: admin }) {
    const s = await findInCompany(req.query.id, admin.org_id);
    if (!inTeam(admin, s)) throw new HttpError(404, 'Staff member not found');
    return isManager(admin) ? managerView(s) : adminView(s);
  },

  // PATCH /api/staff/:id { name?, phone?, email?, department?, designation?, salaryType?, salary?, role?, active?,
  //   faceReset? } (Bearer, admin). Switching someone off (active: false) blocks their sign-in; nothing is deleted.
  // faceReset forgets the saved face photo: their next check-in selfie becomes the new one.
  async PATCH(req, { staff: admin }) {
    if (admin.role !== 'admin') throw new HttpError(403, 'Only admins can do this');
    const target = await findInCompany(req.query.id, admin.org_id);
    if (target.deletion_requested_at) throw new HttpError(409, 'This person deleted their account, so it can no longer be changed');
    const b = body(req);
    const patch = staffFields(b, { partial: true });
    await assertShiftInOrg(db(), patch.shift_id, admin.org_id);
    await assertBranchInOrg(db(), patch.branch_id, admin.org_id);
    if (b.active !== undefined) {
      patch.active = !!b.active;
      // The day they left keeps them on this month's sheet and salary up to that day.
      if (target.active && !patch.active) patch.left_on = istDay(new Date());
      if (patch.active) patch.left_on = null;
    }
    if (b.faceReset === true) Object.assign(patch, { face_ref: null, face_ref_at: null });
    if (!Object.keys(patch).length) throw new HttpError(400, 'Nothing to update');
    assertManagerHasBranch({ ...target, ...patch });

    const losingAdmin = target.role === 'admin' && ((patch.role && patch.role !== 'admin') || patch.active === false);
    if (losingAdmin) {
      if (target.id === admin.id) throw new HttpError(400, "You can't remove your own admin access");
      const admins = must(await db().from('staff').select('id').eq('org_id', admin.org_id).eq('role', 'admin').eq('active', true));
      if (admins.length <= 1) throw new HttpError(400, 'A company needs at least one active admin');
    }

    const { data, error } = await db().from('staff').update(patch).eq('id', target.id).select('*').single();
    if (error?.code === '23505') throw new HttpError(409, 'This phone number is already registered');
    if (error) throw new Error(error.message);
    if (b.faceReset === true && target.face_ref) await db().storage.from('selfies').remove([target.face_ref]);
    return { ok: true, staff: adminView(data) };
  },
}, { team: true }); // changes: admins only
