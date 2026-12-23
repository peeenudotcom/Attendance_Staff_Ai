import { route, HttpError } from '../../lib/http.js';
import { db, must } from '../../lib/db.js';
import { fmtHours, fmtTime, istDay, selfieUrls } from '../../lib/attendance.js';
import { officeFor, officeOf } from '../../lib/geo.js';
import { leftEarlyBy } from '../../lib/shifts.js';
import { dayPeople, daySummary } from '../../lib/day.js';
import { inTeam, isManager, teamInfo } from '../../lib/team.js';

// GET /api/reports/day?date=YYYY-MM-DD[&branch=<id>|none] (Bearer, admin) -> everyone's attendance for one day (default: today, IST),
// or only one branch's people (none = people without a branch)
export default route({
  async GET(req, { staff: admin }) {
    const date = String(req.query.date || istDay(new Date()));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'Invalid date, use YYYY-MM-DD');

    const { people: everyone, holiday, shifts } = await dayPeople(admin.org, date);
    const branchRows = must(await db().from('branches').select('*').eq('org_id', admin.org_id).order('name'));
    const branchById = new Map(branchRows.map((b) => [b.id, b]));
    // A manager always gets their own team (their branch and/or the people who report to them).
    const only = isManager(admin) ? null : req.query.branch ? String(req.query.branch) : null;
    const mine = isManager(admin) ? everyone.filter(({ s }) => inTeam(admin, s)) : everyone;
    const day = only ? mine.filter(({ s }) => (only === 'none' ? !s.branch_id : s.branch_id === only)) : mine;
    const today = istDay(new Date());
    const urls = await selfieUrls(day.flatMap(({ s, row: r }) => [s.photo_ref, ...(r ? [r.check_in_selfie, r.check_out_selfie, r.check_in_face || r.check_out_face ? s.face_ref : null] : [])]));

    const people = day.map(({ s, row: r, status }) => {
      return {
        id: s.id,
        name: s.name,
        designation: s.designation,
        department: s.department,
        branchId: s.branch_id ?? null,
        photoUrl: urls[s.photo_ref] ?? null, // their profile photo (You → My details), if any
        checkInQr: !!r?.check_in_qr, // checked in by scanning the branch kiosk
        // the office this person checks in at (their branch's own, else the company's), for "far from office"
        officeRadiusM: officeFor({ org: admin.org, branch: branchById.get(s.branch_id) })?.radiusM ?? null,
        status,
        shift: shifts.get(s.shift_id)?.name ?? null,
        leftEarlyBy: leftEarlyBy(shifts.get(s.shift_id), r?.check_in_at, r?.check_out_at),
        noCheckOut: !!(r?.check_in_at && !r.check_out_at && date < today),
        checkOutSetByAdmin: !!r?.check_out_edited_by,
        addedByAdmin: !!r?.check_in_edited_by,
        note: r?.admin_note ?? null,
        attendanceId: r?.id ?? null,
        approval: r?.approval ?? null,
        checkIn: fmtTime(r?.check_in_at),
        checkOut: fmtTime(r?.check_out_at),
        hours: fmtHours(r?.worked_minutes),
        checkInAddress: r?.check_in_address ?? null,
        checkOutAddress: r?.check_out_address ?? null,
        checkInDistance: r?.check_in_distance_m ?? null,
        checkOutDistance: r?.check_out_distance_m ?? null,
        locationFree: !!s.location_free,
        checkInLocation: r?.check_in_lat != null ? { lat: r.check_in_lat, lng: r.check_in_lng } : null,
        checkInSelfie: urls[r?.check_in_selfie] ?? null,
        checkOutSelfie: urls[r?.check_out_selfie] ?? null,
        // Face match on the check-in and check-out selfies: match | mismatch | no_face | enrolled (became the saved photo) | error
        face: r?.check_in_face ? { result: r.check_in_face, score: r.check_in_face_score == null ? null : Number(r.check_in_face_score), savedPhoto: urls[s.face_ref] ?? null } : null,
        faceOut: r?.check_out_face ? { result: r.check_out_face, score: r.check_out_face_score == null ? null : Number(r.check_out_face_score), savedPhoto: urls[s.face_ref] ?? null } : null,
      };
    });

    return {
      date,
      holiday,
      office: officeOf(admin.org),
      // managerOf: the branch a manager leads ({ id, name }), null for a hand-picked team; rights: what they may do
      ...(isManager(admin) ? { managerOf: teamInfo(admin).branch, rights: teamInfo(admin).rights } : {}),
      branches: (isManager(admin) ? [] : branchRows).map((b) => ({ id: b.id, name: b.name })),
      summary: { ...daySummary(day), checkedOut: people.filter((p) => p.checkOut !== '—').length },
      // Face checks that could not run (e.g. Amazon refused the key): these went through unchecked.
      faceErrors: day.filter(({ row: r }) => r?.check_in_face === 'error' || r?.check_out_face === 'error').length,
      staff: people,
    };
  },
}, { team: true });
