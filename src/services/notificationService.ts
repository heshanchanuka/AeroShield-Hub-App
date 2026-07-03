// src/services/notificationService.ts
//
// Push notification helpers for local hazard and maintenance alerts.
//
// NOTE: The `user_push_tokens` Firestore collection has been removed.
// Device token registration (registerForPushNotifications) is no longer
// performed — all notification delivery is local-only via expo-notifications.

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { getCoSeverity, getNh3Severity } from '../utils/airQuality';
import { AirPurifierStats } from '../types/sensor';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

// ─── Android notification channel ────────────────────────────────────────────

export async function ensureNotificationChannel(): Promise<void> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('hazard-alerts', {
      name: 'Hazard Alerts',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#ef4444',
    });
  }
}

// ─── Gas hazard detection ──────────────────────────────────────────────────────

export function isHazardousGasLevel(stats: AirPurifierStats): {
  hazardous: boolean;
  gasType?: 'NH3' | 'CO';
  message?: string;
} {
  // Uses pre-filter readings (NH3_pre, CO_pre) — inlet air quality
  const nh3Severity = getNh3Severity(stats.NH3_pre);
  const coSeverity = getCoSeverity(stats.CO_pre);

  if (nh3Severity === 'danger') {
    return {
      hazardous: true,
      gasType: 'NH3',
      message: `Hazardous ammonia level detected: ${stats.NH3_pre.toFixed(1)} ppm`,
    };
  }

  if (coSeverity === 'danger') {
    return {
      hazardous: true,
      gasType: 'CO',
      message: `Hazardous carbon monoxide level detected: ${stats.CO_pre.toFixed(1)} ppm`,
    };
  }

  return { hazardous: false };
}

// ─── Local notification senders ───────────────────────────────────────────────

export async function sendLocalHazardAlert(title: string, body: string): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: true,
      priority: Notifications.AndroidNotificationPriority.MAX,
      data: { type: 'hazard' },
    },
    trigger: null,
  });
}

export async function sendMaintenanceAlert(healthPercent: number): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Filter Maintenance Required',
      body: `Filter health is at ${healthPercent.toFixed(1)}%. Replace or service the purifier filter.`,
      sound: true,
      data: { type: 'maintenance' },
    },
    trigger: null,
  });
}
