import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getFirestore, Firestore } from 'firebase/firestore';
import { getAuth, Auth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: 'AIzaSyCmolbgW0nqvzYlp7CyFVYlj9YNAsqapC0',
  authDomain: 'intelligent-air-system.firebaseapp.com',
  projectId: 'intelligent-air-system',
  storageBucket: 'intelligent-air-system.firebasestorage.app',
  messagingSenderId: '215914184089',
  appId: '1:215914184089:web:3d70c51d010eb0d03ce708',
};

const app: FirebaseApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

export const db: Firestore = getFirestore(app);

/**
 * Firebase Auth instance.
 *
 * In Firebase 11 + Expo, getAuth() automatically detects the React Native
 * environment and uses @react-native-async-storage/async-storage (already
 * installed) for session token persistence. No manual persistence
 * configuration is required — sessions survive app restarts out of the box.
 */
export const auth: Auth = getAuth(app);

/**
 * Unified sensor readings collection.
 * Every ESP32 snapshot is a document here (live + historical).
 */
export const SENSOR_READINGS_COLLECTION = 'sensorReadings';

/**
 * User profiles collection.
 * Document ID = Firebase Auth UID.
 */
export const USERS_COLLECTION = 'users';

export default app;
