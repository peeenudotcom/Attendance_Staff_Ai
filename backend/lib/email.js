const PRODUCT = 'TARAhut Haazri';
const SITE = 'https://haazri.tarahutaibuilds.com';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const firstName = (name) => (name ? String(name).split(' ')[0] : 'there');
const wrap = (inner) => `<div style="font-family:Arial,sans-serif;line-height:1.55;color:#0f172a">${inner}</div>`;

/** Sends one email through Resend. Throws if it could not be sent. */
async function send({ to, subject, text, html }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('RESEND_API_KEY is not set');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      // The sender address has no mailbox; replies go to a real inbox.
      ...(process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}),
      to,
      subject,
      text,
      html,
    }),
  });
  if (!response.ok) {
    const details = await response.text().catch(() => '');
    throw new Error(`Resend failed: ${response.status} ${details.slice(0, 300)}`);
  }
}

export function sendOtpEmail({ to, name, code }) {
  const hi = firstName(name);
  return send({
    to,
    subject: `${code} is your ${PRODUCT} sign-in code`,
    text: `Hi ${hi},\n\nYour ${PRODUCT} sign-in code is ${code}. It expires in 5 minutes.\n\nIf you did not try to sign in, you can ignore this email.`,
    html: wrap(`
  <p>Hi ${escapeHtml(hi)},</p>
  <p>Your ${PRODUCT} sign-in code is:</p>
  <p style="font-size:28px;letter-spacing:6px;font-weight:700">${escapeHtml(code)}</p>
  <p>It expires in 5 minutes. If you did not try to sign in, you can ignore this email.</p>`),
  });
}

/** The code that proves an email address belongs to the person creating a business in the app. */
export function sendSignupCodeEmail({ to, name, company, code }) {
  const hi = firstName(name);
  return send({
    to,
    subject: `${code} is your ${PRODUCT} code to create ${company}`,
    text: `Hi ${hi},\n\nYour code to create ${company} on ${PRODUCT} is ${code}. It expires in 5 minutes.\n\nIf you did not try to create a business, you can ignore this email.`,
    html: wrap(`
  <p>Hi ${escapeHtml(hi)},</p>
  <p>Your code to create <b>${escapeHtml(company)}</b> on ${PRODUCT} is:</p>
  <p style="font-size:28px;letter-spacing:6px;font-weight:700">${escapeHtml(code)}</p>
  <p>It expires in 5 minutes. If you did not try to create a business, you can ignore this email.</p>`),
  });
}

/** Tells a newly added person they have an account and how to get the app. */
export function sendWelcomeEmail({ to, name, phone, company, addedBy, owner }) {
  const hi = firstName(name);
  const installUrl = `${SITE}/get`;
  const who = addedBy ? `${addedBy} has added you` : 'You have been added';
  const dashboardUrl = `${SITE}/dashboard`;
  return send({
    to,
    subject: `You've been added to ${company} on ${PRODUCT}`,
    text: [
      `Hi ${hi},`,
      '',
      `${who} to ${company} on ${PRODUCT}, the app your team uses to mark attendance.`,
      '',
      `1. Install the app: ${installUrl}`,
      `2. Open it and sign in with your phone number ${phone}.`,
      `3. We'll email a 4-digit code to this address. Enter it and you're in.`,
      ...(owner ? ['', `You are the admin of ${company}. Add your staff (name, phone and email) in the app or on the web dashboard: ${dashboardUrl}`] : []),
      '',
      'Questions? Just reply to this email.',
    ].join('\n'),
    html: wrap(`
  <p>Hi ${escapeHtml(hi)},</p>
  <p>${escapeHtml(who)} to <strong>${escapeHtml(company)}</strong> on ${PRODUCT}, the app your team uses to mark attendance.</p>
  <ol>
    <li><a href="${installUrl}">Install the app</a></li>
    <li>Open it and sign in with your phone number <strong>${escapeHtml(phone)}</strong>.</li>
    <li>We'll email a 4-digit code to this address. Enter it and you're in.</li>
  </ol>${owner ? `
  <p>You are the admin of <strong>${escapeHtml(company)}</strong>. Add your staff (name, phone and email) in the app or on the <a href="${dashboardUrl}">web dashboard</a>.</p>` : ''}
  <p>Questions? Just reply to this email.</p>`),
  });
}

