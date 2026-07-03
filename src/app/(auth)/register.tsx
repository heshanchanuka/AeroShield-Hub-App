// src/app/(auth)/register.tsx
//
// Premium dark-themed account registration screen.
// Features:
//   - Username, Email, Password, Confirm Password fields
//   - Password strength indicator
//   - Show/hide toggles on both password fields
//   - Client-side validation before hitting Firebase
//   - Inline error banner with human-readable messages
//   - Writes username, email, deviceId, role, createdAt to Firestore users/{uid}

import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { registerUser, mapFirebaseError } from '../../services/authService';
import { COLORS, SCREEN_WIDTH } from '../../constants/theme';

// ─── Password strength ────────────────────────────────────────────────────────

function getPasswordStrength(password: string): { label: string; color: string; width: string } {
  if (password.length === 0) return { label: '', color: COLORS.border, width: '0%' };
  if (password.length < 6)   return { label: 'Too short', color: '#ef4444', width: '25%' };
  if (password.length < 8)   return { label: 'Weak', color: '#f97316', width: '50%' };
  const hasUpper   = /[A-Z]/.test(password);
  const hasNum     = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);
  const score = [hasUpper, hasNum, hasSpecial].filter(Boolean).length;
  if (score >= 2) return { label: 'Strong', color: '#22c55e', width: '100%' };
  return { label: 'Moderate', color: '#eab308', width: '75%' };
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function RegisterScreen() {
  const [username,       setUsername]       = useState('');
  const [email,          setEmail]          = useState('');
  const [password,       setPassword]       = useState('');
  const [confirmPass,    setConfirmPass]    = useState('');
  const [showPass,       setShowPass]       = useState(false);
  const [showConfirm,    setShowConfirm]    = useState(false);
  const [loading,        setLoading]        = useState(false);
  const [error,          setError]          = useState<string | null>(null);

  const strength = getPasswordStrength(password);

  const validate = (): string | null => {
    if (!username.trim())  return 'Please enter your full name.';
    if (username.trim().length < 2) return 'Name must be at least 2 characters.';
    if (!email.trim())     return 'Please enter your email address.';
    if (!/\S+@\S+\.\S+/.test(email)) return 'Please enter a valid email address.';
    if (!password)         return 'Please create a password.';
    if (password.length < 6) return 'Password must be at least 6 characters.';
    if (password !== confirmPass) return "Passwords don't match. Please try again.";
    return null;
  };

  const handleRegister = async () => {
    setError(null);
    const validationError = validate();
    if (validationError) { setError(validationError); return; }

    setLoading(true);
    try {
      await registerUser(username.trim(), email.trim().toLowerCase(), password);
      // Routing handled by _layout.tsx onAuthStateChanged
      router.replace('/(tabs)');
    } catch (e) {
      setError(mapFirebaseError(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.kav}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── Branding ──────────────────────────────────────────────── */}
          <View style={styles.brandSection}>
            <LinearGradient
              colors={['#1e40af', '#0ea5e9', '#38bdf8']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.logoGradient}
            >
              <Ionicons name="shield-checkmark" size={44} color="#fff" />
            </LinearGradient>
            <Text style={styles.appName}>AeroShield</Text>
            <Text style={styles.appTagline}>Intelligent Air Monitoring & Purification</Text>
          </View>

          {/* ── Form card ─────────────────────────────────────────────── */}
          <View style={styles.card}>
            <Text style={styles.formTitle}>Create Account</Text>
            <Text style={styles.formSubtitle}>Join AeroShield to monitor your environment</Text>

            {/* ── Error banner ───────────────────────────────────────── */}
            {error && (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={16} color="#fca5a5" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* ── Username ───────────────────────────────────────────── */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Full Name</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="person-outline" size={18} color={COLORS.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Your name"
                  placeholderTextColor={COLORS.textMuted}
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="words"
                  autoCorrect={false}
                  returnKeyType="next"
                />
              </View>
            </View>

            {/* ── Email ─────────────────────────────────────────────── */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Email Address</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="mail-outline" size={18} color={COLORS.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="you@example.com"
                  placeholderTextColor={COLORS.textMuted}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                />
              </View>
            </View>

            {/* ── Password ───────────────────────────────────────────── */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Password</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="lock-closed-outline" size={18} color={COLORS.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, styles.passwordInput]}
                  placeholder="Create a password"
                  placeholderTextColor={COLORS.textMuted}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPass}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                />
                <TouchableOpacity onPress={() => setShowPass((v) => !v)} style={styles.eyeButton}>
                  <Ionicons name={showPass ? 'eye-off-outline' : 'eye-outline'} size={18} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>

              {/* Strength bar */}
              {password.length > 0 && (
                <View style={styles.strengthRow}>
                  <View style={styles.strengthTrack}>
                    <View style={[styles.strengthFill, { width: strength.width as any, backgroundColor: strength.color }]} />
                  </View>
                  <Text style={[styles.strengthLabel, { color: strength.color }]}>{strength.label}</Text>
                </View>
              )}
            </View>

            {/* ── Confirm password ───────────────────────────────────── */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Confirm Password</Text>
              <View style={[
                styles.inputWrap,
                confirmPass.length > 0 && {
                  borderColor: confirmPass === password ? '#22c55e55' : '#ef444455',
                }
              ]}>
                <Ionicons name="lock-closed-outline" size={18} color={COLORS.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, styles.passwordInput]}
                  placeholder="Repeat your password"
                  placeholderTextColor={COLORS.textMuted}
                  value={confirmPass}
                  onChangeText={setConfirmPass}
                  secureTextEntry={!showConfirm}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={handleRegister}
                />
                <TouchableOpacity onPress={() => setShowConfirm((v) => !v)} style={styles.eyeButton}>
                  <Ionicons name={showConfirm ? 'eye-off-outline' : 'eye-outline'} size={18} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>
              {confirmPass.length > 0 && confirmPass !== password && (
                <Text style={styles.matchHint}>Passwords do not match</Text>
              )}
            </View>

            {/* ── Create Account button ──────────────────────────────── */}
            <Pressable
              style={[styles.primaryButton, loading && styles.primaryButtonDisabled]}
              onPress={handleRegister}
              disabled={loading}
            >
              <LinearGradient
                colors={loading ? ['#334155', '#334155'] : ['#0ea5e9', '#2563eb']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.primaryButtonGradient}
              >
                {loading
                  ? <ActivityIndicator size="small" color="#fff" />
                  : <>
                      <Ionicons name="person-add-outline" size={18} color="#fff" />
                      <Text style={styles.primaryButtonText}>Create Account</Text>
                    </>
                }
              </LinearGradient>
            </Pressable>

            {/* ── Login link ─────────────────────────────────────────── */}
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Already have an account? </Text>
              <TouchableOpacity onPress={() => router.push('/(auth)/login')}>
                <Text style={styles.switchLink}>Sign In</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* ── Footer ────────────────────────────────────────────────── */}
          <Text style={styles.footer}>
            By creating an account you agree to our terms of service.{'\n'}
            Secured by Firebase Authentication · Google Cloud
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const CARD_WIDTH = Math.min(SCREEN_WIDTH - 40, 420);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  kav:  { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center', paddingVertical: 32, paddingHorizontal: 20 },

  brandSection: { alignItems: 'center', marginBottom: 28 },
  logoGradient: {
    width: 84, height: 84, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 14,
    shadowColor: '#38bdf8', shadowOpacity: 0.45, shadowRadius: 20, shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  appName:    { fontSize: 32, fontWeight: '800', color: COLORS.textPrimary, letterSpacing: -0.5 },
  appTagline: { fontSize: 13, color: COLORS.textSecondary, marginTop: 6, textAlign: 'center' },

  card: {
    width: CARD_WIDTH,
    backgroundColor: COLORS.surface,
    borderRadius: 24, padding: 24,
    borderWidth: 1, borderColor: COLORS.border + '55',
    shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 24, shadowOffset: { width: 0, height: 12 },
    elevation: 10, gap: 4,
  },
  formTitle:    { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 2 },
  formSubtitle: { fontSize: 14, color: COLORS.textSecondary, marginBottom: 14 },

  errorBanner: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: '#7f1d1d55', borderRadius: 12, padding: 12,
    borderWidth: 1, borderColor: '#ef444455', marginBottom: 12,
  },
  errorText: { flex: 1, color: '#fca5a5', fontSize: 13, lineHeight: 18 },

  inputGroup: { marginBottom: 14 },
  inputLabel: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary, marginBottom: 6 },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.surfaceElevated, borderRadius: 12,
    borderWidth: 1, borderColor: COLORS.border + '66',
    paddingHorizontal: 12,
  },
  inputIcon:     { marginRight: 8 },
  input:         { flex: 1, height: 48, color: COLORS.textPrimary, fontSize: 15 },
  passwordInput: { paddingRight: 8 },
  eyeButton:     { padding: 4 },

  strengthRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  strengthTrack: {
    flex: 1, height: 4, backgroundColor: COLORS.surfaceElevated,
    borderRadius: 2, overflow: 'hidden',
  },
  strengthFill:  { height: '100%', borderRadius: 2 },
  strengthLabel: { fontSize: 11, fontWeight: '700', width: 60, textAlign: 'right' },
  matchHint:     { fontSize: 11, color: '#ef4444', marginTop: 4, marginLeft: 2 },

  primaryButton: { borderRadius: 14, overflow: 'hidden', marginBottom: 16, marginTop: 4 },
  primaryButtonDisabled: { opacity: 0.7 },
  primaryButtonGradient: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, paddingVertical: 15,
  },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  switchRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  switchLabel: { color: COLORS.textMuted, fontSize: 13 },
  switchLink:  { color: COLORS.accent, fontSize: 13, fontWeight: '700' },

  footer: {
    color: COLORS.textMuted, fontSize: 11,
    marginTop: 24, textAlign: 'center', lineHeight: 18,
  },
});
