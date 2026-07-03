// src/services/mqttService.ts
//
// Singleton MQTT client that connects to HiveMQ via WebSocket Secure (WSS).
//
// Design decisions:
//  - Singleton: one connection shared across the whole app lifetime.
//  - Listener pattern: components subscribe to status / data / error events
//    and receive instant callbacks — no polling, no extra renders.
//  - Accumulated payload: the ESP32 publishes dust, environment, and gases
//    as SEPARATE topics. We merge all of them into one `MqttSensorPayload`
//    so the hook only needs to maintain a single state object.
//  - Last-known-values: when MQTT disconnects the hook simply keeps the last
//    state and shows a "Disconnected" banner (stale data approach).

import mqtt, { MqttClient } from 'mqtt';
import { MQTT_BROKER_URL, MQTT_OPTIONS, MQTT_TOPICS } from '../config/mqtt';

// ─── Types ───────────────────────────────────────────────────────────────────

export type MqttConnectionStatus = 'connected' | 'connecting' | 'disconnected';

/** Merged payload assembled from all ESP32 topics */
export interface MqttSensorPayload {
  dust?: number;
  temperature?: number;
  humidity?: number;
  nh3?: number;
  co?: number;
  h2?: number;
  co2?: number;
}

type StatusCallback = (status: MqttConnectionStatus) => void;
type DataCallback = (data: MqttSensorPayload) => void;
type ErrorCallback = (message: string) => void;

// ─── Interfaces for incoming JSON shapes ─────────────────────────────────────

interface EnvironmentPayload {
  temperature?: number;
  humidity?: number;
}

interface GasesPayload {
  NH3?: number;
  CO?: number;
  H2?: number;
  CO2?: number;
}

// ─── Service class ────────────────────────────────────────────────────────────

class MqttService {
  private client: MqttClient | null = null;
  private statusListeners = new Set<StatusCallback>();
  private dataListeners = new Set<DataCallback>();
  private errorListeners = new Set<ErrorCallback>();

  /**
   * Accumulated sensor values across all topics.
   * Updated every time any topic message arrives, then broadcast to listeners.
   */
  private accumulated: MqttSensorPayload = {};

  // ── Public API ─────────────────────────────────────────────────────────────

  /** Connect to HiveMQ. Safe to call multiple times — won't create duplicate connections. */
  connect(): void {
    if (this.client && this.client.connected) return;
    if (this.client) {
      // Already has a client but it's reconnecting — don't duplicate
      return;
    }

    this.notifyStatus('connecting');

    this.client = mqtt.connect(MQTT_BROKER_URL, MQTT_OPTIONS);

    this.client.on('connect', () => {
      this.notifyStatus('connected');
      // Subscribe to the wildcard topic — catches dust, environment, and all gas topics
      this.client?.subscribe(MQTT_TOPICS.WILDCARD, { qos: 0 }, (err) => {
        if (err) this.notifyError(`Subscription failed: ${err.message}`);
      });
    });

    this.client.on('message', (topic: string, rawPayload: Buffer) => {
      this.handleMessage(topic, rawPayload.toString());
    });

    this.client.on('error', (err: Error) => {
      this.notifyError(`MQTT error: ${err.message}`);
    });

    this.client.on('reconnect', () => {
      this.notifyStatus('connecting');
    });

    this.client.on('offline', () => {
      this.notifyStatus('disconnected');
    });

    this.client.on('close', () => {
      this.notifyStatus('disconnected');
    });
  }

  /** Register a callback for connection status changes. Returns an unsubscribe function. */
  onStatus(cb: StatusCallback): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  /** Register a callback for incoming sensor data. Returns an unsubscribe function. */
  onData(cb: DataCallback): () => void {
    this.dataListeners.add(cb);
    return () => this.dataListeners.delete(cb);
  }

  /** Register a callback for error messages. Returns an unsubscribe function. */
  onError(cb: ErrorCallback): () => void {
    this.errorListeners.add(cb);
    return () => this.errorListeners.delete(cb);
  }

  /** Gracefully close the MQTT connection. */
  disconnect(): void {
    this.client?.end(true);
    this.client = null;
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  /**
   * Parse an incoming MQTT message and merge it into `this.accumulated`.
   *
   * Topic routing:
   *   purifier/sensors/dust          → plain float string  ("45.20")
   *   purifier/sensors/environment   → JSON { temperature, humidity }
   *   purifier/sensors/gases/inlet   → JSON { NH3, CO, H2, CO2 }  (pre-filter readings)
   *   purifier/sensors/gases/outlet  → ignored in the live view
   *                                     (available for future "filter efficiency" metric)
   */
  private handleMessage(topic: string, raw: string): void {
    try {
      switch (topic) {
        case MQTT_TOPICS.DUST: {
          const dust = parseFloat(raw);
          if (!isNaN(dust)) {
            this.accumulated = { ...this.accumulated, dust };
          }
          break;
        }

        case MQTT_TOPICS.ENVIRONMENT: {
          const env = JSON.parse(raw) as EnvironmentPayload;
          this.accumulated = {
            ...this.accumulated,
            temperature: typeof env.temperature === 'number' ? env.temperature : this.accumulated.temperature,
            humidity:    typeof env.humidity    === 'number' ? env.humidity    : this.accumulated.humidity,
          };
          break;
        }

        case MQTT_TOPICS.GASES_INLET: {
          // Use inlet (pre-filter) gas readings to show ambient air quality
          const gases = JSON.parse(raw) as GasesPayload;
          this.accumulated = {
            ...this.accumulated,
            nh3: typeof gases.NH3 === 'number' ? gases.NH3 : this.accumulated.nh3,
            co:  typeof gases.CO  === 'number' ? gases.CO  : this.accumulated.co,
            h2:  typeof gases.H2  === 'number' ? gases.H2  : this.accumulated.h2,
            co2: typeof gases.CO2 === 'number' ? gases.CO2 : this.accumulated.co2,
          };
          break;
        }

        case MQTT_TOPICS.GASES_OUTLET:
          // Outlet readings available for future filter-efficiency calculations
          break;

        default:
          // Unknown topic under purifier/sensors/# — safe to ignore
          break;
      }

      // Broadcast the merged payload to all listeners
      this.notifyData({ ...this.accumulated });
    } catch {
      // Silently ignore JSON parse errors to avoid crashing the listener loop
    }
  }

  private notifyStatus(status: MqttConnectionStatus): void {
    this.statusListeners.forEach((cb) => cb(status));
  }

  private notifyData(data: MqttSensorPayload): void {
    this.dataListeners.forEach((cb) => cb(data));
  }

  private notifyError(message: string): void {
    this.errorListeners.forEach((cb) => cb(message));
  }
}

// Export a single shared instance — one connection for the entire app lifetime
export const mqttService = new MqttService();
