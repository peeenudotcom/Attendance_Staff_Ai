import { db, must } from '../../lib/db.js';
import { route, body, HttpError } from '../../lib/http.js';
import { assertRight, isManager } from '../../lib/team.js';
import { announcementView, recipients } from '../../lib/announcements.js';
import { assertMonthsOpen } from '../../lib/month-close.js';
import { notify } from '../../lib/push.js';
import { sendAnnouncementEmail } from '../../lib/email.js';
import { announceEnabled, sendAnnouncementWhatsApp } from '../../lib/whatsapp.js';
import { fmtLeaveDates } from '../../lib/leave.js';
import { brandView } from '../../lib/branding.js';

export default route({
  // GET /api/announcements (Bearer) -> { mine: [...] } announcements sent to me (newest first, `read`), and for admins
  // and managers also { sent: [...] } with how many have seen each and who has not.
  async GET(req, { staff: me }) {
    const reads = must(await db().from('announcement_reads').select('*').eq('staff_id', me.id));
    const ids = reads.map((r) => r.announcement_id);
    const all = must(await db().from('announcements').select('*').eq('org_id', me.org_id).order('created_at', { ascending: false }));
    const readAt = new Map(reads.map((r) => [r.announcement_id, r.read_at]));
    const mine = all.filter((a) => ids.includes(a.id)).slice(0, 50).map((a) => announcementView(a, { read: !!readAt.get(a.id) }));
    if (me.role === 'staff') return { mine };
    const sentRows = all.filter((a) => (isManager(me) ? a.created_by === me.id : true)).slice(0, 30);
    const allReads = sentRows.length ? must(await db().from('announcement_reads').select('*').in('announcement_id', sentRows.map((a) => a.id))) : [];
    const names = new Map(must(await db().from('staff').select('id, name').eq('org_id', me.org_id)).map((p) => [p.id, p.name]));
    const sent = sentRows.map((a) => {
      const rs = allReads.filter((r) => r.announcement_id === a.id);
      return announcementView(a, { total: rs.length, seen: rs.filter((r) => r.read_at).length, notSeen: rs.filter((r) => !r.read_at).map((r) => names.get(r.staff_id) ?? '—') });
    });
    return { mine, sent };
  },

  // POST /api/announcements { message, audience: all|branch|team, audienceId?, holidayDate?, whatsapp? } (Bearer, admin;
  // or a manager with the announce right, to their own team) -> sent in the app, as a push notification and by email,
  // and on WhatsApp when ticked (and the template is set up). holidayDate (admins, everyone) also adds a company holiday.
  async POST(req, { staff: me }) {
    if (me.role === 'staff') throw new HttpError(403, 'Only admins and managers can send announcements');
    if (isManager(me)) assertRight(me, 'announce');
    const b = body(req);
    const message = String(b.message ?? '').trim().slice(0, 1000);
    if (message.length < 3) throw new HttpError(400, 'Write the message');
    const audience = isManager(me) ? 'team' : String(b.audience || 'all');
    const audienceId = isManager(me) ? me.id : b.audienceId ? String(b.audienceId) : null;
    const people = await recipients(me, { audience, audienceId });
    if (!people.length) throw new HttpError(400, 'Nobody is in this group yet');

    let holidayDate = null;
    if (b.holidayDate) {
      if (isManager(me) || audience !== 'all') throw new HttpError(400, 'A holiday is for the whole company: send it to everyone');
      holidayDate = String(b.holidayDate);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(holidayDate) || Number.isNaN(Date.parse(holidayDate))) throw new HttpError(400, 'Choose the holiday date');
      await assertMonthsOpen(me.org_id, [holidayDate]);
      const name = message.split('\n')[0].slice(0, 60);
      const { error } = await db().from('holidays').insert({ org_id: me.org_id, date: holidayDate, name });
      if (error && error.code !== '23505') throw new Error(error.message); // already a holiday that day: fine
    }

    const whatsapp = b.whatsapp === true && announceEnabled();
    let audienceName = null;
    if (audience === 'branch') audienceName = must(await db().from('branches').select('name').eq('id', audienceId).maybeSingle())?.name ?? null;
    if (audience === 'team') audienceName = must(await db().from('staff').select('name').eq('id', audienceId).maybeSingle())?.name ?? null;
    const a = must(await db().from('announcements').insert({
      org_id: me.org_id, created_by: me.id, from_name: me.name, body: message, audience, audience_id: audienceId, audience_name: audienceName,
      holiday_date: holidayDate, whatsapp, created_at: new Date().toISOString(),
    }).select('*').single());
    must(await db().from('announcement_reads').insert(people.map((p) => ({ announcement_id: a.id, staff_id: p.id, read_at: null }))));

    const company = me.org.name;
    const holiday = holidayDate ? fmtLeaveDates(holidayDate, holidayDate) : null;
    await notify(people.map((p) => p.id), { title: `${company}: announcement`, body: message.slice(0, 160), data: { screen: 'Announcements', id: a.id } });
    const jobs = people.flatMap((p) => [
      p.email ? sendAnnouncementEmail({ to: p.email, name: p.name, company, from: me.name, message, holiday, logoUrl: brandView(me.org)?.logoUrl }) : null,
      whatsapp ? sendAnnouncementWhatsApp({ phone: p.phone, company, message: holiday ? `${message} (${holiday} is a holiday.)` : message }) : null,
    ].filter(Boolean));
    const results = await Promise.allSettled(jobs);
    const failed = results.filter((r) => r.status === 'rejected');
    failed.slice(0, 3).forEach((r) => console.error('[announcements] send failed:', r.reason?.message));
    return { ok: true, announcement: announcementView(a, { total: people.length, seen: 0 }), sentTo: people.length, whatsapp, failed: failed.length };
  },
}); // GET: everyone; POST: admins and managers (checked above)
