// Haazri owner dashboard. Plain ES module, no build step. Talks to the same /api the app uses.
// Everything user-supplied is rendered with textContent (via h()), never as HTML.

const TOKEN_KEY = 'haazri_dashboard_token';
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const STATUS_LABEL = { present: 'Present', late: 'Late', half: 'Half day', absent: 'Absent', pending: 'Not in yet', off: 'Weekly off', leave: 'On leave', holiday: 'Holiday', before: '', left: 'Left' };
const CELL = { present: 'P', late: 'L', half: 'H', absent: 'A', off: '·', leave: 'LV', holiday: 'HO', pending: '', before: '', left: '' };

const $ = (id) => document.getElementById(id);
const state = { user: null, company: null, view: 'today', phone: '', shifts: [], branches: [], branch: '' };

// Branch filter shown on Today and Staff once the company has branches ('' = everyone, 'none' = no branch).
function branchPicker(onChange) {
  if (!state.branches.length) return null;
  return h('select', { class: 'branch-pick', 'aria-label': 'Branch', onchange: (e) => { state.branch = e.target.value; onChange(); } },
    h('option', { value: '', selected: !state.branch }, 'All branches'),
    state.branches.map((b) => h('option', { value: b.id, selected: state.branch === b.id }, b.name)),
    h('option', { value: 'none', selected: state.branch === 'none' }, 'No branch'));
}
const isManager = () => state.user?.role === 'manager';
// What a manager may do, as their owner ticked it (Staff → Edit → Rights). Admins can do everything.
const can = (right) => !isManager() || (state.user.rights || []).includes(right);
// A manager can't add or change their own attendance (an admin does), and needs the attendance right.
const canEditDay = (personId) => can('attendance') && !(isManager() && personId === state.user.id);
const RIGHT_LABELS = {
  approve: ['Approve requests', 'Approve or reject leave and attendance corrections'],
  attendance: ['Fix attendance', 'Add a missed check-in or check-out, correct times'],
  staff: ['Add and edit staff', 'Add people to their team and edit their details (not roles)'],
  pay: ['See pay', 'See salaries and bank details on Staff, and the Salary page, for their team'],
  announce: ['Send announcements', 'Send messages to their team (app, notification, email, WhatsApp if ticked)'],
};
const DEFAULT_RIGHTS = ['approve', 'attendance'];
const teamLabel = () => (state.user.teamWholeBranch !== false && state.myBranch ? state.myBranch.name : 'your team');
const branchName = (id) => state.branches.find((b) => b.id === id)?.name ?? null;
const inBranch = (s) => !state.branch || (state.branch === 'none' ? !s.branchId : s.branchId === state.branch);

// ---------- helpers ----------

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const istToday = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const istMonth = () => istToday().slice(0, 7);
const minutesToHHMM = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const hhmmToMinutes = (s) => { const [a, b] = String(s).split(':').map(Number); return a * 60 + b; };
const fmtHours = (min) => (min ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m` : '—');
const durText = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`);
const fmtDistance = (m) => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`);
const mapUrl = (lat, lng) => `https://maps.google.com/?q=${lat},${lng}`;

// Coordinates from "30.2110, 74.9455" or a Google Maps link (the place pin !3d…!4d… wins over the
// map centre @lat,lng). Short maps.app.goo.gl links can't be read here.
function parseLocation(text) {
  const t = String(text || '').trim();
  const pin = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(t);
  const any = pin || /(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/.exec(t);
  if (!any) return null;
  const lat = Number(any[1]); const lng = Number(any[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat: +lat.toFixed(6), lng: +lng.toFixed(6) } : null;
}

const niceDate = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.remove('hidden');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.add('hidden'), 2800);
}

async function api(path, { method = 'GET', body } = {}) {
  const token = localStorage.getItem(TOKEN_KEY);
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch { /* empty body */ }
  if (res.status === 401 && token && !path.startsWith('/auth/')) {
    signOut('Your session has ended. Please sign in again.');
    throw new Error('Signed out');
  }
  if (!res.ok) throw new Error(data.message || 'Something went wrong. Please try again.');
  return data;
}

function loading(container) {
  container.replaceChildren(h('div', { class: 'empty' }, 'Loading…'));
}

function failed(container, err) {
  container.replaceChildren(h('div', { class: 'empty' }, err.message));
}

// ---------- modal ----------

function openModal(content, { photo = false } = {}) {
  const m = $('modal');
  const box = h('div', { class: photo ? 'modal-box photo-box' : 'modal-box' }, content);
  m.replaceChildren(box);
  m.classList.remove('hidden');
  m.onclick = (e) => { if (e.target === m) closeModal(); };
}
function closeModal() { $('modal').classList.add('hidden'); $('modal').replaceChildren(); }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

function showPhoto(url, caption) {
  openModal([h('img', { src: url, alt: caption }), h('p', {}, caption)], { photo: true });
}

// ---------- auth ----------

function showAuth(message = '') {
  $('app').classList.add('hidden');
  $('auth').classList.remove('hidden');
  $('phone-form').classList.remove('hidden');
  $('code-form').classList.add('hidden');
  $('auth-hint').textContent = 'Sign in with your phone number';
  $('auth-msg').className = 'msg';
  $('auth-msg').textContent = message;
}

function signOut(message) {
  localStorage.removeItem(TOKEN_KEY);
  state.user = null;
  showAuth(message);
}

$('phone-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.submitter; btn.disabled = true;
  $('auth-msg').textContent = '';
  try {
    state.phone = $('phone').value.trim();
    const res = await api('/auth/login', { method: 'POST', body: { phone: state.phone } });
    $('phone-form').classList.add('hidden');
    $('code-form').classList.remove('hidden');
    $('auth-hint').textContent = `We sent a code to ${res.sentTo}`;
    $('code').value = '';
    $('code').focus();
  } catch (err) {
    $('auth-msg').textContent = err.message;
  } finally { btn.disabled = false; }
});

$('code-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.submitter; btn.disabled = true;
  $('auth-msg').textContent = '';
  try {
    const res = await api('/auth/verify-otp', { method: 'POST', body: { phone: state.phone, otp: $('code').value.trim() } });
    if (!['admin', 'manager'].includes(res.user.role)) {
      $('auth-msg').textContent = 'The dashboard is for company admins and managers. Staff use the Haazri app.';
      return;
    }
    localStorage.setItem(TOKEN_KEY, res.token);
    await start();
  } catch (err) {
    $('auth-msg').textContent = err.message;
  } finally { btn.disabled = false; }
});

$('change-phone').addEventListener('click', () => showAuth());
$('sign-out').addEventListener('click', () => signOut());

// ---------- shell ----------

async function start() {
  try {
    const user = await api('/auth/profile');
    if (!['admin', 'manager'].includes(user.role)) return signOut('The dashboard is for company admins and managers.');
    state.user = user;
    state.company = await api('/company');
    state.shifts = (await api('/shifts').catch(() => ({ shifts: [] }))).shifts;
    state.branches = user.role === 'admin' ? (await api('/branches').catch(() => ({ branches: [] }))).branches : [];
    if (user.role === 'manager') state.myBranch = (state.company.myBranch || null);
  } catch (err) {
    if (err.message !== 'Signed out') signOut('Could not load your account. Please sign in again.');
    return;
  }
  $('auth').classList.add('hidden');
  $('app').classList.remove('hidden');
  $('company-name').textContent = state.company.name;
  $('user-name').textContent = state.user.name;
  $('user-role').textContent = isManager() ? 'Manager' : 'Admin';
  $('clients-tab').classList.toggle('hidden', !state.user.platformAdmin);
  // Managers: their team's Today, Monthly sheet, Requests and Staff, and what their rights allow. Never settings;
  // salary only with the pay right.
  const hiddenFor = (v) => isManager() && (v === 'settings' || (v === 'salary' && !can('pay')) || (v === 'announce' && !can('announce')));
  applyBrand(state.company.brand);
  for (const v of ['salary', 'settings', 'announce']) document.querySelector(`.tab[data-view=${v}]`).classList.toggle('hidden', hiddenFor(v));
  if (isManager()) $('company-name').textContent = `${state.company.name} · ${teamLabel()}`;
  const fromHash = location.hash.slice(1);
  const allowed = (v) => VIEWS[v] && (v !== 'clients' || state.user.platformAdmin) && !hiddenFor(v);
  show(allowed(fromHash) ? fromHash : 'today');
  refreshLeaveBadge();
}

function show(view) {
  state.view = view;
  history.replaceState(null, '', `#${view}`);
  for (const t of document.querySelectorAll('.tab')) t.classList.toggle('active', t.dataset.view === view);
  VIEWS[view]($('view'));
}
$('tabs').addEventListener('click', (e) => { const v = e.target.closest('[data-view]')?.dataset.view; if (v) show(v); });

// ---------- Today ----------

async function viewToday(root, date = istToday()) {
  const picker = h('input', { type: 'date', value: date, max: istToday(), onchange: (e) => viewToday(root, e.target.value || istToday()) });
  const body = h('div');
  root.replaceChildren(
    h('div', { class: 'view-head' }, h('h2', {}, date === istToday() ? 'Today' : niceDate(date)), h('span', { class: 'holiday-tag hidden', id: 'day-holiday' }), h('div', { class: 'spacer' }), branchPicker(() => viewToday(root, date)), picker,
      h('button', { class: 'btn ghost small', onclick: () => viewToday(root, date) }, 'Refresh')),
    body,
  );
  loading(body);
  let data;
  if (state.branch && state.branch !== 'none' && !branchName(state.branch)) state.branch = '';
  try { data = await api(`/reports/day?date=${date}${state.branch ? `&branch=${state.branch}` : ''}`); } catch (err) { return failed(body, err); }

  if (data.holiday) { const tag = root.querySelector('#day-holiday'); tag.textContent = `Holiday: ${data.holiday}`; tag.classList.remove('hidden'); }
  const s = data.summary;
  const chip = (n, label, cls = '') => h('div', { class: `chip ${cls}` }, h('b', {}, n), h('span', {}, label));
  const chips = h('div', { class: 'chips' },
    chip(s.present + s.late, 'In', 'ok'), chip(s.late, 'Late', 'late'), chip(s.absent, 'Absent', 'abs'),
    s.leave ? chip(s.leave, 'On leave', 'lv') : null,
    date === istToday() ? chip(s.notYet, 'Not in yet') : null, chip(s.checkedOut, 'Checked out'), chip(s.total, 'Staff'));

  const faceWarning = data.faceErrors
    ? h('div', { class: 'close-bar warn' }, h('div', {}, h('b', {}, 'Face match is not working'),
      h('span', {}, `${data.faceErrors === 1 ? '1 person was' : `${data.faceErrors} people were`} let through without a face check because Amazon's face service refused the request. Check the AWS account (plan and permissions), or ask support@tarahutaibuilds.com.`)))
    : null;
  if (!data.staff.length) {
    return body.replaceChildren(chips, h('div', { class: 'card empty' }, isManager() ? 'Nobody in your team yet. Ask your owner to choose your team (Staff → Edit you → Team).' : state.branch ? 'Nobody in this branch yet. Choose a branch for each person in Staff → Edit.' : s.off ? 'Weekly off.' : 'No staff yet. Add people in the Staff tab.'));
  }
  const order = { late: 0, half: 1, present: 2, pending: 3, absent: 4, leave: 5, holiday: 6, off: 7 };
  const rows = [...data.staff].sort((a, b) => (order[a.status] - order[b.status]) || a.name.localeCompare(b.name)).map((p) => {
    const place = p.checkInAddress || '';
    const mapLink = p.checkInLocation ? h('a', { href: mapUrl(p.checkInLocation.lat, p.checkInLocation.lng), target: '_blank', rel: 'noopener' }, 'Map') : null;
    const away = p.officeRadiusM != null && p.checkInDistance != null && p.checkInDistance > p.officeRadiusM;
    const dist = p.checkInDistance != null
      ? h('small', { class: away ? 'dist away' : 'dist' }, `${fmtDistance(p.checkInDistance)} from office${away && p.locationFree ? ' (can check in anywhere)' : ''}`)
      : null;
    return h('tr', {},
      h('td', { class: 'person' }, h('b', {}, p.name), h('small', {}, [p.designation || p.department, p.shift, state.branch ? null : branchName(p.branchId)].filter(Boolean).join(' · '))),
      h('td', {}, h('span', { class: `pill ${p.status}` }, STATUS_LABEL[p.status]),
        p.addedByAdmin ? h('small', { class: 'dist', title: p.note || '' }, `Added by admin${p.note ? `: ${p.note}` : ''}`) : null,
        faceTag(p),
        !canEditDay(p.id) ? null : h('button', { class: 'link-btn small-link', onclick: () => attendanceForm({ id: p.id, name: p.name }, date,
          p.attendanceId ? { id: p.attendanceId, in: p.checkIn, out: p.checkOut, note: p.note } : null, () => viewToday(root, date)) },
        p.attendanceId ? 'Edit day' : 'Add attendance')),
      h('td', { class: 'num' }, p.checkIn), h('td', { class: 'num' }, outCell(p, () => viewToday(root, date))), h('td', { class: 'num hide-sm' }, p.hours),
      h('td', { class: 'place hide-sm' }, p.checkInQr ? h('span', { class: 'tag', title: 'Checked in by scanning the branch kiosk' }, 'QR scan') : null, p.checkInQr && place ? ' ' : '', place, place && mapLink ? ' · ' : '', mapLink, dist),
      h('td', {}, h('div', { class: 'selfies' },
        p.checkInSelfie ? h('img', { src: p.checkInSelfie, alt: 'Check-in selfie', title: 'Check-in selfie', onclick: () => showPhoto(p.checkInSelfie, `${p.name} · check-in ${p.checkIn}`) }) : null,
        p.checkOutSelfie ? h('img', { src: p.checkOutSelfie, alt: 'Check-out selfie', title: 'Check-out selfie', onclick: () => showPhoto(p.checkOutSelfie, `${p.name} · check-out ${p.checkOut}`) }) : null)),
    );
  });
  body.replaceChildren(...(faceWarning ? [faceWarning] : []), chips, h('div', { class: 'card scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, h('th', {}, 'Name'), h('th', {}, 'Status'), h('th', { class: 'num' }, 'In'), h('th', { class: 'num' }, 'Out'),
      h('th', { class: 'num hide-sm' }, 'Hours'), h('th', { class: 'hide-sm' }, 'Check-in place'), h('th', {}, 'Selfies'))),
    h('tbody', {}, rows))));
}

