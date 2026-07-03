/**
 * bleProvisioningService.ts
 *
 * Wraps react-native-ble-plx to provide a clean, typed API for the
 * AeroShield WiFi provisioning flow.
 *
 * BLE UUIDs — these MUST match the values in ESP32_AeroShield.ino:
 *   Service:  12345678-1234-1234-1234-123456789abc
 *   SSID:     12345678-1234-1234-1234-123456789abd
 *   Password: 12345678-1234-1234-1234-123456789abe
 *   Status:   12345678-1234-1234-1234-123456789abf
 *
 * Key improvements over v1:
 *   • checkBleReady()   — verifies BLE is PoweredOn before any operation
 *   • scanForDevices()  — async; throws a human-readable error if BLE is off
 *   • connectToDevice() — 12-second connection timeout
 *   • sendWiFiCredentials() — explicit MTU negotiation for long passwords
 */

import {
  BleManager,
  Device,
  Characteristic,
  BleError,
  State as BleState,
} from 'react-native-ble-plx';
import { Platform, PermissionsAndroid } from 'react-native';
import { Buffer } from 'buffer';

// ─── UUIDs ────────────────────────────────────────────────────────────────────
export const BLE_SERVICE_UUID     = '12345678-1234-1234-1234-123456789abc';
export const BLE_SSID_CHAR_UUID   = '12345678-1234-1234-1234-123456789abd';
export const BLE_PASS_CHAR_UUID   = '12345678-1234-1234-1234-123456789abe';
export const BLE_STATUS_CHAR_UUID = '12345678-1234-1234-1234-123456789abf';

export const AEROSHIELD_DEVICE_NAME = 'AeroShield';

const CONNECTION_TIMEOUT_MS = 12_000;  // 12 seconds
const STATUS_TIMEOUT_MS     = 20_000;  // 20 seconds (device saves + reboots)

// ─── Singleton manager ────────────────────────────────────────────────────────
let _manager: BleManager | null = null;

function getManager(): BleManager {
  if (!_manager) {
    _manager = new BleManager();
  }
  return _manager;
}

export function destroyManager(): void {
  if (_manager) {
    _manager.destroy();
    _manager = null;
  }
}

// ─── BLE power-state check ────────────────────────────────────────────────────
/**
 * Reads the current BLE adapter state.
 * Returns the raw state string ('PoweredOn', 'PoweredOff', 'Unauthorized', …).
 */
export function getBleState(): Promise<BleState> {
  return new Promise((resolve) => {
    const sub = getManager().onStateChange((state) => {
      sub.remove();
      resolve(state);
    }, /* emitCurrentState= */ true);
  });
}

/**
 * Ensures BLE is usable.
 * Throws a human-readable Error if it is not.
 */
async function checkBleReady(): Promise<void> {
  const state = await getBleState();
  switch (state) {
    case 'PoweredOn':
      return;
    case 'PoweredOff':
      throw new Error(
        'Bluetooth is turned off.\nPlease enable Bluetooth on your phone and try again.',
      );
    case 'Unauthorized':
      throw new Error(
        'Bluetooth permission was denied.\nGo to Settings → Apps → AeroShield Hub → Permissions and allow Bluetooth.',
      );
    case 'Unsupported':
      throw new Error('This device does not support Bluetooth Low Energy.');
    default:
      throw new Error(`Bluetooth is not ready (state: ${state}). Please try again.`);
  }
}

// ─── Permission helper (Android) ──────────────────────────────────────────────
export async function requestBlePermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;

  if (Platform.Version >= 31) {
    // Android 12+: new BLUETOOTH_SCAN / BLUETOOTH_CONNECT permissions
    const results = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    ]);
    return (
      results[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN]       === 'granted' &&
      results[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]    === 'granted' &&
      results[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] === 'granted'
    );
  } else {
    // Android < 12: location permission is enough for BLE scanning
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    );
    return result === 'granted';
  }
}

// ─── Types ────────────────────────────────────────────────────────────────────
export type FoundDevice = {
  id:   string;
  name: string;
  rssi: number | null;
};

// ─── Scan ─────────────────────────────────────────────────────────────────────
/**
 * Checks BLE state, then starts a scan and calls `onDeviceFound` each time an
 * AeroShield advertisement is detected.
 *
 * Throws a human-readable Error if BLE is not ready (caller should show ERROR step).
 */
