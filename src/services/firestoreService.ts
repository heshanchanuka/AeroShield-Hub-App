// src/services/firestoreService.ts
//
// Unified Firestore service for the `sensorReadings` and `alerts` collections.
//
// Architecture:
//  - subscribeToLatestReading() — real-time onSnapshot listener for the live dashboard.
//    It listens to the single latest document (ordered by timestamp desc, limit 1).
//    Every time the ESP32 writes a new document the snapshot fires and the UI updates.
//  - fetchReadingsForDate / fetchReadingsForRange / fetchLastWeekReadings — one-shot
//    getDocs queries for the historical analytics page.
//  - fetchRecentReadingsForAlerts — fetches the last N documents so the Alerts tab
//    can derive alert events from threshold checks client-side.
//
// Note on timestamp ordering:
//  Documents store `timestamp` as an ISO 8601 UTC string (e.g. "2026-06-25T06:16:56.512Z").
//  ISO strings in UTC are lexicographically sortable, so string range queries work correctly.

import {
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { db, SENSOR_READINGS_COLLECTION } from '../config/firebase';
import { SensorReading } from '../types/sensor';
import { PurifierAlert, AlertSeverity, FirestoreAlert, mapFirestoreAlert } from '../types/alert';

const ALERTS_COLLECTION = 'alerts';

// ─── Document parser ──────────────────────────────────────────────────────────

function num(v: unknown, fallback = 0): number {
  return typeof v === 'number' ? v : fallback;
}

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

export function parseSensorDoc(
  id: string,
  data: Record<string, unknown>,
): SensorReading {
  return {
    id,
    deviceId: str(data.deviceId),
    timestamp: str(data.timestamp),

    CO_pre:           num(data.CO_pre),
    CO_post:          num(data.CO_post),
    H2_pre:           num(data.H2_pre),
    H2_post:          num(data.H2_post),
    LPG_pre:          num(data.LPG_pre),
    LPG_post:         num(data.LPG_post),
    NH3_pre:          num(data.NH3_pre),
    NH3_post:         num(data.NH3_post),
    dust_pre:         num(data.dust_pre),
    dust_post:        num(data.dust_post),
    temperature_pre:  num(data.temperature_pre),
    temperature_post: num(data.temperature_post),
    humidity_pre:     num(data.humidity_pre),
    humidity_post:    num(data.humidity_post),
    pressure:         num(data.pressure),

    battery_percentage:      num(data.battery_percentage),
    battery_voltage:         num(data.battery_voltage),
    battery_current:         num(data.battery_current),
    charging_status:         str(data.charging_status, 'Unknown'),
    battery_temperature:     num(data.battery_temperature),
    battery_health_percentage: num(data.battery_health_percentage, 100),
    bms_fault_alert:         str(data.bms_fault_alert, 'Normal'),

    fan_speed_pwm:      num(data.fan_speed_pwm, 150),
    uv_led_intensity:   num(data.uv_led_intensity),
    device_status:      str(data.device_status, 'offline'),
    current_wifi_ssid:  str(data.current_wifi_ssid),

    cumulative_fan_runtime:    num(data.cumulative_fan_runtime),
    cumulative_wear_units:     num(data.cumulative_wear_units),
    filter_health_percentage:  num(data.filter_health_percentage, 100),
    estimated_replacement_date: str(data.estimated_replacement_date),

    lastUpdated: new Date(),
  };
}

// ─── Real-time subscription ───────────────────────────────────────────────────

/**
 * Attaches a Firestore onSnapshot listener to the latest sensorReadings document.
 *
 * Every time the ESP32 writes a new document (at whatever frequency is configured)
 * Firestore delivers the snapshot and `onData` is called — effectively replacing
 * the previous MQTT WebSocket connection for the live dashboard.
 *
 * @returns An unsubscribe function — call it in the useEffect cleanup.
 */
export function subscribeToLatestReading(
  onData: (reading: SensorReading) => void,
  onError: (message: string) => void,
): () => void {
  const q = query(
    collection(db, SENSOR_READINGS_COLLECTION),
    orderBy('timestamp', 'desc'),
    limit(1),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      if (!snapshot.empty) {
        const docSnap = snapshot.docs[0];
        onData(parseSensorDoc(docSnap.id, docSnap.data() as Record<string, unknown>));
      }
    },
    (error) => {
      onError(`Firestore error: ${error.message}`);
    },
  );
}

// ─── ISO date helpers ─────────────────────────────────────────────────────────

function startOfDayIso(date: Date): string {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function endOfDayIso(date: Date): string {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d.toISOString();
}

// ─── Historical queries ───────────────────────────────────────────────────────

export async function fetchReadingsForDate(date: Date): Promise<SensorReading[]> {
  const q = query(
    collection(db, SENSOR_READINGS_COLLECTION),
    where('timestamp', '>=', startOfDayIso(date)),
    where('timestamp', '<=', endOfDayIso(date)),
    orderBy('timestamp', 'asc'),
  );

  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) =>
    parseSensorDoc(d.id, d.data() as Record<string, unknown>),
  );
}

export async function fetchReadingsForRange(
  startDate: Date,
  endDate: Date,
): Promise<SensorReading[]> {
  const q = query(
    collection(db, SENSOR_READINGS_COLLECTION),
    where('timestamp', '>=', startOfDayIso(startDate)),
    where('timestamp', '<=', endOfDayIso(endDate)),
    orderBy('timestamp', 'asc'),
  );

  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) =>
    parseSensorDoc(d.id, d.data() as Record<string, unknown>),
  );
}

export async function fetchLastWeekReadings(): Promise<SensorReading[]> {
  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - 7);
  return fetchReadingsForRange(startDate, endDate);
}

