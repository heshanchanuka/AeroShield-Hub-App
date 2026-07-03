// src/app/(tabs)/alerts.tsx
//
// Alert History — reads directly from the `alerts` Firestore collection.
// Real-time listener via onSnapshot — updates instantly when the ESP32
// (or any other source) creates a new alert document.
//
// Firestore document schema (alerts collection):
//   deviceId : string
//   gasType  : string       ("CO" | "H2" | "LPG" | "NH3" | "Dust" | …)
//   value    : number       (measured concentration)
//   level    : "Warning" | "Danger"
//   status   : string       ("active" | "acknowledged" | "resolved")
//   timestamp: string       (ISO 8601)

import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AlertListItem } from '../../components/AlertListItem';
import { COLORS, HORIZONTAL_PADDING } from '../../constants/theme';
import { subscribeToAlerts } from '../../services/firestoreService';
import { PurifierAlert } from '../../types/alert';

type FilterTab = 'all' | 'active' | 'warning' | 'danger';

export default function AlertsScreen() {
  const [allAlerts, setAllAlerts]   = useState<PurifierAlert[]>([]);
  const [loading, setLoading]       = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [filter, setFilter]         = useState<FilterTab>('all');

  // ── Real-time listener ──────────────────────────────────────────────────────
  useEffect(() => {
    setLoading(true);
    setErrorMessage(null);

    const unsubscribe = subscribeToAlerts(
      (data) => {
        setAllAlerts(data);
        setLoading(false);
      },
      (err) => {
        setErrorMessage(err);
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, [refreshKey]);

  // ── Filtered views ──────────────────────────────────────────────────────────
  const filteredAlerts = allAlerts.filter((a) => {
    switch (filter) {
      case 'active':  return a.status === 'active';
      case 'warning': return a.severity === 'Caution';
      case 'danger':  return a.severity === 'Danger';
      default:        return true;
    }
  });

  const dangerCount  = allAlerts.filter((a) => a.severity === 'Danger').length;
  const warningCount = allAlerts.filter((a) => a.severity === 'Caution').length;
  const activeCount  = allAlerts.filter((a) => a.status === 'active').length;

  // ── Filter tabs ─────────────────────────────────────────────────────────────
  const TABS: { key: FilterTab; label: string; count?: number; color?: string }[] = [
    { key: 'all',     label: 'All',     count: allAlerts.length },
    { key: 'active',  label: 'Active',  count: activeCount,  color: COLORS.accent },
    { key: 'warning', label: 'Warning', count: warningCount, color: COLORS.caution },
    { key: 'danger',  label: 'Danger',  count: dangerCount,  color: COLORS.danger },
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Alert History</Text>
          <Text style={styles.subtitle}>
            Real-time from Firestore · {allAlerts.length} alert{allAlerts.length !== 1 ? 's' : ''}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={() => setRefreshKey((k) => k + 1)}
          hitSlop={8}
        >
          <Ionicons name="refresh" size={18} color={COLORS.accent} />
        </TouchableOpacity>
      </View>

      {/* ── Summary badges ─────────────────────────────────────────────────── */}
      <View style={styles.summaryRow}>
        <View style={[styles.summaryBadge, { backgroundColor: '#7f1d1d33', borderColor: COLORS.danger + '55' }]}>
          <Ionicons name="skull-outline" size={14} color={COLORS.danger} />
          <Text style={[styles.summaryCount, { color: COLORS.danger }]}>{dangerCount}</Text>
          <Text style={styles.summaryLabel}>Danger</Text>
        </View>
        <View style={[styles.summaryBadge, { backgroundColor: '#78350f22', borderColor: COLORS.caution + '55' }]}>
          <Ionicons name="warning-outline" size={14} color={COLORS.caution} />
          <Text style={[styles.summaryCount, { color: COLORS.caution }]}>{warningCount}</Text>
          <Text style={styles.summaryLabel}>Warning</Text>
        </View>
        <View style={[styles.summaryBadge, { backgroundColor: COLORS.accent + '15', borderColor: COLORS.accent + '44' }]}>
          <Ionicons name="pulse-outline" size={14} color={COLORS.accent} />
          <Text style={[styles.summaryCount, { color: COLORS.accent }]}>{activeCount}</Text>
          <Text style={styles.summaryLabel}>Active</Text>
        </View>
      </View>

      {/* ── Filter tabs ────────────────────────────────────────────────────── */}
      <View style={styles.filterRow}>
        {TABS.map((tab) => {
          const isActive = filter === tab.key;
          const accent   = tab.color ?? COLORS.textSecondary;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.filterTab, isActive && { backgroundColor: accent + '20', borderColor: accent + '88' }]}
              onPress={() => setFilter(tab.key)}
            >
              <Text style={[styles.filterLabel, { color: isActive ? accent : COLORS.textMuted }]}>
                {tab.label}
              </Text>
              {tab.count !== undefined && tab.count > 0 && (
                <View style={[styles.filterCount, { backgroundColor: isActive ? accent + '30' : COLORS.surfaceElevated }]}>
                  <Text style={[styles.filterCountText, { color: isActive ? accent : COLORS.textMuted }]}>
                    {tab.count}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ── Error banner ───────────────────────────────────────────────────── */}
      {errorMessage && (
        <View style={styles.errorBanner}>
          <Ionicons name="warning" size={16} color={COLORS.danger} />
          <Text style={styles.errorText}>{errorMessage}</Text>
        </View>
      )}

      {/* ── List ───────────────────────────────────────────────────────────── */}
      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={COLORS.accent} />
          <Text style={styles.loadingText}>Connecting to alerts stream…</Text>
        </View>
      ) : (
        <FlatList
          data={filteredAlerts}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <AlertListItem alert={item} />}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={false}
              onRefresh={() => setRefreshKey((k) => k + 1)}
              tintColor={COLORS.accent}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <View style={styles.emptyIconRing}>
                <Ionicons name="checkmark-circle-outline" size={42} color={COLORS.connected} />
              </View>
              <Text style={styles.emptyTitle}>
                {filter === 'all' ? 'No Alerts' : `No ${filter.charAt(0).toUpperCase() + filter.slice(1)} Alerts`}
              </Text>
              <Text style={styles.emptyText}>
                {filter === 'all'
                  ? 'No alert documents found in the alerts collection. The air purifier is operating normally.'
                  : `No alerts matching the "${filter}" filter. Try switching to "All".`}
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },

  // Header
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
    paddingHorizontal: HORIZONTAL_PADDING, paddingTop: 8, paddingBottom: 4, gap: 12,
  },
  title:    { fontSize: 28, fontWeight: '800', color: COLORS.textPrimary },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 4 },
  refreshBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: COLORS.border + '55',
  },

  // Summary badges
  summaryRow: {
    flexDirection: 'row', gap: 8,
    paddingHorizontal: HORIZONTAL_PADDING, paddingVertical: 10,
  },
  summaryBadge: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 4, paddingVertical: 8, borderRadius: 12,
    borderWidth: 1,
  },
  summaryCount: { fontSize: 15, fontWeight: '800' },
  summaryLabel: { fontSize: 11, color: COLORS.textMuted, fontWeight: '600' },

  // Filter tabs
  filterRow: {
    flexDirection: 'row', gap: 6,
    paddingHorizontal: HORIZONTAL_PADDING, paddingBottom: 12,
  },
  filterTab: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 4, paddingVertical: 7, borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1, borderColor: COLORS.border + '44',
  },
  filterLabel:    { fontSize: 12, fontWeight: '700' },
  filterCount:    { borderRadius: 8, paddingHorizontal: 5, paddingVertical: 1 },
  filterCountText:{ fontSize: 10, fontWeight: '700' },

  // Error
  errorBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#7f1d1d33', borderRadius: 10, padding: 10,
    marginHorizontal: HORIZONTAL_PADDING, marginBottom: 8,
    borderWidth: 1, borderColor: '#ef444455',
  },
  errorText: { flex: 1, color: '#fca5a5', fontSize: 12 },

  // Loading / List
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loadingText: { color: COLORS.textSecondary, fontSize: 13 },
  listContent: { paddingHorizontal: HORIZONTAL_PADDING, paddingBottom: 24 },

  // Empty state
  emptyWrap:    { alignItems: 'center', paddingTop: 60, paddingHorizontal: 24, gap: 12 },
  emptyIconRing:{
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: COLORS.connected + '15',
    borderWidth: 1, borderColor: COLORS.connected + '33',
    alignItems: 'center', justifyContent: 'center',
  },
  emptyTitle:  { color: COLORS.textPrimary, fontSize: 18, fontWeight: '800' },
  emptyText:   { color: COLORS.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 20 },
});
