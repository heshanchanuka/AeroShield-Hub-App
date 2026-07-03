// src/types/history.ts
//
// The `sensorReadings` collection serves both live and historical data.
// HistoryReading is a type alias for SensorReading — they are the same document.
// ChartPoint is unchanged.

export type { SensorReading as HistoryReading } from './sensor';

export interface ChartPoint {
  value: number;
  label: string;
  dataPointText?: string;
}
