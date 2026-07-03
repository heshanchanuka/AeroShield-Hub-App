// src/app/(auth)/login.tsx
//
// Premium dark-themed login screen.
// Features:
//   - Animated AeroShield shield logo
//   - Email + password inputs with show/hide toggle
//   - Inline error banner with human-readable messages
//   - Loading state on the login button
//   - "Forgot Password" → sends Firebase reset email
//   - "Create Account" → navigates to register

import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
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
import { useAuth } from '../../contexts/AuthContext';
import { loginUser, mapFirebaseError, sendPasswordReset } from '../../services/authService';
import { COLORS, SCREEN_WIDTH } from '../../constants/theme';

export default function LoginScreen() {
  const { refreshProfile } = useAuth();
  const [email, setEmail]         = useState('');
  const [password, setPassword]   = useState('');
  const [showPass, setShowPass]   = useState(false);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  const shakeAnim = useRef(new Animated.Value(0)).current;

  const triggerShake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 8,  duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 6,  duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -6, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0,  duration: 40, useNativeDriver: true }),
    ]).start();
  };

  const handleLogin = async () => {
    setError(null);
    if (!email.trim()) { setError('Please enter your email address.'); return; }
    if (!password)     { setError('Please enter your password.'); return; }

    setLoading(true);
    try {
      await loginUser(email.trim().toLowerCase(), password);
      await refreshProfile();
      router.replace('/(tabs)');
    } catch (e) {
      const msg = mapFirebaseError(e);
      setError(msg);
      triggerShake();
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      setError('Enter your email address above, then tap Forgot Password.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordReset(email.trim().toLowerCase());
      setResetSent(true);
      setError(null);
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
          <Animated.View style={[styles.card, { transform: [{ translateX: shakeAnim }] }]}>
            <Text style={styles.formTitle}>Welcome Back</Text>
            <Text style={styles.formSubtitle}>Sign in to your account</Text>

            {/* ── Error / Reset success banners ──────────────────────── */}
            {error && (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={16} color="#fca5a5" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}
            {resetSent && (
              <View style={styles.successBanner}>
                <Ionicons name="mail" size={16} color="#86efac" />
                <Text style={styles.successText}>
                  Password reset email sent. Check your inbox.
                </Text>
              </View>
            )}

            {/* ── Email input ────────────────────────────────────────── */}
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

            {/* ── Password input ─────────────────────────────────────── */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Password</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="lock-closed-outline" size={18} color={COLORS.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, styles.passwordInput]}
                  placeholder="Your password"
                  placeholderTextColor={COLORS.textMuted}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPass}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={handleLogin}
                />
                <TouchableOpacity
                  onPress={() => setShowPass((v) => !v)}
                  style={styles.eyeButton}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons
                    name={showPass ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={COLORS.textMuted}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* ── Forgot password ────────────────────────────────────── */}
            <TouchableOpacity onPress={handleForgotPassword} style={styles.forgotRow}>
              <Text style={styles.forgotText}>Forgot Password?</Text>
            </TouchableOpacity>

            {/* ── Login button ───────────────────────────────────────── */}
            <Pressable
              style={[styles.primaryButton, loading && styles.primaryButtonDisabled]}
              onPress={handleLogin}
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
                      <Ionicons name="log-in-outline" size={18} color="#fff" />
                      <Text style={styles.primaryButtonText}>Sign In</Text>
                    </>
                }
              </LinearGradient>
            </Pressable>

            {/* ── Register link ──────────────────────────────────────── */}
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Don't have an account? </Text>
              <TouchableOpacity onPress={() => router.push('/(auth)/register')}>
                <Text style={styles.switchLink}>Create Account</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>

          {/* ── Footer ────────────────────────────────────────────────── */}
          <Text style={styles.footer}>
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

  // ── Branding
  brandSection: { alignItems: 'center', marginBottom: 36 },
  logoGradient: {
    width: 84, height: 84, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 16,
    shadowColor: '#38bdf8', shadowOpacity: 0.45, shadowRadius: 20, shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  appName:    { fontSize: 32, fontWeight: '800', color: COLORS.textPrimary, letterSpacing: -0.5 },
  appTagline: { fontSize: 13, color: COLORS.textSecondary, marginTop: 6, textAlign: 'center' },

  // ── Card
  card: {
    width: CARD_WIDTH,
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: COLORS.border + '55',
    shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 24, shadowOffset: { width: 0, height: 12 },
    elevation: 10,
    gap: 4,
  },
  formTitle:    { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 2 },
  formSubtitle: { fontSize: 14, color: COLORS.textSecondary, marginBottom: 16 },

  // ── Banners
  errorBanner: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: '#7f1d1d55', borderRadius: 12, padding: 12,
    borderWidth: 1, borderColor: '#ef444455', marginBottom: 12,
  },
  errorText: { flex: 1, color: '#fca5a5', fontSize: 13, lineHeight: 18 },
  successBanner: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: '#14532d44', borderRadius: 12, padding: 12,
    borderWidth: 1, borderColor: '#22c55e55', marginBottom: 12,
  },
  successText: { flex: 1, color: '#86efac', fontSize: 13, lineHeight: 18 },

  // ── Inputs
  inputGroup:    { marginBottom: 14 },
  inputLabel:    { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary, marginBottom: 6 },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.surfaceElevated, borderRadius: 12,
    borderWidth: 1, borderColor: COLORS.border + '66',
    paddingHorizontal: 12,
  },
  inputIcon:    { marginRight: 8 },
  input: {
    flex: 1, height: 48,
    color: COLORS.textPrimary, fontSize: 15,
  },
  passwordInput: { paddingRight: 8 },
  eyeButton: { padding: 4 },

  // ── Forgot
  forgotRow: { alignSelf: 'flex-end', marginBottom: 20, marginTop: -4 },
  forgotText: { fontSize: 13, color: COLORS.accent, fontWeight: '600' },

  // ── Primary button
  primaryButton: { borderRadius: 14, overflow: 'hidden', marginBottom: 16 },
  primaryButtonDisabled: { opacity: 0.7 },
  primaryButtonGradient: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, paddingVertical: 15,
  },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  // ── Switch
  switchRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  switchLabel: { color: COLORS.textMuted, fontSize: 13 },
  switchLink:  { color: COLORS.accent, fontSize: 13, fontWeight: '700' },

  // ── Footer
  footer: { color: COLORS.textMuted, fontSize: 11, marginTop: 28, textAlign: 'center' },
});
