/**
 * provisioning.tsx
 *
 * Full-screen modal wizard for first-time WiFi provisioning of the AeroShield
 * ESP32 device via Bluetooth Low Energy (BLE).
 *
 * Steps:
 *   IDLE        → Intro card with power-on instructions + "Start Scan" button
 *   SCANNING    → Animated radar; live list of found AeroShield devices
 *   CONNECTING  → Spinner while connecting to the selected device
 *   CREDENTIALS → SSID + Password form
 *   SENDING     → Progress animation while writing over BLE
 *   SUCCESS     → Confirmation; device rebooting into WiFi mode
 *   ERROR       → Clear message + "Try Again" button
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  FlatList,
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
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Device } from 'react-native-ble-plx';
import { BleError } from 'react-native-ble-plx';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { saveNetwork } from '../services/wifiNetworkService';


import { COLORS, HORIZONTAL_PADDING } from '../constants/theme';
import {
  FoundDevice,
  connectToDevice,
  destroyManager,
  disconnectDevice,
  requestBlePermissions,
  scanForDevices,
  sendWiFiCredentials,
  stopScan,
} from '../services/bleProvisioningService';

// ─── Step machine ─────────────────────────────────────────────────────────────
type Step = 'IDLE' | 'SCANNING' | 'CONNECTING' | 'CREDENTIALS' | 'SENDING' | 'SUCCESS' | 'ERROR';

const STEP_LABELS: Record<Exclude<Step, 'IDLE' | 'ERROR'>, string> = {
  SCANNING:    'Scan',
  CONNECTING:  'Connect',
  CREDENTIALS: 'Configure',
  SENDING:     'Send',
  SUCCESS:     'Done',
};

const ACTIVE_STEPS: Exclude<Step, 'IDLE' | 'ERROR'>[] = [
  'SCANNING', 'CONNECTING', 'CREDENTIALS', 'SENDING', 'SUCCESS',
];

// ─── Component ────────────────────────────────────────────────────────────────
export default function ProvisioningScreen() {
  // Optional pre-fill params when launched from the WiFi management screen
  const params = useLocalSearchParams<{ prefillSsid?: string; prefillPassword?: string }>();

  const [step, setStep]           = useState<Step>('IDLE');
  const [devices, setDevices]     = useState<FoundDevice[]>([]);
  const [connected, setConnected] = useState<Device | null>(null);
  const [ssid, setSsid]           = useState(params.prefillSsid ?? '');
  const [password, setPassword]   = useState(params.prefillPassword ?? '');
  const [showPass, setShowPass]   = useState(false);
  const [errorMsg, setErrorMsg]   = useState('');
  const [scanSecs, setScanSecs]   = useState(0);

  const pulseAnim  = useRef(new Animated.Value(1)).current;
  const fadeAnim   = useRef(new Animated.Value(0)).current;
  const scanTimer  = useRef<ReturnType<typeof setInterval> | null>(null);
  const connRef    = useRef<Device | null>(null);

  // ─── Fade in on step change ───────────────────────────────────────────────
  useEffect(() => {
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, {
      toValue: 1, duration: 350, useNativeDriver: true,
    }).start();
  }, [step]);

  // ─── Pulse animation (scanning) ───────────────────────────────────────────
  useEffect(() => {
    if (step !== 'SCANNING') return;
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.5, duration: 900, easing: Easing.out(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1.0, duration: 900, easing: Easing.in(Easing.sin),  useNativeDriver: true }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [step]);

  // ─── Scan timer ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (step === 'SCANNING') {
      setScanSecs(0);
      scanTimer.current = setInterval(() => setScanSecs(s => s + 1), 1000);
    } else {
      if (scanTimer.current) clearInterval(scanTimer.current);
    }
    return () => { if (scanTimer.current) clearInterval(scanTimer.current); };
  }, [step]);

  // ─── Cleanup on unmount ───────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      stopScan();
      if (connRef.current) disconnectDevice(connRef.current);
      destroyManager();
    };
  }, []);

  // ─── Handlers ─────────────────────────────────────────────────────────────
  const handleError = useCallback((msg: string) => {
    stopScan();
    setErrorMsg(msg);
    setStep('ERROR');
  }, []);

  const handleStartScan = useCallback(async () => {
    const granted = await requestBlePermissions();
    if (!granted) {
      handleError(
        'Bluetooth permission was denied.\n' +
        'Go to Settings → Apps → AeroShield Hub → Permissions and allow Bluetooth & Location.',
      );
      return;
    }
    setDevices([]);
    setStep('SCANNING');
    try {
      // scanForDevices is now async — it checks that Bluetooth is ON before
      // starting the scan and throws a human-readable error if it is not.
      await scanForDevices(
        (device) =>
          setDevices((prev) => {
            if (prev.find((d) => d.id === device.id)) return prev;
            return [...prev, device];
          }),
        (err: BleError) => handleError(`Scan error: ${err.message}`),
      );
    } catch (e: any) {
      handleError(e?.message ?? 'Could not start Bluetooth scan.');
    }
  }, [handleError]);

  const handleSelectDevice = useCallback(async (device: FoundDevice) => {
    stopScan();
    setStep('CONNECTING');
    try {
      const conn = await connectToDevice(device.id);
      connRef.current = conn;
      setConnected(conn);
      setStep('CREDENTIALS');
    } catch (e: any) {
      handleError(`Could not connect: ${e?.message ?? 'Unknown error'}`);
    }
  }, [handleError]);

  const handleSend = useCallback(async () => {
    if (!ssid.trim()) {
      handleError('Please enter your WiFi network name (SSID).');
      return;
    }
    if (!connected) {
      handleError('Device connection was lost. Please try again.');
      return;
    }
    setStep('SENDING');
    try {
      await sendWiFiCredentials(connected, ssid.trim(), password);
      await disconnectDevice(connected);
      connRef.current = null;
      // Mark as provisioned so the Setup Device button is hidden permanently
      await AsyncStorage.setItem('@aeroshield:provisioned', 'true');
      // Save this network to local history for future reconnects
      await saveNetwork(ssid.trim(), password);
      setStep('SUCCESS');
    } catch (e: any) {
      handleError(`Failed to send credentials: ${e?.message ?? 'Unknown error'}`);
    }
  }, [connected, ssid, password, handleError]);

  const handleReset = useCallback(() => {
    stopScan();
    if (connRef.current) {
      disconnectDevice(connRef.current);
      connRef.current = null;
    }
    setConnected(null);
    setDevices([]);
    setSsid('');
    setPassword('');
    setErrorMsg('');
    setStep('IDLE');
  }, []);

  // ─── Render helpers ───────────────────────────────────────────────────────
  const stepIndex = ACTIVE_STEPS.indexOf(step as any);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.closeBtn} onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="close" size={24} color={COLORS.textSecondary} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Device Setup</Text>
          <Text style={styles.headerSubtitle}>AeroShield WiFi Provisioning</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {/* Step breadcrumb (visible when in active flow) */}
      {stepIndex !== -1 && (
        <View style={styles.breadcrumb}>
          {ACTIVE_STEPS.map((s, i) => {
            const isComplete = i < stepIndex;
            const isActive   = i === stepIndex;
            return (
              <React.Fragment key={s}>
                <View style={[
                  styles.breadcrumbDot,
                  isComplete && styles.breadcrumbDotComplete,
                  isActive   && styles.breadcrumbDotActive,
                ]}>
                  {isComplete
                    ? <Ionicons name="checkmark" size={10} color="#fff" />
                    : <Text style={[styles.breadcrumbNum, isActive && { color: '#fff' }]}>{i + 1}</Text>
                  }
                </View>
                {i < ACTIVE_STEPS.length - 1 && (
                  <View style={[styles.breadcrumbLine, isComplete && styles.breadcrumbLineComplete]} />
                )}
              </React.Fragment>
            );
          })}
        </View>
      )}

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Animated.View style={[{ flex: 1 }, { opacity: fadeAnim }]}>
          {step === 'IDLE'        && <IdleStep       onStart={handleStartScan} />}
          {step === 'SCANNING'    && <ScanningStep   devices={devices} onSelect={handleSelectDevice} scanSecs={scanSecs} pulseAnim={pulseAnim} />}
          {step === 'CONNECTING'  && <ConnectingStep />}
          {step === 'CREDENTIALS' && (
            <CredentialsStep
              ssid={ssid} setSsid={setSsid}
              password={password} setPassword={setPassword}
              showPass={showPass} setShowPass={setShowPass}
              onSend={handleSend}
            />
          )}
          {step === 'SENDING'     && <SendingStep />}
          {step === 'SUCCESS'     && <SuccessStep onDone={() => router.back()} />}
          {step === 'ERROR'       && <ErrorStep message={errorMsg} onRetry={handleReset} />}
        </Animated.View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Step components
