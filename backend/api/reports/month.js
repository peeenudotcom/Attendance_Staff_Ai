import { route } from '../../lib/http.js';
import { buildMonth } from '../../lib/report.js';
import { inTeam } from '../../lib/team.js';

// GET /api/reports/month?month=YYYY-MM (Bearer, admin) -> staff × days grid with totals (default: this month, IST)
export default route({
  async GET(req, { staff: admin }) {
    const m = await buildMonth(admin.org, req.query.month);
    return { ...m, staff: m.staff.filter(({ staff }) => inTeam(admin, staff)).map(({ staff, ...row }) => row) };
  },
}, { team: true }); // a branch manager gets only their branch
