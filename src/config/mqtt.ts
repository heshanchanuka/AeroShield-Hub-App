// src/config/mqtt.ts
// Central place for all HiveMQ broker connection constants.
// Keeping credentials here makes it easy to update without touching service code.

/**
 * WSS connection URL for HiveMQ Cloud.
 *
 * PORT NOTE:
 *   8883 = raw MQTT over TLS  (TCP socket — NOT available in React Native)
 *   8884 = MQTT over WebSocket + TLS (WSS — the ONLY option in React Native)
 *
 * React Native has no raw TCP socket API; it only exposes the WebSocket API,
 * so we MUST connect on port 8884 with the "wss://" scheme.
 */
export const MQTT_BROKER_URL =
  'wss://30f2c3f54a4d45baa8487f882948e7a5.s1.eu.hivemq.cloud:8884/mqtt';

export const MQTT_OPTIONS = {
  username: 'Heshan',
  password: 'Heshan123',
  // Unique client ID per session prevents "client takeover" on reconnect
  clientId: `aeroshield_app_${Math.random().toString(16).slice(2, 10)}`,
  clean: true,            // Start with a clean session (no persistent subscriptions)
  reconnectPeriod: 3000,  // Auto-reconnect after 3 s on connection drop
  connectTimeout: 10_000, // Give up on the initial handshake after 10 s
};

/** MQTT topics published by the ESP32 */
export const MQTT_TOPICS = {
  /** Plain float string, e.g. "45.20" */
  DUST: 'purifier/sensors/dust',
  /** JSON: { "temperature": 28.5, "humidity": 62.0 } */
  ENVIRONMENT: 'purifier/sensors/environment',
  /** JSON (inlet/before filter): { "NH3": 0.0, "CO": 0.16, "H2": 0.0, "CO2": 0.0 } */
  GASES_INLET: 'purifier/sensors/gases/inlet',
  /** JSON (outlet/after filter): { "NH3": 0.0, "CO": 0.0, "H2": 0.0, "CO2": 0.0 } */
  GASES_OUTLET: 'purifier/sensors/gases/outlet',
  /** Wildcard — subscribes to all sensor topics in one call */
  WILDCARD: 'purifier/sensors/#',
} as const;
