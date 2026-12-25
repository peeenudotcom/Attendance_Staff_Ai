import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, Switch, Alert, Linking, TouchableOpacity, Modal, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Constants from 'expo-constants';
import { remindersOn, setRemindersOn, registerForPush } from '../services/notifications';
import { authAPI, companyAPI, meAPI } from '../services/api';
import { setThemeChoice, themeChoice } from '../services/theme';
import { companySky, motionChoice, setMotionChoice } from '../services/motion';
import '../i18n/strings/sky';
import { useAuth } from '../context/AuthContext';
import { useLang, LANGS, fmtDayYear } from '../i18n';
import '../i18n/strings/profile';
import {
  Screen, AppHeader, ListRow, InfoRow, ChoiceRow, SectionTitle, Subtle, Divider, Button, Icon, Avatar, T,
} from '../ui';

const DASHBOARD_URL = 'https://haazri.tarahutaibuilds.com/dashboard';
const PRIVACY_URL = 'https://haazri.tarahutaibuilds.com/privacy';
const SUPPORT_MAIL = 'mailto:support@tarahutaibuilds.com';

const MenuIcon = ({ name }) => (
  <View style={st.menuIcon}><Icon name={name} size={19} color={T.navyDeep} /></View>
);

// The "You" tab: who you are, the app language, shortcuts, reminders, sign out and account deletion.
export default function ProfileScreen({ navigation }) {
  const [theme, setTheme] = useState(themeChoice()); // Light / Dark / Same as phone (You → Appearance)
  const [motion, setMotion] = useState(motionChoice()); // Animations: Full / Simple / Off (living sky)
  const { user, logout } = useAuth();
  const { t, lang, setLang } = useLang();
  const isAdmin = ['admin', 'manager'].includes(user?.role); // admin or branch manager
  const [reminders, setReminders] = useState(true);
  useEffect(() => { remindersOn().then(setReminders); }, []);
  const [branch, setBranch] = useState(null); // their branch, if the company uses branches
  useEffect(() => { companyAPI.get().then((c) => setBranch(c.myBranch || null)).catch(() => {}); }, []);
  const [me, setMe] = useState(null); // their own details (photo, current email and phone)
  useFocusEffect(useCallback(() => { meAPI.details().then(setMe).catch(() => {}); }, []));
  const [confirmDelete, setConfirmDelete] = useState(false); // the "type DELETE" box
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);

  const toggleReminders = async () => {
    const next = !reminders;
    await setRemindersOn(next);
    setReminders(next);
    if (next) registerForPush();
  };

  const handleLogout = () => {
    Alert.alert(t('profile.signOutQ'), t('profile.signOutMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('profile.signOut'), style: 'destructive', onPress: logout },
    ]);
  };

  // Google Play and the App Store require a way to delete your account from inside the app. It needs typing DELETE.
  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      const res = await authAPI.deleteAccount();
      setConfirmDelete(false); setTyped('');
      if (res.demo) {
        Alert.alert(t('profile.demoTitle'), t('profile.demoMsg'));
        return;
      }
      const date = /^\d{4}-\d{2}-\d{2}$/.test(res.eraseBy || '') ? fmtDayYear(t, res.eraseBy) : res.eraseBy;
      Alert.alert(t('profile.deletedTitle'), t('profile.deletedMsg', { date }));
      logout();
    } catch (e) {
      Alert.alert(t('profile.couldNotDelete'), `${e.message}\n\n${t('profile.deleteHelp')}`);
    } finally {
      setDeleting(false);
    }
  };

  const menu = [
    { icon: 'user', label: t('profile.myDetails'), subtitle: t('profile.myDetailsSub'), onPress: () => navigation.navigate('MyDetails') },
    { icon: 'volume-2', label: t('profile.announcements'), onPress: () => navigation.navigate('Announcements') },
    { icon: 'calendar', label: t('profile.myAttendance'), onPress: () => navigation.navigate('Register') },
    { icon: 'file-text', label: isAdmin ? t('profile.leaveRequests') : t('profile.myLeave'), onPress: () => navigation.navigate(isAdmin ? 'Requests' : 'Leave') },
    { icon: 'edit-3', label: t('profile.corrections'), onPress: () => navigation.navigate('Corrections') },
    { icon: 'credit-card', label: t('profile.payslips'), onPress: () => navigation.navigate('Payslips') },
    isAdmin && { icon: 'monitor', label: t('profile.dashboard'), subtitle: t('profile.dashboardSub'), onPress: () => Linking.openURL(DASHBOARD_URL) },
    { icon: 'help-circle', label: t('profile.help'), subtitle: 'support@tarahutaibuilds.com', onPress: () => Linking.openURL(SUPPORT_MAIL) },
  ].filter(Boolean);

  const roleLabel = t(`common.${user?.role === 'admin' ? 'admin' : user?.role === 'manager' ? 'manager' : 'staff'}`);
  const subtitle = [roleLabel, user?.company?.name].filter(Boolean).join(' · ');

  return (
    <Screen header={<AppHeader title={me?.name || user?.name || ''} subtitle={subtitle}
      right={<TouchableOpacity onPress={() => navigation.navigate('MyDetails')} activeOpacity={0.8} accessibilityLabel={t('profile.myDetails')}>
        <Avatar name={me?.name || user?.name || ''} size={56} uri={me?.photoUrl} style={{ borderWidth: 2, borderColor: T.white }} />
      </TouchableOpacity>} />}>
      <InfoRow label={t('profile.phone')} value={me?.phone || user?.phone || t('profile.noPhone')} />
      <InfoRow label={t('profile.email')} value={(me ? me.email : user?.email) || t('profile.noEmail')} last={!branch} />
      {branch ? <InfoRow label={t('common.branch')} value={branch.name} last /> : null}

      <Divider style={{ marginVertical: 18 }} />
      <SectionTitle style={{ marginBottom: 12 }}>{t('common.language')}</SectionTitle>
      <ChoiceRow options={LANGS.map((l) => ({ value: l.code, label: l.label }))} value={lang} onChange={setLang} />
      <Subtle style={{ marginTop: 8 }}>{t('profile.languageNote')}</Subtle>

      <Divider style={{ marginVertical: 18 }} />
      <SectionTitle style={{ marginBottom: 12 }}>{t('profile.appearance')}</SectionTitle>
      <ChoiceRow
        options={[{ value: 'light', label: t('profile.themeLight') }, { value: 'dark', label: t('profile.themeDark') }, { value: 'system', label: t('profile.themeSystem') }]}
        value={theme}
        onChange={(v) => { if (v === theme) return; setTheme(v); setThemeChoice(v); }}
      />
      <Subtle style={{ marginTop: 8 }}>{t('profile.themeNote')}</Subtle>
      <Text style={st.subLabel}>{t('sky.motion')}</Text>
      <ChoiceRow
        options={[{ value: 'full', label: t('sky.motionFull') }, { value: 'simple', label: t('sky.motionSimple') }, { value: 'off', label: t('sky.motionOff') }]}
        value={motion}
        onChange={(v) => { setMotion(v); setMotionChoice(v); }}
      />
      <Subtle style={{ marginTop: 8 }}>{companySky() === 'off' ? t('sky.motionCompanyOff') : t('sky.motionNote')}</Subtle>

      <Divider style={{ marginVertical: 18 }} />
      {menu.map((m) => (
        <ListRow key={m.label} left={<MenuIcon name={m.icon} />} title={m.label} subtitle={m.subtitle} onPress={m.onPress} />
      ))}
      <View style={st.switchRow}>
        <MenuIcon name="bell" />
        <View style={{ flex: 1, paddingRight: 12 }}>
          <Text style={st.switchLabel}>{t('profile.reminders')}</Text>
          <Subtle style={{ marginTop: 3 }}>{reminders ? t('profile.remindersOnSub') : t('profile.remindersOffSub')}</Subtle>
        </View>
        <Switch value={reminders} onValueChange={toggleReminders}
          trackColor={{ true: T.navy, false: T.line }} thumbColor="#fff" ios_backgroundColor={T.line} />
      </View>

      <Button title={t('profile.signOut')} icon="log-out" variant="outline" onPress={handleLogout} style={{ marginTop: 26 }} />

      <Divider style={{ marginVertical: 22 }} />
      <SectionTitle style={{ marginBottom: 4 }}>{t('profile.privacySection')}</SectionTitle>
      <ListRow left={<MenuIcon name="shield" />} title={t('profile.privacy')} onPress={() => Linking.openURL(PRIVACY_URL)} />
      <TouchableOpacity onPress={() => setConfirmDelete(true)} activeOpacity={0.6} style={st.deleteBtn}>
        <Text style={st.deleteText}>{t('profile.deleteAccount')}</Text>
      </TouchableOpacity>

      <Modal visible={confirmDelete} transparent animationType="fade" onRequestClose={() => setConfirmDelete(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.scrim}>
          <View style={st.sheet}>
            <Text style={st.sheetTitle}>{t('profile.deleteQ')}</Text>
            <Text style={st.sheetText}>{t('profile.deleteMsg')}</Text>
            <Text style={st.sheetLabel}>{t('profile.typeDelete')}</Text>
            <TextInput value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false} placeholder="DELETE"
              placeholderTextColor={T.textFaint} style={st.input} accessibilityLabel={t('profile.typeDelete')} />
            <Button title={t('profile.deleteBtn')} icon="trash-2" variant="danger" onPress={handleDeleteAccount} busy={deleting}
              disabled={typed.trim().toUpperCase() !== 'DELETE'} style={{ marginTop: 14 }} />
            <Button title={t('common.cancel')} variant="outline" onPress={() => { setConfirmDelete(false); setTyped(''); }} disabled={deleting} style={{ marginTop: 10 }} />
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Text style={st.version}>{t('profile.version', { v: Constants.expoConfig?.version || '1.0.0' })}</Text>
    </Screen>
  );
}