// Face match results for the check-in and check-out selfies (nothing when face match is off).
function faceTag(p) {
  const one = (f, label, selfie, time) => {
    if (!f) return null;
    const compare = f.savedPhoto && selfie && f.result !== 'enrolled'
      ? h('button', { class: 'link-btn small-link', onclick: () => openModal([h('h3', {}, `${p.name} · face check (${label.toLowerCase()})`),
        h('div', { class: 'face-compare' },
          h('figure', {}, h('img', { src: f.savedPhoto, alt: 'Saved photo' }), h('figcaption', {}, 'Saved photo')),
          h('figure', {}, h('img', { src: selfie, alt: `${label} selfie` }), h('figcaption', {}, `${label} ${time}`))),
        h('div', { class: 'foot' }, h('button', { class: 'btn ghost', onclick: closeModal }, 'Close'))]) }, 'Compare')
      : null;
    const text = {
      match: ['Face matched', 'dist ok'],
      mismatch: [`Face doesn't match${f.score != null ? ` (${Math.round(f.score)}%)` : ''}`, 'dist away'],
      no_face: ['No clear face in selfie', 'dist away'],
      enrolled: ['Face photo saved', 'dist'],
      error: ['Face check not done', 'dist'],
    }[f.result];
    return text ? h('small', { class: text[1] }, `${label}: ${text[0]}`, compare ? ' · ' : '', compare) : null;
  };
  return [one(p.face, 'In', p.checkInSelfie, p.checkIn), one(p.faceOut, 'Out', p.checkOutSelfie, p.checkOut)];
}

// ---------- Monthly sheet ----------

async function viewMonth(root, month = istMonth()) {
  const picker = h('input', { type: 'month', value: month, max: istMonth(), onchange: (e) => viewMonth(root, e.target.value || istMonth()) });
  const dl = h('button', { class: 'btn small', disabled: true }, 'Download for Excel');
  const body = h('div');
  root.replaceChildren(h('div', { class: 'view-head' }, h('h2', {}, 'Monthly sheet'), h('div', { class: 'spacer' }), picker, dl), body);
  loading(body);
  let data;
  try { data = await api(`/reports/month?month=${month}`); } catch (err) { return failed(body, err); }
  if (!data.staff.length) return body.replaceChildren(h('div', { class: 'card empty' }, 'No staff yet.'));

  const dayNum = (d) => Number(d.slice(8));
  const dow = (d) => new Date(`${d}T00:00:00Z`).getUTCDay();
  const head = h('tr', {}, h('th', {}, 'Name'),
    data.days.map((d) => h('th', { class: `dow ${dow(d) === data.weeklyOff ? 'weekend' : ''}`, title: niceDate(d) }, dayNum(d), h('br'), DAYS[dow(d)][0])),
    h('th', { class: 'num' }, 'P'), h('th', { class: 'num' }, 'L'), h('th', { class: 'num' }, 'H'), h('th', { class: 'num' }, 'A'), h('th', { class: 'num' }, 'LV'), h('th', { class: 'num' }, 'Hours'));
  const rows = data.staff.map((s) => h('tr', {},
    h('td', { class: 'person' }, h('b', {}, s.name), h('small', {}, s.designation || '')),
    data.days.map((d) => {
      const c = s.days[d];
      const tip = c.in ? `${STATUS_LABEL[c.status]} · in ${c.in}${c.out && c.out !== '—' ? `, out ${c.out}` : ''}` : c.holiday ? `Holiday: ${c.holiday}` : STATUS_LABEL[c.status];
      const editable = c.status !== 'before' && c.status !== 'left' && d <= istToday() && canEditDay(s.id);
      return h('td', {
        title: `${niceDate(d)}${tip ? `: ${tip}` : ''}${c.note ? ` (${c.note})` : ''}${editable ? ' · click to add or change' : ''}`,
        class: editable ? 'clickable' : null,
        onclick: editable ? () => attendanceForm({ id: s.id, name: s.name }, d,
          c.id ? { id: c.id, in: c.in, out: c.out, note: c.note } : null, () => viewMonth(root, month)) : null,
      }, h('span', { class: `cell ${c.status}${c.edited ? ' edited' : ''}` }, CELL[c.status]));
    }),
    h('td', { class: 'num' }, s.totals.present), h('td', { class: 'num' }, s.totals.late), h('td', { class: 'num' }, s.totals.half), h('td', { class: 'num' }, s.totals.absent), h('td', { class: 'num' }, s.totals.leave),
    h('td', { class: 'num' }, fmtHours(s.totals.minutes))));

  body.replaceChildren(
    h('div', { class: 'card scroll' }, h('table', { class: 'grid' }, h('thead', {}, head), h('tbody', {}, rows))),
    h('div', { class: 'legend' },
      h('span', {}, h('span', { class: 'cell present' }, 'P'), 'Present'), h('span', {}, h('span', { class: 'cell late' }, 'L'), 'Late (still counts as present)'),
      h('span', {}, h('span', { class: 'cell half' }, 'H'), 'Half day'),
      h('span', {}, h('span', { class: 'cell absent' }, 'A'), 'Absent'), h('span', {}, h('span', { class: 'cell leave' }, 'LV'), 'Approved leave'),
      h('span', {}, h('span', { class: 'cell holiday' }, 'HO'), 'Holiday'), h('span', {}, h('span', { class: 'cell off' }, '·'), 'Weekly off'),
      h('span', {}, h('span', { class: 'cell present edited' }, 'P'), 'Added or changed by an admin'),
      h('span', {}, 'Hover a day for times; click a day to add or change attendance')),
  );
  dl.disabled = false;
  dl.onclick = () => downloadCsv(data);
}

function downloadCsv(data) {
  const esc = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const word = { present: 'P', late: 'L', half: 'H', absent: 'A', off: 'Off', leave: 'Leave', holiday: 'Holiday', pending: '', before: '' };
  const lines = [['Name', 'Designation', ...data.days.map((d) => d.slice(8)), 'Present', 'Late', 'Half days', 'Absent', 'Leave', 'Holidays', 'Days worked', 'Hours'].map(esc).join(',')];
  for (const s of data.staff) {
    const t = s.totals;
    lines.push([s.name, s.designation || '', ...data.days.map((d) => word[s.days[d].status]), t.present, t.late, t.half, t.absent, t.leave, t.holiday,
      t.present + t.late + t.half / 2, (t.minutes / 60).toFixed(1)].map(esc).join(','));
  }
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `haazri-${state.company.name.replace(/[^\w]+/g, '-').toLowerCase()}-${data.month}.csv` });
  document.body.append(a); a.click(); a.remove();
}

// ---------- Leave ----------

const LEAVE_PILL = { pending: 'pending', approved: 'present', rejected: 'absent', cancelled: 'inactive' };
const LEAVE_WORD = { pending: 'Waiting', approved: 'Approved', rejected: 'Not approved', cancelled: 'Cancelled' };
const shortDate = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const leaveDates = (r) => (r.from === r.to ? shortDate(r.from) : `${shortDate(r.from)} – ${shortDate(r.to)}`);

async function refreshLeaveBadge(count) {
  try {
    const n = count ?? ((await api('/leave/company')).pending.length + (await api('/corrections/company')).pending.length
      + ((await api('/phone-changes').catch(() => null))?.pending.length ?? 0));
    $('leave-badge').textContent = n;
    $('leave-badge').classList.toggle('hidden', !n);
  } catch { /* the badge is a convenience */ }
}

const CORRECTION_PILL = LEAVE_PILL;

async function viewLeave(root) {
  const body = h('div');
  root.replaceChildren(h('div', { class: 'view-head' }, h('h2', {}, 'Requests'), h('div', { class: 'spacer' }),
    h('span', { class: 'muted' }, 'Staff ask for leave and attendance corrections in the Haazri app')), body);
  loading(body);
  let data; let fixes; let phones;
  try { [data, fixes, phones] = await Promise.all([api('/leave/company'), api('/corrections/company'), api('/phone-changes').catch(() => ({ pending: [], recent: [] }))]); } catch (err) { return failed(body, err); }
  refreshLeaveBadge(data.pending.length + fixes.pending.length + phones.pending.length);

  const decide = async (r, approve) => {
    let note = null;
    if (!approve) {
      note = prompt(`Not approving ${r.staffName}'s leave. Add a note for them (optional):`, '');
      if (note === null) return;
    }
    try {
      await api(`/leave/${r.id}/decide`, { method: 'POST', body: { approve, note } });
      toast(approve ? `Approved ${r.staffName}'s leave` : `${r.staffName}'s leave not approved`);
      viewLeave(root);
    } catch (err) { toast(err.message); }
  };
  const decideFix = async (r, approve) => {
    let note = null;
    if (!approve) {
      note = prompt(`Not approving ${r.staffName}'s correction. Add a note for them (optional):`, '');
      if (note === null) return;
    }
    try {
      const res = await api(`/corrections/${r.id}/decide`, { method: 'POST', body: { approve, note } });
      // "Other" without times can't be applied automatically: the approver fixes the day by hand.
      if (res.fixDay) alert(`Approved. ${r.staffName} gave no times, so fix ${shortDate(r.date)} yourself: Today → pick that date → Edit day next to ${r.staffName}.`);
      else toast(approve ? `Approved: ${r.staffName}'s attendance updated` : `${r.staffName}'s correction not approved`);
      viewLeave(root);
    } catch (err) { toast(err.message); }
  };
  const asked = (r) => `Asked ${new Date(r.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
  const row = (r, actions) => h('tr', {},
    h('td', { class: 'person' }, h('b', {}, r.staffName), h('small', {}, asked(r))),
    h('td', {}, h('b', {}, leaveDates(r)), h('small', { class: 'dist' }, `${r.days} day${r.days === 1 ? '' : 's'} · ${r.typeLabel}`),
      r.balance?.limited && r.type !== 'unpaid' ? h('small', { class: 'dist' }, `Paid leave: ${r.balance.earned - r.balance.used} left of ${r.balance.earned} earned this year · ${r.balance.pending} asked for, incl. this`) : null),
    h('td', { class: 'place hide-sm' }, r.reason || '—', r.note ? h('small', { class: 'dist' }, `Note: ${r.note}`) : null),
    h('td', {}, h('span', { class: `pill ${LEAVE_PILL[r.status]}` }, LEAVE_WORD[r.status])),
    h('td', {}, h('div', { class: 'actions' }, actions)));
  const fixTimes = (r) => [r.checkIn ? `In ${r.checkIn}` : null, r.checkOut ? `Out ${r.checkOut}` : null].filter(Boolean).join(' · ');
  const fixRow = (r, actions) => h('tr', {},
    h('td', { class: 'person' }, h('b', {}, r.staffName), h('small', {}, asked(r))),
    h('td', {}, h('b', {}, shortDate(r.date)), h('small', { class: 'dist' }, [r.label, fixTimes(r) || (r.kind === 'other' ? 'no times given' : '')].filter(Boolean).join(' · '))),
    h('td', { class: 'place hide-sm' }, r.reason, r.decisionNote ? h('small', { class: 'dist' }, `Note: ${r.decisionNote}`) : null),
    h('td', {}, h('span', { class: `pill ${CORRECTION_PILL[r.status]}` }, LEAVE_WORD[r.status])),
    h('td', {}, h('div', { class: 'actions' }, actions)));
  const table = (rows, empty) => (rows.length ? h('div', { class: 'card scroll' }, h('table', {}, h('tbody', {}, rows))) : h('div', { class: 'card empty' }, empty));

  const ownerDecides = h('small', { class: 'muted' }, 'Your owner decides');
  const fixPending = table(fixes.pending.map((r) => fixRow(r, !can('approve') ? ownerDecides.cloneNode(true) : [
    h('button', { class: 'btn small', onclick: () => decideFix(r, true) }, 'Approve'),
    h('button', { class: 'btn ghost small', onclick: () => decideFix(r, false) }, 'Reject')])), 'No corrections waiting.');
  const pending = table(data.pending.map((r) => row(r, !can('approve') ? ownerDecides.cloneNode(true) : [
    h('button', { class: 'btn small', onclick: () => decide(r, true) }, 'Approve'),
    h('button', { class: 'btn ghost small', onclick: () => decide(r, false) }, 'Reject')])), 'No leave requests waiting.');
  const recent = table(data.recent.map((r) => row(r, !can('approve') ? null :
    r.status === 'approved' ? h('button', { class: 'btn ghost small', onclick: () => confirm(`Withdraw approval for ${r.staffName}'s leave (${leaveDates(r)})?`) && decide(r, false) }, 'Withdraw')
      : r.status === 'rejected' ? h('button', { class: 'btn ghost small', onclick: () => decide(r, true) }, 'Approve') : null)), 'Nothing yet.');
  const fixRecent = table(fixes.recent.map((r) => fixRow(r, null)), 'Nothing yet.');

  const decidePhone = async (r, approve) => {
    if (approve && !confirm(`Change ${r.staffName}'s sign-in number from ${r.oldPhone} to ${r.newPhone}? They will sign in with the new number from now on.`)) return;
    try { await api(`/phone-changes/${r.id}/decide`, { method: 'POST', body: { approve } }); toast(approve ? `${r.staffName}'s number changed` : 'Not changed'); viewLeave(root); } catch (err) { toast(err.message); }
  };
  const phoneRow = (r, actions) => h('tr', {},
    h('td', { class: 'person' }, h('b', {}, r.staffName), h('small', {}, `Asked ${new Date(r.askedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`)),
    h('td', {}, h('b', {}, r.newPhone), h('small', { class: 'dist' }, `now ${r.oldPhone} · new number checked with a WhatsApp code`)),
    h('td', {}, h('div', { class: 'actions' }, actions)));
  const phonePending = phones.pending.length ? [h('h3', { class: 'sub' }, `Phone number changes waiting (${phones.pending.length})`),
    table(phones.pending.map((r) => phoneRow(r, !can('approve') ? ownerDecides.cloneNode(true) : [
      h('button', { class: 'btn small', onclick: () => decidePhone(r, true) }, 'Approve'),
      h('button', { class: 'btn ghost small', onclick: () => decidePhone(r, false) }, 'Reject')])), '')] : [];

  body.replaceChildren(
    ...phonePending,
    h('h3', { class: 'sub' }, `Attendance corrections waiting (${fixes.pending.length})`), fixPending,
    h('h3', { class: 'sub' }, `Leave waiting (${data.pending.length})`), pending,
    h('h3', { class: 'sub' }, 'Earlier corrections'), fixRecent,
    h('h3', { class: 'sub' }, 'Earlier leave'), recent);
}

