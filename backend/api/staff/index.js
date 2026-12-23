import { db, must } from '../../lib/db.js';
import { route, body, HttpError } from '../../lib/http.js';
import { fmtTime, istDay, selfieUrls } from '../../lib/attendance.js';
import { sendWelcomeEmail } from '../../lib/email.js';
import { staffFields, adminView, managerView, assertManagerHasBranch, assertReportsTo, managerEditable } from '../../lib/staff-fields.js';
import { assertRight, hasRight, inTeam, isManager, leadsBranch, setTeam } from '../../lib/team.js';
import { assertShiftInOrg } from '../../lib/shifts.js';
import { assertBranchInOrg } from '../../lib/branches.js';

export default route({
  // GET /api/staff[?include=inactive] (Bearer, admin or branch manager) -> the admin's company with today's status
  // (a branch manager: only their branch, without pay)
  async GET(req, { staff: admin }) {
    let q = db().from('staff').select('*').eq('org_id', admin.org_id).order('name');
    if (req.query.include !== 'inactive') q = q.eq('active', true);
    const staff = must(await q).filter((s) => inTeam(admin, s));
    const view = isManager(admin) && !hasRight(admin, 'pay') ? managerView : adminView;
    const today = must(await db().from('attendance').select('staff_id, status, check_in_at, check_out_at')
      .eq('org_id', admin.org_id).eq('date', istDay(new Date())));
    const byStaff = new Map(today.map((t) => [t.staff_id, t]));
    const photos = await selfieUrls(staff.map((s) => s.photo_ref));
    return {
      staff: staff.map((s) => {
        const t = byStaff.get(s.id);
        return {
          ...view(s),
          photoUrl: photos[s.photo_ref] ?? null,
          today: t
            ? { status: t.status, checkIn: fmtTime(t.check_in_at), checkOut: fmtTime(t.check_out_at) }
            : { status: 'absent', checkIn: '—', checkOut: '—' },
        };
      }),
    };
  },

  // POST /api/staff { name, phone, email, department?, designation?, salaryType?, salary?, role?, reportsTo?,
  //   teamWholeBranch?, managerRights? } (Bearer, admin; or a manager with the 'staff' right: adds a staff member
  //   to their own team, reporting to them, in their branch; pay only with the 'pay' right)
  async POST(req, { staff: admin }) {
    let fields;
    if (isManager(admin)) {
      assertRight(admin, 'staff');
      fields = managerEditable(staffFields(body(req)), admin);
      fields.reports_to = admin.id;
      fields.branch_id = leadsBranch(admin) ? admin.branch_id : null;
    } else {
      fields = staffFields(body(req));
      await assertReportsTo(db(), must, fields.reports_to, admin.org_id, null);
    }
    assertManagerHasBranch(fields);
    await assertShiftInOrg(db(), fields.shift_id, admin.org_id);
    await assertBranchInOrg(db(), fields.branch_id, admin.org_id);
    const { data, error } = await db().from('staff')
      .insert({ role: 'staff', ...fields, org_id: admin.org_id, created_by: admin.id })
      .select('*').single();
    if (error?.code === '23505') throw new HttpError(409, 'This phone number is already registered');
    if (error) throw new Error(error.message);
    if (!isManager(admin) && data.role === 'manager' && Array.isArray(body(req).team)) await setTeam(admin.org_id, data.id, body(req).team);

    // The account exists either way; a failed welcome email shouldn't undo it.
    // The welcome email needs an email; without one the person signs in with a WhatsApp or in-person code.
    let invited = data.email ? true : null;
    if (data.email) try {
      await sendWelcomeEmail({ to: data.email, name: data.name, phone: data.phone, company: admin.org.name, addedBy: admin.name });
    } catch (err) {
      invited = false;
      console.error('[staff] welcome email failed:', err.message);
    }
    return { ok: true, invited, staff: (isManager(admin) && !hasRight(admin, 'pay') ? managerView : adminView)(data) };
  },
}, { team: true });
