import { db, must } from './db.js';
import { HttpError } from './http.js';
import { inTeam, isManager } from './team.js';

/**
 * Who gets an announcement: everyone active in the company, one branch, or a manager's team. Managers can only send
 * to their own team. The sender is left out (they wrote it).
 */
export async function recipients(me, { audience, audienceId }) {
  const people = must(await db().from('staff').select('id, org_id, name, phone, email, role, branch_id, reports_to, active, team_whole_branch, manager_rights')
    .eq('org_id', me.org_id).eq('active', true)).filter((p) => p.id !== me.id);
  if (isManager(me)) return people.filter((p) => inTeam(me, p));
  if (audience === 'all') return people;
  if (audience === 'branch') {
    if (!audienceId) throw new HttpError(400, 'Choose the branch');
    const b = must(await db().from('branches').select('id').eq('id', audienceId).eq('org_id', me.org_id).maybeSingle());
    if (!b) throw new HttpError(400, 'Choose one of your branches');
    return people.filter((p) => p.branch_id === audienceId);
  }
  if (audience === 'team') {
    const m = must(await db().from('staff').select('*').eq('id', audienceId ?? '').eq('org_id', me.org_id).maybeSingle());
    if (!m || m.role !== 'manager') throw new HttpError(400, 'Choose a manager');
    return people.filter((p) => p.id === m.id || inTeam(m, p));
  }
  throw new HttpError(400, 'Choose who gets it');
}

export const announcementView = (a, extra = {}) => ({
  id: a.id, message: a.body, audience: a.audience, audienceId: a.audience_id ?? null, audienceName: a.audience_name ?? null,
  holidayDate: a.holiday_date ?? null, whatsapp: !!a.whatsapp, from: a.from_name, createdAt: a.created_at, ...extra,
});
