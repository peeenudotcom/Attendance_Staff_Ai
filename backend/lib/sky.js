/**
 * Living sky: the animated sky at the top of the app's Home (sun following the shift) and the small moments after
 * check-in, check-out and leave. Chosen per company: 'off', 'simple' (the default) or 'live' (the 3D sky, a premium
 * add-on the platform admin switches on per company with organizations.sky_live_allowed).
 */
export const SKY_MODES = ['off', 'simple', 'live'];

/** The company's own choice ('simple' when never set). */
export const skyMode = (o) => (SKY_MODES.includes(o?.sky_mode) ? o.sky_mode : 'simple');

/** What the app should show: 'live' falls back to 'simple' while the add-on is not switched on. */
export const skyView = (o) => {
  const m = skyMode(o);
  return m === 'live' && !o?.sky_live_allowed ? 'simple' : m;
};
