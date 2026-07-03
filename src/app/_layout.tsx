// src/app/_layout.tsx
//
// Root layout — wraps the entire app with AuthProvider and handles
// session-aware routing using Expo Router.
//
// Routing logic (inside RootLayoutNav):
//   1. While auth is resolving (loading = true) → full-screen splash indicator
//   2. User NOT signed in + not on auth screen → redirect to /(auth)/login
//   3. User IS signed in + on auth screen → redirect to /(tabs)
//
// This prevents both:
//   a) Authenticated users seeing the login screen on app reopen
//   b) Unauthenticated users accessing the dashboard directly

import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { COLORS } from '../constants/theme';

// ─── Splash screen shown while auth state resolves ────────────────────────────

function SplashScreen() {
  return (
    <View style={styles.splash}>
      <ActivityIndicator size="large" color={COLORS.accent} />
    </View>
  );
}

// ─── Inner navigator — has access to AuthContext ──────────────────────────────

function RootLayoutNav() {
  const { firebaseUser, loading } = useAuth();
  const router   = useRouter();
  const segments = useSegments();

  useEffect(() => {
    if (loading) return;

    const inAuthGroup = segments[0] === '(auth)';

    if (!firebaseUser && !inAuthGroup) {
      // Not signed in — send to login
      router.replace('/(auth)/login');
    } else if (firebaseUser && inAuthGroup) {
      // Already signed in — skip auth screens
      router.replace('/(tabs)');
    }
  }, [firebaseUser, loading, segments]);

  if (loading) {
    return <SplashScreen />;
  }

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="provisioning"
            options={{
              presentation: 'modal',
              animation: 'slide_from_bottom',
              headerShown: false,
            }}
          />
          <Stack.Screen
            name="wifi"
            options={{
              presentation: 'modal',
              animation: 'slide_from_bottom',
              headerShown: false,
            }}
          />
        </Stack>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

// ─── Root layout — provides AuthContext to the whole tree ─────────────────────

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootLayoutNav />
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
