import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet, TouchableOpacity } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { signupAPI } from '../services/api';
import { Screen, AppHeader, Button, Card, Field, Subtle, Icon, T } from '../ui';
import { useLang } from '../i18n';
import '../i18n/strings/login';
import '../i18n/strings/signup';

const isNetwork = (e) => e instanceof TypeError || /network|non-JSON|timed? ?out|failed to fetch/i.test(e?.message || '');
const digits = (x, n) => x.replace(/\D/g, '').slice(0, n);

/**
 * "Create your business": business name, owner's name, mobile and email; then a code on WhatsApp and one by email.
 * Nothing is created until both codes are right; then the owner is signed straight in as the company's admin.
 */
export default function CreateBusinessScreen({ navigation, route }) {
  const { t } = useLang();
  const { login } = useAuth();
  const [form, setForm] = useState({ company: '', name: '', phone: route.params?.phone || '', email: '' });
  const [step, setStep] = useState('form');
  const [sent, setSent] = useState({ email: '', phone: null }); // masked places the codes went
  const [emailCode, setEmailCode] = useState('');
  const [phoneCode, setPhoneCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const set = (k) => (v) => { setForm((f) => ({ ...f, [k]: k === 'phone' ? digits(v.length > 10 && v.replace(/\D/g, '').startsWith('91') ? v.replace(/\D/g, '').slice(-10) : v, 10) : v })); setError(null); };
  const ready = form.company.trim() && form.name.trim() && form.phone.length === 10 && /\S+@\S+\.\S+/.test(form.email);
  const payload = { company: form.company.trim(), name: form.name.trim(), phone: form.phone, email: form.email.trim() };

  const sendCodes = async () => {
    setBusy(true); setError(null);
    try {
      const r = await signupAPI.sendCodes(payload);
      setSent({ email: r.email, phone: r.phone });
      setEmailCode(''); setPhoneCode('');
      setStep('codes');
    } catch (e) {
      setError({ title: t('signup.sendFailed'), message: isNetwork(e) ? t('common.noInternet') : e.message });
    } finally { setBusy(false); }
  };

  const create = async () => {
    if (emailCode.length < 4 || (sent.phone && phoneCode.length < 4)) { setError({ title: t('signup.fill') }); return; }
    setBusy(true); setError(null);
    try {
      const r = await signupAPI.create({ ...payload, emailCode, ...(sent.phone ? { phoneCode } : {}) });
      if (!r?.user || !r?.token) throw new Error(t('login.unexpected'));
      await login(r.user, r.token); // the app switches to the new company's Register
    } catch (e) {
      setError({ title: t('signup.failed'), message: isNetwork(e) ? t('common.noInternet') : e.message });
      setBusy(false);
    }
  };

  const header = <AppHeader title={t('signup.create')} subtitle={t('signup.createSub')} onBack={() => navigation.goBack()} compact />;

  return (
    <Screen header={header} keyboard>
      {step === 'form' ? (
        <>
          <Subtle style={s.lead}>{t('signup.intro')}</Subtle>
          <Field label={t('signup.businessName')} placeholder={t('signup.businessPh')} value={form.company} onChangeText={set('company')} autoCapitalize="words" maxLength={120} />
          <Field label={t('signup.yourName')} placeholder={t('signup.namePh')} value={form.name} onChangeText={set('name')} autoCapitalize="words" textContentType="name" autoComplete="name" maxLength={120} />
          <Text style={s.label}>{t('signup.mobile')}</Text>
          <View style={s.phoneBox}>
            <View style={s.prefix}><Text style={s.prefixText}>+91</Text></View>
            <TextInput style={s.phoneInput} placeholder={t('login.phonePlaceholder')} placeholderTextColor={T.textFaint}
              keyboardType="phone-pad" textContentType="telephoneNumber" autoComplete="tel" value={form.phone} onChangeText={set('phone')}
              accessibilityLabel={t('signup.mobile')} />
          </View>
          <Field label={t('signup.email')} placeholder={t('signup.emailPh')} value={form.email} onChangeText={set('email')} keyboardType="email-address"
            autoCapitalize="none" autoCorrect={false} textContentType="emailAddress" autoComplete="email" style={{ marginBottom: 6 }} />
          <Subtle style={s.hint}>{t('signup.emailHint')}</Subtle>
          {error && <ErrorBox error={error} />}
          <Button title={t('signup.sendCodes')} icon="send" onPress={sendCodes} busy={busy} disabled={!ready} />
          <Subtle style={s.terms}>{t('signup.terms')}</Subtle>
        </>
      ) : (
        <>
          <Text style={s.h}>{t('signup.verifyTitle')}</Text>
          <Subtle style={s.lead}>{t('signup.verifyHint')}</Subtle>
          {sent.phone && (
            <Field label={t('signup.whatsappCode', { to: sent.phone })} value={phoneCode} onChangeText={(x) => { setPhoneCode(digits(x, 4)); setError(null); }}
              keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={4} inputStyle={s.code} placeholder="••••" autoFocus />
          )}
          <Field label={t('signup.emailCode', { to: sent.email })} value={emailCode} onChangeText={(x) => { setEmailCode(digits(x, 4)); setError(null); }}
            keyboardType="number-pad" maxLength={4} inputStyle={s.code} placeholder="••••" autoFocus={!sent.phone} />
          {error && <ErrorBox error={error} />}
          <Button title={t('signup.createNow')} icon="check" variant="success" onPress={create} busy={busy}
            disabled={emailCode.length < 4 || (!!sent.phone && phoneCode.length < 4)} />
          <View style={s.links}>
            <TouchableOpacity onPress={() => { setStep('form'); setError(null); }} disabled={busy} hitSlop={10} style={s.linkBtn}>
              <Icon name="edit-2" size={16} color={T.navyDeep} /><Text style={s.linkText}>{t('signup.edit')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={sendCodes} disabled={busy} hitSlop={10} style={s.linkBtn}>
              <Icon name="refresh-cw" size={16} color={T.navyDeep} /><Text style={s.linkText}>{t('signup.resend')}</Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </Screen>
  );
}

function ErrorBox({ error }) {
  return (
    <Card tone="red" style={{ marginBottom: 14, padding: 14 }}>
      <Text style={s.errTitle}>{error.title}</Text>
      {!!error.message && <Text style={s.errText}>{error.message}</Text>}
    </Card>
  );
}

const s = StyleSheet.create({
  h: { fontSize: 20, fontWeight: '800', color: T.navyDeep },
  lead: { fontSize: 14, marginTop: 6, marginBottom: 18, lineHeight: 20 },
  label: { fontSize: 13, fontWeight: '700', color: T.textMuted, marginBottom: 6 },
  hint: { fontSize: 12, marginBottom: 18 },
  terms: { fontSize: 12, textAlign: 'center', marginTop: 14, lineHeight: 17 },
  phoneBox: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: T.line, borderRadius: T.radius, backgroundColor: T.surface, overflow: 'hidden', marginBottom: 16 },
  prefix: { paddingHorizontal: 14, paddingVertical: 14, borderRightWidth: 1, borderRightColor: T.line },
  prefixText: { fontSize: 16, fontWeight: '700', color: T.navyDeep },
  phoneInput: { flex: 1, paddingHorizontal: 14, paddingVertical: 14, fontSize: 16, fontWeight: '600', color: T.text, letterSpacing: 1 },
  code: { fontSize: 24, fontWeight: '800', letterSpacing: 10, textAlign: 'center' },
  errTitle: { fontSize: 15, fontWeight: '700', color: T.red },
  errText: { fontSize: 13, color: T.text, marginTop: 4, lineHeight: 19 },
  links: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginTop: 22 },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  linkText: { fontSize: 15, fontWeight: '700', color: T.navyDeep },
});
