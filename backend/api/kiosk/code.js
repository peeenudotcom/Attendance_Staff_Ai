import QRCode from 'qrcode';
import { db, must } from '../../lib/db.js';
import { route, HttpError } from '../../lib/http.js';
import { currentCode, readKioskToken } from '../../lib/kiosk.js';

// GET /api/kiosk/code (Bearer kiosk token) -> { code, svg (the QR picture), refreshInMs, branch, company }
// The kiosk screen asks again when refreshInMs is over. 401 = the PIN was changed or the kiosk turned off: unlock again.
export default route({
  async GET(req) {
    const auth = req.headers.authorization || '';
    const k = readKioskToken(auth.startsWith('Bearer ') ? auth.slice(7) : '');
    const b = k ? must(await db().from('branches').select('*').eq('id', k.branchId).maybeSingle()) : null;
    if (!b?.kiosk_pin_hash || (b.kiosk_version ?? 0) !== k.version) throw new HttpError(401, 'This kiosk was signed out. Enter the PIN again.');
    const org = must(await db().from('organizations').select('name, active').eq('id', b.org_id).maybeSingle());
    if (!org?.active) throw new HttpError(403, 'This company is switched off');
    const { code, refreshInMs } = currentCode(b);
    const svg = await QRCode.toString(code, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#101828', light: '#ffffff' } });
    return { code, svg, refreshInMs, branch: b.name, company: org.name };
  },
}, { public: true });
