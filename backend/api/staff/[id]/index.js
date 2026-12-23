import { db, must } from '../../../lib/db.js';
import { route, body, HttpError } from '../../../lib/http.js';
import { staffFields, adminView, managerView, assertManagerHasBranch, assertReportsTo, managerEditable } from '../../../lib/staff-fields.js';
import { assertRight, hasRight, inTeam, isManager, setTeam } from '../../../lib/team.js';
import { assertShiftInOrg } from '../../../lib/shifts.js';
import { assertBranchInOrg } from '../../../lib/branches.js';
import { istDay, selfieUrl } from '../../../lib/attendance.js';
import { bankChanged, tellAdminsBank } from '../../../lib/details.js';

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
    const v = isManager(admin) && !hasRight(admin, 'pay') ? managerView(s) : adminView(s);
    return { ...v, photoUrl: s.photo_ref ? await selfieUrl(s.photo_ref) : null };
  },

  // PATCH /api/staff/:id { name?, phone?, email?, department?, designation?, salaryType?, salary?, role?, active?,
  //   faceReset? } (Bearer, admin). Switching someone off (active: false) blocks their sign-in; nothing is deleted.
  // faceReset forgets the saved face photo: their next check-in selfie becomes the new one.
  // A manager with the 'staff' right can edit staff members of their own team (not themself, admins or other
  // managers), without changing role, branch or who they report to; pay only with the 'pay' right.
  async PATCH(req, { staff: admin }) {
    const target = await findInCompany(req.query.id, admin.org_id);
    const b = body(req);
    if (target.erased_at) throw new HttpError(409, "This person's account was deleted and erased, so it can no longer be changed");
    // Within the 30 days before erasing, an admin can switch a deleted account back on (e.g. deleted by mistake).
    if (target.deletion_requested_at) {
      if (admin.role !== 'admin' || b.active !== true || Object.keys(b).length !== 1) throw new HttpError(409, 'This person deleted their account. An admin can only switch it back on (within 30 days).');
      const { data, error } = await db().from('staff').update({ active: true, deletion_requested_at: null, left_on: null }).eq('id', target.id).select('*').single();
      if (error) throw new Error(error.message);
      return { ok: true, restored: true, staff: adminView(data) };
    }
    let patch = staffFields(b, { partial: true });
    if (isManager(admin)) {
      assertRight(admin, 'staff');
      if (target.id === admin.id) throw new HttpError(403, 'An admin has to change your own details');
      if (!inTeam(admin, target)) throw new HttpError(404, 'Staff member not found');
      if (target.role !== 'staff') throw new HttpError(403, 'Only an admin can change another manager or admin');
      patch = managerEditable(patch, admin);
    } else {
      await assertReportsTo(db(), must, patch.reports_to, admin.org_id, target.id);
    }
    await assertShiftInOrg(db(), patch.shift_id, admin.org_id);
    await assertBranchInOrg(db(), patch.branch_id, admin.org_id);
    if (b.active !== undefined) {
      patch.active = !!b.active;
      // The day they left keeps them on this month's sheet and salary up to that day.
      if (target.active && !patch.active) patch.left_on = istDay(new Date());
      if (patch.active) patch.left_on = null;
    }
    if (b.faceReset === true) Object.assign(patch, { face_ref: null, face_ref_at: null });
    const team = !isManager(admin) && b.team !== undefined ? b.team : undefined; // ids of people who report to this manager
    if (team !== undefined && (patch.role ?? target.role) !== 'manager') throw new HttpError(400, 'Only a manager has a team');
    if (team !== undefined && !Object.keys(patch).length) { await setTeam(admin.org_id, target.id, team); return { ok: true, staff: adminView(target) }; }
    if (!Object.keys(patch).length) throw new HttpError(400, 'Nothing to update');
    const bank = bankChanged(target, patch);
    if (bank) patch.bank_changed_at = new Date().toISOString();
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
    if (team !== undefined) await setTeam(admin.org_id, target.id, team);
    if (bank) await tellAdminsBank(data, admin);
    if (b.faceReset === true && target.face_ref) await db().storage.from('selfies').remove([target.face_ref]);
    return { ok: true, staff: (isManager(admin) && !hasRight(admin, 'pay') ? managerView : adminView)(data) };
  },
}, { team: true }); // changes: admins, or managers with the 'staff' right for their team
