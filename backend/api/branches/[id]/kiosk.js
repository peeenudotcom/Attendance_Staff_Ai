import { db, must } from '../../../lib/db.js';
import { route, body, HttpError } from '../../../lib/http.js';
import { branchView } from '../../../lib/branches.js';
import { cleanPin, hashPin } from '../../../lib/kiosk.js';

async function findBranch(id, orgId) {
  const b = must(await db().from('branches').select('*').eq('id', id).eq('org_id', orgId).maybeSingle());
  if (!b) throw new HttpError(404, 'Branch not found');
  return b;
}

export default route({
  // POST /api/branches/:id/kiosk { pin?: "6 digits", qrRequired?: boolean } (Bearer, admin) -> sets or changes the kiosk
  // PIN (turns the kiosk on; open kiosks have to unlock again) and whether check-in in this branch needs a scan.
  async POST(req, { staff: admin }) {
    const b = await findBranch(req.query.id, admin.org_id);
    const v = body(req);
    const patch = {};
    if (v.pin !== undefined) Object.assign(patch, { kiosk_pin_hash: hashPin(cleanPin(v.pin)), kiosk_version: (b.kiosk_version ?? 0) + 1, kiosk_fails: 0, kiosk_fail_at: null });
    if (v.qrRequired !== undefined) {
      if (!(patch.kiosk_pin_hash || b.kiosk_pin_hash)) throw new HttpError(400, 'Set a kiosk PIN first');
      patch.qr_required = !!v.qrRequired;
    }
    if (!Object.keys(patch).length) throw new HttpError(400, 'Nothing to update');
    const row = must(await db().from('branches').update(patch).eq('id', b.id).select('*').single());
    return { ok: true, branch: branchView(row) };
  },

  // DELETE /api/branches/:id/kiosk (Bearer, admin) -> turns the kiosk off (open kiosks stop showing codes)
  async DELETE(req, { staff: admin }) {
    const b = await findBranch(req.query.id, admin.org_id);
    const row = must(await db().from('branches')
      .update({ kiosk_pin_hash: null, qr_required: false, kiosk_version: (b.kiosk_version ?? 0) + 1 }).eq('id', b.id).select('*').single());
    return { ok: true, branch: branchView(row) };
  },
}, { admin: true });