// ---------- Salary ----------

const PAY_TYPES = { monthly: 'Monthly', daily: 'Daily', hourly: 'Hourly', weekly: 'Weekly' };
const PER = { monthly: '/month', daily: '/day', hourly: '/hour', weekly: '/week' };
const rupees = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// 0.5 -> "½ day", 1 -> "1 day", 1.5 -> "1½ days"
const halfDays = (n) => `${Math.floor(n) || ''}${n % 1 ? '½' : ''} day${n > 1 ? 's' : ''}`;

const niceShort = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const signedRupees = (n) => (n > 0 ? `+${rupees(n)}` : n < 0 ? `−${rupees(-n)}` : '—');
const monthLabel = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const whenText = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const ADJ_KINDS = { advance: 'Advance paid', bonus: 'Bonus', deduction: 'Deduction', addition: 'Other addition' };

async function viewSalary(root, month = istMonth()) {
  const reload = () => viewSalary(root, month);
  const picker = h('input', { type: 'month', value: month, max: istMonth(), onchange: (e) => viewSalary(root, e.target.value || istMonth()) });
  const dl = h('button', { class: 'btn small', disabled: true }, 'Download for Excel');
  const status = h('span');
  const body = h('div');
  root.replaceChildren(h('div', { class: 'view-head' }, h('h2', {}, 'Salary'), status, h('div', { class: 'spacer' }), picker, dl), body);
  loading(body);
  let data;
  try { data = await api(`/reports/salary?month=${month}`); } catch (err) { return failed(body, err); }
  const closed = !!data.closed;
  status.replaceWith(closed ? h('span', { class: 'pill closed' }, 'Closed') : data.inProgress ? h('span', { class: 'pill pending' }, 'In progress') : h('span', { class: 'pill open' }, 'Open'));
  if (!data.staff.length) return body.replaceChildren(h('div', { class: 'card empty' }, 'No staff yet.'));

  // Close / reopen bar (admins only; a manager with the pay right just sees their team's figures)
  const bar = isManager() ? h('div', { class: 'close-bar' }, h('div', {}, h('b', {}, `Pay for ${teamLabel()}`), h('span', {}, 'Only your owner can add advances, close the month or make payslips.')))
    : closed
    ? h('div', { class: 'close-bar closed' },
      h('div', {}, h('b', {}, `${monthLabel(data.month)} is closed`),
        h('span', {}, `Closed${data.closed.by ? ` by ${data.closed.by}` : ''} on ${whenText(data.closed.at)}. These figures are saved and won't change, even if pay, shifts or settings change later.`)),
      h('button', { class: 'btn ghost small', onclick: () => reopenForm(data.month, reload) }, 'Reopen month'))
    : data.inProgress
      ? h('div', { class: 'close-bar' }, h('div', {}, h('b', {}, 'This month is not over'), h('span', {}, 'Amounts are up to today. You can close the month once it has ended.')))
      : h('div', { class: 'close-bar' },
        h('div', {}, h('b', {}, `Ready to close ${monthLabel(data.month)}?`),
          h('span', {}, 'Closing saves this salary sheet and locks the month’s attendance, leave, holidays and adjustments.')),
        h('button', { class: 'btn small', onclick: () => closeMonthForm(data.month, reload) }, `Close ${monthLabel(data.month)}`));

  const chip = (n, label, cls = '') => h('div', { class: `chip ${cls}` }, h('b', {}, n), h('span', {}, label));
  const chips = h('div', { class: 'chips' },
    chip(rupees(data.total), data.inProgress ? 'Earned so far' : 'Earned from attendance'),
    chip(signedRupees(data.adjustmentTotal ?? 0), 'Advances & adjustments', (data.adjustmentTotal ?? 0) < 0 ? 'abs' : ''),
    chip(rupees(data.payableTotal ?? data.total), 'Balance payable', 'ok'),
    data.missing ? chip(data.missing, 'Pay not set', 'abs') : null);

  const rows = data.staff.map((p) => {
    const setPay = closed || (isManager() && !can('staff')) ? null : h('button', { class: 'btn ghost small', onclick: async () => {
      const full = await api(`/staff/${p.id}`).catch(() => null);
      if (full) staffForm(full, reload);
    } }, p.missing ? 'Set pay' : 'Edit pay');
    const adjust = isManager() ? null : h('button', { class: 'btn ghost small', onclick: () => adjustmentsForm(p, data, reload) }, closed ? 'Details' : 'Adjust');
    const slip = p.missing || isManager() ? null : h('button', { class: 'btn ghost small', onclick: () => payslipForm(p, data) }, 'Payslip');
    const cut = [p.half ? `${plural(p.half, 'half day')}` : null, p.absent ? `${plural(p.absent, 'absent day')}` : null, p.unpaidLeave ? `${p.unpaidLeave} unpaid leave` : null,
      p.lateCutDays ? `${halfDays(p.lateCutDays)} for ${p.late} late marks` : null].filter(Boolean).join(', ');
    const adjTotal = p.adjustmentTotal ?? 0;
    return h('tr', {},
      h('td', { class: 'person' }, h('b', {}, p.name), h('small', {}, p.leftOn ? `Left ${niceShort(p.leftOn)}` : (p.designation || ''))),
      h('td', {}, p.missing ? h('span', { class: 'muted' }, 'Not set') : [h('b', {}, `${rupees(p.salary)}${PER[p.salaryType]}`), h('small', { class: 'dist' }, PAY_TYPES[p.salaryType])]),
      h('td', { class: 'num hide-sm' }, p.worked), h('td', { class: 'num hide-sm', title: p.holiday ? `${p.off} weekly off + ${p.holiday} holiday` : null }, p.off + (p.holiday || 0)), h('td', { class: 'num hide-sm' }, p.paidLeave),
      h('td', { class: 'num hide-sm' }, p.salaryType === 'hourly' ? `${p.hours} h` : (p.payDays ?? '—')),
      h('td', { class: 'num hide-sm', title: p.overtimePay ? `${rupees(p.overtimePay)} overtime pay (included in Earned)` : null },
        p.overtimeHours ? `${p.overtimeHours} h` : '—', p.overtimePay ? h('small', { class: 'dist' }, rupees(p.overtimePay)) : null),
      h('td', { class: 'place hide-sm' }, cut || '—'),
      h('td', { class: 'num hide-sm' }, p.pay == null ? '—' : rupees(p.pay)),
      h('td', { class: `num ${adjTotal < 0 ? 'neg' : ''}`, title: (p.adjustments || []).map((a) => `${a.label} ${rupees(a.amount)}${a.note ? ` (${a.note})` : ''}`).join('\n') || null }, signedRupees(adjTotal)),
      h('td', { class: 'num' }, p.payable == null ? '—' : h('b', {}, rupees(p.payable))),
      h('td', {}, h('div', { class: 'actions' }, slip, adjust, setPay)));
  });

  const rules = h('div', { class: 'legend rules' },
    h('span', {}, h('b', {}, 'Monthly:'), ` salary ÷ ${data.daysInMonth} days × paid days (worked, weekly off, holidays and paid leave).`),
    h('span', {}, h('b', {}, 'Weekly:'), ' the same at salary ÷ 7 a day.'),
    h('span', {}, h('b', {}, 'Daily:'), ' rate × days worked.'),
    h('span', {}, h('b', {}, 'Hourly:'), ' rate × hours between check-in and check-out.'),
    h('span', {}, 'Half days pay half. Absent days and unpaid leave are not paid. ',
      data.lateCutEvery ? `Every ${data.lateCutEvery} late marks cut half a day (Settings).` : 'Late marks do not cut pay (change in Settings).'),
    h('span', {}, h('b', {}, 'Overtime:'), data.overtimeRate
      ? ` time worked beyond a person's shift (or ${durText(data.overtimeAfterMinutes ?? 480)} without a shift), 15 minutes or more a day, paid at ${data.overtimeRate}× their hourly rate and included in Earned.`
      : ' shown in hours but not paid (turn on in Settings).'),
    h('span', {}, h('b', {}, 'Balance payable:'), ' earned + bonuses and additions − advances and deductions.'));

  const history = (data.log || []).length
    ? h('div', { class: 'history' }, h('h3', { class: 'sub' }, 'History'), h('ul', {}, data.log.map((l) => h('li', {},
      h('b', {}, l.action === 'closed' ? 'Closed' : 'Reopened'), ` by ${l.by || 'an admin'} · ${whenText(l.at)}`, l.reason ? h('span', { class: 'muted' }, ` · ${l.reason}`) : null))))
    : null;

  body.replaceChildren(bar, chips, h('div', { class: 'card scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, h('th', {}, 'Name'), h('th', {}, 'Pay'), h('th', { class: 'num hide-sm' }, 'Worked'), h('th', { class: 'num hide-sm' }, 'Off'),
      h('th', { class: 'num hide-sm' }, 'Paid leave'), h('th', { class: 'num hide-sm' }, 'Pay days'), h('th', { class: 'num hide-sm' }, 'Overtime'), h('th', { class: 'hide-sm' }, 'Cut for'),
      h('th', { class: 'num hide-sm' }, 'Earned'), h('th', { class: 'num' }, 'Adjustments'), h('th', { class: 'num' }, 'Payable'), h('th', {}))),
    h('tbody', {}, rows))), rules, ...(history ? [history] : []));
  dl.disabled = false;
  dl.onclick = () => downloadSalaryCsv(data);
}

// Advances, bonuses and other adjustments for one person's month.
function adjustmentsForm(p, data, onDone) {
  const closed = !!data.closed;
  const msg = h('p', { class: 'msg' });
  const list = (p.adjustments || []).length
    ? h('table', { class: 'mini' }, h('tbody', {}, p.adjustments.map((a) => h('tr', {},
      h('td', {}, h('b', {}, a.label), a.note ? h('small', { class: 'dist' }, a.note) : null),
      h('td', { class: `num ${a.signed < 0 ? 'neg' : ''}` }, signedRupees(a.signed)),
      h('td', {}, closed ? null : h('button', { class: 'btn ghost small danger', onclick: () => remove(a) }, 'Remove'))))))
    : h('p', { class: 'muted', style: 'margin:0 0 12px' }, 'No advances or adjustments this month.');
  const summary = h('div', { class: 'adj-sum' },
    h('span', {}, 'Earned', h('b', {}, p.pay == null ? '—' : rupees(p.pay))),
    h('span', {}, 'Adjustments', h('b', {}, signedRupees(p.adjustmentTotal ?? 0))),
    h('span', {}, 'Payable', h('b', {}, p.payable == null ? '—' : rupees(p.payable))));
  const form = closed ? h('p', { class: 'muted' }, 'This month is closed. Reopen it to change adjustments.') : h('form', {},
    h('div', { class: 'row2' },
      h('label', { class: 'field' }, h('span', {}, 'Type'), h('select', { name: 'kind' }, Object.entries(ADJ_KINDS).map(([k, v]) => h('option', { value: k }, v)))),
      h('label', { class: 'field' }, h('span', {}, 'Amount (₹)'), h('input', { name: 'amount', type: 'number', min: 1, step: 'any', inputmode: 'decimal', required: true, placeholder: 'e.g. 2000' }))),
    h('label', { class: 'field' }, h('span', {}, 'Note (optional)'), h('input', { name: 'note', maxlength: 200, placeholder: 'e.g. Advance given on 12 Sept' })),
    msg,
    h('div', { class: 'foot' }, h('button', { class: 'btn ghost', type: 'button', onclick: closeModal }, 'Close'), h('button', { class: 'btn', type: 'submit' }, 'Add')));
  async function remove(a) {
    if (!confirm(`Remove ${a.label.toLowerCase()} of ${rupees(a.amount)} for ${p.name}?`)) return;
    try { await api(`/pay-adjustments/${a.id}`, { method: 'DELETE' }); closeModal(); toast('Removed'); onDone(); } catch (err) { msg.textContent = err.message; }
  }
  if (!closed) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.submitter; btn.disabled = true; msg.textContent = '';
      const v = Object.fromEntries(new FormData(form));
      try {
        await api('/pay-adjustments', { method: 'POST', body: { staffId: p.id, month: data.month, kind: v.kind, amount: Number(v.amount), note: v.note } });
        closeModal(); toast(`${ADJ_KINDS[v.kind]} added for ${p.name}`); onDone();
      } catch (err) { msg.textContent = err.message; btn.disabled = false; }
    });
  }
  openModal([h('h3', {}, `${p.name} · ${monthLabel(data.month)}`), summary, list, form,
    closed ? h('div', { class: 'foot' }, h('button', { class: 'btn ghost', onclick: closeModal }, 'Close')) : null]);
}