const st = StyleSheet.create({
  subLabel: { fontSize: 14, fontWeight: '700', color: T.textMuted, marginTop: 18, marginBottom: 10 },
  menuIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: T.surface, alignItems: 'center', justifyContent: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, gap: 16 },
  switchLabel: { fontSize: 16, fontWeight: '700', color: T.navyDeep },
  deleteBtn: { alignSelf: 'flex-start', marginTop: 6, paddingVertical: 12 },
  scrim: { flex: 1, backgroundColor: T.scrim, justifyContent: 'center', padding: 22 },
  sheet: { backgroundColor: T.bg, borderRadius: 24, padding: 22 },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: T.text, marginBottom: 10 },
  sheetText: { fontSize: 15, color: T.textMuted, lineHeight: 22 },
  sheetLabel: { fontSize: 14, fontWeight: '600', color: T.textMuted, marginTop: 16, marginBottom: 8 },
  input: { height: 52, borderRadius: T.radius, borderWidth: 1, borderColor: T.line, backgroundColor: T.surface, paddingHorizontal: 16, fontSize: 17, fontWeight: '700', color: T.text, letterSpacing: 2 },
  deleteText: { fontSize: 15, fontWeight: '600', color: T.red },
  version: { fontSize: 12, color: T.textFaint, textAlign: 'center', marginTop: 18 },
});