/**
 * Fetches the most recent `count` documents — used by the Alerts tab
 * to derive alert events from threshold checks client-side.
 * Results are ordered newest-first.
 */
export async function fetchRecentReadingsForAlerts(
  count = 50,
): Promise<SensorReading[]> {
  const q = query(
    collection(db, SENSOR_READINGS_COLLECTION),
    orderBy('timestamp', 'desc'),
    limit(count),
  );

  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) =>
    parseSensorDoc(d.id, d.data() as Record<string, unknown>),
  );
}

// ─── Alert derivation ─────────────────────────────────────────────────────────

interface ThresholdRule {
  field: keyof SensorReading;
  label: string;
  danger: number;
  caution: number;
  unit: string;
}

const GAS_RULES: ThresholdRule[] = [
  { field: 'CO_pre',  label: 'Carbon Monoxide (CO)',  danger: 35,   caution: 9,   unit: 'ppm' },
  { field: 'NH3_pre', label: 'Ammonia (NH₃)',         danger: 50,   caution: 25,  unit: 'ppm' },
  { field: 'H2_pre',  label: 'Hydrogen (H₂)',         danger: 500,  caution: 100, unit: 'ppm' },
  { field: 'LPG_pre', label: 'LPG',                   danger: 1000, caution: 500, unit: 'ppm' },
  { field: 'dust_pre',label: 'Dust Intensity',         danger: 150,  caution: 75,  unit: 'µg/m³' },
];

/**
 * Converts an array of SensorReading documents into PurifierAlert items
 * by scanning each document against threshold rules.
 * One alert is generated per violated rule per document.
 */
export function deriveAlertsFromReadings(readings: SensorReading[]): PurifierAlert[] {
  const alerts: PurifierAlert[] = [];

  readings.forEach((r) => {
    // ── Gas / dust threshold alerts ──────────────────────────────────────────
    GAS_RULES.forEach((rule) => {
      const value = r[rule.field] as number;
      let severity: AlertSeverity | null = null;

      if (value >= rule.danger) severity = 'Danger';
      else if (value >= rule.caution) severity = 'Caution';

      if (severity) {
        alerts.push({
          id: `${r.id}-${rule.field}`,
          timestamp: r.timestamp,
          gasType: rule.label,
          severity,
          message: `${rule.label} level of ${value.toFixed(2)} ${rule.unit} detected (pre-filter). Threshold: ${severity === 'Danger' ? rule.danger : rule.caution} ${rule.unit}.`,
        });
      }
    });

    // ── BMS fault alert ──────────────────────────────────────────────────────
    if (r.bms_fault_alert && r.bms_fault_alert !== 'Normal') {
      alerts.push({
        id: `${r.id}-bms`,
        timestamp: r.timestamp,
        gasType: 'BMS Fault',
        severity: 'Danger',
        message: `Battery management system fault: ${r.bms_fault_alert}`,
      });
    }

    // ── Low battery caution ──────────────────────────────────────────────────
    if (r.battery_percentage > 0 && r.battery_percentage < 10) {
      alerts.push({
        id: `${r.id}-batt`,
        timestamp: r.timestamp,
        gasType: 'Low Battery',
        severity: 'Caution',
        message: `Battery level critically low at ${r.battery_percentage.toFixed(1)}%. Device may shut down soon.`,
      });
    }
  });

  // Sort newest-first (ISO strings are lexicographically comparable)
  return alerts.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

// ─── Real alerts collection ───────────────────────────────────────────────────

/**
 * Parses a raw Firestore `alerts` document into a typed FirestoreAlert.
 */
function parseAlertDoc(
  id: string,
  data: Record<string, unknown>,
): FirestoreAlert {
  return {
    id,
    deviceId: str(data.deviceId),
    gasType:  str(data.gasType),
    value:    num(data.value),
    level:    (data.level === 'Danger' ? 'Danger' : 'Warning') as 'Warning' | 'Danger',
    status:   str(data.status, 'active'),
    timestamp: str(data.timestamp),
    createdAt: str(data.createdAt),
  };
}

/**
 * Attaches a real-time onSnapshot listener to the `alerts` collection.
 * Delivers alerts ordered newest-first.
 *
 * @param count   Max documents to stream (default 100)
 * @returns Unsubscribe function
 */
export function subscribeToAlerts(
  onData: (alerts: PurifierAlert[]) => void,
  onError: (message: string) => void,
  count = 100,
): () => void {
  const q = query(
    collection(db, ALERTS_COLLECTION),
    orderBy('timestamp', 'desc'),
    limit(count),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const alerts = snapshot.docs
        .map((d) => parseAlertDoc(d.id, d.data() as Record<string, unknown>))
        .map(mapFirestoreAlert);
      onData(alerts);
    },
    (error) => {
      onError(`Alerts error: ${error.message}`);
    },
  );
}

/**
 * One-shot fetch from the `alerts` collection.
 * Useful for export / reporting.
 */
export async function fetchAlerts(count = 100): Promise<PurifierAlert[]> {
  const q = query(
    collection(db, ALERTS_COLLECTION),
    orderBy('timestamp', 'desc'),
    limit(count),
  );
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map((d) => parseAlertDoc(d.id, d.data() as Record<string, unknown>))
    .map(mapFirestoreAlert);
}

// ─── Chart label helper ───────────────────────────────────────────────────────

/**
 * Formats an ISO timestamp string for chart axis labels.
 * Shows HH:MM for the first, last, and every ~5th point to avoid crowding.
 */
export function formatTimeLabel(
  isoString: string,
  index: number,
  total: number,
): string {
  if (
    total <= 6 ||
    index === 0 ||
    index === total - 1 ||
    index % Math.ceil(total / 5) === 0
  ) {
    try {
      return new Date(isoString).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  }
  return '';
}
