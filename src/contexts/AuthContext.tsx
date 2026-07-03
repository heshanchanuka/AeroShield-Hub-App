// src/contexts/AuthContext.tsx
//
// Global authentication context — provides the current Firebase user and
// their Firestore profile to the entire app via the useAuth() hook.
//
// Key behaviours:
//  - onAuthStateChanged fires immediately on mount with the persisted session
//    (thanks to AsyncStorage persistence configured in firebase.ts).
//    `loading` stays true until the first auth state is resolved.
//  - When `loading` is true the root layout shows a splash screen, preventing
//    any flash of the login screen for already-logged-in users.
//  - `appUser` holds the Firestore profile (username, deviceId, role, etc.)
//  - `logout()` calls signOut and clears both states.

import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { auth } from '../config/firebase';
import { getUserProfile, logoutUser } from '../services/authService';
import { AppUser } from '../types/user';

// ─── Context shape ────────────────────────────────────────────────────────────

interface AuthContextValue {
  /** Raw Firebase Auth user (has uid, email, etc.) */
  firebaseUser: FirebaseUser | null;
  /** Firestore user profile (username, deviceId, role, createdAt) */
  appUser: AppUser | null;
  /** True while onAuthStateChanged is resolving — prevents route flash */
  loading: boolean;
  logout: () => Promise<void>;
  /** Call after profile updates to refresh appUser in context */
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  firebaseUser: null,
  appUser: null,
  loading: true,
  logout: async () => {},
  refreshProfile: async () => {},
});

// ─── Provider ─────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [appUser, setAppUser]           = useState<AppUser | null>(null);
  const [loading, setLoading]           = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setFirebaseUser(user);
        // Fetch Firestore profile; if it doesn't exist yet (e.g. just registered),
        // the profile was already set in context by the register flow.
        const profile = await getUserProfile(user.uid, user.email ?? undefined);
        setAppUser(profile);
      } else {
        setFirebaseUser(null);
        setAppUser(null);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const logout = async () => {
    await logoutUser();
    setFirebaseUser(null);
    setAppUser(null);
  };

  const refreshProfile = async () => {
    if (!firebaseUser) return;
    const profile = await getUserProfile(firebaseUser.uid, firebaseUser.email ?? undefined);
    setAppUser(profile);
  };

  return (
    <AuthContext.Provider value={{ firebaseUser, appUser, loading, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