async function closeMonthForm(month, onDone) {
  openModal([h('h3', {}, `Close ${monthLabel(month)}`), h('div', { class: 'empty' }, 'Checking the month…')]);
  let c;
  try { c = await api(`/month-close?month=${month}`); } catch (err) { return openModal([h('h3', {}, `Close ${monthLabel(month)}`), h('p', { class: 'msg' }, err.message)]); }
  const msg = h('p', { class: 'msg' });
  const section = (title, items, render, fix) => h('div', { class: 'check-block' },
    h('b', {}, `${title} (${items.length})`), h('ul', {}, items.slice(0, 12).map(render)), items.length > 12 ? h('small', { class: 'muted' }, `and ${items.length - 12} more`) : null,
    fix ? h('small', { class: 'muted' }, fix) : null);
  const issues = [
    c.missingCheckOuts.length ? section('No check-out', c.missingCheckOuts, (x) => h('li', {}, `${x.name} · ${niceDate(x.date)}`), 'Fill these in on the Monthly sheet (click the day), or close anyway to pay them as recorded.') : null,
    c.pendingLeave.length ? section('Leave still waiting', c.pendingLeave, (x) => h('li', {}, `${x.name} · ${x.from === x.to ? niceDate(x.from) : `${niceDate(x.from)} – ${niceDate(x.to)}`}`), 'Approve or reject these on the Requests page first; waiting leave counts as absent.') : null,
    (c.pendingCorrections || []).length ? section('Correction requests waiting', c.pendingCorrections, (x) => h('li', {}, `${x.name} · ${niceDate(x.date)}`), 'Approve or reject these on the Requests page so the attendance is right.') : null,
    c.payNotSet.length ? section('Pay not set', c.payNotSet, (n) => h('li', {}, n), 'They will show no salary for this month.') : null,
  ].filter(Boolean);
  const go = h('button', { class: 'btn', onclick: async () => {
    go.disabled = true; msg.textContent = '';
    try { const r = await api('/month-close', { method: 'POST', body: { month } }); closeModal(); toast(`${monthLabel(month)} closed · ${rupees(r.payableTotal)} payable`); onDone(); } catch (err) { msg.textContent = err.message; go.disabled = false; }
  } }, issues.length ? 'Close anyway' : `Close ${monthLabel(month)}`);
  openModal([h('h3', {}, `Close ${monthLabel(month)}`),
    issues.length ? h('p', { class: 'muted', style: 'margin:-6px 0 12px' }, 'Check these before closing:') : h('p', { class: 'ok-line' }, 'Everything looks complete: no missing check-outs, no leave waiting, pay set for everyone.'),
    ...issues,
    h('p', { class: 'muted' }, 'Closing saves this salary sheet as it is now. Attendance, leave, holidays and adjustments for the month are locked until someone reopens it with a reason.'),
    msg, h('div', { class: 'foot' }, h('button', { class: 'btn ghost', onclick: closeModal }, 'Cancel'), go)]);
}

function reopenForm(month, onDone) {
  const msg = h('p', { class: 'msg' });
  const form = h('form', {},
    h('label', { class: 'field' }, h('span', {}, 'Why are you reopening it?'), h('input', { name: 'reason', required: true, minlength: 3, maxlength: 300, placeholder: 'e.g. Missed check-out for Bilal on 10 Sept' })),
    h('p', { class: 'muted' }, 'The reason and your name are kept in the month’s history. The salary sheet goes back to live figures until you close the month again.'),
    msg, h('div', { class: 'foot' }, h('button', { class: 'btn ghost', type: 'button', onclick: closeModal }, 'Cancel'), h('button', { class: 'btn', type: 'submit' }, 'Reopen month')));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter; btn.disabled = true; msg.textContent = '';
    try { await api('/month-close/reopen', { method: 'POST', body: { month, reason: new FormData(form).get('reason') } }); closeModal(); toast(`${monthLabel(month)} reopened`); onDone(); } catch (err) { msg.textContent = err.message; btn.disabled = false; }
  });
  openModal([h('h3', {}, `Reopen ${monthLabel(month)}`), form]);
}

// One person's salary slip: open it (print / save as PDF) or send the link on WhatsApp.
async function payslipForm(p, data) {
  openModal([h('h3', {}, `Payslip · ${p.name}`), h('div', { class: 'empty' }, 'Preparing the slip…')]);
  let r;
  try { r = await api(`/payslips?month=${data.month}&staffId=${p.id}`); } catch (err) { return openModal([h('h3', {}, `Payslip · ${p.name}`), h('p', { class: 'msg' }, err.message)]); }
  const text = `Hi ${p.name.split(' ')[0]}, your salary slip for ${monthLabel(data.month)} from ${state.company.name}: ${r.link}`;
  const wa = r.slip.phone ? `https://wa.me/91${r.slip.phone}?text=${encodeURIComponent(text)}` : null;
  openModal([h('h3', {}, `Payslip · ${p.name} · ${monthLabel(data.month)}`),
    h('div', { class: 'adj-sum' },
      h('span', {}, 'Earned', h('b', {}, r.slip.earned == null ? '—' : rupees(r.slip.earned))),
      h('span', {}, 'Overtime', h('b', {}, rupees(r.slip.overtimePay || 0))),
      h('span', {}, 'Net payable', h('b', {}, r.slip.payable == null ? '—' : rupees(r.slip.payable)))),
    r.slip.closed ? h('p', { class: 'muted' }, 'The month is closed, so these figures are final.')
      : h('p', { class: 'msg' }, 'This month is not closed yet: the slip shows live figures and says so. Close the month first to send a final slip.'),
    h('p', { class: 'muted' }, 'The link works for 90 days without signing in. Staff also see their slips in the app once a month is closed.'),
    h('div', { class: 'foot' },
      h('button', { class: 'btn ghost', onclick: closeModal }, 'Close'),
      h('a', { class: 'btn ghost', href: r.link, target: '_blank', rel: 'noopener' }, 'Open slip'),
      wa ? h('a', { class: 'btn', href: wa, target: '_blank', rel: 'noopener' }, 'Send on WhatsApp') : null)]);
}

function downloadSalaryCsv(data) {
  const esc = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [['Name', 'Designation', 'Pay type', 'Rate', 'Days worked', 'Weekly off', 'Paid leave', 'Unpaid leave', 'Absent',
    'Late marks', 'Late cut (days)', 'Hours', 'Pay days', 'Overtime hours', 'Overtime pay', 'Earned', 'Adjustments', 'Balance payable', 'Adjustment details'].map(esc).join(',')];
  for (const p of data.staff) {
    const details = (p.adjustments || []).map((a) => `${a.label} ${a.signed < 0 ? '-' : '+'}${a.amount}${a.note ? ` (${a.note})` : ''}`).join('; ');
    lines.push([p.name, p.designation || '', PAY_TYPES[p.salaryType] || 'Not set', p.salary ?? '', p.worked, p.off, p.paidLeave, p.unpaidLeave,
      p.absent, p.late, p.lateCutDays, p.hours, p.payDays ?? '', p.overtimeHours ?? 0, p.overtimePay ?? 0, p.pay ?? '', p.adjustmentTotal ?? 0, p.payable ?? '', details].map(esc).join(','));
  }
  lines.push(['Total', '', '', '', '', '', '', '', '', '', '', '', '', '', '', data.total, data.adjustmentTotal ?? 0, data.payableTotal ?? data.total, ''].map(esc).join(','));
  if (data.closed) lines.push(esc(`Closed${data.closed.by ? ` by ${data.closed.by}` : ''} on ${whenText(data.closed.at)}`));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `haazri-salary-${state.company.name.replace(/[^\w]+/g, '-').toLowerCase()}-${data.month}.csv` });
  document.body.append(a); a.click(); a.remove();
}

// ---------- Staff ----------

