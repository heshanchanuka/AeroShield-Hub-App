// src/app/(tabs)/profile.tsx
//
// User profile tab — displays the signed-in user's account information
// sourced from the Firestore `users` collection and Firebase Auth.
//
// Sections:
//   • Avatar circle with initials + gradient background
//   • Account details (username, email, role badge)
//   • Device information (deviceId, member since)
//   • Security section (change password via reset email)
//   • Sign Out button (destructive)

import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useAuth } from '../../contexts/AuthContext';
import { COLORS, HORIZONTAL_PADDING } from '../../constants/theme';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getInitials(username: string): string {
  return username
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function formatDate(isoString: string): string {
  if (!isoString) return '—';
  try {
    return new Date(isoString).toLocaleDateString(undefined, {
      year: 'numeric', month: 'long', day: 'numeric',
    });
  } catch {
    return isoString;
  }
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <View style={infoRowStyles.row}>
      <View style={infoRowStyles.iconWrap}>{icon}</View>
      <View style={infoRowStyles.textWrap}>
        <Text style={infoRowStyles.label}>{label}</Text>
        <Text style={infoRowStyles.value} numberOfLines={1}>{value || '—'}</Text>
      </View>
    </View>
  );
}

const infoRowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center',
    gap: 14, paddingVertical: 12,
  },
  iconWrap: {
    width: 38, height: 38, borderRadius: 10,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center', justifyContent: 'center',
  },
  textWrap: { flex: 1 },
  label:    { fontSize: 11, color: COLORS.textMuted, fontWeight: '600', marginBottom: 2 },
  value:    { fontSize: 15, color: COLORS.textPrimary, fontWeight: '500' },
});

function SectionCard({ children, style }: { children: React.ReactNode; style?: object }) {
  return <View style={[cardStyles.card, style]}>{children}</View>;
}

const cardStyles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface, borderRadius: 18,
    padding: 16, marginBottom: 12,
    borderWidth: 1, borderColor: COLORS.border + '44',
  },
});

// ─── Main screen ──────────────────────────────────────────────────────────────

