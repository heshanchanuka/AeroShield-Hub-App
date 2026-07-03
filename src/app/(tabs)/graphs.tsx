// src/app/(tabs)/graphs.tsx
//
// Historical Analytics — Post-filter air quality trends.
//
// Displays ONLY the post-filter readings as requested:
//   ⚗️  Gas Sensors tab: CO_post, H2_post, LPG_post, NH3_post
//   🌫️  Dust tab:        dust_post
//
// Design philosophy (world-class 2024 standards):
//   • Segmented category tabs so charts are not overwhelming
//   • Each gas has its own brand color, icon, and gradient accent
//   • Min / Avg / Max stats row under each chart title
//   • Interactive tooltip on long-press
//   • Gradient-filled area chart for premium depth
//   • Smooth date-picker card with range mode toggle
//   • CSV export accessible from the header

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { LineChart } from 'react-native-gifted-charts';
import { COLORS, HORIZONTAL_PADDING, SCREEN_WIDTH } from '../../constants/theme';
import { exportHistoryCsv } from '../../services/exportService';
import {
  fetchReadingsForDate,
  fetchReadingsForRange,
  fetchLastWeekReadings,
  formatTimeLabel,
} from '../../services/firestoreService';
import { HistoryReading, ChartPoint } from '../../types/history';

// ─── Gas definitions ──────────────────────────────────────────────────────────

type GasField   = 'CO_post' | 'H2_post' | 'LPG_post' | 'NH3_post';
type DustField  = 'dust_post';
type ChartField = GasField | DustField;

interface GasDef {
  field:    ChartField;
  label:    string;
  symbol:   string;
  unit:     string;
  color:    string;
  iconName: string;
  gradientTop: string;
  gradientBot: string;
  thresholdWarning: number;
  thresholdDanger:  number;
}

const GAS_SENSORS: GasDef[] = [
  {
    field: 'CO_post',  label: 'Carbon Monoxide', symbol: 'CO',
    unit: 'ppm', color: '#38bdf8',
    iconName: 'cloud-outline',
    gradientTop: '#0c4a6e', gradientBot: '#0369a1',
    thresholdWarning: 9,  thresholdDanger: 35,
  },
  {
    field: 'H2_post',  label: 'Hydrogen',        symbol: 'H₂',
    unit: 'ppm', color: '#a78bfa',
    iconName: 'flask-outline',
    gradientTop: '#2e1065', gradientBot: '#5b21b6',
    thresholdWarning: 100, thresholdDanger: 500,
  },
  {
    field: 'LPG_post', label: 'LPG Gas',          symbol: 'LPG',
    unit: 'ppm', color: '#fb923c',
    iconName: 'flame-outline',
    gradientTop: '#431407', gradientBot: '#9a3412',
    thresholdWarning: 500, thresholdDanger: 1000,
  },
  {
    field: 'NH3_post', label: 'Ammonia',           symbol: 'NH₃',
    unit: 'ppm', color: '#4ade80',
    iconName: 'leaf-outline',
    gradientTop: '#052e16', gradientBot: '#15803d',
    thresholdWarning: 25,  thresholdDanger: 50,
  },
];

