// Haazri design tokens: light Apple-style screens (page colour behind, rounded sheet, frosted-glass bars). The onNavy*
// names are the colours used ON THE HEADER (light in both looks).
// The 1.0.1 navy and yellow look.
const NAVY = {
  navy: '#13213D',          // primary buttons
  navyDeep: '#0E1A33',      // headings
  page: '#EEF1F6',          // header and page background
  white: '#FFFFFF',
  onNavy: '#0E1A33',        // text and icons on the header
  onNavyMuted: '#6B7488',   // subtitles on the header
  onNavyLine: 'rgba(14,26,51,0.08)',
  onNavyGlass: 'rgba(255,255,255,0.72)',  // frosted controls on the header: search box, pills
  onNavyGlassStrong: '#FFFFFF',           // the chosen option in a header control
  glassBorder: 'rgba(255,255,255,0.9)',
  shadow: { shadowColor: '#0E1A33', shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  yellow: '#F6CF4C',        // selected day, Add button, active tab bar line
  yellowSoft: '#FCEFC2',    // admin chip, pending pill
  onYellow: '#13213D',
  bg: '#FFFFFF',            // sheet
  surface: '#F5F6F9',       // inputs, grey chips
  text: '#0F1B33',
  textMuted: '#6B7488',
  textFaint: '#9AA2B1',
  line: '#E7EAF0',
  green: '#2E9E5B', greenSoft: '#E4F4EA',
  amber: '#D99A00', amberSoft: '#FDF1D6',
  red: '#C62828', redSoft: '#FDECEC',
  blue: '#7CC4E8', blueSoft: '#E6F4FB',
  radius: 14,
  radiusLg: 20,
  sheetRadius: 28,
  pad: 18,                  // screen side padding
  tabBar: 'rgba(255,255,255,0.55)', tabBarSolid: 'rgba(255,255,255,0.94)', tabOn: 'rgba(255,255,255,0.9)', tabBorder: 'rgba(255,255,255,0.9)',
  shadowInk: '#0E1A33', tint: 'rgba(14,26,51,0.06)', scrim: 'rgba(14,26,51,0.72)',
};

// Beige look (rebuilt from Haazri Test build 20): warm cream screens, dark ink buttons and text, gold as the highlight.
// The names stay as they were (navy = main button colour, yellow = highlight) so every screen follows the switch.
const BEIGE = {
  navy: '#2E2922',          // primary buttons (dark ink)
  navyDeep: '#1F1B16',      // headings
  page: '#F4EEE3',          // header and page background (beige)
  white: '#FFFFFF',
  onNavy: '#1F1B16',        // text and icons on the header
  onNavyMuted: '#746F64',   // subtitles on the header
  onNavyLine: 'rgba(46,41,34,0.10)',
  onNavyGlass: 'rgba(255,253,248,0.78)',  // frosted controls on the header: search box, pills
  onNavyGlassStrong: '#FFFDF8',           // the chosen option in a header control
  glassBorder: 'rgba(255,253,248,0.95)',
  shadow: { shadowColor: '#3A2E1A', shadowOpacity: 0.09, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  yellow: '#E8C77E',        // gold: selected day, Add button, active tab bar line
  yellowSoft: '#FFF3D5',    // admin chip, pending pill
  onYellow: '#2E2922',
  bg: '#FFFDF8',            // sheet (warm white)
  surface: '#F3EDE2',       // inputs, chips
  text: '#2A2620',
  textMuted: '#746F64',
  textFaint: '#A59E90',
  line: '#E6DFD0',
  green: '#2E8B57', greenSoft: '#E5F2E8',
  amber: '#C98A00', amberSoft: '#FBEFD3',
  red: '#B42318', redSoft: '#FBE9E6',
  blue: '#6FB3D2', blueSoft: '#E7F2F6',
  radius: 14,
  radiusLg: 20,
  sheetRadius: 28,
  pad: 18,                  // screen side padding
  // floating tab bar and overlays
  tabBar: 'rgba(255,253,248,0.62)', tabBarSolid: 'rgba(255,253,248,0.96)', tabOn: 'rgba(232,199,126,0.28)', tabBorder: 'rgba(255,253,248,0.95)',
  shadowInk: '#3A2E1A', tint: 'rgba(46,41,34,0.06)', scrim: 'rgba(31,27,22,0.72)',
};

// Which look the app uses. 'navy' brings back the 1.0.1 navy and yellow look.
export const LOOK = 'beige';
export const T = LOOK === 'navy' ? NAVY : BEIGE;

/** Avatar colours, picked from the person's name so it stays the same. */
export const AVATAR_TINTS = LOOK === 'navy'
  ? ['#E6EEFC', '#E5F4EC', '#FCE8EC', '#EEE9FB', '#FDF1D6', '#E6F4FB']
  : ['#F6E9CC', '#E5F0E3', '#F6E3DF', '#ECE6DA', '#FFF3D5', '#E4EEF0'];

/** Colour for a day / person status. */
export const STATUS_COLOR = {
  present: T.green, late: T.amber, half: T.amber, absent: T.red, leave: T.blue, holiday: T.blue, off: T.textFaint,
  pending: T.textFaint, before: T.textFaint, left: T.textFaint,
};

/**
 * Company branding (Settings → Branding in the dashboard, when switched on for the company): their colour replaces
 * the gold accent and their logo replaces the "haazri" word in headers. Status colours never change.
 * Must run before any screen is loaded (styles are made when a screen's file loads): App.js does that from the brand
 * saved on the phone (src/services/brand.js), and restarts the app once when the company's brand changes.
 */
export const BRAND = { logoUrl: null, name: null, color: null };

const hexRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mixWhite = (hex, amount) => `#${hexRgb(hex).map((c) => Math.round(c + (255 - c) * amount).toString(16).padStart(2, '0')).join('')}`;

export function applyBrand(brand) {
  BRAND.logoUrl = brand?.logoUrl || null;
  BRAND.name = brand?.name || null;
  BRAND.color = null;
  if (!brand?.color || !/^#[0-9A-Fa-f]{6}$/.test(brand.color)) return;
  BRAND.color = brand.color;
  const [r, g, b] = hexRgb(brand.color);
  Object.assign(T, {
    yellow: brand.color,
    onYellow: brand.onColor || '#1F1B16',
    yellowSoft: mixWhite(brand.color, 0.86),
    tabOn: `rgba(${r},${g},${b},0.28)`,
  });
}
