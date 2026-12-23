import { db, must } from '../../lib/db.js';
import { route, body, HttpError } from '../../lib/http.js';
import { coord, currentRecord, eventTime, istDay, selfieBytes, uploadSelfie } from '../../lib/attendance.js';
import { faceGate } from '../../lib/face.js';
import { isLateFor } from '../../lib/shifts.js';
import { officeDistance } from '../../lib/geo.js';
import { qrValid } from '../../lib/kiosk.js';
import { isReviewPhone } from '../../lib/otp.js';

// POST /api/attendance/check-in { selfie (base64), latitude, longitude, accuracy?, address, timestamp, qr? } (Bearer)
// qr: the code scanned from the branch kiosk. A fresh scan proves they are at the branch, so location lock is skipped;
// a branch with "QR required" refuses check-in without one.
// With location lock on, refused unless within the company's office radius (or the person may check in anywhere).
// With face match on, the selfie is compared with the person's saved photo first: a mismatch is refused for a retake,
// and the 3rd failed try in a row goes through flagged (see lib/face.js faceGate).
export default route({
  async POST(req, { staff }) {
    const { selfie, latitude, longitude, accuracy, address, timestamp, qr } = body(req);
    const at = eventTime(timestamp);
    const lat = coord(latitude, 90);
    const lng = coord(longitude, 180);
    const date = istDay(at);

    if (staff.no_attendance) {
      const err = new HttpError(403, "You don't mark attendance in Haazri. Ask your owner if this is wrong.");
      err.extra = { code: 'no_attendance' };
      throw err;
    }
    const existing = must(await db().from('attendance').select('id, check_in_at').eq('staff_id', staff.id).eq('date', date).maybeSingle());
    if (existing?.check_in_at) throw new HttpError(409, 'You have already checked in today');
    const open = await currentRecord(staff.id, at);
    if (open?.check_in_at && !open.check_out_at) throw new HttpError(409, 'Check out of your last shift first');
    const scanned = qr ? qrValid(staff.branch, qr) : false;
    if (qr && !scanned) throw new HttpError(400, 'This QR code has expired or is from another branch. Scan the code on your branch kiosk again.');
    if (!scanned && staff.branch?.kiosk_pin_hash && staff.branch.qr_required && !isReviewPhone(staff.phone)) {
      const err = new HttpError(403, 'Scan the changing QR displayed on your branch kiosk.');
      err.extra = { code: 'qr' };
      throw err;
    }
    const distance = officeDistance(staff, { lat, lng, accuracy }, { enforce: !scanned });

    const status = isLateFor(at, staff) ? 'late' : 'present';
    const face = await faceGate(staff, selfieBytes(selfie), 'check-in'); // before saving: a refused try keeps no photo
    const selfiePath = await uploadSelfie(selfie, staff.id, 'checkin');
    const record = must(await db().from('attendance').insert({
      staff_id: staff.id,
      org_id: staff.org_id,
      date,
      status,
      check_in_at: at.toISOString(),
      check_in_lat: lat,
      check_in_lng: lng,
      check_in_distance_m: distance,
      check_in_address: address ? String(address).slice(0, 300) : null,
      check_in_selfie: selfiePath,
      ...(scanned ? { check_in_qr: true } : {}),
      ...(face ? { check_in_face: face.result, check_in_face_score: face.score } : {}),
    }).select('id').single());

    return { ok: true, attendance: { id: record.id, status, checkInAt: at.toISOString() } };
  },
});
