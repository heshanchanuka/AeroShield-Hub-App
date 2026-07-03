// src/app/(tabs)/index.tsx
//
// Home dashboard — data now sourced from Firestore sensorReadings via
// useCurrentStats() (Firestore onSnapshot replacing the old MQTT connection).

import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { BatteryManagementCard } from '../../components/BatteryManagementCard';
import { ConnectionIndicator } from '../../components/ConnectionIndicator';
import { DustHero } from '../../components/DustHero';
import { FanStatus } from '../../components/FanStatus';
import { FilterHealthCard } from '../../components/FilterHealthCard';
import { GasCard } from '../../components/GasCard';
import { MetricCard } from '../../components/MetricCard';
import { CARD_GAP, COLORS, HORIZONTAL_PADDING, SCREEN_WIDTH } from '../../constants/theme';
import { useCurrentStats } from '../../hooks/useCurrentStats';
import { useFilterHealth } from '../../hooks/useFilterHealth';
import { useHazardNotifications } from '../../hooks/useHazardNotifications';
import { getLastNetwork } from '../../services/wifiNetworkService';
import { useEsp32Status } from '../../hooks/useEsp32Status';
import { estimatePowerWatts } from '../../utils/battery';
import {
  getCo2Severity,
  getCoSeverity,
  getGasSeverityColor,
  getH2Severity,
  getNh3Severity,
} from '../../utils/airQuality';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatLastUpdated(timestamp: Date | null): string {
  if (!timestamp) return 'Awaiting first reading';
  return timestamp.toLocaleString();
}

