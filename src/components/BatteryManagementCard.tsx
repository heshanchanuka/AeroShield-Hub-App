// src/components/BatteryManagementCard.tsx
//
// Smart Battery Management card — now driven by real BMS fields from Firestore.
//
// Props map directly to sensorReadings document fields:
//   batteryPercent        ← battery_percentage
//   batteryVoltage        ← battery_voltage
//   batteryCurrent        ← battery_current  (negative = discharging)
//   chargingStatus        ← charging_status  ("Charging"|"Discharging"|"Full")
//   batteryTemperature    ← battery_temperature
//   batteryHealthPct      ← battery_health_percentage
//   bmsFaultAlert         ← bms_fault_alert  ("Normal" = healthy)
//   currentWatts          ← computed from fan_speed_pwm via estimatePowerWatts()
//   powerHistory          ← rolling in-memory sparkline (kept for visual richness)
//   fanSpeedPwm           ← fan_speed_pwm

import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS, SCREEN_WIDTH } from '../constants/theme';
import { DashboardCard } from './DashboardCard';
import {
  getBatteryColor,
  getBatteryIconName,
  getBatteryStatus,
  estimatePowerWatts,
} from '../utils/battery';

// ─── Types ────────────────────────────────────────────────────────────────────

interface BatteryManagementCardProps {
  batteryPercent: number;
  batteryVoltage: number;
  batteryCurrent: number;
  chargingStatus: string;
  batteryTemperature: number;
  batteryHealthPct: number;
  bmsFaultAlert: string;
  currentWatts: number;
  powerHistory: number[];
  fanSpeedPwm: number;
}

// ─── Sparkline ────────────────────────────────────────────────────────────────

