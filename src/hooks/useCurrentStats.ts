// src/hooks/useCurrentStats.ts
//
// Replaced the previous MQTT-over-WebSocket connection with a Firestore
// onSnapshot listener on the `sensorReadings` collection.
//
// How it works:
//  1. On mount, attaches a Firestore snapshot listener via subscribeToLatestReading().
//     This listens to the single most-recent document (ordered by timestamp desc, limit 1).
//  2. Every time the ESP32 writes a new document, Firestore delivers the snapshot
//     and `stats` state is updated — providing the same real-time UX as MQTT.
//  3. connectionStatus transitions:
//       'connecting' → on mount (before first snapshot)
//       'connected'  → on first and every subsequent successful snapshot
//       'disconnected' → on Firestore error
//  4. On unmount, the snapshot listener is unsubscribed (Firestore handles cleanup).

import { useEffect, useState } from 'react';
import { subscribeToLatestReading } from '../services/firestoreService';
import { SensorReading, ConnectionStatus, DEFAULT_READING } from '../types/sensor';

export function useCurrentStats() {
  const [stats, setStats] = useState<SensorReading>(DEFAULT_READING);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setConnectionStatus('connecting');

    const unsubscribe = subscribeToLatestReading(
      (reading) => {
        setStats({ ...reading, lastUpdated: new Date() });
        setConnectionStatus('connected');
        setErrorMessage(null);
      },
      (message) => {
        setConnectionStatus('disconnected');
        setErrorMessage(message);
      },
    );

    // Unsubscribe on unmount — Firestore listener is cleaned up automatically
    return unsubscribe;
  }, []);

  return { stats, connectionStatus, errorMessage };
}
