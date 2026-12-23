// What a manager may do, as their owner ticked it in the dashboard (Staff → Edit → What they can do).
// Admins can do everything; staff nothing. Older servers send no rights: managers then get the defaults.
const DEFAULT_RIGHTS = ['approve', 'attendance'];

export function can(user, right) {
  if (user?.role === 'admin') return true;
  if (user?.role !== 'manager') return false;
  return (Array.isArray(user.rights) ? user.rights : DEFAULT_RIGHTS).includes(right);
}