// Rolling power history for sparkline — maintained in component state
const MAX_POWER_HISTORY = 14;

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function HomeScreen() {
  const { stats, connectionStatus, errorMessage } = useCurrentStats();
  const { filterHealth, refreshWear } = useFilterHealth(stats);
  useHazardNotifications(stats);

  // Power history sparkline — updated whenever fanSpeedPwm changes
  const [powerHistory, setPowerHistory] = useState<number[]>([]);
  const prevPwm = useRef<number>(stats.fan_speed_pwm);

  useEffect(() => {
    const watts = estimatePowerWatts(stats.fan_speed_pwm);
    if (stats.fan_speed_pwm !== prevPwm.current || powerHistory.length === 0) {
      prevPwm.current = stats.fan_speed_pwm;
      setPowerHistory((prev) => {
        const next = [...prev, watts];
        return next.length > MAX_POWER_HISTORY ? next.slice(next.length - MAX_POWER_HISTORY) : next;
      });
    }
  }, [stats.fan_speed_pwm, stats.lastUpdated]);

  // Last-provisioned WiFi SSID (fallback when device_status is unknown)
  const [currentSsid, setCurrentSsid] = useState<string | null>(null);
  const loadWifiInfo = useCallback(async () => {
    const net = await getLastNetwork();
    setCurrentSsid(net?.ssid ?? null);
  }, []);
  useEffect(() => { loadWifiInfo(); }, []);
  useEffect(() => {
    const interval = setInterval(loadWifiInfo, 3000);
    return () => clearInterval(interval);
  }, [loadWifiInfo]);

  const esp32Status = useEsp32Status(stats.lastUpdated);

  const handleWifiPress = () => { router.push('/wifi'); };

  // ── Gas analytics ────────────────────────────────────────────────────────
  // Show pre-filter (inlet) gas readings — represents ambient air quality
  const gases = [
    {
      name: 'Carbon Monoxide', formula: 'CO',
      value: stats.CO_pre, unit: 'ppm',
      severityColor: getGasSeverityColor(getCoSeverity(stats.CO_pre)),
    },
    {
      name: 'Ammonia', formula: 'NH₃',
      value: stats.NH3_pre, unit: 'ppm',
      severityColor: getGasSeverityColor(getNh3Severity(stats.NH3_pre)),
    },
    {
      name: 'Hydrogen', formula: 'H₂',
      value: stats.H2_pre, unit: 'ppm',
      severityColor: getGasSeverityColor(getH2Severity(stats.H2_pre)),
    },
    {
      name: 'LPG', formula: 'LPG',
      value: stats.LPG_pre, unit: 'ppm',
      // LPG danger threshold mirrors CO thresholds for now
      severityColor: getGasSeverityColor(getCoSeverity(stats.LPG_pre / 4)),
    },
  ];

  // Display SSID: prefer the live Firestore field, fall back to AsyncStorage
  const displaySsid = stats.current_wifi_ssid || currentSsid;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ──────────────────────────────────────────────────────── */}
        <View style={styles.header}>
          <View style={styles.titleBlock}>
            <View style={styles.titleRow}>
              <Text style={styles.titleLight}>Aero</Text>
              <Text style={styles.titleBold}>Shield</Text>
              <Text style={styles.titleAccent}> Hub</Text>
            </View>
            <View style={styles.titleUnderline} />
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[
                styles.wifiChip,
                esp32Status === 'online'  && styles.wifiChipOnline,
                esp32Status === 'offline' && styles.wifiChipOffline,
              ]}
              onPress={handleWifiPress}
              activeOpacity={0.75}
            >
              <Ionicons
                name={
                  esp32Status === 'online'  ? 'wifi' :
                  esp32Status === 'offline' ? 'wifi'  :
                  'wifi-outline'
                }
                size={14}
                color={
                  esp32Status === 'online'  ? COLORS.connected :
                  esp32Status === 'offline' ? COLORS.disconnected :
                  COLORS.accent
                }
              />
              <Text
                style={[
                  styles.wifiChipText,
                  esp32Status === 'online'  && styles.wifiChipTextOnline,
                  esp32Status === 'offline' && styles.wifiChipTextOffline,
                  esp32Status === 'unknown' && styles.wifiChipTextEmpty,
                ]}
                numberOfLines={1}
              >
                {esp32Status === 'offline'
                  ? (displaySsid ? `${displaySsid} — Off` : 'Disconnected')
                  : (displaySsid ?? 'WiFi')
                }
              </Text>
            </TouchableOpacity>
            <ConnectionIndicator status={connectionStatus} />
          </View>
        </View>

        {/* ── Banners ──────────────────────────────────────────────────────── */}
        {connectionStatus === 'connecting' && (
          <View style={styles.loadingBanner}>
            <ActivityIndicator size="small" color={COLORS.accent} />
            <Text style={styles.loadingText}>Connecting to Firestore…</Text>
          </View>
        )}
        {errorMessage && (
          <View style={styles.errorBanner}>
            <Ionicons name="warning" size={18} color={COLORS.disconnected} />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}

        {/* ── Air quality hero ─────────────────────────────────────────────── */}
        <DustHero dustIntensity={stats.dust_pre} />

        {/* ── Actuator status ──────────────────────────────────────────────── */}
        <FanStatus fanSpeedPwm={stats.fan_speed_pwm} uvLedIntensity={stats.uv_led_intensity} />

        {/* ── Filter health ────────────────────────────────────────────────── */}
        <FilterHealthCard
          filterHealth={filterHealth}
          cumulativeFanRuntime={stats.cumulative_fan_runtime}
          cumulativeWearUnits={stats.cumulative_wear_units}
          estimatedReplacementDate={stats.estimated_replacement_date}
          onReset={refreshWear}
        />

        {/* ── Smart Battery Management ─────────────────────────────────────── */}
        <Text style={styles.sectionHeading}>Smart Battery Management</Text>
        <BatteryManagementCard
          batteryPercent={stats.battery_percentage}
          batteryVoltage={stats.battery_voltage}
          batteryCurrent={stats.battery_current}
          chargingStatus={stats.charging_status}
          batteryTemperature={stats.battery_temperature}
          batteryHealthPct={stats.battery_health_percentage}
          bmsFaultAlert={stats.bms_fault_alert}
          currentWatts={estimatePowerWatts(stats.fan_speed_pwm)}
          powerHistory={powerHistory}
          fanSpeedPwm={stats.fan_speed_pwm}
        />

        {/* ── Environmental conditions ─────────────────────────────────────── */}
        <Text style={styles.sectionHeading}>Environmental Conditions</Text>
        <View style={styles.gridRow}>
          <MetricCard
            icon={<Ionicons name="thermometer" size={22} color="#f97316" />}
            label="Temperature"
            value={stats.temperature_pre.toFixed(1)}
            unit="°C"
            accentColor="#f97316"
          />
          <MetricCard
            icon={<Ionicons name="water" size={22} color="#38bdf8" />}
            label="Humidity"
            value={stats.humidity_pre.toFixed(1)}
            unit="%"
            accentColor="#38bdf8"
          />
        </View>
        <View style={styles.gridRow}>
          <MetricCard
            icon={<Ionicons name="speedometer" size={22} color="#a78bfa" />}
            label="Pressure"
            value={stats.pressure.toFixed(1)}
            unit="hPa"
            accentColor="#a78bfa"
          />
          <MetricCard
            icon={<Ionicons name="thermometer-outline" size={22} color="#6ee7b7" />}
            label="Temp (Post)"
            value={stats.temperature_post.toFixed(1)}
            unit="°C"
            accentColor="#6ee7b7"
          />
        </View>

        {/* ── Gas analytics ────────────────────────────────────────────────── */}
        <Text style={styles.sectionHeading}>Gas Analytics (Pre-Filter)</Text>
        <View style={styles.gasGrid}>
          {gases.map((gas) => (
            <GasCard
              key={gas.formula}
              name={gas.name}
              formula={gas.formula}
              value={gas.value}
              unit={gas.unit}
              severityColor={gas.severityColor}
            />
          ))}
        </View>

        {/* ── Footer ──────────────────────────────────────────────────────── */}
        <View style={styles.footer}>
          <Ionicons name="time-outline" size={14} color={COLORS.textMuted} />
          <Text style={styles.footerText}>
            Last updated: {formatLastUpdated(stats.lastUpdated)}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  scrollView: { flex: 1 },
  scrollContent: { paddingHorizontal: HORIZONTAL_PADDING, paddingBottom: 24 },
  header: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'flex-start', paddingTop: 8, paddingBottom: 20, gap: 12,
  },
  appTitle: {},                                    // kept for compatibility
  titleBlock: { flex: 1, flexShrink: 1 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'nowrap',
  },
  titleLight:  { fontSize: SCREEN_WIDTH < 360 ? 22 : 26, fontWeight: '300', color: '#94a3b8' },
  titleBold:   { fontSize: SCREEN_WIDTH < 360 ? 22 : 26, fontWeight: '900', color: COLORS.textPrimary },
  titleAccent: { fontSize: SCREEN_WIDTH < 360 ? 22 : 26, fontWeight: '700', color: COLORS.accent },
  titleUnderline: {
    height: 2.5,
    width: 36,
    backgroundColor: COLORS.accent,
    borderRadius: 2,
    marginTop: 6,
    shadowColor: COLORS.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 4,
  },
  loadingBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: COLORS.surface, borderRadius: 12, padding: 12, marginBottom: 16,
  },
  loadingText: { color: COLORS.textSecondary, fontSize: 13 },
  errorBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: '#7f1d1d33', borderRadius: 12, padding: 12,
    marginBottom: 16, borderWidth: 1, borderColor: '#ef444455',
  },
  errorText: { flex: 1, color: '#fca5a5', fontSize: 13 },
  sectionHeading: {
    fontSize: 15, fontWeight: '700', color: COLORS.textSecondary,
    marginBottom: 12, marginTop: 8, textTransform: 'uppercase', letterSpacing: 0.8,
  },
  gridRow: { flexDirection: 'row', gap: CARD_GAP, marginBottom: CARD_GAP + 4 },
  gasGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: CARD_GAP, marginBottom: 16 },
  footer: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 6, paddingTop: 8,
  },
  footerText: { fontSize: 12, color: COLORS.textMuted },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wifiChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: COLORS.accent + '1A', borderWidth: 1,
    borderColor: COLORS.accent + '55', paddingHorizontal: 10,
    paddingVertical: 7, borderRadius: 20, maxWidth: 140,
  },
  wifiChipOnline:  { backgroundColor: COLORS.connected + '1A', borderColor: COLORS.connected + '55' },
  wifiChipOffline: { backgroundColor: COLORS.disconnected + '18', borderColor: COLORS.disconnected + '55' },
  wifiChipText:         { fontSize: 12, fontWeight: '700', color: COLORS.accent, flexShrink: 1 },
  wifiChipTextOnline:   { color: COLORS.connected },
  wifiChipTextOffline:  { color: COLORS.disconnected },
  wifiChipTextEmpty:    { color: COLORS.accent },
});