async function viewStaff(root, showOff = false) {
  const toggle = h('label', { class: 'legend', style: 'margin:0' }, h('input', { type: 'checkbox', checked: showOff, onchange: (e) => viewStaff(root, e.target.checked) }), ' Show switched-off staff');
  const body = h('div');
  root.replaceChildren(h('div', { class: 'view-head' }, h('h2', {}, 'Staff'), h('div', { class: 'spacer' }), toggle, branchPicker(() => viewStaff(root, showOff)),
    can('staff') ? h('button', { class: 'btn small', onclick: () => staffForm(null, () => viewStaff(root, showOff), data?.staff) }, '+ Add staff') : null), body);
  loading(body);
  let data;
  try { data = await api(`/staff${showOff ? '?include=inactive' : ''}`); } catch (err) { return failed(body, err); }
  const managers = new Map(data.staff.filter((x) => x.role === 'manager' || x.role === 'admin').map((x) => [x.id, x.name]));
  if (!data.staff.length) return body.replaceChildren(h('div', { class: 'card empty' }, 'No staff yet. Click "+ Add staff" to add your first person.'));
  const shown = data.staff.filter(inBranch);
  if (!shown.length) return body.replaceChildren(h('div', { class: 'card empty' }, 'Nobody in this branch yet. Click Edit next to a person to choose their branch.'));

  const rows = shown.map((s) => h('tr', {},
    h('td', { class: 'person' }, h('b', {}, s.name), h('small', {}, [s.designation, s.department].filter(Boolean).join(' · '))),
    h('td', { class: 'num' }, s.phone),
    h('td', { class: 'hide-sm' }, s.email || '—'),
    h('td', {}, s.deletedAt && !s.active ? h('span', { class: 'pill inactive', title: 'They deleted their account. Switch on within 30 days to undo.' }, 'Deleted') : !s.active ? h('span', { class: 'pill inactive' }, 'Switched off') : s.role === 'admin' ? h('span', { class: 'pill admin' }, 'Admin') : s.role === 'manager' ? h('span', { class: 'pill admin' }, 'Manager') : h('span', { class: 'pill present' }, 'Staff'),
      s.noAttendance ? h('small', { class: 'tag', title: 'Not on Today, the Monthly sheet or Salary' }, 'No attendance') : null,
      s.locationFree && state.company.office ? h('small', { class: 'tag', title: 'Can check in away from the office' }, 'Anywhere') : null,
      s.shiftId ? h('small', { class: 'tag' }, state.shifts.find((x) => x.id === s.shiftId)?.name || 'Shift') : null,
      s.branchId && !state.branch && branchName(s.branchId) ? h('small', { class: 'tag' }, branchName(s.branchId)) : null,
      s.reportsTo && managers.get(s.reportsTo) && !isManager() ? h('small', { class: 'tag', title: 'Reports to' }, `→ ${managers.get(s.reportsTo)}`) : null),
    h('td', { class: 'hide-sm' }, s.lastLoginAt ? new Date(s.lastLoginAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'Never'),
    h('td', {}, isManager() && (!can('staff') || s.role !== 'staff' || s.id === state.user.id) ? null : h('div', { class: 'actions' },
      h('button', { class: 'btn ghost small', onclick: () => staffForm(s, () => viewStaff(root, showOff), data.staff) }, 'Edit'),
      s.active && s.id !== state.user.id && !isManager() && s.email ? h('button', { class: 'btn ghost small', onclick: () => resendInvite(s) }, 'Send invite') : null,
      s.active && s.id !== state.user.id ? h('button', { class: 'btn ghost small', title: 'For someone who gets no WhatsApp or email code', onclick: () => giveCode(s) }, 'Sign-in code') : null,
      s.id !== state.user.id ? h('button', { class: 'btn ghost small', onclick: () => setActive(s, !s.active, () => viewStaff(root, showOff)) }, s.active ? 'Switch off' : 'Switch on') : null)),
  ));
  body.replaceChildren(h('div', { class: 'card scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, h('th', {}, 'Name'), h('th', { class: 'num' }, 'Phone'), h('th', { class: 'hide-sm' }, 'Email'), h('th', {}, 'Role'), h('th', { class: 'hide-sm' }, 'Last sign-in'), h('th', {}))),
    h('tbody', {}, rows))));
}

async function staffForm(s, onDone, all) {
  const isNew = !s;
  const admin = !isManager();
  if (admin && !all) all = (await api('/staff').catch(() => ({ staff: [] }))).staff;
  const others = (all || []).filter((x) => x.active && x.id !== s?.id);
  const leads = others.filter((x) => x.role === 'manager' || x.role === 'admin');
  const teamPick = others.filter((x) => x.role !== 'admin');
  const rights = s?.managerRights ?? DEFAULT_RIGHTS;
  // Shown for one role only: "Reports to" for staff; team and rights for a manager.
  const staffOnly = h('div', {}, leads.length ? h('label', { class: 'field' }, h('span', {}, 'Reports to'),
    h('select', { name: 'reportsTo' }, h('option', { value: '', selected: !s?.reportsTo }, 'Nobody in particular (admins see everyone)'),
      leads.map((m) => h('option', { value: m.id, selected: s?.reportsTo === m.id }, `${m.name}${m.role === 'admin' ? ' (admin)' : ''}`))),
    h('small', {}, 'Their manager sees their attendance and gets their leave requests.')) : null);
  const managerOnly = h('div', { class: 'mgr-box' },
    h('h4', {}, 'Their team'),
    state.branches.length ? h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'teamWholeBranch', checked: s?.teamWholeBranch !== false }),
      h('span', {}, h('b', {}, 'Everyone in their branch'), h('small', {}, 'Choose their branch below. Untick to lead only the people ticked here.'))) : null,
    teamPick.length ? h('div', { class: 'pick-list' }, teamPick.map((x) => h('label', { class: 'pick' },
      h('input', { type: 'checkbox', name: 'team', value: x.id, checked: !!s && x.reportsTo === s.id }),
      h('span', {}, x.name, h('small', {}, [x.designation, branchName(x.branchId)].filter(Boolean).join(' · ')))))) : h('p', { class: 'hint' }, 'Add your staff first, then pick who this manager leads.'),
    h('h4', {}, 'What they can do'),
    h('p', { class: 'hint' }, 'They always see their team’s Today, Monthly sheet, requests and staff list. Never settings.'),
    Object.entries(RIGHT_LABELS).map(([k, [label, hint]]) => h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'right', value: k, checked: rights.includes(k) }),
      h('span', {}, h('b', {}, label), h('small', {}, hint)))));
  const f = (label, name, value = '', attrs = {}) => h('label', { class: 'field' }, h('span', {}, label), h('input', { name, value: value ?? '', ...attrs }));
  const msg = h('p', { class: 'msg' });
  // Personal details staff fill in themselves in the app (You → My details); bank only for admins and pay managers.
  const seeBank = admin || can('pay');
  const personalBox = isNew ? null : h('details', { class: 'mgr-box' }, h('summary', {}, h('b', {}, 'Personal details'), h('small', { class: 'muted' }, ' · staff fill these in themselves in the app')),
    s.photoUrl ? h('img', { src: s.photoUrl, alt: '', class: 'staff-photo' }) : null,
    h('div', { class: 'row2' }, f('Date of birth', 'birthDate', s.birthDate, { type: 'date' }), f('Home address', 'homeAddress', s.homeAddress)),
    h('div', { class: 'row2' }, f('Emergency contact', 'emergencyName', s.emergencyName, { placeholder: 'Name' }), f('Emergency number', 'emergencyPhone', s.emergencyPhone, { inputmode: 'numeric' })),
    seeBank ? [
      s.bankChangedAt ? h('p', { class: 'hint warn' }, `Bank details last changed ${whenText(s.bankChangedAt)}. Check with ${s.name} before paying.`) : null,
      h('div', { class: 'row2' }, f('Account holder', 'bankHolder', s.bankHolder), f('Account number', 'bankAccount', s.bankAccount, { inputmode: 'numeric' })),
      h('div', { class: 'row2' }, f('IFSC', 'bankIfsc', s.bankIfsc, { placeholder: 'e.g. HDFC0001234' }), f('Bank name', 'bankName', s.bankName)),
      f('UPI ID', 'upi', s.upi, { placeholder: 'name@bank' })] : null);
  const form = h('form', {},
    f('Full name *', 'name', s?.name, { required: true }),
    h('div', { class: 'row2' },
      f('Phone *', 'phone', s?.phone, { required: true, inputmode: 'numeric', maxlength: 14 }),
      f('Email (optional; sign-in codes also go here)', 'email', s?.email, { type: 'email' })),
    h('div', { class: 'row2' }, f('Designation', 'designation', s?.designation), f('Department', 'department', s?.department)),
    admin || can('pay') ? h('div', { class: 'row2' },
      h('label', { class: 'field' }, h('span', {}, 'Pay type'),
        h('select', { name: 'salaryType' }, h('option', { value: '', selected: !s?.salaryType }, 'Not set'),
          Object.entries(PAY_TYPES).map(([k, v]) => h('option', { value: k, selected: s?.salaryType === k }, v)))),
      f('Salary (₹)', 'salary', s?.salary ?? '', { type: 'number', min: 0, step: 'any', inputmode: 'decimal', placeholder: 'Amount' })) : null,
    admin ? h('label', { class: 'field' }, h('span', {}, 'Role'),
      h('select', { name: 'role', onchange: (e) => roleShown(e.target.value) }, h('option', { value: 'staff', selected: !s || s.role === 'staff' }, 'Staff (uses the app)'),
        h('option', { value: 'manager', selected: s?.role === 'manager' }, 'Manager (their team only, with the rights you tick)'),
        h('option', { value: 'admin', selected: s?.role === 'admin' }, 'Admin (app + this dashboard, everything)'))) : null,
    admin ? staffOnly : null,
    admin ? managerOnly : null,
    h('label', { class: 'field' }, h('span', {}, 'Shift'),
      h('select', { name: 'shiftId' }, h('option', { value: '', selected: !s?.shiftId }, `Company default (late after ${minutesToHHMM(state.company.lateAfterMinutes)})`),
        state.shifts.map((sh) => h('option', { value: sh.id, selected: s?.shiftId === sh.id }, `${sh.name} · ${sh.start}–${sh.end}`)))),
    admin && state.branches.length ? h('label', { class: 'field' }, h('span', {}, 'Branch'),
      h('select', { name: 'branchId' }, h('option', { value: '', selected: !(s ? s.branchId : state.branch && state.branch !== 'none') }, 'No branch'),
        state.branches.map((b) => h('option', { value: b.id, selected: s ? s.branchId === b.id : state.branch === b.id }, b.name)))) : null,
    admin ? h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'noAttendance', checked: !!s?.noAttendance }),
      h('span', {}, h('b', {}, 'Doesn’t mark attendance'), h('small', {}, 'For the owner or anyone who doesn’t check in. They stay off Today, the Monthly sheet, Salary and the morning summary, but can still manage everything.'))) : null,
    personalBox,
    h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'locationFree', checked: !!s?.locationFree }),
      h('span', {}, h('b', {}, 'Can check in from anywhere'), h('small', {}, 'For field or sales staff. Others must be at the office when location lock is on.'))),
    !isNew && state.company.faceMatch ? h('div', { class: 'field' }, h('span', {}, 'Face photo'),
      s.faceSavedAt
        ? h('div', {}, `Saved ${new Date(s.faceSavedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} from a check-in selfie. `,
          h('button', { class: 'link-btn', type: 'button', onclick: async () => {
            if (!confirm(`Forget ${s.name}'s saved face photo? Their next check-in selfie becomes the new one.`)) return;
            try { await api(`/staff/${s.id}`, { method: 'PATCH', body: { faceReset: true } }); closeModal(); toast('Face photo reset'); onDone(); } catch (err) { msg.textContent = err.message; }
          } }, 'Reset'))
        : h('div', { class: 'muted' }, 'Not saved yet: their next check-in selfie becomes it.')) : null,
    msg,
    h('div', { class: 'foot' }, h('button', { class: 'btn ghost', type: 'button', onclick: closeModal }, 'Cancel'),
      h('button', { class: 'btn', type: 'submit' }, isNew ? 'Add and send invite' : 'Save')),
  );
  const roleShown = (role) => { staffOnly.classList.toggle('hidden', role !== 'staff'); managerOnly.classList.toggle('hidden', role !== 'manager'); };
  roleShown(s?.role || 'staff');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter; btn.disabled = true; msg.textContent = '';
    const fd = new FormData(form);
    const body = { ...Object.fromEntries(fd), locationFree: form.elements.locationFree.checked, ...(admin ? { noAttendance: !!form.elements.noAttendance?.checked } : {}) };
    // Only send personal details that changed, so an untouched form doesn't re-date bank details.
    for (const k of ['birthDate', 'homeAddress', 'emergencyName', 'emergencyPhone', 'bankHolder', 'bankAccount', 'bankIfsc', 'bankName', 'upi']) {
      if (body[k] !== undefined && (body[k] || '') === (s?.[k] || '')) delete body[k];
    }
    delete body.team; delete body.right; delete body.teamWholeBranch;
    if (admin) {
      if (body.role === 'manager') {
        body.team = fd.getAll('team');
        body.managerRights = fd.getAll('right');
        body.teamWholeBranch = state.branches.length ? !!form.elements.teamWholeBranch?.checked : false;
        body.reportsTo = null;
      } else if (body.role !== 'staff') body.reportsTo = null;
    }
    try {
      const res = isNew ? await api('/staff', { method: 'POST', body }) : await api(`/staff/${s.id}`, { method: 'PATCH', body });
      closeModal();
      toast(isNew ? (res.invited ? `${res.staff.name} added. Welcome email sent.` : `${res.staff.name} added, but the welcome email failed. Use "Send invite".`) : 'Saved');
      onDone();
    } catch (err) { msg.textContent = err.message; btn.disabled = false; }
  });
  openModal([h('h3', {}, isNew ? 'Add staff' : `Edit ${s.name}`), form]);
}

async function giveCode(s) {
  if (!confirm(`Give ${s.name} a one-time sign-in code? Read it out to them in person (never share it on a call you didn't make). It works once, for 10 minutes.`)) return;
  try {
    const r = await api(`/staff/${s.id}/sign-in-code`, { method: 'POST' });
    openModal([h('h3', {}, `Sign-in code for ${r.name}`),
      h('p', { class: 'big-code' }, r.code),
      h('p', { class: 'hint' }, `They open Haazri, enter their number (${s.phone}), tap Continue and type this code. It works once, for ${r.validMinutes} minutes. It's recorded that you gave it.`),
      h('div', { class: 'foot' }, h('button', { class: 'btn', type: 'button', onclick: closeModal }, 'Done'))]);
  } catch (err) { toast(err.message); }
}

async function resendInvite(s) {
  try { await api(`/staff/${s.id}/invite`, { method: 'POST' }); toast(`Invite sent to ${s.email}`); } catch (err) { toast(err.message); }
}

async function setActive(s, active, onDone) {
  if (!active && !confirm(`Switch off ${s.name}? They won't be able to sign in. Their attendance history is kept.`)) return;
  if (active && s.deletedAt && !confirm(`${s.name} deleted their account. Switch it back on? Their account and details stay, and they can sign in again.`)) return;
  try { await api(`/staff/${s.id}`, { method: 'PATCH', body: { active } }); toast(active ? `${s.name} switched on` : `${s.name} switched off`); onDone(); } catch (err) { toast(err.message); }
}

// ---------- Settings ----------

function viewSettings(root) {
  const c = state.company;
  const msg = h('p', { class: 'msg' });
  const form = h('form', { class: 'card form-card' },
    h('h3', {}, 'Company settings'),
    h('p', { class: 'hint' }, 'These apply to everyone in your company.'),
    h('label', { class: 'field' }, h('span', {}, 'Company name'), h('input', { name: 'name', value: c.name, required: true })),
    h('div', { class: 'row2' },
      h('label', { class: 'field' }, h('span', {}, 'Late after'), h('input', { name: 'late', type: 'time', value: minutesToHHMM(c.lateAfterMinutes), required: true })),
      h('label', { class: 'field' }, h('span', {}, 'Weekly off'),
        h('select', { name: 'off' }, h('option', { value: '', selected: c.weeklyOff == null }, 'None (open every day)'),
          DAYS.map((d, i) => h('option', { value: i, selected: c.weeklyOff === i }, d))),
        h('small', {}, 'The monthly sheet marks this day as off, for past months too.'))),
    h('label', { class: 'field' }, h('span', {}, 'Half day'),
      h('select', { name: 'halfDay' }, h('option', { value: '', selected: c.halfDayMinutes == null }, 'No half days'),
        [[180, '3 hours'], [240, '4 hours'], [270, '4½ hours'], [300, '5 hours'], [360, '6 hours']].map(([m, w]) =>
          h('option', { value: m, selected: c.halfDayMinutes === m }, `Less than ${w} worked = half day`)))),
    h('label', { class: 'field' }, h('span', {}, 'Late marks and salary'),
      h('select', { name: 'lateCut' }, h('option', { value: '', selected: c.lateCutEvery == null }, 'No salary cut for late marks'),
        [2, 3, 4, 5].map((n) => h('option', { value: n, selected: c.lateCutEvery === n }, `Every ${n} late marks = half-day cut`)))),
    h('div', { class: 'row2' },
      h('label', { class: 'field' }, h('span', {}, 'Overtime pay'),
        h('select', { name: 'otRate' }, h('option', { value: '', selected: c.overtimeRate == null }, 'No overtime pay'),
          [[1, '1× hourly rate'], [1.5, '1.5× hourly rate'], [2, '2× hourly rate']].map(([n, w]) => h('option', { value: n, selected: c.overtimeRate === n }, w))),
        h('small', {}, 'Paid for time beyond the shift, 15 minutes or more a day.')),
      h('label', { class: 'field' }, h('span', {}, 'Normal day (staff without a shift)'),
        h('select', { name: 'otAfter' }, [[480, '8 hours'], [540, '9 hours'], [600, '10 hours'], [720, '12 hours']].map(([m, w]) =>
          h('option', { value: m, selected: (c.overtimeAfterMinutes ?? 480) === m }, w))))),
    h('label', { class: 'field' }, h('span', {}, 'Paid leave per year'),
      h('select', { name: 'paidLeave' }, h('option', { value: '', selected: c.paidLeavePerYear == null }, 'No limit'),
        [6, 8, 10, 12, 15, 18, 21, 24, 30].map((n) => h('option', { value: n, selected: c.paidLeavePerYear === n }, `${n} days a year (${Math.floor((n / 12) * 2) / 2} a month)`))),
      h('small', {}, 'Earned each month from January (or joining), reset every January. Casual, sick and paid leave use it; unpaid leave doesn’t.')),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'faceMatch', checked: !!c.faceMatch }),
      h('span', {}, h('b', {}, 'Face match'), h('small', {}, 'Each check-in selfie is compared with the person’s saved photo (their first selfie after this is on). Today shows the result and you get a notification if it doesn’t match. Check-in is never blocked. Tell your staff before turning it on.'))),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'summary', checked: !!c.dailySummary }),
      h('span', {}, 'Send admins a WhatsApp summary every morning (around 11 am): who has checked in, who is late, who is not in yet')),
    msg,
    h('button', { class: 'btn', type: 'submit' }, 'Save settings'),
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter; btn.disabled = true; msg.className = 'msg'; msg.textContent = '';
    const v = Object.fromEntries(new FormData(form));
    try {
      state.company = await api('/company', { method: 'PATCH', body: {
        name: v.name, lateAfterMinutes: hhmmToMinutes(v.late), weeklyOff: v.off === '' ? null : Number(v.off), lateCutEvery: v.lateCut === '' ? null : Number(v.lateCut),
        halfDayMinutes: v.halfDay === '' ? null : Number(v.halfDay), overtimeRate: v.otRate === '' ? null : Number(v.otRate),
        overtimeAfterMinutes: Number(v.otAfter), paidLeavePerYear: v.paidLeave === '' ? null : Number(v.paidLeave), dailySummary: v.summary === 'on', faceMatch: v.faceMatch === 'on' } });
      $('company-name').textContent = state.company.name;
      msg.className = 'msg ok'; msg.textContent = 'Saved.';
    } catch (err) { msg.textContent = err.message; } finally { btn.disabled = false; }
  });
  root.replaceChildren(h('div', { class: 'view-head' }, h('h2', {}, 'Settings')), h('div', { class: 'settings' }, form, lookCard(), brandingCard(), holidaysCard(), officeCard(), branchesCard(), shiftsCard()));
}