const DUST_DEF: GasDef = {
  field: 'dust_post', label: 'Dust Intensity', symbol: 'PM',
  unit: 'µg/m³', color: '#67e8f9',
  iconName: 'partly-sunny-outline',
  gradientTop: '#083344', gradientBot: '#0e7490',
  thresholdWarning: 75,  thresholdDanger: 150,
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toChartPoints(readings: HistoryReading[], field: ChartField): ChartPoint[] {
  return readings.map((r, i) => ({
    value: (r[field] as number) ?? 0,
    label: formatTimeLabel(r.timestamp, i, readings.length),
    dataPointText: ((r[field] as number) ?? 0).toFixed(1),
  }));
}

function calcStats(points: ChartPoint[]) {
  if (points.length === 0) return { min: 0, avg: 0, max: 0, latest: 0 };
  const vals = points.map((p) => p.value);
  const min  = Math.min(...vals);
  const max  = Math.max(...vals);
  const avg  = vals.reduce((a, b) => a + b, 0) / vals.length;
  return { min, avg, max, latest: vals[vals.length - 1] };
}

function formatDate(d: Date) {
  return d.toLocaleDateString(undefined, {
    weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
  });
}

// ─── Chart card ───────────────────────────────────────────────────────────────

function AnalyticsChartCard({
  def,
  points,
}: {
  def:    GasDef;
  points: ChartPoint[];
}) {
  const { min, avg, max, latest } = calcStats(points);
  const chartW = SCREEN_WIDTH - HORIZONTAL_PADDING * 2 - 8;

  // Safety check for max value
  const yMax = points.length > 0 ? Math.max(...points.map(p => p.value)) * 1.2 : 10;

  // Threshold color for the latest value
  const latestColor =
    latest >= def.thresholdDanger  ? COLORS.danger  :
    latest >= def.thresholdWarning ? COLORS.caution  :
    def.color;

  return (
    <View style={cardStyles.card}>
      {/* Colored left accent stripe */}
      <View style={[cardStyles.accentStripe, { backgroundColor: def.color }]} />

      <View style={cardStyles.inner}>
        {/* ── Top row: icon + label + latest value ───────────────────── */}
        <View style={cardStyles.topRow}>
          <LinearGradient
            colors={[def.gradientTop, def.gradientBot]}
            style={cardStyles.iconBox}
          >
            <Ionicons name={def.iconName as any} size={18} color={def.color} />
          </LinearGradient>

          <View style={{ flex: 1 }}>
            <Text style={cardStyles.gasLabel}>{def.label}</Text>
            <Text style={cardStyles.gasSymbol}>{def.symbol} · Post-Filter</Text>
          </View>

          <View style={cardStyles.latestWrap}>
            <Text style={[cardStyles.latestValue, { color: latestColor }]}>
              {latest.toFixed(2)}
            </Text>
            <Text style={cardStyles.latestUnit}>{def.unit}</Text>
          </View>
        </View>

        {/* ── Stats row ──────────────────────────────────────────────── */}
        <View style={cardStyles.statsRow}>
          {[
            { label: 'MIN', value: min },
            { label: 'AVG', value: avg },
            { label: 'MAX', value: max },
          ].map((s) => (
            <View key={s.label} style={cardStyles.statItem}>
              <Text style={cardStyles.statLabel}>{s.label}</Text>
              <Text style={[cardStyles.statValue, { color: def.color }]}>
                {s.value.toFixed(2)}
              </Text>
              <Text style={cardStyles.statUnit}>{def.unit}</Text>
            </View>
          ))}
        </View>

        {/* ── Chart ──────────────────────────────────────────────────── */}
        {points.length === 0 ? (
          <View style={cardStyles.emptyChart}>
            <Ionicons name="bar-chart-outline" size={28} color={COLORS.textMuted} />
            <Text style={cardStyles.emptyText}>No readings for this period</Text>
          </View>
        ) : (
          <LineChart
            data={points}
            width={chartW}
            height={160}
            color={def.color}
            thickness={2.5}
            hideRules={false}
            rulesColor={COLORS.border + '44'}
            rulesType="dashed"
            yAxisColor="transparent"
            xAxisColor={COLORS.border + '44'}
            yAxisTextStyle={cardStyles.axisText}
            xAxisLabelTextStyle={cardStyles.axisText}
            backgroundColor="transparent"
            areaChart
            startFillColor={def.color + '55'}
            endFillColor={def.color + '05'}
            startOpacity={0.4}
            endOpacity={0.0}
            spacing={Math.max(20, (chartW - 40) / Math.max(points.length - 1, 1))}
            initialSpacing={10}
            endSpacing={10}
            maxValue={yMax}
            curved
            isAnimated
            animationDuration={700}
            pointerConfig={{
              pointerStripColor: def.color + 'aa',
              pointerColor: def.color,
              radius: 6,
              pointerStripWidth: 1,
              pointerLabelWidth: 100,
              pointerLabelHeight: 38,
              activatePointersOnLongPress: true,
              pointerLabelComponent: (items: { value: number }[]) => (
                <View style={[cardStyles.tooltip, { borderColor: def.color + '66' }]}>
                  <Text style={[cardStyles.tooltipVal, { color: def.color }]}>
                    {items[0]?.value?.toFixed(2)}
                  </Text>
                  <Text style={cardStyles.tooltipUnit}>{def.unit}</Text>
                </View>
              ),
            }}
          />
        )}
      </View>
    </View>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    marginBottom: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border + '33',
    // Shadow
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 5,
  },
  accentStripe: { width: 4, borderRadius: 0 },
  inner: { flex: 1, padding: 14, paddingLeft: 12 },

  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  iconBox: {
    width: 38, height: 38, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  gasLabel:  { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  gasSymbol: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },

  latestWrap: { alignItems: 'flex-end' },
  latestValue: { fontSize: 20, fontWeight: '900', letterSpacing: -0.5 },
  latestUnit:  { fontSize: 10, color: COLORS.textMuted, fontWeight: '600', marginTop: 2 },

  statsRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.background,
    borderRadius: 12, padding: 10,
    marginBottom: 12, gap: 0,
  },
  statItem:  { flex: 1, alignItems: 'center' },
  statLabel: { fontSize: 9, fontWeight: '700', color: COLORS.textMuted, letterSpacing: 1, marginBottom: 3 },
  statValue: { fontSize: 14, fontWeight: '800' },
  statUnit:  { fontSize: 9, color: COLORS.textMuted, marginTop: 1 },

  emptyChart: { alignItems: 'center', paddingVertical: 30, gap: 8 },
  emptyText:  { color: COLORS.textMuted, fontSize: 12 },

  axisText: { color: COLORS.textMuted, fontSize: 9 },
  tooltip: {
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: 8, paddingVertical: 5,
    borderRadius: 8, borderWidth: 1,
    alignItems: 'center',
  },
  tooltipVal:  { fontSize: 13, fontWeight: '800' },
  tooltipUnit: { fontSize: 9, color: COLORS.textMuted },
});

