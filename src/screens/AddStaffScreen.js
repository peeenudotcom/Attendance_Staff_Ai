import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Switch, Alert } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useLang, fmtDayYear } from '../i18n';
import '../i18n/strings/staff';
import { staffAPI, companyAPI, branchesAPI } from '../services/api';
import {
  Screen, AppHeader, Field, ChoiceRow, Button, SectionTitle, Subtle, Divider, Card, BranchPicker, InfoRow, Avatar, T,
} from '../ui';

import { can } from '../utils/rights';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Form values from a staff record (edit) or blanks (new person).
const formOf = (p) => ({
  name: p?.name || '',
  phone: p?.phone || '',
  email: p?.email || '',
  designation: p?.designation || '',
  department: p?.department || '',
  salaryType: p ? (p.salaryType || '') : 'monthly',
  salary: p?.salary == null ? '' : String(p.salary),
  role: ['admin', 'manager'].includes(p?.role) ? p.role : 'staff',
  locationFree: !!p?.locationFree,
  noAttendance: !!p?.noAttendance,
  branchId: p?.branchId || '',
});

// Admins: add a new person (no params) or see and change someone (params.staff).
export default function AddStaffScreen({ navigation, route }) {
  const { user } = useAuth();
  const { t } = useLang();
  const [person, setPerson] = useState(route?.params?.staff || null);
  const editing = !!person;
  const [f, setF] = useState(() => ({ ...formOf(route?.params?.staff), ...(route?.params?.staff ? {} : { branchId: route?.params?.branchId || '' }) }));
  const [branches, setBranches] = useState(route?.params?.branches || []);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(null); // 'active' | 'invite' | 'face' | 'code'
  const [faceMatch, setFaceMatch] = useState(false);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => { if (user?.role !== 'admin') return; branchesAPI.list().then((r) => setBranches(r.branches || [])).catch(() => {}); }, []);

  useEffect(() => {
    if (!editing) return;
    companyAPI.get().then((c) => setFaceMatch(!!c.faceMatch)).catch(() => {});
  }, [editing]);

  const isMe = editing && person.id === user?.id;
  const admin = user?.role === 'admin';
  // A manager with the 'staff' right adds and edits staff in their team (not themself, managers or admins); pay
  // only with the 'pay' right. Roles, branches and teams are the owner's.
  const canEdit = admin || (can(user, 'staff') && !isMe && (!editing || person.role === 'staff'));
  const showPay = admin || can(user, 'pay');
  const deleted = editing && !!person.deletedAt; // deleted their account: the server refuses changes
  const locked = deleted || !canEdit;

  const save = async () => {
    const name = f.name.trim();
    const phone = f.phone.trim();
    const email = f.email.trim();
    if (!name) return Alert.alert(t('staff.required'), t('staff.needName'));
    if (phone.replace(/\D/g, '').length < 10) return Alert.alert(t('staff.required'), t('staff.needPhone'));
    if (!editing && email && !EMAIL_RE.test(email)) return Alert.alert(t('staff.required'), t('staff.needEmail')); // email is optional
    if (editing && email && email !== (person.email || '') && !EMAIL_RE.test(email)) return Alert.alert(t('staff.required'), t('staff.needEmail'));

    const data = {
      name, phone, email,
      designation: f.designation.trim(),
      department: f.department.trim(),
      ...(showPay ? { salaryType: f.salaryType || null, salary: f.salary.trim() ? Number(f.salary.trim()) : null } : {}),
      ...(admin ? { role: f.role } : {}),
      ...(admin && f.branchId ? { branchId: f.branchId } : {}),
      ...(admin ? { noAttendance: !!f.noAttendance } : {}),
    };

    setSaving(true);
    try {
      if (!editing) {
        const res = await staffAPI.create(data);
        Alert.alert(
          t('staff.addedTitle'),
          t(res?.invited === null || !email ? 'staff.addedWaOnly' : res?.invited === false ? 'staff.addedNoEmailMsg' : 'staff.addedMsg', { name, phone, email }),
          [{ text: t('common.ok'), onPress: () => navigation.goBack() }],
        );
        return;
      }
      // Only what changed, so an untouched empty field (e.g. no email) isn't re-checked.
      const before = formOf(person);
      const after = { ...f, name, phone, email, designation: data.designation, department: data.department, salary: f.salary.trim() };
      const changed = {};
      for (const k of Object.keys(after)) {
        if (after[k] === before[k]) continue;
        if (!admin && ['role', 'branchId', 'noAttendance'].includes(k)) continue;
        if (!showPay && ['salary', 'salaryType'].includes(k)) continue;
        if (k === 'salary') changed.salary = data.salary;
        else if (k === 'salaryType') changed.salaryType = data.salaryType;
        else if (k === 'branchId') changed.branchId = f.branchId || null;
        else changed[k] = after[k];
      }
      if (Object.keys(changed).length) await staffAPI.update(person.id, changed);
      navigation.goBack();
    } catch (e) {
      Alert.alert(editing ? t('common.couldNotSave') : t('staff.couldNotAdd'), e.message || t('common.tryAgain'));
    } finally {
      setSaving(false);
    }
  };

  const run = async (what, fn, after) => {
    setBusy(what);
    try {
      const res = await fn();
      if (res?.staff) setPerson(res.staff);
      after?.(res);
    } catch (e) {
      Alert.alert(t('common.couldNotSave'), e.message);
    } finally {
      setBusy(null);
    }
  };

  const toggleActive = () => {
    const go = () => run('active', () => staffAPI.update(person.id, { active: !person.active }));
    if (!person.active) return go();
    Alert.alert(t('staff.switchOffQ', { name: person.name }), t('staff.switchOffMsg'), [
      { text: t('common.back'), style: 'cancel' },
      { text: t('staff.switchOff'), style: 'destructive', onPress: go },
    ]);
  };

  // A one-time code read out in person, for someone who gets no WhatsApp or email code.
  const giveCode = () => Alert.alert(t('staff.signInCodeQ', { name: person.name }), t('staff.signInCodeMsg'), [
    { text: t('common.back'), style: 'cancel' },
    { text: t('staff.signInCode'), onPress: () => run('code', () => staffAPI.signInCode(person.id),
      (r) => Alert.alert(t('staff.signInCodeTitle', { name: person.name }), t('staff.signInCodeShow', { code: r.code, minutes: r.validMinutes }))) },
  ]);

  const invite = () => run('invite', () => staffAPI.invite(person.id),
    () => Alert.alert(t('staff.inviteSent'), t('staff.inviteSentMsg', { email: person.email })));

  const resetFace = () => {
    Alert.alert(t('staff.resetFaceQ'), t('staff.resetFaceMsg'), [
      { text: t('common.back'), style: 'cancel' },
      { text: t('staff.reset'), style: 'destructive', onPress: () => run('face', () => staffAPI.update(person.id, { faceReset: true }),
        () => Alert.alert(t('staff.faceResetDone'))) },
    ]);
  };

  const subtitle = editing
    ? [person.designation, person.department].filter(Boolean).join(' · ') || (person.role === 'admin' ? t('common.admin') : t('common.staff'))
    : t('staff.addSubtitle');

  const payTypes1 = [
    { value: 'monthly', label: t('staff.monthly') },
    { value: 'weekly', label: t('staff.weekly') },
    { value: 'daily', label: t('staff.daily') },
  ];
  const payTypes2 = [
    { value: 'hourly', label: t('staff.hourly') },
    { value: '', label: t('staff.notSet') },
  ];
  const salaryPh = f.salaryType === 'monthly' ? t('staff.salaryPhMonthly') : f.salaryType === 'daily' ? t('staff.salaryPhDaily') : t('staff.salaryPhOther');
  const faceDate = person?.faceSavedAt ? String(person.faceSavedAt).slice(0, 10) : null;

  return (
    <Screen keyboard header={<AppHeader title={editing ? person.name : t('staff.addTitle')} subtitle={subtitle} onBack={() => navigation.goBack()}
      right={editing && person.photoUrl ? <Avatar name={person.name || ''} size={56} uri={person.photoUrl} style={{ borderWidth: 2, borderColor: T.white }} /> : null} />}>
      {deleted ? <Card tone="red" style={{ marginBottom: 20 }}><Text style={st.note}>{t('staff.deletedNote')}</Text></Card> : null}
      {!canEdit ? <Card tone="yellow" style={{ marginBottom: 20 }}><Text style={st.note}>{t('staff.readOnly')}</Text></Card> : null}
      {editing && !person.active && !locked ? <Card tone="yellow" style={{ marginBottom: 20 }}><Text style={st.note}>{t('staff.switchedOffNote')}</Text></Card> : null}

      <SectionTitle style={{ marginBottom: 14 }}>{t('staff.details')}</SectionTitle>
      <Field label={t('staff.name')} placeholder={t('staff.namePh')} value={f.name} onChangeText={set('name')} editable={!locked} />
      <Field label={t('staff.mobile')} placeholder={t('staff.mobilePh')} value={f.phone} onChangeText={set('phone')}
        keyboardType="phone-pad" maxLength={editing ? 14 : 10} editable={!locked} />
      <Field label={t('staff.email')} placeholder={t('staff.emailPh')} value={f.email} onChangeText={set('email')}
        keyboardType="email-address" autoCapitalize="none" autoCorrect={false} editable={!locked} style={{ marginBottom: 6 }} />
      <Subtle style={{ marginBottom: 16 }}>{t('staff.codeNote')}</Subtle>
      <Field label={t('staff.designation')} placeholder={t('staff.designationPh')} value={f.designation} onChangeText={set('designation')} editable={!locked} />
      <Field label={t('staff.department')} placeholder={t('staff.departmentPh')} value={f.department} onChangeText={set('department')} editable={!locked} />

      {canEdit && showPay ? (<>
      <Divider style={{ marginVertical: 18 }} />
      <SectionTitle style={{ marginBottom: 14 }}>{t('staff.pay')}</SectionTitle>
      <Text style={st.label}>{t('staff.payType')}</Text>
      <ChoiceRow options={payTypes1} value={f.salaryType} onChange={locked ? () => {} : set('salaryType')} />
      <View style={{ height: 10 }} />
      <ChoiceRow options={payTypes2} value={f.salaryType} onChange={locked ? () => {} : set('salaryType')} />
      <Field label={t('staff.salary')} placeholder={salaryPh} value={f.salary} onChangeText={(v) => set('salary')(v.replace(/[^\d.]/g, ''))}
        keyboardType="numeric" editable={!locked} style={{ marginTop: 16 }} />
      </>) : null}

      {admin || !canEdit ? (<>
      <Divider style={{ marginVertical: 18 }} />
      <SectionTitle style={{ marginBottom: 14 }}>{t('staff.access')}</SectionTitle>
      <Text style={st.label}>{t('staff.role')}</Text>
      <ChoiceRow
        options={[{ value: 'staff', label: t('common.staff') },
          { value: 'manager', label: t('common.manager') },
          { value: 'admin', label: t('common.admin') }]}
        value={f.role}
        onChange={locked || !admin ? () => {} : set('role')}
      />
      <Subtle style={{ marginTop: 8 }}>{t(f.role === 'manager' ? 'staff.managerNote' : 'staff.adminNote')}</Subtle>
      </>) : <Subtle style={{ marginTop: 18 }}>{t('staff.managerAdds')}</Subtle>}

      {admin && branches.length ? (
        <>
          <Text style={[st.label, { marginTop: 20 }]}>{t('common.branch')}</Text>
          <BranchPicker branches={branches} all={false} value={f.branchId} onChange={locked ? () => {} : set('branchId')} />
        </>
      ) : null}

      {editing ? (
        <View style={st.switchRow}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={st.switchLabel}>{t('staff.anywhere')}</Text>
            <Subtle style={{ marginTop: 2 }}>{t('staff.anywhereNote')}</Subtle>
          </View>
          <Switch value={!!f.locationFree} onValueChange={set('locationFree')} disabled={locked}
            trackColor={{ true: T.navy, false: T.line }} thumbColor="#fff" ios_backgroundColor={T.line} />
        </View>
      ) : null}

      {admin ? (
        <View style={st.switchRow}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={st.switchLabel}>{t('staff.noAttendance')}</Text>
            <Subtle style={{ marginTop: 2 }}>{t('staff.noAttendanceNote')}</Subtle>
          </View>
          <Switch value={!!f.noAttendance} onValueChange={set('noAttendance')} disabled={locked}
            trackColor={{ true: T.navy, false: T.line }} thumbColor="#fff" ios_backgroundColor={T.line} />
        </View>
      ) : null}

      {!locked ? (
        <Button title={editing ? t('staff.saveBtn') : t('staff.addBtn')} onPress={save} busy={saving} style={{ marginTop: 24 }} />
      ) : null}

      {editing ? (
        <>
          <Divider style={{ marginVertical: 22 }} />
          <SectionTitle style={{ marginBottom: 4 }}>{t('staff.personal')}</SectionTitle>
          <Subtle style={{ marginBottom: 8 }}>{t('staff.personalNote')}</Subtle>
          <InfoRow label={t('staff.birthDate')} value={person.birthDate ? fmtDayYear(t, person.birthDate) : t('staff.notGiven')} />
          <InfoRow label={t('staff.homeAddress')} value={person.homeAddress || t('staff.notGiven')} />
          <InfoRow label={t('staff.emergency')} value={[person.emergencyName, person.emergencyPhone].filter(Boolean).join(' · ') || t('staff.notGiven')} last={!showPay} />
          {showPay ? (
            <>
              {person.bankChangedAt ? <Card tone="yellow" style={{ marginVertical: 10 }}><Text style={st.note}>{t('staff.bankChanged', { date: fmtDayYear(t, String(person.bankChangedAt).slice(0, 10)) })}</Text></Card> : null}
              <InfoRow label={t('staff.bank')} value={[person.bankHolder, person.bankAccount].filter(Boolean).join(' · ') || t('staff.notGiven')} />
              <InfoRow label={t('staff.bankIfsc')} value={[person.bankIfsc, person.bankName].filter(Boolean).join(' · ') || t('staff.notGiven')} />
              <InfoRow label={t('staff.upi')} value={person.upi || t('staff.notGiven')} last />
            </>
          ) : null}
        </>
      ) : null}

      {editing && !locked && faceMatch && faceDate ? (
        <>
          <Divider style={{ marginVertical: 22 }} />
          <SectionTitle>{t('staff.faceTitle')}</SectionTitle>
          <Subtle style={{ marginBottom: 12 }}>{t('staff.faceSaved', { date: fmtDayYear(t, faceDate) })}</Subtle>
          <Button title={t('staff.resetFace')} icon="refresh-cw" variant="outline" onPress={resetFace} busy={busy === 'face'} disabled={!!busy} />
        </>
      ) : null}

      {/* Any manager can give a sign-in code to staff in their team (they can only open their own team), even without the staff right. */}
      {editing && !deleted && !isMe && locked && person.active && person.role === 'staff' && user?.role === 'manager' ? (
        <>
          <Divider style={{ marginVertical: 22 }} />
          <Button title={t('staff.signInCode')} icon="key" variant="outline" onPress={giveCode} busy={busy === 'code'} disabled={!!busy} />
        </>
      ) : null}

      {editing && !locked && !isMe ? (
        <>
          <Divider style={{ marginVertical: 22 }} />
          {person.active && (admin || person.role === 'staff') ? (
            <Button title={t('staff.signInCode')} icon="key" variant="outline" onPress={giveCode} busy={busy === 'code'} disabled={!!busy} style={{ marginBottom: 12 }} />
          ) : null}
          {admin && person.active && person.email ? (
            <Button title={t('staff.inviteAgain')} icon="send" variant="outline" onPress={invite} busy={busy === 'invite'} disabled={!!busy} style={{ marginBottom: 12 }} />
          ) : null}
          <Button
            title={person.active ? t('staff.switchOff') : t('staff.switchOn')}
            icon={person.active ? 'user-x' : 'user-check'}
            variant={person.active ? 'danger' : 'outline'}
            onPress={toggleActive}
            busy={busy === 'active'}
            disabled={!!busy}
          />
        </>
      ) : null}

      {editing && canEdit ? <Subtle style={{ marginTop: 18 }}>{t('staff.dashboardNote')}</Subtle> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  label: { fontSize: 14, fontWeight: '600', color: T.textMuted, marginBottom: 8 },
  note: { fontSize: 14, color: T.navyDeep, lineHeight: 20 },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginTop: 22 },
  switchLabel: { fontSize: 15, fontWeight: '700', color: T.navyDeep },
});