function officeCard(note = '') {
  const o = state.company.office;
  const msg = h('p', { class: note ? 'msg ok' : 'msg' }, note);
  const where = h('input', { name: 'where', placeholder: 'e.g. 30.2110, 74.9455 or a Google Maps link', value: o ? `${o.lat}, ${o.lng}` : '' });
  const radius = h('select', { name: 'radius' },
    [100, 200, 300, 500, 1000, 2000].map((m) => h('option', { value: m, selected: (o?.radiusM ?? 200) === m }, `Within ${fmtDistance(m)}`)));
  const status = h('p', { class: 'hint' });
  const showStatus = () => {
    const c = state.company.office;
    status.replaceChildren(c
      ? h('span', {}, h('span', { class: 'pill present' }, 'On'), ` Staff must be within ${fmtDistance(c.radiusM)} of `,
        h('a', { href: mapUrl(c.lat, c.lng), target: '_blank', rel: 'noopener' }, 'this spot'), ' to check in.')
      : h('span', {}, h('span', { class: 'pill inactive' }, 'Off'), ' Staff can check in from anywhere.'));
  };
  showStatus();
  const setWhere = (lat, lng, note) => { where.value = `${lat.toFixed(6)}, ${lng.toFixed(6)}`; msg.className = 'msg ok'; msg.textContent = note; };

  const useMyCheckIn = async () => {
    msg.className = 'msg'; msg.textContent = '';
    try {
      const day = await api('/reports/day');
      const me = day.staff.find((p) => p.id === state.user.id);
      if (!me?.checkInLocation) { msg.textContent = 'You have not checked in from the app today. Check in at the office first, then try again.'; return; }
      setWhere(me.checkInLocation.lat, me.checkInLocation.lng, `Using where you checked in at ${me.checkIn}. Click "Turn on" to save.`);
    } catch (err) { msg.textContent = err.message; }
  };
  const useThisDevice = () => {
    msg.className = 'msg'; msg.textContent = '';
    if (!navigator.geolocation) { msg.textContent = 'This browser cannot share its location.'; return; }
    navigator.geolocation.getCurrentPosition(
      (p) => setWhere(p.coords.latitude, p.coords.longitude,
        `Location found (accurate to about ${Math.round(p.coords.accuracy)} m). Check it on the map, then click "Turn on".`),
      () => { msg.textContent = 'Could not get this device\'s location. Allow location for this site, or paste the location instead.'; },
      { enableHighAccuracy: true, timeout: 15000 });
  };

  const save = async (office) => {
    msg.className = 'msg'; msg.textContent = '';
    try {
      state.company = await api('/company', { method: 'PATCH', body: { office } });
      card.replaceWith(officeCard(office ? 'Location lock is on.' : 'Location lock is off.'));
    } catch (err) { msg.textContent = err.message; }
  };
  const turnOn = (e) => {
    e.preventDefault();
    const pos = parseLocation(where.value);
    if (!pos) {
      msg.className = 'msg';
      msg.textContent = /goo\.gl|maps\.app/.test(where.value)
        ? 'Short Google Maps links can\'t be read. Open the link, then copy the numbers shown when you tap the red pin (like 30.2110, 74.9455).'
        : 'Enter the location as two numbers, like 30.2110, 74.9455, or paste a full Google Maps link.';
      return;
    }
    save({ ...pos, radiusM: Number(radius.value) });
  };

  const card = h('form', { class: 'card form-card', onsubmit: turnOn },
    h('h3', {}, 'Location lock'),
    h('p', { class: 'hint' }, 'Only allow check-in at your office. Check-out is never blocked, and the distance is shown on the Today page.'),
    status,
    h('label', { class: 'field' }, h('span', {}, 'Office location'), where),
    h('div', { class: 'loc-actions' },
      h('button', { class: 'btn ghost small', type: 'button', onclick: useMyCheckIn }, 'Use where I checked in today'),
      h('button', { class: 'btn ghost small', type: 'button', onclick: useThisDevice }, "Use this device's location")),
    h('label', { class: 'field' }, h('span', {}, 'Allowed distance'), radius),
    msg,
    h('div', { class: 'loc-actions' },
      h('button', { class: 'btn', type: 'submit' }, state.company.office ? 'Save' : 'Turn on'),
      state.company.office ? h('button', { class: 'btn ghost', type: 'button', onclick: () => confirm('Turn off location lock? Staff will be able to check in from anywhere.') && save(null) }, 'Turn off') : null),
  );
  return card;
}

// ---------- Add / edit a day (admin) ----------

function attendanceForm(person, date, record, onDone) {
  const msg = h('p', { class: 'msg' });
  const t = (label, name, value, req) => h('label', { class: 'field' }, h('span', {}, label),
    h('input', { name, type: 'time', value: value && value !== '—' ? value : '', required: req }));
  const form = h('form', {},
    h('p', { class: 'hint legend', style: 'margin:0 0 12px' }, record
      ? 'Change the times or remove the day. Late or on time follows their shift.'
      : 'For someone who couldn’t check in. There is no selfie or location, so the day is marked as added by an admin. Late or on time follows their shift.'),
    h('div', { class: 'row2' }, t('Check-in', 'checkIn', record?.in, true), t('Check-out (optional)', 'checkOut', record?.out, false)),
    h('label', { class: 'field' }, h('span', {}, 'Note (optional)'), h('input', { name: 'note', value: record?.note || '', maxlength: 200, placeholder: 'e.g. Phone battery dead' })),
    msg,
    h('div', { class: 'foot' },
      record ? h('button', { class: 'btn ghost danger', type: 'button', onclick: remove, style: 'margin-right:auto' }, 'Remove day') : null,
      h('button', { class: 'btn ghost', type: 'button', onclick: closeModal }, 'Cancel'),
      h('button', { class: 'btn', type: 'submit' }, record ? 'Save' : 'Add')));
  async function remove() {
    if (!confirm(`Remove ${person.name}'s attendance on ${niceDate(date)}? It will show as absent.`)) return;
    try { await api(`/attendance/${record.id}`, { method: 'DELETE' }); closeModal(); toast('Day removed'); onDone(); } catch (err) { msg.textContent = err.message; }
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter; btn.disabled = true; msg.textContent = '';
    const v = Object.fromEntries(new FormData(form));
    try {
      if (record) await api(`/attendance/${record.id}`, { method: 'PATCH', body: { checkIn: v.checkIn, checkOut: v.checkOut || '', note: v.note } });
      else await api('/attendance', { method: 'POST', body: { staffId: person.id, date, checkIn: v.checkIn, checkOut: v.checkOut || null, note: v.note } });
      closeModal(); toast(record ? 'Saved' : `Attendance added for ${person.name}`); onDone();
    } catch (err) { msg.textContent = err.message; btn.disabled = false; }
  });
  openModal([h('h3', {}, `${record ? 'Edit' : 'Add'} attendance · ${person.name}`), h('p', { class: 'muted', style: 'margin:-6px 0 14px' }, niceDate(date)), form]);
}

// ---------- Holidays ----------

// Fixed-date national holidays offered as one-click adds. Festivals that move each year (Diwali, Gurpurab,
// Holi, Eid...) are added by hand, so a wrong date is never guessed for the admin.
const FIXED_HOLIDAYS = [['01-26', 'Republic Day'], ['08-15', 'Independence Day'], ['10-02', 'Gandhi Jayanti'], ['12-25', 'Christmas']];

function holidaysCard() {
  const list = h('div');
  const msg = h('p', { class: 'msg' });
  const date = h('input', { type: 'date', name: 'date', required: true, min: `${istToday().slice(0, 4)}-01-01` });
  const name = h('input', { name: 'name', placeholder: 'e.g. Diwali', maxlength: 60, required: true });
  const suggest = h('div', { class: 'loc-actions' });
  let holidays = [];

  const draw = () => {
    const today = istToday();
    const upcoming = holidays.filter((x) => x.date >= today);
    const past = holidays.filter((x) => x.date < today && x.date.slice(0, 4) === today.slice(0, 4));
    const row = (x) => h('tr', { class: x.date < today ? 'past' : null },
      h('td', {}, h('b', {}, x.name), h('small', { class: 'dist' }, niceDate(x.date))),
      h('td', {}, h('div', { class: 'actions' }, h('button', { class: 'btn ghost small', type: 'button', onclick: () => remove(x) }, 'Remove'))));
    list.replaceChildren(holidays.length
      ? h('table', { class: 'mini' }, h('tbody', {}, upcoming.map(row), past.map(row)))
      : h('p', { class: 'muted' }, 'No holidays yet.'));
    // Next occurrence of each fixed holiday that isn't added yet
    const have = new Set(holidays.map((x) => x.date));
    const year = Number(today.slice(0, 4));
    const next = FIXED_HOLIDAYS.map(([md, n]) => [`${`${year}-${md}` >= today ? year : year + 1}-${md}`, n]).filter(([d]) => !have.has(d));
    suggest.replaceChildren(...(next.length ? [h('span', { class: 'muted' }, 'Quick add:'),
      ...next.map(([d, n]) => h('button', { class: 'btn ghost small', type: 'button', onclick: () => add(d, n) }, `${n} (${d.slice(8)}/${d.slice(5, 7)})`))] : []));
  };
  const load = async () => {
    try { holidays = (await api('/holidays')).holidays; draw(); } catch (err) { list.replaceChildren(h('p', { class: 'msg' }, err.message)); }
  };
  const add = async (d, n) => {
    msg.className = 'msg'; msg.textContent = '';
    try {
      await api('/holidays', { method: 'POST', body: { date: d, name: n } });
      toast(`${n} added`); date.value = ''; name.value = ''; load();
    } catch (err) { msg.textContent = err.message; }
  };
  const remove = async (x) => {
    if (!confirm(`Remove ${x.name} (${niceDate(x.date)})? That day will count as a normal working day again.`)) return;
    try { await api(`/holidays/${x.id}`, { method: 'DELETE' }); toast(`${x.name} removed`); load(); } catch (err) { toast(err.message); }
  };
  load();
  return h('form', { class: 'card form-card', onsubmit: (e) => { e.preventDefault(); add(date.value, name.value.trim()); } },
    h('h3', {}, 'Holidays'),
    h('p', { class: 'hint' }, 'Paid days off for everyone: not marked absent, paid for monthly and weekly salaries, not counted as leave, and no check-in reminder.'),
    list,
    h('div', { class: 'row2', style: 'margin-top:14px' }, h('label', { class: 'field' }, h('span', {}, 'Date'), date), h('label', { class: 'field' }, h('span', {}, 'Name'), name)),
    msg,
    h('div', { class: 'loc-actions' }, h('button', { class: 'btn small', type: 'submit' }, 'Add holiday')),
    suggest);
}

// ---------- Branches ----------

function branchesCard() {
  const list = h('div');
  const draw = () => list.replaceChildren(state.branches.length
    ? h('table', { class: 'mini' }, h('tbody', {}, state.branches.map((b) => h('tr', {},
      h('td', {}, h('b', {}, b.name), h('small', { class: 'dist' }, [b.address,
        b.office ? `Own location lock: within ${fmtDistance(b.office.radiusM)}` : state.company.office ? 'Uses the company location' : null,
        b.kiosk?.on ? (b.kiosk.qrRequired ? 'Kiosk on, QR required' : 'Kiosk on') : null].filter(Boolean).join(' · '))),
      h('td', { class: 'num' }, plural(b.staffCount ?? 0, 'person').replace('persons', 'people')),
      h('td', {}, h('div', { class: 'actions' },
        h('button', { class: 'btn ghost small', type: 'button', onclick: () => kioskForm(b, reload) }, 'Kiosk & QR'),
        h('button', { class: 'btn ghost small', type: 'button', onclick: () => branchForm(b, reload) }, 'Edit'),
        h('button', { class: 'btn ghost small', type: 'button', onclick: () => removeBranch(b) }, 'Delete')))))))
    : h('p', { class: 'muted' }, 'No branches yet. One office? You don’t need any.'));
  const reload = async () => { state.branches = (await api('/branches')).branches; draw(); };
  const removeBranch = async (b) => {
    if (!confirm(`Delete the ${b.name} branch? Its people stay, without a branch. Their attendance is kept.`)) return;
    try { await api(`/branches/${b.id}`, { method: 'DELETE' }); toast(`${b.name} deleted`); if (state.branch === b.id) state.branch = ''; reload(); } catch (err) { toast(err.message); }
  };
  reload().catch(draw);
  return h('div', { class: 'card form-card' },
    h('h3', {}, 'Branches'),
    h('p', { class: 'hint' }, 'For businesses with more than one shop or office. Put each person in a branch (Staff → Edit), then pick a branch at the top of Today and Staff to see just that team. A branch can have its own location lock.'),
    list,
    h('div', { class: 'loc-actions', style: 'margin-top:14px' }, h('button', { class: 'btn small', type: 'button', onclick: () => branchForm(null, reload) }, '+ Add branch')));
}

