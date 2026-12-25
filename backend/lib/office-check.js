import { db, must } from './db.js';
import { HttpError } from './http.js';
import { distanceM, fmtDistance } from './geo.js';

/**
 * Safety check for location lock pins. A wrong pin (for example from "Use this device's location" in a browser that
 * can't really locate itself, which often reports California) blocks every check-in, so before saving one we compare
 * it with where the company's staff actually checked in over the last 30 days.
 */
const FAR_M = 50_000; // more than 50 km from the usual check-in spot = almost certainly a wrong pin

/** Recent check-in spots ({ lat, lng, address }) of the people a lock would apply to. */
export async function recentSpots(orgId, { branchId } = {}) {
  const people = must(await db().from('staff').select('id, branch_id').eq('org_id', orgId));
  let ids;
  if (branchId) ids = people.filter((p) => p.branch_id === branchId).map((p) => p.id);
  else {
    // the company's lock covers people with no branch, or in a branch without its own lock
    const branches = must(await db().from('branches').select('id, office_lat').eq('org_id', orgId));
    const ownLock = new Set(branches.filter((b) => b.office_lat != null).map((b) => b.id));
    ids = people.filter((p) => !p.branch_id || !ownLock.has(p.branch_id)).map((p) => p.id);
  }
  if (!ids.length) return [];
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const rows = must(await db().from('attendance').select('check_in_lat, check_in_lng, check_in_address, check_in_at')
    .in('staff_id', ids).gte('date', since).order('check_in_at', { ascending: false }).limit(300));
  return rows.filter((r) => r.check_in_lat != null && r.check_in_lng != null)
    .map((r) => ({ lat: r.check_in_lat, lng: r.check_in_lng, address: r.check_in_address || null }));
}

/** How far a pin is from the usual check-in spot: { samples, distanceM, near, far }, or null with too few check-ins. */
export function pinCheck(spots, pin) {
  if (!pin || spots.length < 3) return null;
  const withD = spots.map((s) => ({ ...s, d: distanceM(pin, s) })).sort((a, b) => a.d - b.d);
  const mid = withD[Math.floor(withD.length / 2)]; // the median: one odd check-in elsewhere doesn't count
  return { samples: spots.length, distanceM: mid.d, near: mid.address, far: mid.d > FAR_M };
}

/** Refuses (409, code 'far_pin') a pin far from where staff check in, unless the admin confirmed it. */
export async function assertPinNearStaff(orgId, pin, { branchId, confirmed } = {}) {
  if (!pin || confirmed) return;
  const check = pinCheck(await recentSpots(orgId, { branchId }), pin);
  if (!check?.far) return;
  const err = new HttpError(409, `This spot is ${fmtDistance(check.distanceM)} from where your staff usually check in${check.near ? ` (near ${check.near})` : ''}. With this pin they won't be able to check in. Check the location, or save anyway.`);
  err.extra = { code: 'far_pin', distanceM: check.distanceM, near: check.near };
  throw err;
}
