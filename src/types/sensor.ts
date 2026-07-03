// src/types/sensor.ts
//
// Mirrors the Firestore `sensorReadings` document schema exactly.
// Both the live dashboard (Firestore onSnapshot) and historical analytics
// read from the same collection, so one interface covers all use cases.

// ─── Primary interface ────────────────────────────────────────────────────────

export interface SensorReading {
  // ── 1. Identifiers ──────────────────────────────────────────────────────────
  /** Firestore auto-generated document ID */
  id: string;
  deviceId: string;
  /** ISO 8601 UTC string, e.g. "2026-06-25T06:16:56.512Z" */
  timestamp: string;

  // ── 2. Environmental & Gas Sensors ──────────────────────────────────────────
  CO_pre: number;
  CO_post: number;
  H2_pre: number;
  H2_post: number;
  LPG_pre: number;
  LPG_post: number;
  NH3_pre: number;
  NH3_post: number;
  dust_pre: number;
  dust_post: number;
  temperature_pre: number;
  temperature_post: number;
  humidity_pre: number;
  humidity_post: number;
  pressure: number;

  // ── 3. Smart Battery Management (BMS) ───────────────────────────────────────
  battery_percentage: number;
  battery_voltage: number;
  /** Negative = discharging, positive = charging */
  battery_current: number;
  /** "Charging" | "Discharging" | "Full" */
  charging_status: string;
  battery_temperature: number;
  battery_health_percentage: number;
  /** "Normal" when healthy; descriptive fault string otherwise */
  bms_fault_alert: string;

  // ── 4. Actuator & Device Status ─────────────────────────────────────────────
  fan_speed_pwm: number;
  uv_led_intensity: number;
  /** "online" | "offline" */
  device_status: string;
  current_wifi_ssid: string;

  // ── 5. Filter Analytics ──────────────────────────────────────────────────────
  cumulative_fan_runtime: number;
  cumulative_wear_units: number;
  filter_health_percentage: number;
  /** ISO 8601 string — estimated date for next filter replacement */
  estimated_replacement_date: string;

  // ── App-side meta (never stored in Firestore) ────────────────────────────────
  /** Set to new Date() each time a Firestore snapshot is received */
  lastUpdated: Date | null;
}

// ─── Shared status / quality types ────────────────────────────────────────────

export type ConnectionStatus = 'connected' | 'connecting' | 'disconnected';

export type AirQualityLevel = 'Good' | 'Moderate' | 'Poor' | 'Hazardous';

// ─── Defaults ────────────────────────────────────────────────────────────────

export const DEFAULT_READING: SensorReading = {
  id: '',
  deviceId: '',
  timestamp: '',

  CO_pre: 0,
  CO_post: 0,
  H2_pre: 0,
  H2_post: 0,
  LPG_pre: 0,
  LPG_post: 0,
  NH3_pre: 0,
  NH3_post: 0,
  dust_pre: 0,
  dust_post: 0,
  temperature_pre: 0,
  temperature_post: 0,
  humidity_pre: 0,
  humidity_post: 0,
  pressure: 0,

  battery_percentage: 0,
  battery_voltage: 0,
  battery_current: 0,
  charging_status: 'Unknown',
  battery_temperature: 0,
  battery_health_percentage: 100,
  bms_fault_alert: 'Normal',

  fan_speed_pwm: 150,
  uv_led_intensity: 0,
  device_status: 'offline',
  current_wifi_ssid: '',

  cumulative_fan_runtime: 0,
  cumulative_wear_units: 0,
  filter_health_percentage: 100,
  estimated_replacement_date: '',

  lastUpdated: null,
};

// ─── Backward-compatibility aliases ──────────────────────────────────────────
// Any file that previously imported AirPurifierStats / DEFAULT_STATS
// continues to compile without changes.

export type AirPurifierStats = SensorReading;
export const DEFAULT_STATS = DEFAULT_READING;
