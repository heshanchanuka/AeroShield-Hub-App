// src/services/exportService.ts
//
// CSV export of sensorReadings history.
// Updated to use the new field names from the unified sensorReadings schema.

import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { HistoryReading } from '../types/history';

function escapeCsvValue(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildHistoryCsv(readings: HistoryReading[]): string {
  const headers = [
    'timestamp',
    'deviceId',
    'dust_pre_ug_m3',
    'dust_post_ug_m3',
    'temperature_pre_C',
    'temperature_post_C',
    'humidity_pre_pct',
    'humidity_post_pct',
    'pressure_hPa',
    'CO_pre_ppm',
    'CO_post_ppm',
    'NH3_pre_ppm',
    'NH3_post_ppm',
    'H2_pre_ppm',
    'H2_post_ppm',
    'LPG_pre_ppm',
    'LPG_post_ppm',
    'battery_percentage',
    'battery_voltage',
    'battery_current',
    'charging_status',
    'fan_speed_pwm',
    'uv_led_intensity',
    'filter_health_percentage',
    'cumulative_fan_runtime_h',
    'cumulative_wear_units',
  ];

  const rows = readings.map((r) => [
    r.timestamp,
    r.deviceId,
    r.dust_pre,
    r.dust_post,
    r.temperature_pre,
    r.temperature_post,
    r.humidity_pre,
    r.humidity_post,
    r.pressure,
    r.CO_pre,
    r.CO_post,
    r.NH3_pre,
    r.NH3_post,
    r.H2_pre,
    r.H2_post,
    r.LPG_pre,
    r.LPG_post,
    r.battery_percentage,
    r.battery_voltage,
    r.battery_current,
    r.charging_status,
    r.fan_speed_pwm,
    r.uv_led_intensity,
    r.filter_health_percentage,
    r.cumulative_fan_runtime,
    r.cumulative_wear_units,
  ]);

  return [headers.join(','), ...rows.map((row) => row.map(escapeCsvValue).join(','))].join('\n');
}

export async function exportHistoryCsv(
  readings: HistoryReading[],
  filenamePrefix = 'aeroshield_sensor_readings',
): Promise<void> {
  if (readings.length === 0) {
    throw new Error('No data available to export for the selected period.');
  }

  const csv = buildHistoryCsv(readings);
  const filename = `${filenamePrefix}_${new Date().toISOString().slice(0, 10)}.csv`;
  const file = new File(Paths.cache, filename);

  file.write(csv);

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Sharing is not available on this device.');
  }

  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/csv',
    dialogTitle: 'Export Sensor Readings',
    UTI: 'public.comma-separated-values-text',
  });
}