function PowerSparkline({ history }: { history: number[] }) {
  if (history.length < 2) return null;
  const MAX_WATTS = 14;
  const BAR_MAX_HEIGHT = 36;

  return (
    <View style={spark.container}>
      {history.map((w, i) => {
        const isLatest = i === history.length - 1;
        const heightRatio = Math.max(0.1, w / MAX_WATTS);
        return (
          <View
            key={i}
            style={[
              spark.bar,
              {
                height: heightRatio * BAR_MAX_HEIGHT,
                backgroundColor: isLatest ? '#f59e0b' : '#f59e0b44',
                borderRadius: isLatest ? 3 : 2,
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const spark = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 40 },
  bar: { width: SCREEN_WIDTH < 360 ? 6 : 7, minHeight: 4 },
});

// ─── Main component ───────────────────────────────────────────────────────────

export function BatteryManagementCard({
  batteryPercent,
  batteryVoltage,
  batteryCurrent,
  chargingStatus,
  batteryTemperature,
  batteryHealthPct,
  bmsFaultAlert,
  currentWatts,
  powerHistory,
  fanSpeedPwm,
}: BatteryManagementCardProps) {
  const fillAnim = useRef(new Animated.Value(batteryPercent)).current;

  const batteryColor  = getBatteryColor(batteryPercent);
  const batteryStatus = getBatteryStatus(batteryPercent);
  const batteryIcon   = getBatteryIconName(batteryPercent);
  const hasFault      = bmsFaultAlert !== 'Normal' && bmsFaultAlert !== '';
  const isTempHigh    = batteryTemperature > 45;

  useEffect(() => {
    Animated.timing(fillAnim, {
      toValue: batteryPercent,
      duration: 900,
      useNativeDriver: false,
    }).start();
  }, [batteryPercent, fillAnim]);

  const fillWidthPercent = fillAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  const idleWatts     = estimatePowerWatts(150);
  const fanBoostWatts = Math.max(0, currentWatts - idleWatts);
  const fanIsBooted   = fanSpeedPwm > 150;

  // Charging status badge colour
  const chargingColor =
    chargingStatus === 'Charging' ? '#22c55e' :
    chargingStatus === 'Full'     ? '#38bdf8' :
    '#f59e0b';

  return (
    <DashboardCard style={styles.card}>

      {/* ── BMS Fault Banner ─────────────────────────────────────────────── */}
      {hasFault && (
        <View style={styles.faultBanner}>
          <Ionicons name="warning" size={16} color={COLORS.danger} />
          <Text style={styles.faultText}>BMS Fault: {bmsFaultAlert}</Text>
        </View>
      )}

      {/* ── Header ───────────────────────────────────────────────────────── */}
      <View style={styles.header}>
        <View style={[styles.iconWrap, { backgroundColor: `${batteryColor}22` }]}>
          <Ionicons name={batteryIcon} size={26} color={batteryColor} />
        </View>
        <View style={styles.headerText}>
          <Text style={styles.title}>Smart Battery</Text>
          <Text style={styles.subtitle}>Real-time BMS monitoring</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: `${batteryColor}1A`, borderColor: `${batteryColor}55` }]}>
          <View style={[styles.statusDot, { backgroundColor: batteryColor }]} />
          <Text style={[styles.statusText, { color: batteryColor }]}>{batteryStatus}</Text>
        </View>
      </View>

      <View style={styles.divider} />

      {/* ── Battery Capacity ─────────────────────────────────────────────── */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>BATTERY CAPACITY</Text>

        <View style={styles.capacityRow}>
          {/* Percentage + voltage + current */}
          <View style={styles.capacityLeft}>
            <Text style={[styles.percentValue, { color: batteryColor }]}>
              {batteryPercent.toFixed(0)}
              <Text style={styles.percentSign}>%</Text>
            </Text>
            <View style={styles.voltageRow}>
              <MaterialCommunityIcons name="lightning-bolt" size={13} color={COLORS.textMuted} />
              <Text style={styles.voltageLabel}>{batteryVoltage.toFixed(2)} V</Text>
              <Text style={styles.voltageSeparator}>·</Text>
              <Text style={[styles.voltageLabel, { color: batteryCurrent < 0 ? '#f59e0b' : '#22c55e' }]}>
                {batteryCurrent > 0 ? '+' : ''}{batteryCurrent.toFixed(2)} A
              </Text>
            </View>
          </View>

          {/* Battery body shape */}
          <View style={styles.batteryShapeWrap}>
            <View style={styles.batteryBody}>
              <Animated.View style={[styles.batteryFill, { width: fillWidthPercent, backgroundColor: batteryColor }]} />
              <View pointerEvents="none" style={styles.segmentsOverlay}>
                {[25, 50, 75].map((pct) => (
                  <View key={pct} style={[styles.segment, { left: `${pct}%` as any }]} />
                ))}
              </View>
            </View>
            <View style={[styles.batteryTip, { backgroundColor: batteryColor }]} />
          </View>
        </View>

        {/* Progress bar */}
        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressFill, { width: fillWidthPercent, backgroundColor: batteryColor }]} />
          {[25, 50, 75].map((pct) => (
            <View key={pct} style={[styles.tickMark, { left: `${pct}%` as any }]} />
          ))}
        </View>
        <View style={styles.progressLabels}>
          <Text style={styles.progressLabel}>0%</Text>
          <Text style={[styles.progressLabel, { color: '#f97316' }]}>25%</Text>
          <Text style={[styles.progressLabel, { color: '#84cc16' }]}>50%</Text>
          <Text style={[styles.progressLabel, { color: '#22c55e' }]}>75%</Text>
          <Text style={styles.progressLabel}>100%</Text>
        </View>
      </View>

      <View style={styles.divider} />

      {/* ── BMS Stats Row ────────────────────────────────────────────────── */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>BMS DETAILS</Text>
        <View style={styles.bmsRow}>
          {/* Charging status */}
          <View style={[styles.bmsChip, { borderColor: `${chargingColor}55`, backgroundColor: `${chargingColor}11` }]}>
            <Ionicons
              name={chargingStatus === 'Charging' ? 'battery-charging' : chargingStatus === 'Full' ? 'battery-full' : 'battery-half'}
              size={13}
              color={chargingColor}
            />
            <Text style={[styles.bmsChipText, { color: chargingColor }]}>{chargingStatus}</Text>
          </View>
          {/* Battery temperature */}
          <View style={[styles.bmsChip, isTempHigh && styles.bmsChipWarn]}>
            <MaterialCommunityIcons name="thermometer" size={13} color={isTempHigh ? COLORS.caution : COLORS.textMuted} />
            <Text style={[styles.bmsChipText, isTempHigh && { color: COLORS.caution }]}>
              {batteryTemperature.toFixed(1)}°C
            </Text>
          </View>
          {/* Health */}
          <View style={styles.bmsChip}>
            <MaterialCommunityIcons name="heart-pulse" size={13} color={COLORS.textMuted} />
            <Text style={styles.bmsChipText}>Health {batteryHealthPct.toFixed(0)}%</Text>
          </View>
        </View>
      </View>

      <View style={styles.divider} />

      {/* ── Live Power Consumption ───────────────────────────────────────── */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>LIVE POWER CONSUMPTION</Text>

        <View style={styles.powerRow}>
          <View style={styles.powerLeft}>
            <View style={styles.powerValueRow}>
              <MaterialCommunityIcons name="lightning-bolt" size={22} color="#f59e0b" />
              <Text style={styles.powerValue}>{currentWatts.toFixed(1)}</Text>
              <Text style={styles.powerUnit}>W</Text>
            </View>
            {fanIsBooted ? (
              <View style={styles.powerNoteRow}>
                <Ionicons name="arrow-up" size={11} color="#f59e0b" />
                <Text style={styles.powerNote}>Fan boost +{fanBoostWatts.toFixed(1)} W</Text>
              </View>
            ) : (
              <Text style={styles.powerNote}>Fan at idle · min draw</Text>
            )}
          </View>
          <PowerSparkline history={powerHistory} />
        </View>

        {/* Breakdown */}
        <View style={styles.breakdownRow}>
          <View style={styles.breakdownChip}>
            <MaterialCommunityIcons name="chip" size={12} color={COLORS.textMuted} />
            <Text style={styles.breakdownLabel}>System idle</Text>
            <Text style={styles.breakdownValue}>{idleWatts.toFixed(1)} W</Text>
          </View>
          <View style={[styles.breakdownChip, fanIsBooted && styles.breakdownChipActive]}>
            <MaterialCommunityIcons name="fan" size={12} color={fanIsBooted ? '#f59e0b' : COLORS.textMuted} />
            <Text style={[styles.breakdownLabel, fanIsBooted && { color: '#f59e0b' }]}>Fan motor</Text>
            <Text style={[styles.breakdownValue, fanIsBooted && { color: '#f59e0b' }]}>+{fanBoostWatts.toFixed(1)} W</Text>
          </View>
        </View>

        <View style={styles.estimatedRow}>
          <Ionicons name="information-circle-outline" size={12} color={COLORS.textMuted} />
          <Text style={styles.estimatedText}>Estimated · reflects fan PWM in real-time</Text>
        </View>
      </View>
    </DashboardCard>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  card: { marginBottom: 16, padding: 0, overflow: 'hidden' },

  faultBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#7f1d1d44', paddingHorizontal: 16, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: '#ef444433',
  },
  faultText: { flex: 1, color: '#fca5a5', fontSize: 12, fontWeight: '600' },

  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14,
  },
  iconWrap: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  headerText: { flex: 1 },
  title: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  subtitle: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  statusBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 9, paddingVertical: 5, borderRadius: 20, borderWidth: 1,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11, fontWeight: '700' },

  divider: { height: 1, backgroundColor: COLORS.border + '33' },

  section: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14 },
  sectionLabel: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted, letterSpacing: 1.1, marginBottom: 12 },

  capacityRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 14 },
  capacityLeft: { alignItems: 'flex-start' },
  percentValue: { fontSize: 44, fontWeight: '800', lineHeight: 48, letterSpacing: -1 },
  percentSign: { fontSize: 22, fontWeight: '700' },
  voltageRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  voltageLabel: { fontSize: 12, color: COLORS.textMuted },
  voltageSeparator: { fontSize: 12, color: COLORS.textMuted },

  batteryShapeWrap: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  batteryBody: {
    flex: 1, height: 32, borderRadius: 6,
    backgroundColor: COLORS.surfaceElevated, borderWidth: 1.5,
    borderColor: COLORS.border, overflow: 'hidden', position: 'relative',
  },
  batteryFill: { height: '100%', borderRadius: 4 },
  segmentsOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: 'row' },
  segment: { position: 'absolute', top: 4, bottom: 4, width: 1.5, backgroundColor: COLORS.background + 'CC' },
  batteryTip: { width: 5, height: 14, borderTopRightRadius: 3, borderBottomRightRadius: 3, marginLeft: -1 },

  progressTrack: { height: 6, backgroundColor: COLORS.surfaceElevated, borderRadius: 3, overflow: 'visible', position: 'relative' },
  progressFill: { height: '100%', borderRadius: 3 },
  tickMark: { position: 'absolute', top: -2, width: 1, height: 10, backgroundColor: COLORS.background },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  progressLabel: { fontSize: 9, color: COLORS.textMuted, fontWeight: '600' },

  // BMS stats
  bmsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bmsChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: COLORS.surfaceElevated, borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 7,
    borderWidth: 1, borderColor: COLORS.border + '55',
  },
  bmsChipWarn: { backgroundColor: '#78350f22', borderColor: '#f97316AA' },
  bmsChipText: { fontSize: 11, color: COLORS.textMuted, fontWeight: '600' },

  // Power
  powerRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 12 },
  powerLeft: { flex: 1, gap: 4 },
  powerValueRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  powerValue: { fontSize: 40, fontWeight: '800', color: COLORS.textPrimary, lineHeight: 44, letterSpacing: -1 },
  powerUnit: { fontSize: 18, fontWeight: '700', color: COLORS.textSecondary, marginBottom: 4 },
  powerNoteRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  powerNote: { fontSize: 12, color: COLORS.textMuted },

  breakdownRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  breakdownChip: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: COLORS.surfaceElevated, borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 7,
    borderWidth: 1, borderColor: COLORS.border + '55',
  },
  breakdownChipActive: { backgroundColor: '#f59e0b11', borderColor: '#f59e0b44' },
  breakdownLabel: { flex: 1, fontSize: 11, color: COLORS.textMuted },
  breakdownValue: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary },

  estimatedRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  estimatedText: { fontSize: 11, color: COLORS.textMuted, fontStyle: 'italic' },
});
