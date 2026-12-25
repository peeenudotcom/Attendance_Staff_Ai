import { db, must } from '../../../lib/db.js';
import { route, body, HttpError } from '../../../lib/http.js';
import { assertUniqueBranchName, branchFields, branchView } from '../../../lib/branches.js';
import { assertPinNearStaff } from '../../../lib/office-check.js';

async function findBranch(id, orgId) {
  const b = must(await db().from('branches').select('*').eq('id', id).eq('org_id', orgId).maybeSingle());
  if (!b) throw new HttpError(404, 'Branch not found');
  return b;
}

export default route({
  // PATCH /api/branches/:id { name, address?, office? } (Bearer, admin)
  async PATCH(req, { staff: admin }) {
    const b = await findBranch(req.query.id, admin.org_id);
    const raw = body(req);
    const fields = branchFields(raw);
    // the branch's own lock pin must be near where its people check in (409 'far_pin' unless confirmFar)
    if (fields.office_lat != null) await assertPinNearStaff(admin.org_id, { lat: fields.office_lat, lng: fields.office_lng }, { branchId: b.id, confirmed: !!raw.confirmFar });
    await assertUniqueBranchName(db(), admin.org_id, fields.name, b.id);
    const row = must(await db().from('branches').update(fields).eq('id', b.id).select('*').single());
    return { ok: true, branch: branchView(row) };
  },

  // DELETE /api/branches/:id (Bearer, admin) -> people in it are left without a branch
  async DELETE(req, { staff: admin }) {
    const b = await findBranch(req.query.id, admin.org_id);
    must(await db().from('staff').update({ branch_id: null }).eq('branch_id', b.id).eq('org_id', admin.org_id));
    must(await db().from('branches').delete().eq('id', b.id));
    return { ok: true };
  },
}, { admin: true });
