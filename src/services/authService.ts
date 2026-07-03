// src/services/authService.ts
//
// Firebase Authentication + Firestore user profile service.
//
// Flow:
//  Register → createUserWithEmailAndPassword → write doc to users/{uid}
//  Login    → signInWithEmailAndPassword → fetch users/{uid} profile
//  Logout   → signOut
//
// The `users` Firestore document uses the Firebase Auth UID as its document ID.
// Fields stored: username, email, deviceId, role, createdAt
// (uid is the document ID — not a field inside the document)

import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, USERS_COLLECTION } from '../config/firebase';
import { AppUser } from '../types/user';

// ─── Error mapping ────────────────────────────────────────────────────────────

/**
 * Converts Firebase Auth error codes into human-readable messages.
 * Avoids leaking internal codes to the UI.
 */
export function mapFirebaseError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? '';

  switch (code) {
    case 'auth/invalid-email':
      return 'The email address is not valid. Please check and try again.';
    case 'auth/user-not-found':
      return 'No account found with this email address.';
    case 'auth/wrong-password':
      return 'Incorrect password. Please try again.';
    case 'auth/invalid-credential':
      return 'Invalid email or password. Please check your credentials.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try logging in instead.';
    case 'auth/weak-password':
      return 'Password is too weak. Please use at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact support.';
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is not enabled. Please contact support.';
    default:
      return (error as Error)?.message ?? 'An unexpected error occurred. Please try again.';
  }
}

// ─── Firestore user profile ───────────────────────────────────────────────────

/**
 * Reads the user's Firestore profile document.
 * Tries by UID first (doc ID = uid), then falls back to an email query
 * for documents that may not use the UID as their document ID.
 */
export async function getUserProfile(uid: string, email?: string): Promise<AppUser | null> {
  // 1. Direct lookup by UID (standard path for all new accounts)
  const docRef = doc(db, USERS_COLLECTION, uid);
  const docSnap = await getDoc(docRef);

  if (docSnap.exists()) {
    const data = docSnap.data();
    return {
      uid,
      username:  data.username  ?? '',
      email:     data.email     ?? email ?? '',
      deviceId:  data.deviceId  ?? '',
      role:      data.role      ?? 'user',
      createdAt: data.createdAt ?? '',
    };
  }

  // 2. Fallback: query by email for documents whose ID ≠ UID
  if (email) {
    const q = query(
      collection(db, USERS_COLLECTION),
      where('email', '==', email),
      limit(1),
    );
    const querySnap = await getDocs(q);
    if (!querySnap.empty) {
      const d = querySnap.docs[0];
      const data = d.data();
      return {
        uid: d.id,
        username:  data.username  ?? '',
        email:     data.email     ?? email,
        deviceId:  data.deviceId  ?? '',
        role:      data.role      ?? 'user',
        createdAt: data.createdAt ?? '',
      };
    }
  }

  return null;
}

// ─── Register ─────────────────────────────────────────────────────────────────

/**
 * Creates a new Firebase Auth account and writes the Firestore user profile.
 * The Firestore document ID is set to the new user's UID.
 */
export async function registerUser(
  username: string,
  email: string,
  password: string,
): Promise<AppUser> {
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  const { uid } = credential.user;

  const newUser: Omit<AppUser, 'uid'> = {
    username,
    email,
    deviceId:  '',
    role:      'user',
    createdAt: new Date().toISOString(),
  };

  // Write to users/{uid} — document ID = UID (consistent with the existing schema)
  await setDoc(doc(db, USERS_COLLECTION, uid), newUser);

  return { uid, ...newUser };
}

// ─── Login ────────────────────────────────────────────────────────────────────

/**
 * Signs in with email and password and returns the Firestore user profile.
 */
export async function loginUser(
  email: string,
  password: string,
): Promise<AppUser> {
  const credential = await signInWithEmailAndPassword(auth, email, password);
  const { uid } = credential.user;

  const profile = await getUserProfile(uid, email);

  if (!profile) {
    // Auth succeeded but no Firestore profile found.
    // Return a minimal profile derived from the auth credential.
    return {
      uid,
      username:  credential.user.displayName ?? email.split('@')[0],
      email,
      deviceId:  '',
      role:      'user',
      createdAt: '',
    };
  }

  return profile;
}

// ─── Logout ───────────────────────────────────────────────────────────────────

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

// ─── Password reset ───────────────────────────────────────────────────────────

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email);
}
