import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet, Switch, Alert, TouchableOpacity } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../i18n';
import '../i18n/strings/staff';
import { staffAPI, branchesAPI } from '../services/api';
import { Screen, AppHeader, Avatar, Chip, Button, ListRow, Empty, Loading, Icon, BranchPicker, T } from '../ui';

import { can } from '../utils/rights';
// Admins: the company's staff. Tap someone to see or change their details; "+ Add" for a new person.
export default function StaffListScreen({ navigation, route }) {
  const { user } = useAuth();
  const { t } = useLang();
  const [showOff, setShowOff] = useState(false);
  const [list, setList] = useState(null);
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [branches, setBranches] = useState([]);
  const [branch, setBranch] = useState(''); // '' = everyone, 'none' = no branch

  const load = useCallback(async () => {
    try {
      setList((await staffAPI.list(showOff)).staff || []);
      branchesAPI.list().then((r) => setBranches(r.branches || [])).catch(() => {});
    } catch (e) {
      Alert.alert(t('staff.couldNotLoadStaff'), e.message);
      setList((l) => l || []);
    } finally {
      setRefreshing(false);
    }
  }, [showOff, t]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => navigation.addListener('focus', load), [navigation, load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const known = branches.some((b) => b.id === branch);
    const inBranch = (s) => !branch || (branch === 'none' ? !s.branchId : !known || s.branchId === branch);
    const mine = list && list.filter(inBranch);
    if (!mine || !q) return mine;
    const digits = q.replace(/\D/g, '');
    return mine.filter((s) => (s.name || '').toLowerCase().includes(q)
      || (s.designation || '').toLowerCase().includes(q)
      || (s.department || '').toLowerCase().includes(q)
      || (digits.length > 0 && (s.phone || '').replace(/\D/g, '').includes(digits)));
  }, [list, query, branch, branches]);
  const branchName = (id) => branches.find((b) => b.id === id)?.name;

  const header = (
    <AppHeader
      title={t('staff.title')}
      subtitle={t('staff.subtitle')}
      avatarName={user?.name || ''}
      onAvatarPress={() => navigation.navigate('Profile')}
      onBack={route?.name === 'StaffList' ? () => navigation.goBack() : undefined}
      right={can(user, 'staff') ? <Button title={t('common.add')} icon="plus" variant="accent" small onPress={() => navigation.navigate('AddStaff', { branches, branchId: branch && branch !== 'none' ? branch : null })} /> : null}
    >
      <View style={st.search}>
        <Icon name="search" size={19} color={T.onNavyMuted} />
        <TextInput
          style={st.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder={t('staff.searchPlaceholder')}
          placeholderTextColor={T.onNavyMuted}
          autoCorrect={false}
          returnKeyType="search"
        />
        {query ? (
          <TouchableOpacity onPress={() => setQuery('')} hitSlop={10} accessibilityLabel={t('common.close')}>
            <Icon name="x" size={18} color={T.onNavyMuted} />
          </TouchableOpacity>
        ) : null}
      </View>
    </AppHeader>
  );

  return (
    <Screen header={header} refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }}>
      <BranchPicker branches={branches} value={branch} onChange={setBranch} style={{ marginBottom: 12 }} />
      {!shown ? <Loading /> : shown.length === 0 ? (
        <Empty>{query.trim() ? t('staff.noMatch', { q: query.trim() }) : branch && list?.length ? t('staff.noOneInBranch') : t('staff.noStaff')}</Empty>
      ) : shown.map((s) => (
        <View key={s.id} style={{ opacity: s.active ? 1 : 0.6 }}>
          <ListRow
            left={<Avatar name={s.name || ''} size={40} uri={s.photoUrl} />}
            title={s.name}
            subtitle={[s.designation, s.department, branch ? null : branchName(s.branchId)].filter(Boolean).join(' · ') || s.phone}
            right={!s.active
              ? <Chip label={t('staff.off')} tone="red" />
              : s.noAttendance ? <Chip label={t('staff.noAttendanceChip')} tone="grey" />
              : <Chip label={t(`common.${s.role === 'admin' || s.role === 'manager' ? s.role : 'staff'}`)} tone={s.role === 'staff' ? 'grey' : 'yellow'} />}
            onPress={() => navigation.navigate('AddStaff', { staff: s, branches })}
          />
        </View>
      ))}
      <View style={st.offRow}>
        <Text style={st.offText}>{t('staff.showOff')}</Text>
        <Switch value={showOff} onValueChange={setShowOff} trackColor={{ true: T.navy, false: T.line }} thumbColor="#fff" ios_backgroundColor={T.line} />
      </View>
    </Screen>
  );
}

const st = StyleSheet.create({
  search: {
    flexDirection: 'row', alignItems: 'center', borderRadius: 30, borderWidth: 1, borderColor: T.onNavyLine,
    backgroundColor: T.onNavyGlass, paddingHorizontal: 18, height: 56,
  },
  searchInput: { flex: 1, color: T.onNavy, fontSize: 15, marginLeft: 12, paddingVertical: 0, height: '100%' },
  offRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 20, marginTop: 4 },
  offText: { flex: 1, fontSize: 15, fontWeight: '700', color: T.navyDeep },
});
