import { cleanPhone, HttpError } from './http.js';
import { emailProblem } from './email-check.js';
import { cleanRights } from './team.js';
import { rightsOf } from './rights.js';
import { BANK_COLS, detailsFields, detailsView } from './details.js';

export const SALARY_TYPES = ['monthly', 'daily', 'hourly', 'weekly'];
export const text = (v, max = 120) => (v == null || String(v).trim() === '' ? null : String(v).trim().slice(0, max));

/**
 * Validates staff fields from a request body. With `partial`, only fields present in the
 * body are checked and returned (for edits); otherwise name, phone and email are required.
 * Returns a patch in database column names.
 */
export function staffFields(b, { partial = false } = {}) {
  const out = {};
  const has = (k) => b[k] !== undefined;

  if (!partial || has('name')) {
    const name = text(b.name);
    if (!name) throw new HttpError(400, 'Name is required');
    out.name = name;
  }
  if (!partial || has('phone')) {
    const phone = cleanPhone(b.phone);
    if (!phone) throw new HttpError(400, 'Enter a valid 10-digit phone number');
    out.phone = phone;
  }
  // Email is optional: without one, sign-in codes go on WhatsApp (or the owner gives one in person).
  if (!partial || has('email')) {
    const email = text(b.email, 200)?.toLowerCase() ?? null;
    const problem = email ? emailProblem(email) : null;
    if (problem) throw new HttpError(400, problem);
    out.email = email;
  }
  if (has('department')) out.department = text(b.department);
  if (has('designation')) out.designation = text(b.designation);
  if (has('salaryType')) out.salary_type = SALARY_TYPES.includes(b.salaryType) ? b.salaryType : null;
  if (has('salary')) {
    const salary = b.salary === '' || b.salary == null ? null : Number(b.salary);
    if (salary != null && (!Number.isFinite(salary) || salary < 0)) throw new HttpError(400, 'Enter a valid salary amount');
    out.salary = salary;
  }
  if (has('role')) out.role = ['admin', 'manager'].includes(b.role) ? b.role : 'staff';
  if (has('shiftId')) out.shift_id = b.shiftId ? String(b.shiftId) : null;
  if (has('branchId')) out.branch_id = b.branchId ? String(b.branchId) : null;
  if (has('noAttendance')) out.no_attendance = b.noAttendance === true || b.noAttendance === 'true' || b.noAttendance === 'on';
  if (has('locationFree')) out.location_free = b.locationFree === true || b.locationFree === 'true' || b.locationFree === 'on';
  // Managers: who this person reports to, and for a manager their team and rights (checked by the route)
  if (has('reportsTo')) out.reports_to = b.reportsTo ? String(b.reportsTo) : null;
  if (has('teamWholeBranch')) out.team_whole_branch = b.teamWholeBranch !== false && b.teamWholeBranch !== 'false';
  if (has('managerRights')) out.manager_rights = cleanRights(b.managerRights);
  Object.assign(out, detailsFields(b)); // date of birth, address, emergency contact, bank, UPI
  return out;
}

/**
 * What a manager may set when adding or editing their team's staff: not role, branch, reporting or manager fields;
 * pay only with the 'pay' right. Anything else in the patch is refused, so nothing is quietly ignored.
 */
export function managerEditable(patch, me) {
  const blocked = ['role', 'branch_id', 'reports_to', 'team_whole_branch', 'manager_rights', 'no_attendance'];
  if (!rightsOf(me).includes('pay')) blocked.push('salary', 'salary_type', ...BANK_COLS);
  const out = { ...patch };
  for (const k of blocked) {
    if (k === 'role' && out.role === 'staff') { delete out.role; continue; }
    if (out[k] !== undefined) throw new HttpError(403, k.startsWith('salary') || BANK_COLS.includes(k) ? "Your owner hasn't given you the right to set pay or bank details" : 'Only an admin can change this');
  }
  return out;
}

/** Staff as a manager without the pay right sees them: no pay. */
export function managerView(s) {
  const { salaryType, salary, bankHolder, bankAccount, bankIfsc, bankName, upi, bankChangedAt, ...rest } = adminView(s);
  return rest;
}

/**
 * A manager leads their branch unless the owner picks their team person by person (team_whole_branch false):
 * refuses role 'manager' with neither (row = the person after the change).
 */
export function assertManagerHasBranch(row) {
  if (row.role === 'manager' && !row.branch_id && row.team_whole_branch !== false) throw new HttpError(400, 'Choose the branch this manager runs, or pick their team person by person');
}

/** reports_to must be an active manager or admin of the same company, and not the person themself. */
export async function assertReportsTo(db, must, managerId, orgId, selfId) {
  if (!managerId) return;
  if (managerId === selfId) throw new HttpError(400, "Someone can't report to themself");
  const m = must(await db.from('staff').select('id, role, active').eq('id', managerId).eq('org_id', orgId).maybeSingle());
  if (!m || !m.active || !['manager', 'admin'].includes(m.role)) throw new HttpError(400, 'Choose a manager for this person to report to');
}

/** Staff as admins see them (adds status and pay fields to the public user). */
export function adminView(s) {
  return {
    id: s.id,
    name: s.name,
    email: s.email,
    phone: s.phone,
    role: s.role,
    department: s.department,
    designation: s.designation,
    salaryType: s.salary_type,
    salary: s.salary,
    active: s.active,
    locationFree: !!s.location_free,
    noAttendance: !!s.no_attendance,
    ...detailsView(s),
    photoSavedAt: s.photo_ref ? s.photo_at ?? null : null,
    faceSavedAt: s.face_ref ? s.face_ref_at ?? null : null,
    shiftId: s.shift_id ?? null,
    branchId: s.branch_id ?? null,
    reportsTo: s.reports_to ?? null,
    ...(s.role === 'manager' ? { teamWholeBranch: s.team_whole_branch !== false, managerRights: Array.isArray(s.manager_rights) ? s.manager_rights : null } : {}),
    lastLoginAt: s.last_login_at,
    deletedAt: s.deletion_requested_at ?? null,
    leftOn: s.left_on ?? null,
    createdAt: s.created_at,
  };
}
