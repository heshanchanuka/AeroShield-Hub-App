// src/components/FanStatus.tsx
//
// Displays fan speed (PWM) and UV LED intensity from sensorReadings.

import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/theme';
import { mapFanPwmToPercent } from '../utils/airQuality';
import { DashboardCard } from './DashboardCard';

interface FanStatusProps {
  fanSpeedPwm: number;
  uvLedIntensity: number;
}

export function FanStatus({ fanSpeedPwm, uvLedIntensity }: FanStatusProps) {
  const percent = mapFanPwmToPercent(fanSpeedPwm);
  // UV LED intensity range: 0–255; map to percentage
  const uvPercent = Math.round((Math.min(255, Math.max(0, uvLedIntensity)) / 255) * 100);
  const uvColor = uvLedIntensity > 0 ? '#a78bfa' : COLORS.textMuted;

  return (
    <DashboardCard style={styles.fanCard}>
      <View style={styles.fanHeader}>
        <View style={styles.fanIconWrap}>
          <MaterialCommunityIcons name="fan" size={28} color={COLORS.accent} />
        </View>
        <View style={styles.fanHeaderText}>
          <Text style={styles.sectionTitle}>Actuator Status</Text>
          <Text style={styles.fanSubtitle}>Fan PWM · UV-C LED intensity</Text>
        </View>
      </View>

      {/* ── Fan metrics ──────────────────────────────────────────────────── */}
      <View style={styles.metricsRow}>
        <View style={styles.metric}>
          <Text style={styles.metricLabel}>PWM Value</Text>
          <Text style={styles.metricValue}>{fanSpeedPwm}</Text>
          <Text style={styles.metricRange}>Range: 150 – 255</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.metric}>
          <Text style={styles.metricLabel}>Fan Speed</Text>
          <Text style={[styles.metricValue, { color: COLORS.accent }]}>{percent}%</Text>
          <Text style={styles.metricRange}>0% idle · 100% max</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.metric}>
          <Text style={styles.metricLabel}>UV-C LED</Text>
          <Text style={[styles.metricValue, { color: uvColor }]}>{uvPercent}%</Text>
          <Text style={styles.metricRange}>Intensity 0–255</Text>
        </View>
      </View>

      {/* ── Fan progress bar ─────────────────────────────────────────────── */}
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${percent}%` }]} />
      </View>

      {/* ── UV LED progress bar ──────────────────────────────────────────── */}
      {uvLedIntensity > 0 && (
        <>
          <View style={styles.uvLabel}>
            <Ionicons name="flash" size={11} color={uvColor} />
            <Text style={[styles.uvLabelText, { color: uvColor }]}>UV-C Sterilisation Active</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${uvPercent}%`, backgroundColor: uvColor }]} />
          </View>
        </>
      )}
    </DashboardCard>
  );
}

const styles = StyleSheet.create({
  fanCard: { marginBottom: 16 },
  fanHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  fanIconWrap: {
    width: 48, height: 48, borderRadius: 12,
    backgroundColor: `${COLORS.accent}22`,
    alignItems: 'center', justifyContent: 'center',
  },
  fanHeaderText: { flex: 1 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  fanSubtitle: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },

  metricsRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  metric: { flex: 1, alignItems: 'center' },
  metricLabel: { fontSize: 12, color: COLORS.textMuted, marginBottom: 4 },
  metricValue: { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  metricRange: { fontSize: 10, color: COLORS.textMuted, marginTop: 4, textAlign: 'center' },
  divider: { width: 1, height: 48, backgroundColor: COLORS.border, marginHorizontal: 4 },

  progressTrack: {
    height: 8, backgroundColor: COLORS.surfaceElevated,
    borderRadius: 4, overflow: 'hidden', marginBottom: 6,
  },
  progressFill: { height: '100%', backgroundColor: COLORS.accent, borderRadius: 4 },

  uvLabel: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4, marginTop: 4 },
  uvLabelText: { fontSize: 11, fontWeight: '600' },
});
