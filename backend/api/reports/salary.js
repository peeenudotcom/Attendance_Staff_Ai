import { route } from '../../lib/http.js';
import { monthDays } from '../../lib/attendance.js';
import { closeLog, closeRecord, salarySheet } from '../../lib/month-close.js';
import { assertRight, isManager, teamIds } from '../../lib/team.js';

// GET /api/reports/salary?month=YYYY-MM (Bearer, admin) -> each active person's pay for the month: earned from
// attendance (lib/payroll.js), adjustments (advances, bonuses…) and the balance payable. A closed month returns the
// sheet exactly as it was saved when the month was closed; `log` lists every close and reopen.
export default route({
  async GET(req, { staff: admin }) {
    assertRight(admin, 'pay');
    const { month } = monthDays(req.query.month);
    const [rec, log] = await Promise.all([closeRecord(admin.org_id, month), closeLog(admin.org_id, month)]);
    let sheet;
    if (rec?.closed && rec.snapshot) {
      const lastClose = [...log].reverse().find((l) => l.action === 'closed');
      sheet = { ...rec.snapshot, inProgress: false, closed: { at: rec.closed_at, by: lastClose?.by ?? null }, log };
    } else sheet = { ...(await salarySheet(admin.org, month)), closed: null, log };
    if (!isManager(admin)) return sheet;
    // A manager with the pay right sees only their team, and no company total or close history.
    const team = await teamIds(admin);
    const people = sheet.staff.filter((p) => team.has(p.id));
    const sum = (f) => Math.round(people.reduce((t, p) => t + (f(p) ?? 0), 0) * 100) / 100;
    return { ...sheet, staff: people, total: sum((p) => p.pay), adjustmentTotal: sum((p) => p.adjustmentTotal),
      payableTotal: sum((p) => p.payable), missing: people.filter((p) => p.missing).length, log: [], managerView: true };
  },
}, { team: true }); // managers need the 'pay' right
