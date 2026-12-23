import { db, must } from '../../lib/db.js';
import { route, body } from '../../lib/http.js';
import { assertUniqueBranchName, branchFields, branchView } from '../../lib/branches.js';

export default route({
  // GET /api/branches (Bearer, admin) -> the company's branches with how many people are in each
  async GET(req, { staff: admin }) {
    const branches = must(await db().from('branches').select('*').eq('org_id', admin.org_id).order('name'));
    const people = must(await db().from('staff').select('branch_id').eq('org_id', admin.org_id).eq('active', true));
    return { branches: branches.map((b) => branchView(b, people.filter((p) => p.branch_id === b.id).length)) };
  },

  // POST /api/branches { name, address?, office? ({ lat, lng, radiusM } or null) } (Bearer, admin)
  async POST(req, { staff: admin }) {
    const fields = branchFields(body(req));
    await assertUniqueBranchName(db(), admin.org_id, fields.name);
    const row = must(await db().from('branches').insert({ ...fields, org_id: admin.org_id }).select('*').single());
    return { ok: true, branch: branchView(row, 0) };
  },
}, { admin: true });
