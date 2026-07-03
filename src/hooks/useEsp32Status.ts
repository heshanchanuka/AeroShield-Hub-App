/**
 * useEsp32Status.ts
 *
 * Derives the ESP32's real-time WiFi connectivity from MQTT data freshness.
 *
 * How it works:
 *   The ESP32 publishes sensor data every ~5 seconds while it is connected
 *   to WiFi and the MQTT broker. If no message has been received for longer
 *   than STALE_THRESHOLD_MS the ESP32 is considered offline (its WiFi or
 *   MQTT connection dropped).
 *
 * The hook re-evaluates every second so the UI responds promptly.
 *
 * Returns:
 *   'online'      → data received within the threshold window
 *   'offline'     → data not received for > STALE_THRESHOLD_MS
 *   'unknown'     → never received any data yet (lastUpdated is null)
 */

import { useEffect, useRef, useState } from 'react';

// 3 missed publish cycles (3 × ~5 s) before we call it offline
const STALE_THRESHOLD_MS = 20_000;

export type Esp32Status = 'online' | 'offline' | 'unknown';

export function useEsp32Status(lastUpdated: Date | null): Esp32Status {
  const [status, setStatus] = useState<Esp32Status>(
    () => deriveStatus(lastUpdated),
  );

  // Keep a ref so the interval always sees the latest value without re-registering
  const lastUpdatedRef = useRef(lastUpdated);
  lastUpdatedRef.current = lastUpdated;

  useEffect(() => {
    // Compute immediately when lastUpdated changes
    setStatus(deriveStatus(lastUpdatedRef.current));
  }, [lastUpdated]);

  useEffect(() => {
    // Re-evaluate every second — handles the case where data stops arriving
    // without a new render (lastUpdated doesn't change, it just gets old)
    const id = setInterval(() => {
      setStatus(deriveStatus(lastUpdatedRef.current));
    }, 1_000);
    return () => clearInterval(id);
  }, []);

  return status;
}

function deriveStatus(lastUpdated: Date | null): Esp32Status {
  if (lastUpdated === null) return 'unknown';
  const age = Date.now() - lastUpdated.getTime();
  return age <= STALE_THRESHOLD_MS ? 'online' : 'offline';
}
