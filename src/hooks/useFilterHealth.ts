// src/hooks/useFilterHealth.ts
//
// Prefers filter analytics values from the live Firestore sensorReadings document
// when available. Falls back to the local AsyncStorage wear accumulator when the
// Firestore value is zero/absent (e.g. before the first document arrives).

import { useEffect, useRef, useState } from 'react';
import {
  calculateWearDelta,
  computeHealthFromWear,
  FilterHealthState,
  loadFilterWear,
  loadLastProcessedTimestamp,
  saveFilterWear,
  saveLastProcessedTimestamp,
} from '../services/filterHealthService';
import { sendMaintenanceAlert } from '../services/notificationService';
import { AirPurifierStats } from '../types/sensor';

export function useFilterHealth(stats: AirPurifierStats) {
  const [filterHealth, setFilterHealth] = useState<FilterHealthState>({
    wearScore: 0,
    healthPercent: 100,
    needsMaintenance: false,
  });
  const maintenanceNotified = useRef(false);

  // ── Firestore-first: use filter_health_percentage from the live document ─────
  useEffect(() => {
    if (stats.filter_health_percentage > 0) {
      setFilterHealth({
        wearScore: stats.cumulative_wear_units,
        healthPercent: stats.filter_health_percentage,
        needsMaintenance: stats.filter_health_percentage < 10,
      });
      return;
    }

    // Fallback: load from AsyncStorage when Firestore value is absent
    let mounted = true;
    async function init() {
      const wear = await loadFilterWear();
      if (mounted) {
        setFilterHealth(computeHealthFromWear(wear));
      }
    }
    init();
    return () => { mounted = false; };
  }, [stats.filter_health_percentage, stats.cumulative_wear_units]);

  // ── Local wear accumulator (fallback only when Firestore data is missing) ────
  useEffect(() => {
    // Skip local accumulation when Firestore is providing real values
    if (stats.filter_health_percentage > 0) return;

    async function updateWear() {
      if (!stats.lastUpdated) return;

      const currentTs = stats.lastUpdated.getTime();
      const lastTs = await loadLastProcessedTimestamp();

      if (lastTs === null) {
        await saveLastProcessedTimestamp(currentTs);
        return;
      }

      if (currentTs <= lastTs) return;

      const elapsedHours = (currentTs - lastTs) / (1000 * 60 * 60);
      const delta = calculateWearDelta(stats.fan_speed_pwm, stats.dust_pre, elapsedHours);

      if (delta > 0) {
        const previousWear = await loadFilterWear();
        const newWear = previousWear + delta;
        await saveFilterWear(newWear);
        await saveLastProcessedTimestamp(currentTs);

        const health = computeHealthFromWear(newWear);
        setFilterHealth(health);

        if (health.needsMaintenance && !maintenanceNotified.current) {
          maintenanceNotified.current = true;
          await sendMaintenanceAlert(health.healthPercent);
        }
      } else {
        await saveLastProcessedTimestamp(currentTs);
      }
    }

    updateWear();
  }, [stats.lastUpdated, stats.fan_speed_pwm, stats.dust_pre, stats.filter_health_percentage]);

  const refreshWear = async () => {
    if (stats.filter_health_percentage > 0) {
      setFilterHealth({
        wearScore: stats.cumulative_wear_units,
        healthPercent: stats.filter_health_percentage,
        needsMaintenance: stats.filter_health_percentage < 10,
      });
      return;
    }
    const wear = await loadFilterWear();
    const health = computeHealthFromWear(wear);
    setFilterHealth(health);
    maintenanceNotified.current = health.needsMaintenance;
  };

  return { filterHealth, refreshWear };
}
