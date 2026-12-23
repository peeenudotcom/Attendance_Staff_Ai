import { HttpError } from './http.js';
import { coord } from './attendance.js';
import { officeOf } from './geo.js';
import { kioskView } from './kiosk.js';

export function branchView(b, staffCount) {
  return {
    id: b.id,
    name: b.name,
    address: b.address ?? null,
    office: officeOf(b),
    kiosk: kioskView(b),
    ...(staffCount !== undefined ? { staffCount } : {}),
  };
}

/** Checks a branch form; returns columns. `office` is { lat, lng, radiusM } for its own location lock, or null. */
export function branchFields(b) {
  const name = String(b.name || '').trim().slice(0, 80);
  if (!name) throw new HttpError(400, 'Give the branch a name');
  const address = b.address == null || String(b.address).trim() === '' ? null : String(b.address).trim().slice(0, 300);
  const out = { name, address, office_lat: null, office_lng: null, office_radius_m: null };
  if (b.office) {
    const lat = coord(b.office.lat, 90);
    const lng = coord(b.office.lng, 180);
    const r = Number(b.office.radiusM);
    if (lat == null || lng == null || (lat === 0 && lng === 0)) throw new HttpError(400, 'Enter a valid branch location');
    if (!Number.isInteger(r) || r < 25 || r > 5000) throw new HttpError(400, 'Distance must be between 25 m and 5 km');
    Object.assign(out, { office_lat: lat, office_lng: lng, office_radius_m: r });
  }
  return out;
}

export async function assertBranchInOrg(db, branchId, orgId) {
  if (!branchId) return;
  const { data } = await db.from('branches').select('id').eq('id', branchId).eq('org_id', orgId).maybeSingle();
  if (!data) throw new HttpError(400, 'Choose one of your branches');
}

/** Throws if the company already has another branch with this name. */
export async function assertUniqueBranchName(db, orgId, name, exceptId = null) {
  const { data } = await db.from('branches').select('id, name').eq('org_id', orgId);
  if ((data || []).some((x) => x.id !== exceptId && x.name.trim().toLowerCase() === name.toLowerCase())) {
    throw new HttpError(409, `There is already a branch called ${name}`);
  }
}