/** Tells TARAhut support a business has signed up by itself. */
export function sendSignupNoticeEmail({ to, company, name, phone, email, fromApp }) {
  return send({
    to,
    subject: `New sign-up: ${company}`,
    text: `${company} signed up for ${PRODUCT}${fromApp ? ' in the app (phone and email verified)' : ''}.\n\nAdmin: ${name}\nPhone: ${phone}\nEmail: ${email}`,
    html: wrap(`
  <p><strong>${escapeHtml(company)}</strong> signed up for ${PRODUCT}${fromApp ? ' in the app (phone and email verified)' : ''}.</p>
  <p>Admin: ${escapeHtml(name)}<br>Phone: ${escapeHtml(phone)}<br>Email: ${escapeHtml(email)}</p>`),
  });
}

/** Tells a company admin someone has asked for leave. */
export function sendLeaveRequestEmail({ to, adminName, staffName, dates, days, typeLabel, reason }) {
  const url = `${SITE}/dashboard#leave`;
  const dayWord = `${days} day${days === 1 ? '' : 's'}`;
  return send({
    to,
    subject: `${staffName} asked for leave: ${dates}`,
    text: [
      `Hi ${firstName(adminName)},`,
      '',
      `${staffName} asked for ${typeLabel.toLowerCase()}: ${dates} (${dayWord}).`,
      reason ? `Reason: ${reason}` : '',
      '',
      `Approve or reject it in the Haazri app (Leave) or on the dashboard: ${url}`,
    ].filter((l, i, a) => l || a[i - 1]).join('\n'),
    html: wrap(`
  <p>Hi ${escapeHtml(firstName(adminName))},</p>
  <p><strong>${escapeHtml(staffName)}</strong> asked for ${escapeHtml(typeLabel.toLowerCase())}: <strong>${escapeHtml(dates)}</strong> (${dayWord}).</p>
  ${reason ? `<p>Reason: ${escapeHtml(reason)}</p>` : ''}
  <p>Approve or reject it in the Haazri app (Leave) or on the <a href="${url}">dashboard</a>.</p>`),
  });
}

/** Tells a staff member their leave was approved or rejected. */
export function sendLeaveDecisionEmail({ to, name, approved, dates, typeLabel, note, by }) {
  const word = approved ? 'approved' : 'not approved';
  return send({
    to,
    subject: `Your leave for ${dates} was ${word}`,
    text: [
      `Hi ${firstName(name)},`,
      '',
      `${by} has ${approved ? 'approved' : 'not approved'} your ${typeLabel.toLowerCase()} for ${dates}.`,
      note ? `Note: ${note}` : '',
      '',
      'You can see all your leave in the Haazri app under Leave.',
    ].filter((l, i, a) => l || a[i - 1]).join('\n'),
    html: wrap(`
  <p>Hi ${escapeHtml(firstName(name))},</p>
  <p>${escapeHtml(by)} has <strong>${word}</strong> your ${escapeHtml(typeLabel.toLowerCase())} for <strong>${escapeHtml(dates)}</strong>.</p>
  ${note ? `<p>Note: ${escapeHtml(note)}</p>` : ''}
  <p>You can see all your leave in the Haazri app under Leave.</p>`),
  });
}

