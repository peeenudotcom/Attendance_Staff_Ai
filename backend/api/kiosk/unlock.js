import { db, must } from '../../lib/db.js';
import { route, body, HttpError } from '../../lib/http.js';
import { assertNotLocked, failPatch, issueKioskToken, pinMatches } from '../../lib/kiosk.js';

// POST /api/kiosk/unlock { branchId, pin } (public) -> { token } for the kiosk screen of that branch.
// Ten wrong PINs in a row lock it for 15 minutes.
export default route({
  async POST(req) {
    const { branchId, pin } = body(req);
    const b = branchId ? must(await db().from('branches').select('*').eq('id', String(branchId)).maybeSingle()) : null;
    if (!b?.kiosk_pin_hash) throw new HttpError(404, 'This kiosk link is not switched on. Ask the owner to set a kiosk PIN in Settings → Branches.');
    assertNotLocked(b);
    if (!pinMatches(String(pin ?? ''), b.kiosk_pin_hash)) {
      must(await db().from('branches').update(failPatch(b)).eq('id', b.id));
      throw new HttpError(401, 'Wrong PIN');
    }
    if (b.kiosk_fails) must(await db().from('branches').update({ kiosk_fails: 0, kiosk_fail_at: null }).eq('id', b.id));
    const org = must(await db().from('organizations').select('name, active').eq('id', b.org_id).maybeSingle());
    if (!org?.active) throw new HttpError(403, 'This company is switched off');
    return { token: issueKioskToken(b), branch: b.name, company: org.name };
  },
}, { public: true });