export async function scanForDevices(
  onDeviceFound: (device: FoundDevice) => void,
  onError: (error: BleError) => void,
): Promise<void> {
  // Guard: ensure BLE is actually on before starting a scan
  await checkBleReady();

  const manager = getManager();
  const seen = new Set<string>();

  // Passing null scans for all UUIDs (safe: ESP32 may not include its service
  // UUID in the advertisement packet — we filter by device name instead).
  manager.startDeviceScan(null, { allowDuplicates: false }, (error, device) => {
    if (error) {
      onError(error);
      return;
    }
    if (!device) return;

    // Match by local name (advertisement) or cached device name
    const name = device.localName ?? device.name ?? '';
    if (name !== AEROSHIELD_DEVICE_NAME) return;
    if (seen.has(device.id)) return;

    seen.add(device.id);
    onDeviceFound({ id: device.id, name, rssi: device.rssi });
  });
}

export function stopScan(): void {
  _manager?.stopDeviceScan();
}

// ─── Connect ──────────────────────────────────────────────────────────────────
/**
 * Connects to the device (with a 12-second timeout), negotiates a larger MTU,
 * and discovers all services + characteristics.
 *
 * @throws Error with a user-friendly message on timeout or failure.
 */
export async function connectToDevice(deviceId: string): Promise<Device> {
  const manager = getManager();

  const connected = await Promise.race([
    // Attempt connection + discovery
    manager
      .connectToDevice(deviceId, { autoConnect: false })
      .then((d) => d.discoverAllServicesAndCharacteristics()),

    // Timeout guard
    new Promise<never>((_, reject) =>
      setTimeout(
        () =>
          reject(
            new Error(
              'Connection timed out.\n' +
              'Make sure the device is powered on, within 2 metres, and has not already been provisioned.',
            ),
          ),
        CONNECTION_TIMEOUT_MS,
      ),
    ),
  ]);

  // Request a larger MTU so long SSIDs/passwords fit in a single write packet.
  // Silently ignore if the peripheral doesn't support MTU negotiation.
  try {
    await (connected as Device).requestMTU(185);
  } catch {
    // Not fatal — continue with the default MTU
  }

  return connected as Device;
}

// ─── Send credentials ─────────────────────────────────────────────────────────
/**
 * Writes SSID and Password to the ESP32 GATT characteristics, then waits for
 * the STATUS characteristic notification ("OK" = success, anything else = error).
 *
 * @throws Error if the device responds with an error or times out.
 */
export async function sendWiFiCredentials(
  device: Device,
  ssid: string,
  password: string,
): Promise<void> {
  const encode = (str: string) => Buffer.from(str, 'utf8').toString('base64');

  // Write SSID characteristic (with response = acknowledged write)
  await device.writeCharacteristicWithResponseForService(
    BLE_SERVICE_UUID,
    BLE_SSID_CHAR_UUID,
    encode(ssid),
  );

  // Write Password characteristic
  await device.writeCharacteristicWithResponseForService(
    BLE_SERVICE_UUID,
    BLE_PASS_CHAR_UUID,
    encode(password),
  );

  // Wait for the STATUS notification ("OK" or an error string)
  await waitForStatus(device);
}

function waitForStatus(device: Device): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      subscription.remove();
      reject(
        new Error(
          'Timed out waiting for device confirmation.\n' +
          'The credentials may have been saved — try restarting the device and checking if it connects to WiFi.',
        ),
      );
    }, STATUS_TIMEOUT_MS);

    const subscription = device.monitorCharacteristicForService(
      BLE_SERVICE_UUID,
      BLE_STATUS_CHAR_UUID,
      (error: BleError | null, characteristic: Characteristic | null) => {
        if (error) {
          clearTimeout(timeoutId);
          subscription.remove();
          reject(error);
          return;
        }
        if (!characteristic?.value) return;

        const status = Buffer.from(characteristic.value, 'base64').toString('utf8').trim();
        clearTimeout(timeoutId);
        subscription.remove();

        if (status === 'OK') {
          resolve();
        } else {
          reject(new Error(`Device reported an error: "${status}"`));
        }
      },
    );
  });
}

// ─── Disconnect ───────────────────────────────────────────────────────────────
export async function disconnectDevice(device: Device): Promise<void> {
  try {
    const isConn = await device.isConnected();
    if (isConn) await device.cancelConnection();
  } catch {
    // Best-effort — ignore errors during cleanup
  }
}