/** Tells TARAhut support and the company's admins that someone deleted their account. */
export function sendAccountDeletedEmail({ to, staffName, phone, company, eraseBy }) {
  return send({
    to,
    subject: `${staffName} deleted their ${PRODUCT} account`,
    text: [
      `${staffName} (${phone}, ${company}) deleted their ${PRODUCT} account from the app.`,
      '',
      'The account is switched off and can no longer sign in. Settle their final salary as usual.',
      `Their personal details (phone, email, photos, selfies, check-in locations, address, bank and UPI) will be erased automatically on ${eraseBy}.`,
      'Your records keep their name, attendance days and hours, leave dates and pay.',
      '',
      'If they deleted it by mistake, switch them back on before then: dashboard, Staff, Show switched-off staff, Switch on.',
    ].join('\n'),
    html: wrap(`
  <p><strong>${escapeHtml(staffName)}</strong> (${escapeHtml(phone)}, ${escapeHtml(company)}) deleted their ${PRODUCT} account from the app.</p>
  <p>The account is switched off and can no longer sign in. Settle their final salary as usual. Their personal details
  (phone, email, photos, selfies, check-in locations, address, bank and UPI) will be erased automatically on
  <strong>${escapeHtml(eraseBy)}</strong>. Your records keep their name, attendance days and hours, leave dates and pay.</p>
  <p>If they deleted it by mistake, switch them back on before then in the <a href="${SITE}/dashboard#staff">dashboard</a>:
  Staff → Show switched-off staff → Switch on.</p>`),
  });
}

/** Confirms to the person that their account was deleted. */
export function sendAccountDeletionConfirmEmail({ to, name, eraseBy }) {
  return send({
    to,
    subject: `Your ${PRODUCT} account has been deleted`,
    text: [
      `Hi ${firstName(name)},`,
      '',
      `Your ${PRODUCT} account has been deleted and you have been signed out.`,
      `Your personal details (phone number, email, photos, selfies, check-in locations, address, bank and UPI) will be erased by ${eraseBy}.`,
      'Your employer keeps its work records: your name, the days and hours you worked, leave dates and pay.',
      '',
      'If you did not do this, reply to this email straight away.',
    ].join('\n'),
    html: wrap(`
  <p>Hi ${escapeHtml(firstName(name))},</p>
  <p>Your ${PRODUCT} account has been deleted and you have been signed out. Your personal details (phone number, email,
  photos, selfies, check-in locations, address, bank and UPI) will be erased by <strong>${escapeHtml(eraseBy)}</strong>.
  Your employer keeps its work records: your name, the days and hours you worked, leave dates and pay.</p>
  <p>If you did not do this, reply to this email straight away.</p>`),
  });
}

/** Tells a company admin someone asked for an attendance correction. */
export function sendCorrectionRequestEmail({ to, adminName, staffName, date, label, what, reason }) {
  const url = `${SITE}/dashboard#leave`;
  return send({
    to,
    subject: `${staffName} asked for an attendance correction: ${date}`,
    text: [
      `Hi ${firstName(adminName)},`,
      '',
      `${staffName}: ${label.toLowerCase()} on ${date} (${what}).`,
      `Reason: ${reason}`,
      '',
      `Approve or reject it in the Haazri app (Corrections) or on the dashboard: ${url}`,
    ].join('\n'),
    html: wrap(`
  <p>Hi ${escapeHtml(firstName(adminName))},</p>
  <p><strong>${escapeHtml(staffName)}</strong>: ${escapeHtml(label.toLowerCase())} on <strong>${escapeHtml(date)}</strong> (${escapeHtml(what)}).</p>
  <p>Reason: ${escapeHtml(reason)}</p>
  <p>Approve or reject it in the Haazri app (Corrections) or on the <a href="${url}">dashboard</a>.</p>`),
  });
}

/** Tells a staff member their correction was approved or rejected. */
export function sendCorrectionDecisionEmail({ to, name, approved, date, what, note, by }) {
  const word = approved ? 'approved' : 'not approved';
  return send({
    to,
    subject: `Your attendance correction for ${date} was ${word}`,
    text: [
      `Hi ${firstName(name)},`,
      '',
      `${by} has ${word} your attendance correction for ${date} (${what}).`,
      approved ? 'Your attendance has been updated.' : '',
      note ? `Note: ${note}` : '',
    ].filter(Boolean).join('\n'),
    html: wrap(`
  <p>Hi ${escapeHtml(firstName(name))},</p>
  <p>${escapeHtml(by)} has <strong>${word}</strong> your attendance correction for <strong>${escapeHtml(date)}</strong> (${escapeHtml(what)}).</p>
  ${approved ? '<p>Your attendance has been updated.</p>' : ''}
  ${note ? `<p>Note: ${escapeHtml(note)}</p>` : ''}`),
  });
}

