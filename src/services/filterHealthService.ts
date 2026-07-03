import AsyncStorage from '@react-native-async-storage/async-storage';
import { FILTER_MAX_WEAR } from '../constants/theme';
import { getDustAirQualityLevel } from '../utils/airQuality';

const FILTER_WEAR_KEY = '@aeroshield/filter_wear';
const FILTER_LAST_TS_KEY = '@aeroshield/filter_last_ts';

export interface FilterHealthState {
  wearScore: number;
  healthPercent: number;
  needsMaintenance: boolean;
}

export function computeHealthFromWear(wearScore: number): FilterHealthState {
  const healthPercent = Math.max(0, Math.min(100, 100 - (wearScore / FILTER_MAX_WEAR) * 100));
  return {
    wearScore,
    healthPercent: Math.round(healthPercent * 10) / 10,
    needsMaintenance: healthPercent < 10,
  };
}

export async function loadFilterWear(): Promise<number> {
  const stored = await AsyncStorage.getItem(FILTER_WEAR_KEY);
  return stored ? parseFloat(stored) : 0;
}

export async function saveFilterWear(wearScore: number): Promise<void> {
  await AsyncStorage.setItem(FILTER_WEAR_KEY, String(wearScore));
}

export async function loadLastProcessedTimestamp(): Promise<number | null> {
  const stored = await AsyncStorage.getItem(FILTER_LAST_TS_KEY);
  return stored ? parseInt(stored, 10) : null;
}

export async function saveLastProcessedTimestamp(ts: number): Promise<void> {
  await AsyncStorage.setItem(FILTER_LAST_TS_KEY, String(ts));
}

/**
 * Accumulates filter wear as: fan_running_hours × average_dust_load_factor
 * Dust load factor maps AQI level to numeric weight (Good=1 … Hazardous=4).
 */
export function calculateWearDelta(
  fanSpeedPwm: number,
  dustIntensity: number,
  elapsedHours: number,
): number {
  if (fanSpeedPwm <= 150 || elapsedHours <= 0) return 0;

  const aqiLevel = getDustAirQualityLevel(dustIntensity);
  const dustFactor =
    aqiLevel === 'Good' ? 1 : aqiLevel === 'Moderate' ? 2 : aqiLevel === 'Poor' ? 3 : 4;

  const fanFactor = (fanSpeedPwm - 150) / (255 - 150);
  return elapsedHours * dustFactor * (0.5 + fanFactor * 0.5) * 1000;
}

export async function resetFilterWear(): Promise<FilterHealthState> {
  await saveFilterWear(0);
  await saveLastProcessedTimestamp(Date.now());
  return computeHealthFromWear(0);
}
