// src/app/(auth)/_layout.tsx
//
// Simple Stack layout for the authentication screen group.
// All auth screens use the same dark background and no visible header.

import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
  );
}