function branchForm(b, onDone) {
  const msg = h('p', { class: 'msg' });
  const o = b?.office;
  const where = h('input', { name: 'where', placeholder: 'Blank = use the company location. Or e.g. 30.9010, 75.8573', value: o ? `${o.lat}, ${o.lng}` : '' });
  const radius = h('select', { name: 'radius' },
    [100, 200, 300, 500, 1000, 2000].map((m) => h('option', { value: m, selected: (o?.radiusM ?? 200) === m }, `Within ${fmtDistance(m)}`)));
  const here = () => {
    if (!navigator.geolocation) { msg.textContent = 'This browser cannot share its location.'; return; }
    navigator.geolocation.getCurrentPosition((p) => { where.value = `${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)}`; msg.className = 'msg ok'; msg.textContent = `Location found (accurate to about ${Math.round(p.coords.accuracy)} m).`; },
      () => { msg.className = 'msg'; msg.textContent = 'Could not get this device\'s location. Allow location for this site, or paste the location instead.'; },
      { enableHighAccuracy: true, timeout: 15000 });
  };
  const form = h('form', {},
    h('label', { class: 'field' }, h('span', {}, 'Name'), h('input', { name: 'name', value: b?.name || '', placeholder: 'e.g. Model Town, Ludhiana', maxlength: 80, required: true })),
    h('label', { class: 'field' }, h('span', {}, 'Address (optional)'), h('input', { name: 'address', value: b?.address || '', maxlength: 300 })),
    h('label', { class: 'field' }, h('span', {}, 'Location for check-in (optional)'), where),
    h('div', { class: 'row2' }, h('label', { class: 'field' }, h('span', {}, 'How close'), radius),
      h('div', { class: 'field' }, h('span', {}, '\u00a0'), h('button', { class: 'btn ghost small', type: 'button', onclick: here }, 'Use this device’s location'))),
    h('p', { class: 'hint legend', style: 'margin:0 0 8px' }, 'With a location set, people in this branch must be there to check in (unless they can check in from anywhere). Without one, the company location lock applies.'),
    msg,
    h('div', { class: 'foot' }, h('button', { class: 'btn ghost', type: 'button', onclick: closeModal }, 'Cancel'), h('button', { class: 'btn', type: 'submit' }, b ? 'Save' : 'Add branch')));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.className = 'msg'; msg.textContent = '';
    let office = null;
    if (where.value.trim()) {
      const pos = parseLocation(where.value);
      if (!pos) { msg.textContent = 'Enter the location as two numbers, like 30.9010, 75.8573, or paste a full Google Maps link.'; return; }
      office = { ...pos, radiusM: Number(radius.value) };
    }
    const btn = e.submitter; btn.disabled = true;
    const v = Object.fromEntries(new FormData(form));
    try {
      await api(b ? `/branches/${b.id}` : '/branches', { method: b ? 'PATCH' : 'POST', body: { name: v.name, address: v.address, office } });
      closeModal(); toast(b ? 'Branch saved' : 'Branch added'); onDone();
    } catch (err) { msg.textContent = err.message; btn.disabled = false; }
  });
  openModal([h('h3', {}, b ? `Edit ${b.name}` : 'Add a branch'), form]);
}

// Branch kiosk: a tablet or phone at the branch shows a QR code that changes every 20 seconds; staff scan it with
// the app when they check in. Opened with a 6-digit PIN; "QR required" makes the scan the only way to check in there.
function kioskForm(b, onDone) {
  const link = `${location.origin}/kiosk?b=${b.id}`;
  const msg = h('p', { class: 'msg' });
  const pin = h('input', { name: 'pin', inputmode: 'numeric', maxlength: 6, pattern: '\\d{6}', placeholder: '6 digits', autocomplete: 'off' });
  const required = h('input', { type: 'checkbox', checked: !!b.kiosk?.qrRequired, disabled: !b.kiosk?.on });
  const save = async (bodyIn, note) => {
    msg.className = 'msg'; msg.textContent = '';
    try {
      const r = await api(`/branches/${b.id}/kiosk`, { method: bodyIn ? 'POST' : 'DELETE', body: bodyIn || undefined });
      closeModal(); toast(note); await onDone(); kioskForm({ ...b, ...r.branch }, onDone);
    } catch (err) { msg.textContent = err.message; }
  };
  const on = !!b.kiosk?.on;
  openModal([h('h3', {}, `Kiosk & QR · ${b.name}`),
    h('p', { class: 'hint' }, 'Put a tablet or old phone at the branch with the kiosk link open. It shows a QR code that changes every 20 seconds. Staff scan it in the Haazri app when they check in, which proves they are really at the branch (no location needed).'),
    on ? h('p', { class: 'hint' }, h('span', { class: 'pill present' }, 'On'), b.kiosk.qrRequired ? ' Check-in here needs a scan.' : ' Staff can scan, or check in as before.')
      : h('p', { class: 'hint' }, h('span', { class: 'pill inactive' }, 'Off'), ' Set a PIN to turn it on.'),
    h('form', { onsubmit: (e) => { e.preventDefault(); save({ pin: pin.value.trim() }, on ? 'Kiosk PIN changed: open kiosks need the new PIN' : 'Kiosk turned on'); } },
      h('div', { class: 'row2' }, h('label', { class: 'field' }, h('span', {}, on ? 'New kiosk PIN' : 'Kiosk PIN'), pin),
        h('div', { class: 'field' }, h('span', {}, '\u00a0'), h('button', { class: 'btn small', type: 'submit' }, on ? 'Change PIN' : 'Set PIN and turn on'))),
      h('p', { class: 'hint legend', style: 'margin:0 0 8px' }, 'Keep the PIN private: anyone with it can show this branch’s code. Changing it locks every open kiosk.')),
    on ? h('div', { class: 'field' }, h('span', {}, 'Kiosk link (open it on the kiosk device)'),
      h('input', { value: link, readonly: true, onclick: (e) => e.target.select() }),
      h('div', { class: 'loc-actions', style: 'margin-top:8px' },
        h('button', { class: 'btn ghost small', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(link); toast('Link copied'); } catch { toast('Select the link and copy it'); } } }, 'Copy link'),
        h('a', { class: 'btn ghost small', href: link, target: '_blank', rel: 'noopener' }, 'Open kiosk'),
        h('a', { class: 'btn ghost small', href: `https://wa.me/?text=${encodeURIComponent(`Haazri kiosk for ${b.name}: ${link}`)}`, target: '_blank', rel: 'noopener' }, 'Share on WhatsApp'))) : null,
    on ? h('label', { class: 'check' }, required,
      h('span', {}, h('b', {}, 'QR required for check-in'), h('small', {}, 'People in this branch can only check in by scanning the kiosk. Turn on only after everyone has the latest Haazri app (older versions can’t scan).'))) : null,
    msg,
    h('div', { class: 'foot' },
      on ? h('button', { class: 'btn ghost', type: 'button', onclick: () => { if (confirm(`Turn off the ${b.name} kiosk? Open kiosks stop showing codes and staff check in as before.`)) save(null, 'Kiosk turned off'); } }, 'Turn kiosk off') : null,
      h('button', { class: 'btn ghost', type: 'button', onclick: closeModal }, 'Close'))]);
  required.addEventListener('change', () => save({ qrRequired: required.checked }, required.checked ? 'QR now required for check-in' : 'QR no longer required'));
}

// ---------- Shifts ----------

function shiftsCard() {
  const list = h('div');
  const draw = () => list.replaceChildren(state.shifts.length
    ? h('table', { class: 'mini' }, h('tbody', {}, state.shifts.map((sh) => h('tr', {},
      h('td', {}, h('b', {}, sh.name), h('small', { class: 'dist' }, `${sh.start}–${sh.end}${sh.overnight ? ' (overnight)' : ''} · late after ${sh.lateAfter}`)),
      h('td', { class: 'num' }, plural(sh.staffCount ?? 0, 'person').replace('persons', 'people')),
      h('td', {}, h('div', { class: 'actions' },
        h('button', { class: 'btn ghost small', type: 'button', onclick: () => shiftForm(sh, reload) }, 'Edit'),
        h('button', { class: 'btn ghost small', type: 'button', onclick: () => removeShift(sh) }, 'Delete')))))))
    : h('p', { class: 'muted' }, 'No shifts yet. Everyone uses the company late time above.'));
  const reload = async () => { state.shifts = (await api('/shifts')).shifts; draw(); };
  const removeShift = async (sh) => {
    if (!confirm(`Delete the ${sh.name} shift? People on it will use the company late time.`)) return;
    try { await api(`/shifts/${sh.id}`, { method: 'DELETE' }); toast(`${sh.name} deleted`); reload(); } catch (err) { toast(err.message); }
  };
  draw();
  return h('div', { class: 'card form-card' },
    h('h3', {}, 'Shifts'),
    h('p', { class: 'hint' }, 'Set working hours for different groups, then choose each person’s shift in Staff. Late marks follow their shift; Today shows who left before it ended.'),
    list,
    h('div', { class: 'loc-actions', style: 'margin-top:14px' }, h('button', { class: 'btn small', type: 'button', onclick: () => shiftForm(null, reload) }, '+ Add shift')));
}

function shiftForm(sh, onDone) {
  const msg = h('p', { class: 'msg' });
  const t = (label, name, value) => h('label', { class: 'field' }, h('span', {}, label), h('input', { name, type: 'time', value: value || '', required: name !== 'lateAfter' }));
  const form = h('form', {},
    h('label', { class: 'field' }, h('span', {}, 'Name'), h('input', { name: 'name', value: sh?.name || '', placeholder: 'e.g. Morning, Night, Store', required: true })),
    h('div', { class: 'row2' }, t('Starts', 'start', sh?.start), t('Ends', 'end', sh?.end)),
    t('Late after (blank = 15 minutes after the start)', 'lateAfter', sh?.lateAfter),
    h('p', { class: 'hint legend', style: 'margin:0 0 8px' }, 'For a night shift, put an end time earlier than the start (e.g. 22:00 to 06:00).'),
    msg,
    h('div', { class: 'foot' }, h('button', { class: 'btn ghost', type: 'button', onclick: closeModal }, 'Cancel'), h('button', { class: 'btn', type: 'submit' }, sh ? 'Save' : 'Add shift')));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter; btn.disabled = true; msg.textContent = '';
    const v = Object.fromEntries(new FormData(form));
    try {
      await api(sh ? `/shifts/${sh.id}` : '/shifts', { method: sh ? 'PATCH' : 'POST', body: { name: v.name, start: v.start, end: v.end, lateAfter: v.lateAfter || null } });
      closeModal(); toast(sh ? 'Shift saved' : 'Shift added'); onDone();
    } catch (err) { msg.textContent = err.message; btn.disabled = false; }
  });
  openModal([h('h3', {}, sh ? `Edit ${sh.name}` : 'Add a shift'), form]);
}

// Out time on Today, with "left early", "set by admin" and a way to fill in a missed check-out.
function outCell(p, refresh) {
  const notes = [];
  if (p.leftEarlyBy) notes.push(h('small', { class: 'dist away' }, `Left ${durText(p.leftEarlyBy)} early`));
  if (p.checkOutSetByAdmin) notes.push(h('small', { class: 'dist' }, 'Set by admin'));
  if (p.noCheckOut) {
    return [h('span', { class: 'pill absent' }, 'No check-out'), h('br'),
      h('button', { class: 'link-btn small-link', onclick: () => setOutTime(p, refresh) }, 'Set out time')];
  }
  return [p.checkOut, ...notes];
}

async function setOutTime(p, refresh) {
  const v = prompt(`${p.name} checked in at ${p.checkIn} and didn't check out. What time did they leave? (HH:MM, 24-hour)`, '18:00');
  if (v === null) return;
  try { await api(`/attendance/${p.attendanceId}`, { method: 'PATCH', body: { checkOut: v.trim() } }); toast('Out time saved'); refresh(); } catch (err) { toast(err.message); }
}

// ---------- Clients (platform admin) ----------