/** The code that proves a new email address belongs to the person changing it (You → My details). */
export function sendEmailChangeCodeEmail({ to, name, code }) {
  const hi = firstName(name);
  return send({
    to,
    subject: `${code} is your ${PRODUCT} code to change your email`,
    text: `Hi ${hi},\n\nYour code to use this email for ${PRODUCT} is ${code}. It expires in 5 minutes.\n\nIf you did not ask for this, you can ignore this email.`,
    html: wrap(`
  <p>Hi ${escapeHtml(hi)},</p>
  <p>Your code to use this email for ${PRODUCT} is:</p>
  <p style="font-size:28px;letter-spacing:6px;font-weight:700">${escapeHtml(code)}</p>
  <p>It expires in 5 minutes. If you did not ask for this, you can ignore this email.</p>`),
  });
}

/** Tells an admin that someone changed their bank account or UPI, so it is checked before paying. */
export function sendBankChangedEmail({ to, adminName, staffName, by }) {
  return send({
    to,
    subject: `${staffName} changed their bank details in ${PRODUCT}`,
    text: [
      `Hi ${firstName(adminName)},`,
      '',
      `${staffName}'s bank account or UPI was changed${by && by !== staffName ? ` by ${by}` : ''}.`,
      'Please check it with them before the next salary payment. You can see it in the dashboard: Staff → Edit.',
      '',
      'If they did not make this change, switch their account off and call them.',
    ].join('\n'),
    html: wrap(`
  <p>Hi ${escapeHtml(firstName(adminName))},</p>
  <p><strong>${escapeHtml(staffName)}</strong>'s bank account or UPI was changed${by && by !== staffName ? ` by ${escapeHtml(by)}` : ''}.
  Please check it with them before the next salary payment. You can see it in the <a href="${SITE}/dashboard#staff">dashboard</a>: Staff → Edit.</p>
  <p>If they did not make this change, switch their account off and call them.</p>`),
  });
}

/** Tells an admin or manager someone asked to change their sign-in phone number. */
export function sendPhoneChangeRequestEmail({ to, adminName, staffName, oldPhone, newPhone }) {
  return send({
    to,
    subject: `${staffName} asked to change their phone number`,
    text: [
      `Hi ${firstName(adminName)},`,
      '',
      `${staffName} asked to change their ${PRODUCT} phone number from ${oldPhone} to ${newPhone}.`,
      'The new number was checked with a WhatsApp code. Approve or reject it in the dashboard under Requests, or in the app.',
    ].join('\n'),
    html: wrap(`
  <p>Hi ${escapeHtml(firstName(adminName))},</p>
  <p><strong>${escapeHtml(staffName)}</strong> asked to change their ${PRODUCT} phone number from
  ${escapeHtml(oldPhone)} to <strong>${escapeHtml(newPhone)}</strong>.</p>
  <p>Approve or reject it in the <a href="${SITE}/dashboard#leave">dashboard under Requests</a>, or in the app.</p>`),
  });
}

/** An announcement from the company (e.g. office closed tomorrow). */
export function sendAnnouncementEmail({ to, name, company, from, message, holiday, logoUrl }) {
  return send({
    to,
    subject: `${company}: ${message.split('\n')[0].slice(0, 70)}`,
    text: [`Hi ${firstName(name)},`, '', message, ...(holiday ? ['', `${holiday} is marked as a holiday.`] : []), '', `${from}, ${company} (sent with ${PRODUCT})`].join('\n'),
    html: wrap(`
  ${logoUrl ? `<p><img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(company)}" style="max-height:48px;max-width:180px"></p>` : ''}
  <p>Hi ${escapeHtml(firstName(name))},</p>
  <p style="white-space:pre-line;font-size:16px">${escapeHtml(message)}</p>
  ${holiday ? `<p><b>${escapeHtml(holiday)}</b> is marked as a holiday.</p>` : ''}
  <p style="color:#64748b">${escapeHtml(from)}, ${escapeHtml(company)} (sent with ${PRODUCT})</p>`),
  });
}