export default function ProfileScreen() {
  const { appUser, firebaseUser, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const username  = appUser?.username  ?? firebaseUser?.displayName ?? 'User';
  const email     = appUser?.email     ?? firebaseUser?.email       ?? '';
  const deviceId  = appUser?.deviceId  ?? '';
  const role      = appUser?.role      ?? 'user';
  const createdAt = appUser?.createdAt ?? '';
  const initials  = getInitials(username);

  const roleColor = role === 'admin' ? '#f59e0b' : COLORS.accent;

  // ── Sign out ───────────────────────────────────────────────────────────────
  const handleSignOut = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out of AeroShield?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            setSigningOut(true);
            try {
              await logout();
              router.replace('/(auth)/login');
            } catch (e) {
              Alert.alert('Error', 'Failed to sign out. Please try again.');
            } finally {
              setSigningOut(false);
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ──────────────────────────────────────────────────── */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Profile</Text>
          <Text style={styles.headerSubtitle}>Account & device information</Text>
        </View>

        {/* ── Avatar + name card ──────────────────────────────────────── */}
        <SectionCard style={styles.avatarCard}>
          <LinearGradient
            colors={['#1e40af', '#0ea5e9', '#38bdf8']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.avatar}
          >
            <Text style={styles.avatarInitials}>{initials}</Text>
          </LinearGradient>

          <Text style={styles.userName}>{username}</Text>
          <Text style={styles.userEmail}>{email}</Text>

          {/* Role badge */}
          <View style={[styles.roleBadge, { backgroundColor: `${roleColor}1A`, borderColor: `${roleColor}55` }]}>
            <MaterialCommunityIcons
              name={role === 'admin' ? 'shield-crown' : 'account-check'}
              size={13}
              color={roleColor}
            />
            <Text style={[styles.roleText, { color: roleColor }]}>
              {role.charAt(0).toUpperCase() + role.slice(1)}
            </Text>
          </View>
        </SectionCard>

        {/* ── Account information ─────────────────────────────────────── */}
        <Text style={styles.sectionHeading}>Account Information</Text>
        <SectionCard>
          <InfoRow
            icon={<Ionicons name="person-outline" size={18} color={COLORS.accent} />}
            label="USERNAME"
            value={username}
          />
          <View style={styles.separator} />
          <InfoRow
            icon={<Ionicons name="mail-outline" size={18} color={COLORS.accent} />}
            label="EMAIL ADDRESS"
            value={email}
          />
          <View style={styles.separator} />
          <InfoRow
            icon={<Ionicons name="calendar-outline" size={18} color={COLORS.accent} />}
            label="MEMBER SINCE"
            value={formatDate(createdAt)}
          />
        </SectionCard>

        {/* ── Device information ──────────────────────────────────────── */}
        <Text style={styles.sectionHeading}>Device Information</Text>
        <SectionCard>
          <InfoRow
            icon={<MaterialCommunityIcons name="chip" size={18} color="#a78bfa" />}
            label="ASSIGNED DEVICE ID"
            value={deviceId || 'No device assigned'}
          />
          <View style={styles.separator} />
          <InfoRow
            icon={<Ionicons name="wifi-outline" size={18} color="#a78bfa" />}
            label="FIRESTORE PROJECT"
            value="intelligent-air-system"
          />
        </SectionCard>

        {/* ── Sign Out button ─────────────────────────────────────────── */}
        <Pressable
          style={[styles.signOutButton, signingOut && styles.signOutButtonDisabled]}
          onPress={handleSignOut}
          disabled={signingOut}
        >
          {signingOut
            ? <ActivityIndicator size="small" color="#fca5a5" />
            : <Ionicons name="log-out-outline" size={20} color="#fca5a5" />
          }
          <Text style={styles.signOutText}>
            {signingOut ? 'Signing out…' : 'Sign Out'}
          </Text>
        </Pressable>

        <Text style={styles.footer}>
          AeroShield Hub · Secured by Firebase Authentication
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  content: { paddingHorizontal: HORIZONTAL_PADDING, paddingBottom: 32 },

  header: { paddingTop: 8, paddingBottom: 20 },
  headerTitle:    { fontSize: 28, fontWeight: '800', color: COLORS.textPrimary },
  headerSubtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 4 },

  // ── Avatar card
  avatarCard: { alignItems: 'center', paddingVertical: 28, marginBottom: 20 },
  avatar: {
    width: 88, height: 88, borderRadius: 44,
    alignItems: 'center', justifyContent: 'center', marginBottom: 14,
    shadowColor: '#38bdf8', shadowOpacity: 0.4, shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 }, elevation: 10,
  },
  avatarInitials: { fontSize: 32, fontWeight: '800', color: '#fff', letterSpacing: 1 },
  userName:  { fontSize: 22, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 4 },
  userEmail: { fontSize: 14, color: COLORS.textSecondary, marginBottom: 12 },
  roleBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 20, borderWidth: 1,
  },
  roleText: { fontSize: 12, fontWeight: '700' },

  // ── Section headings
  sectionHeading: {
    fontSize: 12, fontWeight: '700', color: COLORS.textMuted,
    letterSpacing: 1.1, textTransform: 'uppercase',
    marginBottom: 8, marginTop: 4,
  },
  separator: { height: 1, backgroundColor: COLORS.border + '33' },

  // ── Sign out
  signOutButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 10, marginTop: 16, marginBottom: 12,
    backgroundColor: '#7f1d1d33', borderRadius: 14, paddingVertical: 16,
    borderWidth: 1, borderColor: '#ef444444',
  },
  signOutButtonDisabled: { opacity: 0.6 },
  signOutText: { color: '#fca5a5', fontSize: 16, fontWeight: '700' },

  footer: { color: COLORS.textMuted, fontSize: 11, textAlign: 'center', marginTop: 8 },
});