// ─── Main screen ──────────────────────────────────────────────────────────────

type Tab = 'gas' | 'dust';

export default function GraphsScreen() {
  const [activeTab, setActiveTab]         = useState<Tab>('gas');
  const [selectedDate, setSelectedDate]   = useState(new Date());
  const [rangeEndDate, setRangeEndDate]   = useState(new Date());
  const [useRange, setUseRange]           = useState(false);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker]     = useState(false);
  const [readings, setReadings]           = useState<HistoryReading[]>([]);
  const [loading, setLoading]             = useState(true);
  const [exporting, setExporting]         = useState(false);
  const [errorMessage, setErrorMessage]   = useState<string | null>(null);

  // Tab slide indicator animation
  const tabSlide = useRef(new Animated.Value(0)).current;
  const tabW = (SCREEN_WIDTH - HORIZONTAL_PADDING * 2 - 8) / 2;

  useEffect(() => {
    Animated.spring(tabSlide, {
      toValue: activeTab === 'gas' ? 0 : tabW,
      useNativeDriver: true,
      tension: 80, friction: 10,
    }).start();
  }, [activeTab]);

  // ── Data loading ───────────────────────────────────────────────────────────
  const loadHistory = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = useRange
        ? await fetchReadingsForRange(selectedDate, rangeEndDate)
        : await fetchReadingsForDate(selectedDate);
      setReadings(data);
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : 'Failed to load data.');
      setReadings([]);
    } finally {
      setLoading(false);
    }
  }, [selectedDate, rangeEndDate, useRange]);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  // ── Chart data ─────────────────────────────────────────────────────────────
  const gasChartData = useMemo(
    () => GAS_SENSORS.map((def) => ({ def, points: toChartPoints(readings, def.field) })),
    [readings],
  );
  const dustChartData = useMemo(
    () => toChartPoints(readings, DUST_DEF.field),
    [readings],
  );

  // ── Date pickers ───────────────────────────────────────────────────────────
  const onStartChange = (_: DateTimePickerEvent, date?: Date) => {
    setShowStartPicker(Platform.OS === 'ios');
    if (date) setSelectedDate(date);
  };
  const onEndChange = (_: DateTimePickerEvent, date?: Date) => {
    setShowEndPicker(Platform.OS === 'ios');
    if (date) setRangeEndDate(date);
  };

  const handleExport = async () => {
    setExporting(true);
    try { await exportHistoryCsv(await fetchLastWeekReadings()); } catch { /* ignore */ }
    finally { setExporting(false); }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ──────────────────────────────────────────────────────── */}
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Analytics</Text>
            <Text style={styles.subtitle}>Post-filter air quality trends</Text>
          </View>
          <TouchableOpacity
            style={[styles.exportBtn, exporting && { opacity: 0.6 }]}
            onPress={handleExport}
            disabled={exporting}
          >
            {exporting
              ? <ActivityIndicator size="small" color={COLORS.accent} />
              : <Ionicons name="download-outline" size={18} color={COLORS.accent} />
            }
          </TouchableOpacity>
        </View>

        {/* ── Date selector card ───────────────────────────────────────────── */}
        <View style={styles.dateCard}>
          <View style={styles.dateCardTop}>
            <Ionicons name="calendar-outline" size={16} color={COLORS.accent} />
            <Text style={styles.dateCardTitle}>
              {useRange
                ? `${formatDate(selectedDate)} → ${formatDate(rangeEndDate)}`
                : formatDate(selectedDate)}
            </Text>
            <View style={styles.rangeRow}>
              <Text style={styles.rangeLabel}>Range</Text>
              <Switch
                value={useRange}
                onValueChange={setUseRange}
                trackColor={{ false: COLORS.border, true: COLORS.accent + '88' }}
                thumbColor={useRange ? COLORS.accent : COLORS.textMuted}
                style={{ transform: [{ scale: 0.8 }] }}
              />
            </View>
          </View>

          <View style={styles.dateActions}>
            <Pressable
              style={styles.dateBtn}
              onPress={() => setShowStartPicker(true)}
            >
              <Ionicons name="calendar" size={14} color={COLORS.textSecondary} />
              <Text style={styles.dateBtnText}>
                {useRange ? 'From' : 'Date'}: {selectedDate.toLocaleDateString()}
              </Text>
            </Pressable>

            {useRange && (
              <Pressable
                style={styles.dateBtn}
                onPress={() => setShowEndPicker(true)}
              >
                <Ionicons name="calendar" size={14} color={COLORS.textSecondary} />
                <Text style={styles.dateBtnText}>
                  To: {rangeEndDate.toLocaleDateString()}
                </Text>
              </Pressable>
            )}

            <Pressable style={styles.refreshBtn} onPress={loadHistory}>
              <Ionicons name="refresh" size={14} color={COLORS.accent} />
              <Text style={[styles.dateBtnText, { color: COLORS.accent }]}>Refresh</Text>
            </Pressable>
          </View>

          {showStartPicker && (
            <DateTimePicker
              value={selectedDate}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              maximumDate={new Date()}
              onChange={onStartChange}
            />
          )}
          {showEndPicker && (
            <DateTimePicker
              value={rangeEndDate}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              maximumDate={new Date()}
              minimumDate={selectedDate}
              onChange={onEndChange}
            />
          )}
        </View>

        {/* ── Error ───────────────────────────────────────────────────────── */}
        {errorMessage && (
          <View style={styles.errorBanner}>
            <Ionicons name="warning" size={14} color={COLORS.danger} />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}

        {/* ── Segment tabs ────────────────────────────────────────────────── */}
        <View style={styles.segmentWrap}>
          <Animated.View
            style={[
              styles.segmentIndicator,
              { width: tabW, transform: [{ translateX: tabSlide }] },
            ]}
          />
          <TouchableOpacity
            style={[styles.segmentBtn, { width: tabW }]}
            onPress={() => setActiveTab('gas')}
          >
            <Ionicons
              name="flask-outline"
              size={14}
              color={activeTab === 'gas' ? COLORS.accent : COLORS.textMuted}
            />
            <Text style={[styles.segmentLabel, activeTab === 'gas' && styles.segmentLabelActive]}>
              Gas Sensors
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segmentBtn, { width: tabW }]}
            onPress={() => setActiveTab('dust')}
          >
            <Ionicons
              name="partly-sunny-outline"
              size={14}
              color={activeTab === 'dust' ? COLORS.accent : COLORS.textMuted}
            />
            <Text style={[styles.segmentLabel, activeTab === 'dust' && styles.segmentLabelActive]}>
              Dust
            </Text>
          </TouchableOpacity>
        </View>

        {/* ── Reading count ───────────────────────────────────────────────── */}
        {!loading && (
          <Text style={styles.readingCount}>
            {readings.length} reading{readings.length !== 1 ? 's' : ''} found
          </Text>
        )}

        {/* ── Charts ──────────────────────────────────────────────────────── */}
        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={COLORS.accent} />
            <Text style={styles.loadingText}>Loading sensor history…</Text>
          </View>
        ) : (
          <>
            {activeTab === 'gas' && gasChartData.map(({ def, points }) => (
              <AnalyticsChartCard key={def.field} def={def} points={points} />
            ))}
            {activeTab === 'dust' && (
              <AnalyticsChartCard def={DUST_DEF} points={dustChartData} />
            )}
          </>
        )}

        {/* ── Export reminder ─────────────────────────────────────────────── */}
        <Pressable
          style={[styles.exportFull, exporting && { opacity: 0.6 }]}
          onPress={handleExport}
          disabled={exporting}
        >
          {exporting
            ? <ActivityIndicator size="small" color={COLORS.textSecondary} />
            : <Ionicons name="download-outline" size={16} color={COLORS.textSecondary} />
          }
          <Text style={styles.exportFullText}>Export Last 7 Days as CSV</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Screen styles ────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  content:  { paddingHorizontal: HORIZONTAL_PADDING, paddingBottom: 32 },

  // Header
  headerRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'flex-start', paddingTop: 8, paddingBottom: 12,
  },
  title:    { fontSize: 28, fontWeight: '900', color: COLORS.textPrimary, letterSpacing: -0.5 },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 3 },
  exportBtn: {
    width: 38, height: 38, borderRadius: 12,
    backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: COLORS.border + '55',
  },

  // Date card
  dateCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16, padding: 14, marginBottom: 14,
    borderWidth: 1, borderColor: COLORS.border + '33',
  },
  dateCardTop: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10,
  },
  dateCardTitle: { flex: 1, fontSize: 13, fontWeight: '600', color: COLORS.textPrimary },
  rangeRow:  { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rangeLabel:{ fontSize: 11, color: COLORS.textMuted, fontWeight: '600' },
  dateActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dateBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: COLORS.background, borderRadius: 10,
    paddingHorizontal: 10, paddingVertical: 7,
    borderWidth: 1, borderColor: COLORS.border + '44',
  },
  dateBtnText: { fontSize: 12, color: COLORS.textSecondary, fontWeight: '500' },
  refreshBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: COLORS.accent + '15', borderRadius: 10,
    paddingHorizontal: 10, paddingVertical: 7,
    borderWidth: 1, borderColor: COLORS.accent + '33',
  },

  // Error
  errorBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#7f1d1d33', borderRadius: 10, padding: 10,
    marginBottom: 10, borderWidth: 1, borderColor: '#ef444455',
  },
  errorText: { flex: 1, color: '#fca5a5', fontSize: 12 },

  // Segment tabs
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 14, padding: 4, marginBottom: 6,
    borderWidth: 1, borderColor: COLORS.border + '33',
    position: 'relative', overflow: 'hidden',
  },
  segmentIndicator: {
    position: 'absolute', top: 4, bottom: 4, left: 4,
    backgroundColor: COLORS.accent + '20',
    borderRadius: 10,
    borderWidth: 1, borderColor: COLORS.accent + '55',
  },
  segmentBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, paddingVertical: 10,
  },
  segmentLabel: {
    fontSize: 13, fontWeight: '700', color: COLORS.textMuted,
  },
  segmentLabelActive: { color: COLORS.accent },

  // Reading count
  readingCount: {
    fontSize: 11, color: COLORS.textMuted, textAlign: 'right',
    marginBottom: 8, fontWeight: '600',
  },

  // Loading
  loadingWrap: { alignItems: 'center', paddingVertical: 60, gap: 12 },
  loadingText: { color: COLORS.textSecondary, fontSize: 13 },

  // Export footer
  exportFull: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, marginTop: 4, paddingVertical: 14, borderRadius: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1, borderColor: COLORS.border + '44',
  },
  exportFullText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
});
