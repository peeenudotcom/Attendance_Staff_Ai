import React from 'react';
import { View, Text, StyleSheet, Linking } from 'react-native';
import { Screen, AppHeader, Button, Card, Icon, T } from '../ui';
import { useLang } from '../i18n';
import '../i18n/strings/signup';

const SUPPORT_EMAIL = 'support@tarahutaibuilds.com';

/** "Need help signing in?": who adds staff, what to do after a number change, and how owners reach support. */
export default function SignInHelpScreen({ navigation }) {
  const { t } = useLang();
  const rows = [
    ['users', t('signup.helpStaff')],
    ['smartphone', t('signup.helpChanged')],
    ['message-circle', t('signup.helpNoCode')],
    ['life-buoy', t('signup.helpOwner')],
    ['shield', t('signup.helpNever')],
  ];
  return (
    <Screen header={<AppHeader title={t('signup.helpTitle')} onBack={() => navigation.goBack()} compact />}>
      <Card>
        {rows.map(([icon, text], i) => (
          <View key={icon} style={[s.row, i > 0 && s.rowLine]}>
            <View style={s.icon}><Icon name={icon} size={18} color={T.navyDeep} /></View>
            <Text style={s.text}>{text}</Text>
          </View>
        ))}
      </Card>
      <Button title={t('signup.contact')} icon="mail" variant="outline" style={{ marginTop: 18 }}
        onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Haazri sign-in help')}`).catch(() => {})} />
      <Text style={s.email}>{SUPPORT_EMAIL}</Text>
      <Button title={t('signup.create')} icon="briefcase" variant="outline" style={{ marginTop: 18 }} onPress={() => navigation.replace('CreateBusiness')} />
    </Screen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 12 },
  rowLine: { borderTopWidth: 1, borderTopColor: T.line },
  icon: { width: 34, height: 34, borderRadius: 17, backgroundColor: T.yellowSoft, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  text: { flex: 1, fontSize: 15, color: T.text, lineHeight: 21, marginTop: 6 },
  email: { textAlign: 'center', fontSize: 13, color: T.textMuted, marginTop: 8 },
});