async function viewClients(root) {
  const body = h('div');
  root.replaceChildren(h('div', { class: 'view-head' }, h('h2', {}, 'Client companies'), h('div', { class: 'spacer' }),
    h('button', { class: 'btn small', onclick: () => companyForm(() => viewClients(root)) }, '+ Add company')), body);
  loading(body);
  let data;
  try { data = await api('/companies'); } catch (err) { return failed(body, err); }
  const rows = data.companies.map((c) => h('tr', {},
    h('td', { class: 'person' }, h('b', {}, c.name), h('small', {}, `Since ${new Date(c.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`)),
    h('td', { class: 'num' }, c.staffCount),
    h('td', {}, h('span', { class: `pill ${c.active ? 'present' : 'inactive'}` }, c.active ? 'Active' : 'Paused')),
    h('td', {}, h('div', { class: 'actions' },
      // Company logo and colour: when on, their admins get Settings → Branding.
      h('button', { class: 'btn ghost small', title: 'Company logo and colour (their Settings → Branding)', onclick: async () => {
        try { await api(`/companies/${c.id}`, { method: 'PATCH', body: { brandingEnabled: !c.brandingEnabled } }); toast(`Branding ${c.brandingEnabled ? 'off' : 'on'} for ${c.name}`); viewClients(root); } catch (err) { toast(err.message); }
      } }, c.brandingEnabled ? 'Branding: on' : 'Branding: off'),
      // Live 3D sky add-on: when on, their admins can choose it in Settings → Look & feel.
      h('button', { class: 'btn ghost small', title: 'Live 3D sky add-on (their Settings → Look & feel)', onclick: async () => {
        try { await api(`/companies/${c.id}`, { method: 'PATCH', body: { skyLiveAllowed: !c.skyLiveAllowed } }); toast(`Live 3D ${c.skyLiveAllowed ? 'off' : 'on'} for ${c.name}`); viewClients(root); } catch (err) { toast(err.message); }
      } }, c.skyLiveAllowed ? 'Live 3D: on' : 'Live 3D: off'),
      c.id === state.company.id ? h('span', { class: 'muted' }, 'Your company')
        : h('button', { class: 'btn ghost small', onclick: () => pauseCompany(c, () => viewClients(root)) }, c.active ? 'Pause' : 'Resume'))),
  ));
  body.replaceChildren(h('div', { class: 'card scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, h('th', {}, 'Company'), h('th', { class: 'num' }, 'Staff'), h('th', {}, 'Status'), h('th', {}))),
    h('tbody', {}, rows))));
}

function companyForm(onDone) {
  const f = (label, name, attrs = {}) => h('label', { class: 'field' }, h('span', {}, label), h('input', { name, required: true, ...attrs }));
  const msg = h('p', { class: 'msg' });
  const form = h('form', {},
    f('Company name', 'name'),
    h('p', { class: 'hint legend', style: 'margin:0 0 12px' }, "The company's first admin (usually the owner). They get a welcome email and can then add their own staff."),
    f("Admin's name", 'adminName'),
    h('div', { class: 'row2' }, f("Admin's phone", 'adminPhone', { inputmode: 'numeric', maxlength: 14 }), f("Admin's email", 'adminEmail', { type: 'email' })),
    msg,
    h('div', { class: 'foot' }, h('button', { class: 'btn ghost', type: 'button', onclick: closeModal }, 'Cancel'), h('button', { class: 'btn', type: 'submit' }, 'Create company')),
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter; btn.disabled = true; msg.textContent = '';
    try {
      const res = await api('/companies', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      closeModal();
      toast(res.invited ? `${res.company.name} created. Welcome email sent to the admin.` : `${res.company.name} created, but the welcome email failed.`);
      onDone();
    } catch (err) { msg.textContent = err.message; btn.disabled = false; }
  });
  openModal([h('h3', {}, 'Add a client company'), form]);
}

async function pauseCompany(c, onDone) {
  if (c.active && !confirm(`Pause ${c.name}? None of their staff will be able to sign in until you resume it.`)) return;
  try { await api(`/companies/${c.id}`, { method: 'PATCH', body: { active: !c.active } }); toast(c.active ? `${c.name} paused` : `${c.name} resumed`); onDone(); } catch (err) { toast(err.message); }
}

// ---------- Announcements ----------

async function viewAnnounce(root) {
  const body = h('div');
  root.replaceChildren(h('div', { class: 'view-head' }, h('h2', {}, 'Announcements'), h('div', { class: 'spacer' }),
    h('span', { class: 'muted' }, 'Sudden holidays, urgent changes, anything everyone must know')), body);
  loading(body);
  let data;
  try { data = await api('/announcements'); } catch (err) { return failed(body, err); }
  const msg = h('p', { class: 'msg' });
  const managers = isManager() ? [] : (await api('/staff').catch(() => ({ staff: [] }))).staff.filter((x) => x.role === 'manager' && x.active);
  const who = isManager() ? null : h('select', { name: 'who' },
    h('option', { value: 'all' }, 'Everyone'),
    state.branches.map((b) => h('option', { value: `branch:${b.id}` }, `Branch: ${b.name}`)),
    managers.map((m) => h('option', { value: `team:${m.id}` }, `${m.name}'s team`)));
  const holidayBox = isManager() ? null : h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'isHoliday', onchange: (e) => { holidayDate.classList.toggle('hidden', !e.target.checked); } }),
    h('span', {}, h('b', {}, 'Also mark a day as a holiday'), h('small', {}, 'For everyone: attendance, reminders and salary treat it as a day off.')));
  const holidayDate = h('input', { type: 'date', name: 'holidayDate', class: 'hidden', min: istToday() });
  const waBox = h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'whatsapp', disabled: !state.company.whatsappAnnounce }),
    h('span', {}, h('b', {}, 'Also send on WhatsApp'), h('small', {}, state.company.whatsappAnnounce
      ? 'Best for urgent news. Meta charges a small amount per message (about ₹0.10–0.15 each).'
      : 'Not set up yet: the WhatsApp announcement template must be approved first (ask Claude).')));
  const form = h('form', { class: 'card form-card' },
    h('h3', {}, 'New announcement'),
    h('label', { class: 'field' }, h('span', {}, 'Message'), h('textarea', { name: 'message', rows: 4, maxlength: 1000, required: true, placeholder: 'e.g. The office is closed tomorrow because of the strike. Work from home if you can.' })),
    who ? h('label', { class: 'field' }, h('span', {}, 'Send to'), who) : h('p', { class: 'hint' }, 'Goes to your team.'),
    holidayBox, holidayDate, waBox,
    h('p', { class: 'hint' }, 'Everyone gets it in the app (a banner until they tap Got it), as a phone notification and by email.'),
    msg, h('button', { class: 'btn', type: 'submit' }, 'Send'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter; msg.className = 'msg'; msg.textContent = '';
    const v = new FormData(form);
    const [audience, audienceId] = String(v.get('who') || 'all').split(':');
    if (form.elements.isHoliday?.checked && audience !== 'all') { msg.textContent = 'A holiday is for the whole company: send it to Everyone.'; return; }
    if (form.elements.isHoliday?.checked && !v.get('holidayDate')) { msg.textContent = 'Choose the holiday date.'; return; }
    if (!confirm('Send this announcement now?')) return;
    btn.disabled = true;
    try {
      const r = await api('/announcements', { method: 'POST', body: { message: v.get('message'), audience, audienceId: audienceId || null,
        holidayDate: form.elements.isHoliday?.checked ? v.get('holidayDate') : null, whatsapp: !!form.elements.whatsapp.checked } });
      toast(`Sent to ${r.sentTo} ${r.sentTo === 1 ? 'person' : 'people'}${r.whatsapp ? ', also on WhatsApp' : ''}`);
      viewAnnounce(root);
    } catch (err) { msg.textContent = err.message; btn.disabled = false; }
  });
  const sent = (data.sent || []).map((a) => h('div', { class: 'card ann' },
    h('div', { class: 'ann-head' }, h('b', {}, a.audience === 'all' ? 'Everyone' : a.audience === 'branch' ? `Branch: ${a.audienceName || ''}` : `${a.audienceName || ''}'s team`),
      h('span', { class: 'muted' }, ` · ${whenText(a.createdAt)} · by ${a.from || '—'}`), a.whatsapp ? h('small', { class: 'tag' }, 'WhatsApp') : null,
      a.holidayDate ? h('small', { class: 'tag' }, `Holiday ${shortDate(a.holidayDate)}`) : null),
    h('p', { class: 'ann-body' }, a.message),
    h('p', { class: a.seen === a.total ? 'hint ok' : 'hint' }, `Seen by ${a.seen} of ${a.total}`,
      a.notSeen?.length ? h('small', { class: 'dist' }, `Not seen yet: ${a.notSeen.join(', ')}`) : null)));
  body.replaceChildren(form, h('h3', { class: 'sub' }, 'Sent'), sent.length ? h('div', {}, sent) : h('div', { class: 'card empty' }, 'Nothing sent yet.'));
}

// ---------- Branding ----------

/** Uses the company's brand colour for the dashboard's accent (Haazri's colours otherwise). */
function applyBrand(brand) {
  const root = document.documentElement.style;
  // A light brand colour (dark text on it) is too faint for text and outlines on white: those use dark text instead.
  const ink = brand?.color && brand.onColor === '#FFFFFF' ? brand.color : '#2A1418';
  if (brand?.color) { root.setProperty('--maroon', brand.color); root.setProperty('--maroon-dark', brand.color); root.setProperty('--on-accent', brand.onColor); root.setProperty('--ink-accent', ink); }
  else { for (const v of ['--maroon', '--maroon-dark', '--on-accent', '--ink-accent']) root.removeProperty(v); }
  const logo = document.querySelector('header img, .top img');
  if (logo) logo.src = brand?.logoUrl || '/logo.svg';
}

// Living sky in the app (Settings → Look & feel): Off, Living sky (default) or Live 3D (an add-on, next app version).
function lookCard() {
  const c = state.company;
  const msg = h('p', { class: 'msg' });
  const opt = (value, title, text, disabled) => h('label', { class: 'check' + (disabled ? ' disabled' : '') },
    h('input', { type: 'radio', name: 'sky', value, checked: (c.skyMode || 'simple') === value, disabled }),
    h('span', {}, h('b', {}, title), h('small', {}, text)));
  const form = h('form', { class: 'card form-card' },
    h('h3', {}, 'Look & feel'),
    h('p', { class: 'hint' }, 'The top of Home in the app. Each person can still turn animations down or off on their own phone (You → Appearance → Animations).'),
    opt('off', 'Off', 'Plain Home screen, no animations.'),
    opt('simple', 'Living sky', 'A sky that follows the time of day, with the sun moving along each person’s shift. Short celebrations after check-in, check-out and approved leave. Light on battery.'),
    opt('live', 'Live 3D', c.skyLiveAllowed ? 'The full 3D sky with clouds, a lake and lanterns. Comes with the next app version; until then the app shows Living sky.' : 'Premium add-on: the full 3D sky with clouds, a lake and lanterns. Ask TARAhut support to switch it on.', !c.skyLiveAllowed),
    msg,
    h('button', { class: 'btn', type: 'submit' }, 'Save'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter; btn.disabled = true; msg.className = 'msg'; msg.textContent = '';
    try {
      state.company = await api('/company', { method: 'PATCH', body: { skyMode: new FormData(form).get('sky') } });
      msg.className = 'msg ok'; msg.textContent = 'Saved. Phones pick it up the next time Home opens.';
    } catch (err) { msg.textContent = err.message; } finally { btn.disabled = false; }
  });
  return form;
}

function brandingCard() {
  const c = state.company;
  if (!c.brandingAllowed) return null;
  const msg = h('p', { class: 'msg' });
  const preview = h('div', { class: 'brand-preview' });
  const color = h('input', { type: 'color', value: c.brandColor || '#802534' });
  const draw = () => preview.replaceChildren(
    c.logoUrl ? h('img', { src: c.logoUrl, alt: '' }) : h('span', { class: 'muted' }, 'No logo yet'),
    h('button', { class: 'btn small', type: 'button', style: `background:${color.value};color:${textOnHex(color.value)}` }, 'Check In'));
  draw(); color.addEventListener('input', draw);
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg' });
  file.addEventListener('change', async () => {
    const f0 = file.files[0]; if (!f0) return;
    if (f0.size > 600 * 1024) { msg.textContent = 'Use an image under 600 KB.'; return; }
    const data = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(f0); });
    try { const r = await api('/branding', { method: 'POST', body: { logo: data } }); c.logoUrl = r.logoUrl; state.company = await api('/company'); applyBrand(state.company.brand); draw(); toast('Logo saved'); }
    catch (err) { msg.textContent = err.message; }
  });
  return h('div', { class: 'card form-card' },
    h('h3', {}, 'Branding'),
    h('p', { class: 'hint' }, 'Your logo and colour in the Haazri app (after staff sign in), this dashboard, payslips and announcement emails. Status colours (present, late, absent) never change.'),
    h('label', { class: 'field' }, h('span', {}, 'Logo (PNG or JPG, under 600 KB; a wide logo on a clear background works best)'), file),
    c.logoUrl ? h('button', { class: 'link-btn', type: 'button', onclick: async () => { try { await api('/branding', { method: 'DELETE' }); c.logoUrl = null; state.company = await api('/company'); applyBrand(state.company.brand); draw(); } catch (err) { msg.textContent = err.message; } } }, 'Remove logo') : null,
    h('label', { class: 'field' }, h('span', {}, 'Brand colour'), color),
    preview, msg,
    h('div', { class: 'actions' },
      h('button', { class: 'btn', type: 'button', onclick: async () => { try { state.company = await api('/company', { method: 'PATCH', body: { brandColor: color.value } }); applyBrand(state.company.brand); toast('Colour saved'); } catch (err) { msg.textContent = err.message; } } }, 'Save colour'),
      c.brandColor ? h('button', { class: 'btn ghost', type: 'button', onclick: async () => { try { state.company = await api('/company', { method: 'PATCH', body: { brandColor: null } }); applyBrand(state.company.brand); color.value = '#802534'; draw(); toast('Back to Haazri colours'); } catch (err) { msg.textContent = err.message; } } }, 'Use Haazri colours') : null));
}

/** Black or white text on a colour, whichever reads better (same rule as the server). */
function textOnHex(hex) {
  const lin = (i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin(1) + 0.7152 * lin(3) + 0.0722 * lin(5);
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.05 ? '#FFFFFF' : '#1F1B16';
}

const VIEWS = { today: viewToday, month: viewMonth, leave: viewLeave, salary: viewSalary, staff: viewStaff, announce: viewAnnounce, settings: viewSettings, clients: viewClients };

// ---------- boot ----------
if (localStorage.getItem(TOKEN_KEY)) start(); else showAuth();
