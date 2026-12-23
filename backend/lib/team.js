import { db, must } from './db.js';
import { HttpError } from './http.js';
import { RIGHTS, DEFAULT_RIGHTS, rightsOf } from './rights.js';

/**
 * Managers (role 'manager') lead a team; admins lead the whole company.
 * A manager's team is everyone who reports to them (staff.reports_to), plus, unless the owner turned it off
 * (staff.team_whole_branch = false), everyone in the manager's own branch. A manager with neither leads nobody.
 *
 * What a manager may do is a set of rights the owner ticks per manager (staff.manager_rights; null = the defaults).
 * Seeing their team's Today, Monthly sheet, requests and staff list is always allowed.
 */
export const isManager = (me) => me.role === 'manager';

export { RIGHTS, DEFAULT_RIGHTS, rightsOf };
export const hasRight = (me, right) => rightsOf(me).includes(right);
export function assertRight(me, right) {
  if (!hasRight(me, right)) throw new HttpError(403, `Your owner hasn't given you the right to ${RIGHTS[right] ?? 'do this'}`);
}

/** Checks a rights list from a form: only known names, no repeats. */
export function cleanRights(v) {
  if (v == null) return null;
  if (!Array.isArray(v)) throw new HttpError(400, 'Rights must be a list');
  return [...new Set(v.map(String))].filter((r) => RIGHTS[r]);
}

/** Does `me` lead the whole of their branch? */
export const leadsBranch = (me) => !!me.branch_id && me.team_whole_branch !== false;

/** Is `person` (a staff row with branch_id and reports_to) in the team `me` leads? */
export function inTeam(me, person) {
  if (!person || person.org_id !== undefined && person.org_id !== me.org_id) return false;
  if (!isManager(me)) return true;
  if (person.id === me.id) return true; // their own records show on their sheets (deciding them is refused: notSelf)
  return person.reports_to === me.id || (leadsBranch(me) && person.branch_id === me.branch_id);
}

/**
 * Throws 404 unless the person is in `me`'s team, and 403 if `right` is given and the manager lacks it. Managers
 * can't approve or edit their own records (`notSelf`): an admin does that for them.
 */
export async function assertInTeam(me, staffId, { notSelf = false, right = null } = {}) {
  if (!isManager(me)) return;
  if (right) assertRight(me, right);
  if (notSelf && staffId === me.id) throw new HttpError(403, 'An admin has to do this for your own attendance or requests');
  const person = must(await db().from('staff').select('id, org_id, branch_id, reports_to').eq('id', staffId).eq('org_id', me.org_id).maybeSingle());
  if (!inTeam(me, person)) throw new HttpError(404, 'Staff member not found');
}

/** The ids of everyone `me` leads (null for admins = everyone in the company). */
export async function teamIds(me) {
  if (!isManager(me)) return null;
  const people = must(await db().from('staff').select('id, org_id, branch_id, reports_to').eq('org_id', me.org_id));
  return new Set(people.filter((p) => inTeam(me, p)).map((p) => p.id));
}

/** Who hears about a person's requests and flags: the company's admins and the active managers whose team they are in. */
export async function leadsOf(person) {
  const people = must(await db().from('staff').select('id, name, email, role, branch_id, reports_to, team_whole_branch, org_id').eq('org_id', person.org_id).eq('active', true));
  return people.filter((p) => p.role === 'admin' || (isManager(p) && p.id !== person.id && inTeam(p, person)));
}

/** What the app and dashboard show about a manager's team: its branch (if they lead the whole branch). */
export function teamInfo(me) {
  if (!isManager(me)) return null;
  return {
    branch: leadsBranch(me) && me.branch ? { id: me.branch.id, name: me.branch.name } : null,
    rights: rightsOf(me),
  };
}

/**
 * Sets who reports to manager `managerId` (admin action): everyone in `ids` reports to them, and anyone else who did
 * stops. Only active staff of the same company, never the manager themself or an admin.
 */
export async function setTeam(orgId, managerId, ids) {
  if (!Array.isArray(ids)) throw new HttpError(400, 'Team must be a list of people');
  const want = new Set(ids.map(String));
  const people = must(await db().from('staff').select('id, role, reports_to').eq('org_id', orgId));
  for (const id of want) {
    const p = people.find((x) => x.id === id);
    if (!p || id === managerId || p.role === 'admin') throw new HttpError(400, 'Choose people from your staff for this team');
  }
  for (const p of people) {
    const should = want.has(p.id);
    if (should && p.reports_to !== managerId) must(await db().from('staff').update({ reports_to: managerId }).eq('id', p.id));
    if (!should && p.reports_to === managerId) must(await db().from('staff').update({ reports_to: null }).eq('id', p.id));
  }
}
