// src/types/user.ts
//
// Mirrors the Firestore `users` collection document schema exactly.
// Document ID = Firebase Auth UID (not stored as a field in Firestore).

export interface AppUser {
  /** Firebase Auth UID — equals the Firestore document ID */
  uid: string;
  /** User's display name */
  username: string;
  /** Registered email address */
  email: string;
  /** Assigned ESP32 device identifier, e.g. "DEVICE001" */
  deviceId: string;
  /** User role — "user" | "admin" */
  role: string;
  /** ISO 8601 creation timestamp */
  createdAt: string;
}
