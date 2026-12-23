import { db, must } from '../../lib/db.js';
import { route, body, HttpError } from '../../lib/http.js';
import { BUCKET, selfieUrl, uploadSelfie } from '../../lib/attendance.js';

// The profile photo shown next to someone's name (You → My details). It is NOT the face-match photo: check-in selfies
// are compared with face_ref, which only the owner can reset.
export default route({
  // POST /api/me/photo { photo (base64 JPEG) } (Bearer) -> { photoUrl }
  async POST(req, { staff }) {
    if (staff.deletion_requested_at) throw new HttpError(409, 'This account is being deleted');
    const path = await uploadSelfie(body(req).photo, staff.id, 'photo');
    must(await db().from('staff').update({ photo_ref: path, photo_at: new Date().toISOString() }).eq('id', staff.id));
    if (staff.photo_ref) await db().storage.from(BUCKET).remove([staff.photo_ref]);
    return { ok: true, photoUrl: await selfieUrl(path) };
  },
  // DELETE /api/me/photo (Bearer) -> removes it (their initials show again)
  async DELETE(req, { staff }) {
    must(await db().from('staff').update({ photo_ref: null, photo_at: null }).eq('id', staff.id));
    if (staff.photo_ref) await db().storage.from(BUCKET).remove([staff.photo_ref]);
    return { ok: true };
  },
});
