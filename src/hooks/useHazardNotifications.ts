// src/hooks/useHazardNotifications.ts
//
// Watches live sensor readings and fires a local device notification
// whenever a dangerous gas level is detected.
//
// Changes from previous version:
//  - registerForPushNotifications() removed (user_push_tokens collection deleted)
//  - Gas field references updated: stats.co → stats.CO_pre, stats.nh3 → stats.NH3_pre
//  - ensureNotificationChannel() called once on mount for Android channel setup

import { useEffect, useRef } from 'react';
import {
  ensureNotificationChannel,
  isHazardousGasLevel,
  sendLocalHazardAlert,
} from '../services/notificationService';
import { AirPurifierStats } from '../types/sensor';

export function useHazardNotifications(stats: AirPurifierStats) {
  const lastAlertKey = useRef<string | null>(null);

  // Set up Android notification channel once on mount
  useEffect(() => {
    ensureNotificationChannel().catch((error) => {
      console.warn('Notification channel setup failed:', error);
    });
  }, []);

  useEffect(() => {
    const hazard = isHazardousGasLevel(stats);
    if (!hazard.hazardous || !hazard.gasType || !hazard.message) return;

    // Deduplicate: only fire once per unique (gasType, rounded value) combination
    const alertKey = `${hazard.gasType}-${Math.round(stats.NH3_pre)}-${Math.round(stats.CO_pre)}`;
    if (lastAlertKey.current === alertKey) return;

    lastAlertKey.current = alertKey;
    sendLocalHazardAlert(`⚠️ Hazardous ${hazard.gasType} Detected`, hazard.message).catch(
      (error) => console.warn('Local hazard alert failed:', error),
    );
  }, [stats.CO_pre, stats.NH3_pre]);
}
