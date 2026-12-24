import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, Alert, Switch, TouchableOpacity } from 'react-native';
import { useLang, fmtDay, fmtMonth } from '../i18n';
import '../i18n/strings/announcements';
import { useAuth } from '../context/AuthContext';
import { announcementsAPI, branchesAPI, companyAPI, staffAPI } from '../services/api';
import { can } from '../utils/rights';
import {
  Screen, AppHeader, Card, Button, Field, Select, Chip, SectionTitle, Subtle, Empty, Loading, DateBox, MonthGrid, Icon, T,
  istToday, monthWeeks, shiftMonth,
} from '../ui';

// Announcements: everything sent to me ("Got it" marks it seen). Admins, and managers with the announce right, also
// write new ones (everyone / a branch / a manager's team; admins can mark a holiday and add WhatsApp) and see who
// has seen what they sent.
export default function AnnouncementsScreen({ navigation }) {
  const { t } = useLang();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const canSend = isAdmin || (user?.role === 'manager' && can(user, 'announce'));

  const [data, setData] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [company, setCompany] = useState(null);
  const [groups, setGroups] = useState([{ value: 'all', label: t('announcements.everyone') }]);

  // the form
  const [message, setMessage] = useState('');
  const [who, setWho] = useState('all');
  const [holiday, setHoliday] = useState(false);
  const [holidayDate, setHolidayDate] = useState(null);
  const [pickMonth, setPickMonth] = useState(istToday().slice(0, 7));
  const [picking, setPicking] = useState(false);
  const [whatsapp, setWhatsapp] = useState(false);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await announcementsAPI.list());
    } catch (e) {
      Alert.alert(t('announcements.couldNotLoad'), e.message);
    } finally {
      setRefreshing(false);
    }
  }, [t]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!canSend) return;
    companyAPI.get().then(setCompany).catch(() => {});
    if (!isAdmin) return;
    Promise.all([branchesAPI.list().catch(() => null), staffAPI.list().catch(() => null)]).then(([b, s]) => {
      setGroups([
        { value: 'all', label: t('announcements.everyone') },
        ...(b?.branches || []).map((x) => ({ value: `branch:${x.id}`, label: t('announcements.branchOf', { name: x.name }) })),
        ...(s?.staff || []).filter((x) => x.role === 'manager' && x.active).map((x) => ({ value: `team:${x.id}`, label: t('announcements.teamOf', { name: x.name }) })),
      ]);
    });
  }, [canSend, isAdmin, t]);

  const gotIt = async (a) => {
    setData((d) => ({ ...d, mine: d.mine.map((x) => (x.id === a.id ? { ...x, read: true } : x)) }));
    try { await announcementsAPI.read(a.id); } catch { /* shows as unread again next time */ }
  };

  const waReady = !!company?.whatsappAnnounce;
  const send = () => {
    const text = message.trim();
    if (text.length < 3) return Alert.alert(t('announcements.needMessage'));
    const [audience, audienceId] = isAdmin ? who.split(':') : ['team'];
    if (holiday && audience !== 'all') return Alert.alert(t('announcements.holidayEveryone'));
    if (holiday && !holidayDate) return Alert.alert(t('announcements.holidayDate'));
    Alert.alert(t('announcements.confirmTitle'), t('announcements.confirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('announcements.send'), onPress: async () => {
        setSending(true);
        try {
          const r = await announcementsAPI.send({
            message: text, audience, audienceId: audienceId || null,
            holidayDate: isAdmin && holiday ? holidayDate : null, whatsapp: waReady && whatsapp,
          });
          Alert.alert(r.sentTo === 1 ? t('announcements.sentToOne') : t('announcements.sentTo', { n: r.sentTo }));
          setMessage(''); setHoliday(false); setHolidayDate(null); setWhatsapp(false); setPicking(false);
          load();
        } catch (e) {
          Alert.alert(t('announcements.couldNotSend'), e.message);
        } finally {
          setSending(false);
        }
      } },
    ]);
  };

  const when = (a) => t('announcements.from', { from: a.from || '', date: fmtDay(t, String(a.createdAt).slice(0, 10)) });
  const audienceLabel = (a) => (a.audience === 'all' ? t('announcements.everyone')
    : a.audience === 'branch' ? t('announcements.branchOf', { name: a.audienceName || '' }) : t('announcements.teamOf', { name: a.audienceName || '' }));
  const today = istToday();

  const header = <AppHeader title={t('announcements.title')} subtitle={t('announcements.subtitle')} onBack={() => navigation.goBack()} />;

  return (
    <Screen header={header} refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} keyboard>
      {canSend ? (
        <Card style={{ marginBottom: 24 }}>
          <SectionTitle style={{ marginBottom: 12 }}>{t('announcements.newTitle')}</SectionTitle>
          <Field label={t('announcements.message')} placeholder={t('announcements.messagePh')} value={message}
            onChangeText={setMessage} multiline maxLength={1000} />
          {isAdmin
            ? <Select label={t('announcements.sendTo')} options={groups} value={who} onChange={setWho} />
            : <Subtle style={{ marginBottom: 14 }}>{t('announcements.yourTeam')}</Subtle>}

          {isAdmin ? (
            <>
              <View style={st.switchRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={st.switchLabel}>{t('announcements.markHoliday')}</Text>
                  <Subtle style={{ marginTop: 2 }}>{t('announcements.markHolidayNote')}</Subtle>
                </View>
                <Switch value={holiday} onValueChange={(v) => { setHoliday(v); setPicking(v && !holidayDate); }}
                  trackColor={{ true: T.navy, false: T.line }} thumbColor="#fff" ios_backgroundColor={T.line} />
              </View>
              {holiday ? (
                <View style={{ marginBottom: 12 }}>
                  <DateBox label={t('announcements.holidayDate')} value={holidayDate ? fmtDay(t, holidayDate) : '—'} onPress={() => setPicking(!picking)} />
                  {picking ? (
                    <View style={{ marginTop: 12 }}>
                      <View style={st.monthNav}>
                        <TouchableOpacity onPress={() => setPickMonth(shiftMonth(pickMonth, -1))} disabled={pickMonth <= today.slice(0, 7)} hitSlop={10}
                          style={pickMonth <= today.slice(0, 7) && { opacity: 0.3 }}>
                          <Icon name="chevron-left" size={22} color={T.navyDeep} />
                        </TouchableOpacity>
                        <Text style={st.monthText}>{fmtMonth(t, pickMonth)}</Text>
                        <TouchableOpacity onPress={() => setPickMonth(shiftMonth(pickMonth, 1))} hitSlop={10}>
                          <Icon name="chevron-right" size={22} color={T.navyDeep} />
                        </TouchableOpacity>
                      </View>
                      <MonthGrid weeks={monthWeeks(pickMonth)} selected={holidayDate}
                        onPress={(d) => { if (d < today) return; setHolidayDate(d); setPicking(false); }} />
                    </View>
                  ) : null}
                </View>
              ) : null}
            </>
          ) : null}

          <View style={st.switchRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[st.switchLabel, !waReady && { color: T.textFaint }]}>{t('announcements.whatsapp')}</Text>
              <Subtle style={{ marginTop: 2 }}>{t(waReady ? 'announcements.whatsappCost' : 'announcements.whatsappOff')}</Subtle>
            </View>
            <Switch value={waReady && whatsapp} onValueChange={setWhatsapp} disabled={!waReady}
              trackColor={{ true: T.navy, false: T.line }} thumbColor="#fff" ios_backgroundColor={T.line} />
          </View>

          <Subtle style={{ marginTop: 6, marginBottom: 14 }}>{t('announcements.howSent')}</Subtle>
          <Button title={t('announcements.send')} icon="send" onPress={send} busy={sending} disabled={sending} />
        </Card>
      ) : null}

      <SectionTitle style={{ marginBottom: 12 }}>{t('announcements.forYou')}</SectionTitle>
      {!data ? <Loading /> : !data.mine?.length ? <Empty>{t('announcements.empty')}</Empty> : data.mine.map((a) => (
        <Card key={a.id} tone={a.read ? undefined : 'yellow'} style={{ marginBottom: 12 }}>
          <Text style={st.message}>{a.message}</Text>
          <Subtle style={{ marginTop: 8 }}>{when(a)}</Subtle>
          {a.holidayDate ? <Chip label={t('announcements.holiday', { date: fmtDay(t, a.holidayDate) })} tone="purple" icon="gift" style={st.chip} /> : null}
          {a.read
            ? <View style={st.seenRow}><Icon name="check" size={16} color={T.green} /><Text style={st.seenText}>{t('announcements.seen')}</Text></View>
            : <Button title={t('announcements.gotIt')} icon="check" small onPress={() => gotIt(a)} style={{ marginTop: 12, alignSelf: 'flex-start' }} />}
        </Card>
      ))}

      {canSend && data ? (
        <>
          <SectionTitle style={{ marginTop: 18, marginBottom: 12 }}>{t('announcements.sent')}</SectionTitle>
          {!data.sent?.length ? <Empty>{t('announcements.nothingSent')}</Empty> : data.sent.map((a) => (
            <Card key={a.id} style={{ marginBottom: 12 }}>
              <Text style={st.audience}>{audienceLabel(a)}</Text>
              <Text style={[st.message, { marginTop: 6 }]}>{a.message}</Text>
              <Subtle style={{ marginTop: 8 }}>{when(a)}</Subtle>
              <View style={st.chips}>
                {a.holidayDate ? <Chip label={t('announcements.holiday', { date: fmtDay(t, a.holidayDate) })} tone="purple" icon="gift" /> : null}
                {a.whatsapp ? <Chip label="WhatsApp" tone="green" icon="message-circle" /> : null}
              </View>
              <Text style={[st.seenBy, a.total && a.seen === a.total && { color: T.green }]}>{t('announcements.seenBy', { seen: a.seen, total: a.total })}</Text>
              {a.notSeen?.length ? <Subtle style={{ marginTop: 4 }}>{t('announcements.notSeen', { names: a.notSeen.join(', ') })}</Subtle> : null}
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  message: { fontSize: 16, lineHeight: 22, color: T.text },
  audience: { fontSize: 13, fontWeight: '800', color: T.navyDeep, textTransform: 'uppercase', letterSpacing: 0.5 },
  chip: { marginTop: 10, alignSelf: 'flex-start' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  seenRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  seenText: { fontSize: 14, color: T.green, fontWeight: '600' },
  seenBy: { fontSize: 15, fontWeight: '700', color: T.navyDeep, marginTop: 12 },
  switchRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  switchLabel: { fontSize: 15, fontWeight: '600', color: T.text },
  monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, paddingHorizontal: 4 },
  monthText: { fontSize: 16, fontWeight: '700', color: T.navyDeep },
});
