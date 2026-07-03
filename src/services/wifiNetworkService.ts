/**
 * wifiNetworkService.ts
 *
 * Manages the local history of WiFi networks that the ESP32 has been
 * provisioned to connect to.
 *
 * Storage: AsyncStorage (device-local only — passwords NEVER leave the phone).
 *
 * Each entry stores:
 *   ssid        — Network name
 *   password    — WiFi password (kept local)
 *   connectedAt — ISO 8601 timestamp of when credentials were last sent
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface SavedNetwork {
  ssid: string;
  password: string;
  connectedAt: string; // ISO date string
}

// ─── Constants ────────────────────────────────────────────────────────────────

const STORAGE_KEY = '@aeroshield:wifi_networks';

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function readAll(): Promise<SavedNetwork[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeAll(networks: SavedNetwork[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(networks));
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Returns all saved networks, newest first.
 */
export async function getSavedNetworks(): Promise<SavedNetwork[]> {
  const all = await readAll();
  return all.slice().sort(
    (a, b) => new Date(b.connectedAt).getTime() - new Date(a.connectedAt).getTime(),
  );
}

/**
 * Upserts a network by SSID.
 * If the SSID already exists the password and connectedAt are updated.
 * The entry is moved to the top of the list (newest).
 */
export async function saveNetwork(ssid: string, password: string): Promise<void> {
  const all = await readAll();
  const existing = all.findIndex((n) => n.ssid === ssid);
  const entry: SavedNetwork = { ssid, password, connectedAt: new Date().toISOString() };

  if (existing !== -1) {
    all[existing] = entry;
  } else {
    all.push(entry);
  }

  await writeAll(all);
}

/**
 * Removes a saved network by SSID.
 */
export async function removeNetwork(ssid: string): Promise<void> {
  const all = await readAll();
  await writeAll(all.filter((n) => n.ssid !== ssid));
}

/**
 * Returns the most-recently provisioned network (the "current" network).
 * Returns null if no networks have been saved yet.
 */
export async function getLastNetwork(): Promise<SavedNetwork | null> {
  const all = await getSavedNetworks();
  return all.length > 0 ? all[0] : null;
}

/**
 * Clears all saved networks (factory-reset equivalent).
 */
export async function clearAllNetworks(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
