import { db, must } from './db.js';
import { HttpError } from './http.js';

/**
 * Branch managers (role 'manager') lead the people in their own branch (staff.branch_id) and nobody else.
 * Admins lead the whole company. A manager without a branch leads nobody until an admin assigns one.
 */
export const isManager = (me) => me.role === 'manager';

/** Is `person` (a staff row with branch_id) in the team `me` leads? */
export function inTeam(me, person) {
  if (!person || person.org_id !== undefined && person.org_id !== me.org_id) return false;
  if (!isManager(me)) return true;
  return !!me.branch_id && person.branch_id === me.branch_id;
}

/**
 * Throws 404 unless the person is in `me`'s team. Managers can't approve or edit their own records
 * (`notSelf`): an admin does that for them.
 */
export async function assertInTeam(me, staffId, { notSelf = false } = {}) {
  if (!isManager(me)) return;
  if (notSelf && staffId === me.id) throw new HttpError(403, 'An admin has to do this for your own attendance or requests');
  const person = must(await db().from('staff').select('id, org_id, branch_id').eq('id', staffId).eq('org_id', me.org_id).maybeSingle());
  if (!inTeam(me, person)) throw new HttpError(404, 'Staff member not found');
}

/** The ids of everyone `me` leads (null for admins = everyone in the company). */
export async function teamIds(me) {
  if (!isManager(me)) return null;
  if (!me.branch_id) return new Set();
  return new Set(must(await db().from('staff').select('id, branch_id').eq('org_id', me.org_id)).filter((p) => p.branch_id === me.branch_id).map((p) => p.id));
}

/** Who hears about a person's requests and flags: the company's admins and their branch's managers (active). */
export async function leadsOf(person) {
  const people = must(await db().from('staff').select('id, name, email, role, branch_id').eq('org_id', person.org_id).eq('active', true));
  return people.filter((p) => p.role === 'admin' || (p.role === 'manager' && person.branch_id && p.branch_id === person.branch_id));
}
