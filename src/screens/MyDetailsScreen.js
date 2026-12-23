import React, { useCallback, useState } from 'react';
import { View, StyleSheet, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { meAPI } from '../services/api';
import { useLang } from '../i18n';
import '../i18n/strings/details';
import {
  Screen, AppHeader, Field, Button, SectionTitle, Subtle, Divider, Card, Avatar, InfoRow, Loading,
} from '../ui';

// You → My details: staff fix their own name, photo, email (with a code), ask for a new phone number (owner approves),
// and fill in date of birth, address, emergency contact, bank account and UPI.
const FIELDS = ['name', 'homeAddress', 'emergencyName', 'emergencyPhone', 'bankHolder', 'bankAccount', 'bankIfsc', 'bankName', 'upi'];

const toForm = (d) => ({
  ...Object.fromEntries(FIELDS.map((k) => [k, d?.[k] ?? ''])),
  birthDate: d?.birthDate ? d.birthDate.split('-').reverse().join('-') : '', // shown as DD-MM-YYYY
});

// "12-04-1995" (or 12/04/1995) -> "1995-04-12"; '' stays ''; null if it can't be read.
function isoDate(v) {
  const s = v.trim();
  if (!s) return '';
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

export default function MyDetailsScreen({ navigation }) {
  const { t } = useLang();
  const [d, setD] = useState(null); // details from the server
  const [f, setF] = useState(toForm(null));
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(null); // 'photo' | 'email' | 'phone'
  const [emailStep, setEmailStep] = useState(null); // null | { email, sentTo? }
  const [emailCode, setEmailCode] = useState('');
  const [phoneStep, setPhoneStep] = useState(null); // null | { phone, sentTo? }
  const [phoneCode, setPhoneCode] = useState('');
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  const load = useCallback(() => {
    meAPI.details().then((r) => { setD(r); setF(toForm(r)); }).catch((e) => Alert.alert(t('common.couldNotLoad'), e.message));
  }, [t]);
  useFocusEffect(load);

  const fail = (e) => Alert.alert(t('common.couldNotSave'), e.message || t('common.tryAgain'));

  const pickPhoto = async (camera) => {
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert(t(camera ? 'details.photoNeedCamera' : 'details.photoNeedLibrary'));
    const opts = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6, base64: true };
    const res = camera ? await ImagePicker.launchCameraAsync({ ...opts, cameraType: ImagePicker.CameraType.front }) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets?.[0]?.base64) return;
    setBusy('photo');
    try {
      const r = await meAPI.setPhoto(`data:image/jpeg;base64,${res.assets[0].base64}`);
      setD((x) => ({ ...x, photoUrl: r.photoUrl }));
    } catch (e) { fail(e); } finally { setBusy(null); }
  };

  const removePhoto = async () => {
    setBusy('photo');
    try { await meAPI.removePhoto(); setD((x) => ({ ...x, photoUrl: null })); } catch (e) { fail(e); } finally { setBusy(null); }
  };

  // Email: a code to the new address, then saved.
  const sendEmailCode = async () => {
    setBusy('email');
    try {
      const r = await meAPI.email({ email: emailStep.email.trim() });
      setEmailStep((x) => ({ ...x, sentTo: r.sentTo }));
    } catch (e) { fail(e); } finally { setBusy(null); }
  };
  const confirmEmail = async () => {
    setBusy('email');
    try {
      const r = await meAPI.email({ email: emailStep.email.trim(), code: emailCode.trim() });
      setD((x) => ({ ...x, email: r.email })); setEmailStep(null); setEmailCode('');
      Alert.alert(t('details.emailSaved'));
    } catch (e) { fail(e); } finally { setBusy(null); }
  };
  const removeEmail = () => Alert.alert(t('details.removeEmailQ'), t('details.removeEmailMsg'), [
    { text: t('common.back'), style: 'cancel' },
    { text: t('details.removeEmail'), style: 'destructive', onPress: async () => {
      try { await meAPI.email({ email: '' }); setD((x) => ({ ...x, email: null })); } catch (e) { fail(e); }
    } },
  ]);

  // Phone: a WhatsApp code to the new number (when the server sends one), then a request the owner approves.
  const askPhone = async () => {
    setBusy('phone');
    try {
      const body = phoneStep.sentTo ? { phone: phoneStep.phone, code: phoneCode.trim() } : { phone: phoneStep.phone };
      const r = await meAPI.phone(body);
      if (r.codeSent) { setPhoneStep((x) => ({ ...x, sentTo: r.sentTo })); return; }
      setD((x) => ({ ...x, phoneChange: r.phoneChange })); setPhoneStep(null); setPhoneCode('');
      Alert.alert(t('details.phoneAsked'), t('details.phoneAskedMsg'));
    } catch (e) { fail(e); } finally { setBusy(null); }
  };
  const withdrawPhone = async () => {
    try { await meAPI.withdrawPhone(); setD((x) => ({ ...x, phoneChange: null })); } catch (e) { fail(e); }
  };

  const save = async () => {
    const before = toForm(d);
    const changed = {};
    for (const k of FIELDS) if (f[k].trim() !== String(before[k]).trim()) changed[k] = f[k].trim();
    if (f.birthDate.trim() !== before.birthDate) {
      const iso = isoDate(f.birthDate);
      if (iso === null) return Alert.alert(t('details.badDate'));
      changed.birthDate = iso;
    }
    if (!Object.keys(changed).length) return Alert.alert(t('details.nothingChanged'));
    setSaving(true);
    try {
      const r = await meAPI.save(changed);
      setD(r.details); setF(toForm(r.details));
      Alert.alert(t('details.saved'));
    } catch (e) { fail(e); } finally { setSaving(false); }
  };

  const header = <AppHeader title={t('details.title')} subtitle={t('details.subtitle')} onBack={() => navigation.goBack()} />;
  if (!d) return <Screen header={header}><Loading /></Screen>;

  return (
    <Screen keyboard header={header}>
      <SectionTitle style={{ marginBottom: 14 }}>{t('details.photo')}</SectionTitle>
      <View style={st.photoRow}>
        <Avatar name={d.name || ''} size={84} uri={d.photoUrl} />
        <View style={{ flex: 1, gap: 10 }}>
          <Button title={t('details.takePhoto')} icon="camera" variant="outline" small onPress={() => pickPhoto(true)} busy={busy === 'photo'} disabled={!!busy} />
          <Button title={t('details.choosePhoto')} icon="image" variant="outline" small onPress={() => pickPhoto(false)} disabled={!!busy} />
          {d.photoUrl ? <Button title={t('details.removePhoto')} icon="trash-2" variant="outline" small onPress={removePhoto} disabled={!!busy} /> : null}
        </View>
      </View>
      <Subtle style={{ marginTop: 10 }}>{t('details.photoNote')}</Subtle>

      <Divider style={{ marginVertical: 18 }} />
      <Field label={t('details.name')} placeholder={t('details.namePh')} value={f.name} onChangeText={set('name')} style={{ marginBottom: 6 }} />
      <Subtle style={{ marginBottom: 6 }}>{t('details.nameNote')}</Subtle>

      <Divider style={{ marginVertical: 18 }} />
      <SectionTitle style={{ marginBottom: 8 }}>{t('details.contact')}</SectionTitle>
      <InfoRow label={t('details.email')} value={d.email || t('details.noEmail')} />
      {emailStep ? (
        <Card style={st.step}>
          <Field label={t('details.newEmail')} placeholder="name@example.com" value={emailStep.email} editable={!emailStep.sentTo}
            onChangeText={(v) => setEmailStep({ email: v })} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
          {emailStep.sentTo ? (
            <>
              <Subtle style={{ marginBottom: 10 }}>{t('details.codeSentTo', { to: emailStep.sentTo })}</Subtle>
              <Field label={t('details.code')} placeholder={t('details.codePh')} value={emailCode} onChangeText={setEmailCode} keyboardType="number-pad" maxLength={4} />
              <Button title={t('details.confirm')} onPress={confirmEmail} busy={busy === 'email'} disabled={emailCode.trim().length !== 4} />
            </>
          ) : <Button title={t('details.sendCode')} icon="send" onPress={sendEmailCode} busy={busy === 'email'} disabled={!emailStep.email.trim()} />}
          <Button title={t('details.cancel')} variant="outline" small onPress={() => { setEmailStep(null); setEmailCode(''); }} style={{ marginTop: 10 }} />
        </Card>
      ) : (
        <View style={st.btnRow}>
          <Button title={t('details.change')} icon="edit-2" variant="outline" small onPress={() => setEmailStep({ email: '' })} style={{ flex: 1 }} />
          {d.email ? <Button title={t('details.removeEmail')} variant="outline" small onPress={removeEmail} style={{ flex: 1 }} /> : null}
        </View>
      )}

      <InfoRow label={t('details.phone')} value={d.phone ? `+91 ${d.phone}` : '—'} />
      <Subtle style={{ marginBottom: 10 }}>{t('details.phoneNote')}</Subtle>
      {d.phoneChange ? (
        <Card tone="yellow" style={st.step}>
          <Subtle style={{ marginBottom: 10 }}>{t('details.phoneWaiting', { phone: d.phoneChange.newPhone })}</Subtle>
          <Button title={t('details.withdraw')} variant="outline" small onPress={withdrawPhone} />
        </Card>
      ) : phoneStep ? (
        <Card style={st.step}>
          <Field label={t('details.newPhone')} placeholder={t('details.newPhonePh')} value={phoneStep.phone} editable={!phoneStep.sentTo}
            onChangeText={(v) => setPhoneStep({ phone: v.replace(/\D/g, '') })} keyboardType="phone-pad" maxLength={10} />
          {phoneStep.sentTo ? (
            <>
              <Subtle style={{ marginBottom: 10 }}>{t('details.codeSentTo', { to: phoneStep.sentTo })}</Subtle>
              <Field label={t('details.code')} placeholder={t('details.codePh')} value={phoneCode} onChangeText={setPhoneCode} keyboardType="number-pad" maxLength={4} />
            </>
          ) : null}
          <Button title={phoneStep.sentTo ? t('details.phoneAsk') : t('details.sendCode')} icon="send" onPress={askPhone} busy={busy === 'phone'}
            disabled={phoneStep.phone.length !== 10 || (phoneStep.sentTo && phoneCode.trim().length !== 4)} />
          <Button title={t('details.cancel')} variant="outline" small onPress={() => { setPhoneStep(null); setPhoneCode(''); }} style={{ marginTop: 10 }} />
        </Card>
      ) : (
        <Button title={t('details.changeNumber')} icon="smartphone" variant="outline" small onPress={() => setPhoneStep({ phone: '' })} />
      )}

      <Divider style={{ marginVertical: 18 }} />
      <SectionTitle style={{ marginBottom: 14 }}>{t('details.personal')}</SectionTitle>
      <Field label={t('details.birthDate')} placeholder={t('details.birthDatePh')} value={f.birthDate} onChangeText={set('birthDate')} keyboardType="numbers-and-punctuation" maxLength={10} />
      <Field label={t('details.address')} placeholder={t('details.addressPh')} value={f.homeAddress} onChangeText={set('homeAddress')} multiline />
      <Subtle style={{ marginBottom: 10, fontWeight: '700' }}>{t('details.emergency')}</Subtle>
      <Field label={t('details.emergencyName')} placeholder={t('details.emergencyNamePh')} value={f.emergencyName} onChangeText={set('emergencyName')} />
      <Field label={t('details.emergencyPhone')} placeholder={t('details.newPhonePh')} value={f.emergencyPhone} onChangeText={set('emergencyPhone')} keyboardType="phone-pad" maxLength={14} />

      <Divider style={{ marginVertical: 18 }} />
      <SectionTitle style={{ marginBottom: 6 }}>{t('details.bank')}</SectionTitle>
      <Subtle style={{ marginBottom: 14 }}>{t('details.bankNote')}</Subtle>
      <Field label={t('details.bankHolder')} value={f.bankHolder} onChangeText={set('bankHolder')} />
      <Field label={t('details.bankAccount')} value={f.bankAccount} onChangeText={(v) => set('bankAccount')(v.replace(/[^\d ]/g, ''))} keyboardType="number-pad" maxLength={22} />
      <Field label={t('details.bankIfsc')} placeholder={t('details.bankIfscPh')} value={f.bankIfsc} onChangeText={(v) => set('bankIfsc')(v.toUpperCase())} autoCapitalize="characters" autoCorrect={false} maxLength={11} />
      <Field label={t('details.bankName')} value={f.bankName} onChangeText={set('bankName')} />
      <Field label={t('details.upi')} placeholder={t('details.upiPh')} value={f.upi} onChangeText={set('upi')} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />

      <Button title={t('details.save')} icon="check" onPress={save} busy={saving} style={{ marginTop: 10 }} />
    </Screen>
  );
}

const st = StyleSheet.create({
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  step: { marginTop: 6, marginBottom: 16 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 6, marginBottom: 16 },
});
