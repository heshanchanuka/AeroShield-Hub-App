// src/components/FilterHealthCard.tsx
//
// Updated to display real filter analytics fields from sensorReadings:
//   filter_health_percentage, cumulative_fan_runtime,
//   cumulative_wear_units, estimated_replacement_date

import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../constants/theme';
import { FilterHealthState, resetFilterWear } from '../services/filterHealthService';
import { DashboardCard } from './DashboardCard';

interface FilterHealthCardProps {
  filterHealth: FilterHealthState;
  /** From sensorReadings.cumulative_fan_runtime (hours) */
  cumulativeFanRuntime?: number;
  /** From sensorReadings.cumulative_wear_units */
  cumulativeWearUnits?: number;
  /** From sensorReadings.estimated_replacement_date (ISO string) */
  estimatedReplacementDate?: string;
  onReset?: () => void;
}

function formatReplacementDate(isoString?: string): string {
  if (!isoString) return '—';
  try {
    return new Date(isoString).toLocaleDateString(undefined, {
      year: 'numeric', month: 'short', day: 'numeric',
    });
  } catch {
    return isoString;
  }
}

export function FilterHealthCard({
  filterHealth,
  cumulativeFanRuntime,
  cumulativeWearUnits,
  estimatedReplacementDate,
  onReset,
}: FilterHealthCardProps) {
  const barColor =
    filterHealth.healthPercent > 50
      ? COLORS.connected
      : filterHealth.healthPercent > 10
        ? COLORS.caution
        : COLORS.danger;

  const handleReset = () => {
    Alert.alert(
      'Reset Filter Health',
      'Confirm that the purifier filter has been replaced or serviced.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          onPress: async () => {
            const state = await resetFilterWear();
            onReset?.();
            Alert.alert('Filter Reset', `Filter health restored to ${state.healthPercent}%.`);
          },
        },
      ],
    );
  };

  const runtimeHours = cumulativeFanRuntime ?? filterHealth.wearScore / 1000;
  const wearUnits    = cumulativeWearUnits  ?? filterHealth.wearScore;

  return (
    <DashboardCard style={styles.card}>
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <View style={styles.header}>
        <View style={styles.iconWrap}>
          <MaterialCommunityIcons name="air-filter" size={24} color={barColor} />
        </View>
        <View style={styles.headerText}>
          <Text style={styles.title}>Filter Health</Text>
          <Text style={styles.subtitle}>Predictive maintenance tracking</Text>
        </View>
        <Text style={[styles.percent, { color: barColor }]}>
          {filterHealth.healthPercent.toFixed(1)}%
        </Text>
      </View>

      {/* ── Progress bar ────────────────────────────────────────────────── */}
      <View style={styles.progressTrack}>
        <View
          style={[styles.progressFill, { width: `${filterHealth.healthPercent}%`, backgroundColor: barColor }]}
        />
      </View>

      {/* ── Stat chips row ──────────────────────────────────────────────── */}
      <View style={styles.statsRow}>
        <View style={styles.statChip}>
          <MaterialCommunityIcons name="clock-outline" size={12} color={COLORS.textMuted} />
          <Text style={styles.statLabel}>Fan Runtime</Text>
          <Text style={styles.statValue}>{runtimeHours.toFixed(1)} h</Text>
        </View>
        <View style={styles.statChip}>
          <MaterialCommunityIcons name="trending-up" size={12} color={COLORS.textMuted} />
          <Text style={styles.statLabel}>Wear Units</Text>
          <Text style={styles.statValue}>{wearUnits.toFixed(0)}</Text>
        </View>
        <View style={styles.statChip}>
          <MaterialCommunityIcons name="calendar-check" size={12} color={COLORS.textMuted} />
          <Text style={styles.statLabel}>Replace By</Text>
          <Text style={styles.statValue}>{formatReplacementDate(estimatedReplacementDate)}</Text>
        </View>
      </View>

      {/* ── Alert / info banner ──────────────────────────────────────────── */}
      {filterHealth.needsMaintenance ? (
        <View style={styles.alertBanner}>
          <MaterialCommunityIcons name="alert" size={18} color={COLORS.danger} />
          <Text style={styles.alertText}>
            Filter health below 10%. Schedule maintenance or replace the filter.
          </Text>
        </View>
      ) : (
        estimatedReplacementDate ? (
          <Text style={styles.helperText}>
            Estimated replacement: {formatReplacementDate(estimatedReplacementDate)}
          </Text>
        ) : (
          <Text style={styles.helperText}>
            Wear: {Math.round(wearUnits).toLocaleString()} units · Fan runtime × dust load
          </Text>
        )
      )}

      {/* ── Reset button ─────────────────────────────────────────────────── */}
      <Pressable style={styles.resetButton} onPress={handleReset}>
        <Text style={styles.resetButtonText}>Mark Filter Serviced</Text>
      </Pressable>
    </DashboardCard>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  iconWrap: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center', justifyContent: 'center',
  },
  headerText: { flex: 1 },
  title: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  subtitle: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  percent: { fontSize: 22, fontWeight: '800' },

  progressTrack: { height: 10, backgroundColor: COLORS.surfaceElevated, borderRadius: 5, overflow: 'hidden', marginBottom: 12 },
  progressFill: { height: '100%', borderRadius: 5 },

  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  statChip: {
    flex: 1, alignItems: 'center', gap: 3,
    backgroundColor: COLORS.surfaceElevated, borderRadius: 8,
    paddingVertical: 8, paddingHorizontal: 6,
    borderWidth: 1, borderColor: COLORS.border + '44',
  },
  statLabel: { fontSize: 9, color: COLORS.textMuted, fontWeight: '600', textAlign: 'center' },
  statValue: { fontSize: 11, color: COLORS.textPrimary, fontWeight: '700', textAlign: 'center' },

  alertBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    marginTop: 2, marginBottom: 10, padding: 10, borderRadius: 10,
    backgroundColor: '#7f1d1d33', borderWidth: 1, borderColor: '#ef444455',
  },
  alertText: { flex: 1, color: '#fca5a5', fontSize: 12, lineHeight: 18 },
  helperText: { marginTop: 2, marginBottom: 10, fontSize: 11, color: COLORS.textMuted },

  resetButton: {
    alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 8, borderWidth: 1, borderColor: COLORS.border,
  },
  resetButtonText: { color: COLORS.accent, fontSize: 12, fontWeight: '600' },
});