// ─────────────────────────────────────────────────────────────────────────────

function IdleStep({ onStart }: { onStart: () => void }) {
  return (
    <ScrollView contentContainerStyle={styles.stepContainer} showsVerticalScrollIndicator={false}>
      <LinearGradient
        colors={['#1e3a5f', '#0f172a']}
        style={styles.idleHero}
      >
        <View style={styles.idleIconRing}>
          <Ionicons name="wifi" size={48} color={COLORS.accent} />
        </View>
        <Text style={styles.idleTitle}>Set Up Your Device</Text>
        <Text style={styles.idleBody}>
          Connect your AeroShield ESP32 to your home WiFi network using Bluetooth.
          No app hotspot required.
        </Text>
      </LinearGradient>

      <View style={styles.instructionCard}>
        <Text style={styles.instructionHeading}>Before you begin</Text>
        {[
          { icon: 'flash-outline',     text: 'Power on your AeroShield ESP32 device.' },
          { icon: 'bluetooth-outline', text: 'Bluetooth is enabled automatically on first boot.' },
          { icon: 'phone-portrait-outline', text: 'Make sure Bluetooth is turned on on this phone.' },
          { icon: 'wifi-outline',      text: 'Have your home WiFi name and password ready.' },
        ].map((item, i) => (
          <View key={i} style={styles.instructionRow}>
            <View style={styles.instructionIconBox}>
              <Ionicons name={item.icon as any} size={18} color={COLORS.accent} />
            </View>
            <Text style={styles.instructionText}>{item.text}</Text>
          </View>
        ))}
      </View>

      <TouchableOpacity style={styles.primaryBtn} onPress={onStart} activeOpacity={0.8}>
        <Ionicons name="bluetooth" size={20} color="#fff" />
        <Text style={styles.primaryBtnText}>Scan for Device</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function ScanningStep({
  devices,
  onSelect,
  scanSecs,
  pulseAnim,
}: {
  devices: FoundDevice[];
  onSelect: (d: FoundDevice) => void;
  scanSecs: number;
  pulseAnim: Animated.Value;
}) {
  return (
    <View style={[styles.stepContainer, { flex: 1 }]}>
      {/* Radar graphic */}
      <View style={styles.radarContainer}>
        <Animated.View style={[styles.radarRing, styles.radarRingOuter, { transform: [{ scale: pulseAnim }], opacity: 0.2 }]} />
        <Animated.View style={[styles.radarRing, styles.radarRingMiddle, { transform: [{ scale: pulseAnim }], opacity: 0.35 }]} />
        <View style={styles.radarCore}>
          <Ionicons name="bluetooth" size={36} color={COLORS.accent} />
        </View>
      </View>

      <Text style={styles.scanningTitle}>Searching for AeroShield…</Text>
      <Text style={styles.scanningMeta}>
        {devices.length === 0
          ? `Scanning ${scanSecs}s — make sure the device is powered on`
          : `${devices.length} device${devices.length > 1 ? 's' : ''} found`}
      </Text>

      {devices.length === 0 ? (
        <View style={styles.emptyDevices}>
          <ActivityIndicator size="small" color={COLORS.accent} />
          <Text style={styles.emptyDevicesText}>Waiting for device advertisement…</Text>
        </View>
      ) : (
        <FlatList
          data={devices}
          keyExtractor={(d) => d.id}
          style={styles.deviceList}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.deviceCard} onPress={() => onSelect(item)} activeOpacity={0.75}>
              <View style={styles.deviceCardLeft}>
                <View style={styles.deviceIcon}>
                  <Ionicons name="hardware-chip-outline" size={22} color={COLORS.accent} />
                </View>
                <View>
                  <Text style={styles.deviceName}>{item.name}</Text>
                  <Text style={styles.deviceId}>{item.id}</Text>
                </View>
              </View>
              <View style={styles.deviceCardRight}>
                {item.rssi !== null && (
                  <Text style={styles.deviceRssi}>{item.rssi} dBm</Text>
                )}
                <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
              </View>
            </TouchableOpacity>
          )}
          contentContainerStyle={{ paddingBottom: 24 }}
        />
      )}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function ConnectingStep() {
  return (
    <View style={[styles.stepContainer, styles.centerContent]}>
      <View style={styles.connectingRing}>
        <ActivityIndicator size="large" color={COLORS.accent} />
      </View>
      <Text style={styles.connectingTitle}>Connecting…</Text>
      <Text style={styles.connectingBody}>
        Establishing a secure Bluetooth connection with your AeroShield device.
      </Text>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function CredentialsStep({
  ssid, setSsid, password, setPassword, showPass, setShowPass, onSend,
}: {
  ssid: string; setSsid: (v: string) => void;
  password: string; setPassword: (v: string) => void;
  showPass: boolean; setShowPass: (v: boolean) => void;
  onSend: () => void;
}) {
  return (
    <ScrollView contentContainerStyle={styles.stepContainer} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={styles.credBanner}>
        <Ionicons name="hardware-chip" size={32} color={COLORS.connected} />
        <View style={{ marginLeft: 12 }}>
          <Text style={styles.credBannerTitle}>Device Connected</Text>
          <Text style={styles.credBannerSub}>Enter your home WiFi credentials below</Text>
        </View>
      </View>

      <View style={styles.formCard}>
        <Text style={styles.fieldLabel}>WiFi Network Name (SSID)</Text>
        <TextInput
          style={styles.textInput}
          value={ssid}
          onChangeText={setSsid}
          placeholder="e.g. MyHomeNetwork"
          placeholderTextColor={COLORS.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
        />

        <Text style={[styles.fieldLabel, { marginTop: 20 }]}>WiFi Password</Text>
        <View style={styles.passwordRow}>
          <TextInput
            style={[styles.textInput, { flex: 1, marginBottom: 0 }]}
            value={password}
            onChangeText={setPassword}
            placeholder="Enter password"
            placeholderTextColor={COLORS.textMuted}
            secureTextEntry={!showPass}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="send"
            onSubmitEditing={onSend}
          />
          <Pressable style={styles.eyeBtn} onPress={() => setShowPass(!showPass)}>
            <Ionicons name={showPass ? 'eye-off-outline' : 'eye-outline'} size={22} color={COLORS.textSecondary} />
          </Pressable>
        </View>
        <Text style={styles.fieldHint}>Leave blank if your network has no password.</Text>
      </View>

      <View style={styles.securityNote}>
        <Ionicons name="shield-checkmark-outline" size={16} color={COLORS.textMuted} />
        <Text style={styles.securityNoteText}>
          Credentials are transmitted locally via Bluetooth and never leave your device.
        </Text>
      </View>

      <TouchableOpacity style={styles.primaryBtn} onPress={onSend} activeOpacity={0.8}>
        <Ionicons name="send" size={20} color="#fff" />
        <Text style={styles.primaryBtnText}>Send to Device</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function SendingStep() {
  const dotScale = [
    useRef(new Animated.Value(1)).current,
    useRef(new Animated.Value(1)).current,
    useRef(new Animated.Value(1)).current,
  ];

  useEffect(() => {
    dotScale.forEach((anim, i) => {
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 200),
          Animated.timing(anim, { toValue: 1.5, duration: 400, useNativeDriver: true }),
          Animated.timing(anim, { toValue: 1.0, duration: 400, useNativeDriver: true }),
        ]),
      ).start();
    });
  }, []);

  return (
    <View style={[styles.stepContainer, styles.centerContent]}>
      <View style={styles.sendingIconWrap}>
        <Ionicons name="wifi" size={48} color={COLORS.accent} />
      </View>
      <View style={styles.dotsRow}>
        {dotScale.map((anim, i) => (
          <Animated.View key={i} style={[styles.dot, { transform: [{ scale: anim }] }]} />
        ))}
      </View>
      <Text style={styles.connectingTitle}>Sending Credentials…</Text>
      <Text style={styles.connectingBody}>
        Transmitting your WiFi details to the device via Bluetooth.{'\n'}
        This only takes a moment.
      </Text>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function SuccessStep({ onDone }: { onDone: () => void }) {
  const scaleAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(scaleAnim, {
      toValue: 1, friction: 5, tension: 80, useNativeDriver: true,
    }).start();
  }, []);

  return (
    <ScrollView contentContainerStyle={[styles.stepContainer, styles.centerContent]} showsVerticalScrollIndicator={false}>
      <Animated.View style={[styles.successRing, { transform: [{ scale: scaleAnim }] }]}>
        <Ionicons name="checkmark-circle" size={80} color={COLORS.connected} />
      </Animated.View>

      <Text style={styles.successTitle}>Setup Complete!</Text>
      <Text style={styles.successBody}>
        Your WiFi credentials have been saved to the AeroShield device.
      </Text>

      <View style={styles.successSteps}>
        {[
          'Device is saving credentials…',
          'Rebooting and connecting to WiFi…',
          'Sensor data will appear in the app shortly.',
        ].map((line, i) => (
          <View key={i} style={styles.successStepRow}>
            <Ionicons name="checkmark-circle-outline" size={16} color={COLORS.connected} />
            <Text style={styles.successStepText}>{line}</Text>
          </View>
        ))}
      </View>

      <TouchableOpacity style={styles.primaryBtn} onPress={onDone} activeOpacity={0.8}>
        <Text style={styles.primaryBtnText}>Back to Dashboard</Text>
        <Ionicons name="arrow-forward" size={20} color="#fff" />
      </TouchableOpacity>
    </ScrollView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function ErrorStep({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <ScrollView contentContainerStyle={[styles.stepContainer, styles.centerContent]} showsVerticalScrollIndicator={false}>
      <View style={styles.errorIconWrap}>
        <Ionicons name="close-circle" size={72} color={COLORS.disconnected} />
      </View>
      <Text style={styles.errorTitle}>Something went wrong</Text>
      <View style={styles.errorMsgBox}>
        <Text style={styles.errorMsgText}>{message}</Text>
      </View>
      <TouchableOpacity style={styles.primaryBtn} onPress={onRetry} activeOpacity={0.8}>
        <Ionicons name="refresh" size={20} color="#fff" />
        <Text style={styles.primaryBtnText}>Try Again</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },

  // Header
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: HORIZONTAL_PADDING, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: COLORS.border + '55',
  },
  closeBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: COLORS.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '700', color: COLORS.textPrimary },
  headerSubtitle: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },

  // Breadcrumb
  breadcrumb: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 16, paddingHorizontal: HORIZONTAL_PADDING,
    borderBottomWidth: 1, borderBottomColor: COLORS.border + '33',
  },
  breadcrumbDot: {
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5, borderColor: COLORS.border,
    alignItems: 'center', justifyContent: 'center',
  },
  breadcrumbDotActive: {
    backgroundColor: COLORS.accent, borderColor: COLORS.accent,
  },
  breadcrumbDotComplete: {
    backgroundColor: COLORS.connected, borderColor: COLORS.connected,
  },
  breadcrumbNum: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted },
  breadcrumbLine: { flex: 1, height: 2, backgroundColor: COLORS.border, marginHorizontal: 4 },
  breadcrumbLineComplete: { backgroundColor: COLORS.connected },

  // Shared step wrapper
  stepContainer: { paddingHorizontal: HORIZONTAL_PADDING, paddingTop: 24, paddingBottom: 32 },
  centerContent: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  // Primary button
  primaryBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 10, backgroundColor: COLORS.accent,
    paddingVertical: 16, borderRadius: 16, marginTop: 24,
    shadowColor: COLORS.accent, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35, shadowRadius: 12, elevation: 6,
  },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  // ── IDLE ──────────────────────────────────────────────────────────────────
  idleHero: {
    borderRadius: 20, padding: 28, alignItems: 'center', marginBottom: 20,
  },
  idleIconRing: {
    width: 96, height: 96, borderRadius: 48,
    backgroundColor: COLORS.accent + '22',
    borderWidth: 2, borderColor: COLORS.accent + '55',
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 20,
  },
  idleTitle: {
    fontSize: 24, fontWeight: '800', color: COLORS.textPrimary,
    textAlign: 'center', marginBottom: 12,
  },
  idleBody: {
    fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 22,
  },
  instructionCard: {
    backgroundColor: COLORS.surface, borderRadius: 16, padding: 20,
    borderWidth: 1, borderColor: COLORS.border + '55', marginBottom: 8,
  },
  instructionHeading: {
    fontSize: 13, fontWeight: '700', color: COLORS.textMuted,
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 16,
  },
  instructionRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  instructionIconBox: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: COLORS.accent + '18',
    alignItems: 'center', justifyContent: 'center', marginRight: 14,
  },
  instructionText: { flex: 1, fontSize: 14, color: COLORS.textSecondary, lineHeight: 20 },

  // ── SCANNING ──────────────────────────────────────────────────────────────
  radarContainer: { alignItems: 'center', justifyContent: 'center', height: 180, marginBottom: 24 },
  radarRing: { position: 'absolute', borderRadius: 999, backgroundColor: COLORS.accent },
  radarRingOuter: { width: 160, height: 160 },
  radarRingMiddle: { width: 120, height: 120 },
  radarCore: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: COLORS.surface,
    borderWidth: 2, borderColor: COLORS.accent + '88',
    alignItems: 'center', justifyContent: 'center',
  },
  scanningTitle: { fontSize: 20, fontWeight: '700', color: COLORS.textPrimary, textAlign: 'center' },
  scanningMeta: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center', marginTop: 6, marginBottom: 20 },
  emptyDevices: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'center' },
  emptyDevicesText: { color: COLORS.textMuted, fontSize: 13 },
  deviceList: { width: '100%', marginTop: 4 },
  deviceCard: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: COLORS.surface, borderRadius: 14, padding: 16, marginBottom: 10,
    borderWidth: 1, borderColor: COLORS.border + '55',
  },
  deviceCardLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  deviceCardRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  deviceIcon: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: COLORS.accent + '18',
    alignItems: 'center', justifyContent: 'center',
  },
  deviceName: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  deviceId: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  deviceRssi: { fontSize: 12, color: COLORS.textMuted },

  // ── CONNECTING ────────────────────────────────────────────────────────────
  connectingRing: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: COLORS.surface,
    borderWidth: 2, borderColor: COLORS.accent + '44',
    alignItems: 'center', justifyContent: 'center', marginBottom: 28,
  },
  connectingTitle: {
    fontSize: 22, fontWeight: '700', color: COLORS.textPrimary,
    marginBottom: 12, textAlign: 'center',
  },
  connectingBody: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 22, paddingHorizontal: 16 },

  // ── CREDENTIALS ───────────────────────────────────────────────────────────
  credBanner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.connected + '1A',
    borderRadius: 14, padding: 16, marginBottom: 20,
    borderWidth: 1, borderColor: COLORS.connected + '44',
  },
  credBannerTitle: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  credBannerSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  formCard: {
    backgroundColor: COLORS.surface, borderRadius: 16, padding: 20,
    borderWidth: 1, borderColor: COLORS.border + '55',
  },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 },
  textInput: {
    backgroundColor: COLORS.background, borderRadius: 12, paddingHorizontal: 16,
    paddingVertical: 14, color: COLORS.textPrimary, fontSize: 15,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 0,
  },
  passwordRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eyeBtn: { padding: 12, backgroundColor: COLORS.background, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border },
  fieldHint: { fontSize: 11, color: COLORS.textMuted, marginTop: 8 },
  securityNote: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: COLORS.surface, borderRadius: 12, padding: 14, marginTop: 16,
    borderWidth: 1, borderColor: COLORS.border + '33',
  },
  securityNoteText: { flex: 1, fontSize: 12, color: COLORS.textMuted, lineHeight: 18 },

  // ── SENDING ───────────────────────────────────────────────────────────────
  sendingIconWrap: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: COLORS.accent + '1A',
    borderWidth: 2, borderColor: COLORS.accent + '55',
    alignItems: 'center', justifyContent: 'center', marginBottom: 24,
  },
  dotsRow: { flexDirection: 'row', gap: 10, marginBottom: 24 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.accent },

  // ── SUCCESS ───────────────────────────────────────────────────────────────
  successRing: { marginBottom: 24 },
  successTitle: { fontSize: 28, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center', marginBottom: 12 },
  successBody: { fontSize: 15, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 22, marginBottom: 28 },
  successSteps: { width: '100%', backgroundColor: COLORS.surface, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: COLORS.border + '44' },
  successStepRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  successStepText: { flex: 1, fontSize: 13, color: COLORS.textSecondary, lineHeight: 20 },

  // ── ERROR ─────────────────────────────────────────────────────────────────
  errorIconWrap: { marginBottom: 20 },
  errorTitle: { fontSize: 22, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 16, textAlign: 'center' },
  errorMsgBox: {
    backgroundColor: '#7f1d1d33', borderRadius: 12, padding: 16, marginBottom: 8,
    borderWidth: 1, borderColor: '#ef444455', width: '100%',
  },
  errorMsgText: { color: '#fca5a5', fontSize: 13, lineHeight: 20, textAlign: 'center' },
});
