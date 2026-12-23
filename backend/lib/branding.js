/**
 * Company branding (logo + one brand colour), switched on per company by the platform admin (organizations.
 * branding_enabled). The colour replaces Haazri's gold accent; the text on top of it is picked for contrast.
 * Status colours (present green, absent red, late amber) never change.
 */
/** Black or white text on `hex`, whichever reads better (WCAG relative luminance). */
export function textOn(hex) {
  const lin = (c) => { const v = parseInt(hex.slice(c, c + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin(1) + 0.7152 * lin(3) + 0.0722 * lin(5);
  return (1.05) / (L + 0.05) >= (L + 0.05) / 0.05 ? '#FFFFFF' : '#1F1B16';
}

/** The brand a company's staff see, or null (Haazri's own look). */
export function brandView(o) {
  if (!o?.branding_enabled) return null;
  if (!o.brand_color && !o.logo_url) return null;
  return { color: o.brand_color ?? null, onColor: o.brand_color ? textOn(o.brand_color) : null, logoUrl: o.logo_url ?? null, name: o.name };
}

/** A brand colour from a form ("#RRGGBB"), null to clear; `fail(message)` reports a bad one. */
export function brandColor(v, fail) {
  if (v == null || v === '') return null;
  const c = String(v).trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(c)) fail('Choose a colour like #1E5EFF');
  return c.toUpperCase();
}
