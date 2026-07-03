// src/utils/battery.ts
//
// Pure utility functions for the Smart Battery Management card.
//
// Power model:
//   The ESP32 does not publish live current-draw data, so power is estimated
//   from the fan PWM value.  When firmware support is added later the
//   estimatePowerWatts() function is the only place that needs to change.
//
//   Fan PWM range : 150 (min / idle) → 255 (full)
//   Fan motor     : 0 W at PWM 150 → 12 W at PWM 255  (12 V supply assumed)
//   System idle   : 2 W  (ESP32 + sensors + peripherals baseline)
//   Total         : idle + fan contribution

const FAN_PWM_MIN = 150;
const FAN_PWM_MAX = 255;
const FAN_PEAK_WATTS = 12; // motor draw at 100 % PWM
const SYSTEM_IDLE_WATTS = 2; // baseline board + sensors

// ─── Power estimation ─────────────────────────────────────────────────────────

/** Returns estimated system power draw in watts based on current fan PWM. */
export function estimatePowerWatts(fanSpeedPwm: number): number {
  const clamped = Math.min(FAN_PWM_MAX, Math.max(FAN_PWM_MIN, fanSpeedPwm));
  const fanPercent = (clamped - FAN_PWM_MIN) / (FAN_PWM_MAX - FAN_PWM_MIN);
  const fanPower = fanPercent * FAN_PEAK_WATTS;
  return Math.round((SYSTEM_IDLE_WATTS + fanPower) * 10) / 10;
}

// ─── Voltage approximation ────────────────────────────────────────────────────

/**
 * Approximates battery terminal voltage from a percentage.
 * Uses a simple LiPo-like linear mapping: 3.0 V (0 %) → 4.2 V (100 %).
 */
export function estimateVoltage(percent: number): number {
  const voltage = 3.0 + (Math.max(0, Math.min(100, percent)) / 100) * 1.2;
  return Math.round(voltage * 100) / 100;
}

// ─── Color & status helpers ───────────────────────────────────────────────────

/** Returns the appropriate accent color for a given battery percentage. */
export function getBatteryColor(percent: number): string {
  if (percent >= 75) return '#22c55e'; // green   — Optimal
  if (percent >= 50) return '#84cc16'; // lime    — Good
  if (percent >= 25) return '#f97316'; // orange  — Low
  return '#ef4444';                    // red     — Critical
}

/** Returns a human-readable status label for a given battery percentage. */
export function getBatteryStatus(percent: number): 'Optimal' | 'Good' | 'Low' | 'Critical' {
  if (percent >= 75) return 'Optimal';
  if (percent >= 50) return 'Good';
  if (percent >= 25) return 'Low';
  return 'Critical';
}

/**
 * Returns an Ionicons battery icon name appropriate for the given percentage.
 * Values must match names exported by @expo/vector-icons Ionicons set.
 */
export type BatteryIconName =
  | 'battery-full'
  | 'battery-half'
  | 'battery-dead';

export function getBatteryIconName(percent: number): BatteryIconName {
  if (percent >= 50) return 'battery-full';
  if (percent >= 20) return 'battery-half';
  return 'battery-dead';
}
