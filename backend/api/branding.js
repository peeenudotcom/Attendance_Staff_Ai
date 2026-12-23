import { randomUUID } from 'node:crypto';
import { db, must } from '../lib/db.js';
import { route, body, HttpError } from '../lib/http.js';

const LOGOS = 'logos'; // a public bucket (migration 021): logos appear in emails and payslips
const MAX_LOGO_BYTES = 600 * 1024;

// POST /api/branding { logo (base64 PNG or JPEG) } (Bearer, admin; branding switched on) -> { logoUrl }
// DELETE /api/branding -> removes the logo
export default route({
  async POST(req, { staff }) {
    if (!staff.org.branding_enabled) throw new HttpError(403, 'Branding is not switched on for your company. Ask TARAhut support.');
    const raw = String(body(req).logo || '');
    const m = /^data:image\/(png|jpe?g);base64,/.exec(raw);
    const type = m ? (m[1] === 'png' ? 'png' : 'jpeg') : 'png';
    const buffer = Buffer.from(raw.replace(/^data:image\/\w+;base64,/, ''), 'base64');
    if (!buffer.length) throw new HttpError(400, 'Choose a logo image (PNG or JPG)');
    if (buffer.length > MAX_LOGO_BYTES) throw new HttpError(413, 'The logo is too large: use an image under 600 KB');
    const path = `${staff.org_id}/${randomUUID()}.${type === 'png' ? 'png' : 'jpg'}`;
    const { error } = await db().storage.from(LOGOS).upload(path, buffer, { contentType: `image/${type}` });
    if (error) throw new Error(`Logo upload failed: ${error.message}`);
    const url = db().storage.from(LOGOS).getPublicUrl(path).data.publicUrl;
    const old = staff.org.logo_url;
    must(await db().from('organizations').update({ logo_url: url }).eq('id', staff.org_id));
    const oldPath = old?.split(`/${LOGOS}/`)[1];
    if (oldPath) await db().storage.from(LOGOS).remove([oldPath]);
    return { ok: true, logoUrl: url };
  },
  async DELETE(req, { staff }) {
    const oldPath = staff.org.logo_url?.split(`/${LOGOS}/`)[1];
    must(await db().from('organizations').update({ logo_url: null }).eq('id', staff.org_id));
    if (oldPath) await db().storage.from(LOGOS).remove([oldPath]);
    return { ok: true };
  },
}, { admin: true });
