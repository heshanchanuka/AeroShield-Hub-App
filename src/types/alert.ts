// src/types/alert.ts
//
// Alert types — two levels:
//   FirestoreAlert  — matches the real `alerts` Firestore collection schema.
//   PurifierAlert   — the mapped UI type consumed by AlertListItem and alerts.tsx.

export type AlertSeverity = 'Caution' | 'Danger' | 'Info';
export type AlertStatus = 'active' | 'acknowledged' | 'resolved' | string;

// ─── Firestore schema ──────────────────────────────────────────────────────────
/** Direct mapping of the `alerts` Firestore collection document. */
export interface FirestoreAlert {
  id: string;
  deviceId: string;
  gasType: string;
  value: number;
  /** "Warning" = amber, "Danger" = red */
  level: 'Warning' | 'Danger';
  /** e.g. "active", "acknowledged", "resolved" */
  status: AlertStatus;
  /** ISO 8601 string — set by ESP32 or Firestore server timestamp */
  timestamp?: string;
  createdAt?: string;
}

// ─── UI type ──────────────────────────────────────────────────────────────────
/** Enriched alert consumed by the UI components. */
export interface PurifierAlert {
  id: string;
  timestamp: string;
  gasType: string;
  severity: AlertSeverity;
  message: string;
  // Extra fields from the real Firestore document (used in AlertListItem)
  value?: number;
  status?: AlertStatus;
  unit?: string;
}

// ─── Mapping helper ───────────────────────────────────────────────────────────
const GAS_UNITS: Record<string, string> = {
  CO:   'ppm',
  H2:   'ppm',
  LPG:  'ppm',
  NH3:  'ppm',
  Dust: 'µg/m³',
};

export function mapFirestoreAlert(fa: FirestoreAlert): PurifierAlert {
  const severity: AlertSeverity = fa.level === 'Danger' ? 'Danger' : 'Caution';
  const unit = GAS_UNITS[fa.gasType] ?? '';
  return {
    id:        fa.id,
    timestamp: fa.timestamp ?? fa.createdAt ?? new Date().toISOString(),
    gasType:   fa.gasType,
    severity,
    value:     fa.value,
    status:    fa.status,
    unit,
    message: `${fa.gasType} concentration of ${fa.value.toFixed(2)} ${unit} detected — ${fa.level} level alert.`,
  };
}
