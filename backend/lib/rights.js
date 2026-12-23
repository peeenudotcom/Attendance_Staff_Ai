/**
 * What a manager may do: rights the owner ticks per manager (staff.manager_rights; null = DEFAULT_RIGHTS).
 * Admins have every right. No imports, so sign-in (lib/auth.js) can use it too.
 */
export const RIGHTS = {
  approve: 'approve or reject leave and correction requests',
  attendance: 'add and fix attendance',
  staff: "add and edit their team's staff",
  pay: "see their team's pay",
  announce: 'send announcements to their team',
};
export const DEFAULT_RIGHTS = ['approve', 'attendance'];

/** The rights `me` has (admins all, staff none). */
export function rightsOf(me) {
  if (me.role === 'admin') return Object.keys(RIGHTS);
  if (me.role !== 'manager') return [];
  return Array.isArray(me.manager_rights) ? me.manager_rights.filter((r) => RIGHTS[r]) : DEFAULT_RIGHTS;
}
