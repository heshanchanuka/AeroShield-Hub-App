/**
 * wifi.tsx
 *
 * WiFi Network Management Screen
 *
 * Shows:
 *   • The most-recently provisioned (current) network at the top
 *   • A full list of all previously saved WiFi networks
 *   • Per-network: SSID, last-connected date, signal icon, reconnect + delete actions
 *
 * Reconnect flow:
 *   Tapping "Reconnect" navigates to the provisioning screen with the SSID and
 *   password pre-filled. The user only needs to follow the BLE scan/connect steps —
 *   credentials are sent automatically without re-typing.
 *
 * Security:
 *   All credentials are stored locally in AsyncStorage (never sent to cloud).
 *   Passwords are never shown on screen.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';

import { COLORS, HORIZONTAL_PADDING } from '../constants/theme';
import {
  getSavedNetworks,
  removeNetwork,
  SavedNetwork,
} from '../services/wifiNetworkService';
import { useCurrentStats } from '../hooks/useCurrentStats';
import { useEsp32Status, Esp32Status } from '../hooks/useEsp32Status';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function timeSince(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins  = Math.floor(diff / 60_000);
  const hours = Math.floor(diff / 3_600_000);
  const days  = Math.floor(diff / 86_400_000);
  if (mins < 1)   return 'Just now';
  if (mins < 60)  return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function WifiScreen() {
  const [networks, setNetworks]   = useState<SavedNetwork[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  // Live ESP32 connectivity — derived from MQTT data freshness
  const { stats } = useCurrentStats();
  const esp32Status = useEsp32Status(stats.lastUpdated);

  const loadNetworks = useCallback(async () => {
    const data = await getSavedNetworks();
    setNetworks(data);
  }, []);

  useEffect(() => {
    loadNetworks();
    Animated.timing(fadeAnim, {
      toValue: 1, duration: 400, useNativeDriver: true,
    }).start();
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadNetworks();
    setRefreshing(false);
  }, [loadNetworks]);

  const handleReconnect = useCallback((network: SavedNetwork) => {
    router.push({
      pathname: '/provisioning',
      params: {
        prefillSsid:     network.ssid,
        prefillPassword: network.password,
      },
    });
  }, []);

  const handleDelete = useCallback((network: SavedNetwork) => {
    Alert.alert(
      'Remove Network',
      `Remove "${network.ssid}" from saved networks? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await removeNetwork(network.ssid);
            await loadNetworks();
          },
        },
      ],
    );
  }, [loadNetworks]);

  const currentNetwork   = networks[0] ?? null;   // most-recently provisioned
  const previousNetworks = networks.slice(1);     // older entries

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="arrow-back" size={22} color={COLORS.textSecondary} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>WiFi Networks</Text>
          <Text style={styles.headerSubtitle}>Manage AeroShield connections</Text>
        </View>
        {/* spacer to balance the back button */}
        <View style={{ width: 40 }} />
      </View>

      <Animated.View style={[{ flex: 1 }, { opacity: fadeAnim }]}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={COLORS.accent}
            />
          }
        >
          {/* ── Zero-networks hero (shown only when nothing saved yet) ────── */}
          {networks.length === 0 ? (
            <NeverConnectedHero />
          ) : (
            <>
              {/* ── Current / Active Network ─────────────────────────────── */}
              <Text style={styles.sectionLabel}>Current Network</Text>
              <CurrentNetworkCard
                network={currentNetwork!}
                esp32Status={esp32Status}
                onReconnect={handleReconnect}
              />

              {/* ── Saved Networks List ──────────────────────────────────── */}
              {previousNetworks.length > 0 && (
                <>
                  <View style={styles.sectionRow}>
                    <Text style={styles.sectionLabel}>Previously Connected</Text>
                    <Text style={styles.sectionCount}>{previousNetworks.length}</Text>
                  </View>
                  {previousNetworks.map((net) => (
                    <SavedNetworkCard
                      key={net.ssid}
                      network={net}
                      onReconnect={handleReconnect}
                      onDelete={handleDelete}
                    />
                  ))}
                </>
              )}

            </>
          )}

          {/* ── Add New Network ─────────────────────────────────────────── */}
          <TouchableOpacity
            style={styles.addNewBtn}
            onPress={() => router.push('/provisioning')}
            activeOpacity={0.8}
          >
            <View style={styles.addNewIcon}>
              <Ionicons name="add" size={22} color={COLORS.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.addNewTitle}>Connect to New Network</Text>
              <Text style={styles.addNewSub}>Use Bluetooth to provision a new WiFi network</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>

          {/* ── Info Banner ─────────────────────────────────────────────── */}
          <View style={styles.infoBanner}>
            <Ionicons name="shield-checkmark-outline" size={16} color={COLORS.textMuted} />
            <Text style={styles.infoText}>
              Passwords are stored locally on this device and are never sent to the cloud.
            </Text>
          </View>
        </ScrollView>
      </Animated.View>
    </SafeAreaView>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

/**
 * Shown as the primary content when no networks have ever been saved.
 * Makes it crystal-clear that the user needs to connect to WiFi via BLE.
 */
function NeverConnectedHero() {
  const scaleAnim = useRef(new Animated.Value(0.85)).current;

  useEffect(() => {
    Animated.spring(scaleAnim, {
      toValue: 1, friction: 6, tension: 90, useNativeDriver: true,
    }).start();
  }, []);

  return (
    <View style={styles.heroContainer}>
      <Animated.View style={[styles.heroIconWrap, { transform: [{ scale: scaleAnim }] }]}>
        <LinearGradient
          colors={['#0f3460', '#1a1a2e']}
          style={styles.heroIconGradient}
        >
          <Ionicons name="wifi-outline" size={56} color={COLORS.accent} />
        </LinearGradient>
      </Animated.View>

      <Text style={styles.heroTitle}>No WiFi Network Connected</Text>
      <Text style={styles.heroBody}>
        Your AeroShield device needs to be connected to a WiFi network to send sensor
        data to the app. Use Bluetooth to provision it now.
      </Text>

      <TouchableOpacity
        style={styles.heroCta}
        onPress={() => router.push('/provisioning')}
        activeOpacity={0.85}
      >
        <Ionicons name="bluetooth" size={20} color="#fff" />
        <Text style={styles.heroCtaText}>Connect to WiFi</Text>
      </TouchableOpacity>

      <View style={styles.heroSteps}>
        {[
          { icon: 'flash-outline',     text: 'Power on your AeroShield ESP32' },
          { icon: 'bluetooth-outline', text: 'Tap "Connect to WiFi" above' },
          { icon: 'wifi-outline',      text: 'Enter your home WiFi credentials' },
          { icon: 'checkmark-circle-outline', text: 'Device reboots and connects automatically' },
        ].map((step, i) => (
          <View key={i} style={styles.heroStep}>
            <View style={styles.heroStepIcon}>
              <Ionicons name={step.icon as any} size={16} color={COLORS.accent} />
            </View>
            <Text style={styles.heroStepText}>{step.text}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function CurrentNetworkCard({
  network,
  esp32Status,
  onReconnect,
}: {
  network: SavedNetwork;
  esp32Status: Esp32Status;
  onReconnect: (n: SavedNetwork) => void;
}) {
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.3, duration: 1200, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1.0, duration: 1200, useNativeDriver: true }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, []);

  // Status-driven colours
  const dotColor =
    esp32Status === 'online'  ? COLORS.connected :
    esp32Status === 'offline' ? COLORS.disconnected :
    COLORS.textMuted;

  const statusLabel =
    esp32Status === 'online'  ? 'Connected' :
    esp32Status === 'offline' ? 'WiFi Disconnected' :
    'Waiting for data…';

  const gradientColors: [string, string] =
    esp32Status === 'offline'
      ? ['#3b0f0f', '#1a0505']
      : ['#0f3460', '#1a1a2e'];

  return (
    <LinearGradient
      colors={gradientColors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        styles.currentCard,
        esp32Status === 'offline' && styles.currentCardOffline,
      ]}
    >
      {/* Status badge row */}
      <View style={styles.currentCardTop}>
        <View style={styles.liveIndicator}>
          <Animated.View
            style={[
              styles.liveDotRing,
              { backgroundColor: dotColor, transform: [{ scale: pulseAnim }], opacity: 0.35 },
            ]}
          />
          <View style={[styles.liveDot, { backgroundColor: dotColor }]} />
        </View>
        <Text style={[styles.liveLabel, { color: dotColor }]}>{statusLabel}</Text>
      </View>

      {/* SSID + provisioned date */}
      <View style={styles.currentCardBody}>
        <View style={[
          styles.currentWifiIcon,
          esp32Status === 'offline' && { backgroundColor: COLORS.disconnected + '18', borderColor: COLORS.disconnected + '30' },
        ]}>
          <Ionicons
            name={esp32Status === 'offline' ? 'wifi' : 'wifi'}
            size={32}
            color={esp32Status === 'offline' ? COLORS.disconnected : COLORS.accent}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.currentSsid} numberOfLines={1}>
            {network.ssid}
          </Text>
          <Text style={styles.currentMeta}>
            Last provisioned {formatDate(network.connectedAt)}
          </Text>
        </View>
      </View>

      {/* Offline warning banner */}
      {esp32Status === 'offline' && (
        <View style={styles.offlineBanner}>
          <Ionicons name="warning-outline" size={15} color="#fca5a5" />
          <Text style={styles.offlineBannerText}>
            ESP32 is not sending data. Check that it is powered on and within WiFi range.
          </Text>
        </View>
      )}

      {/* Reconnect button — always available */}
      <TouchableOpacity
        style={[
          styles.reconnectBtnPrimary,
          esp32Status === 'offline' && styles.reconnectBtnOffline,
        ]}
        onPress={() => onReconnect(network)}
        activeOpacity={0.8}
      >
        <Ionicons name="bluetooth" size={16} color="#fff" />
        <Text style={styles.reconnectBtnPrimaryText}>
          {esp32Status === 'offline' ? 'Reconnect via BLE' : 'Change Network via BLE'}
        </Text>
      </TouchableOpacity>
    </LinearGradient>
  );
}


function EmptyCurrentCard() {
  return (
    <View style={styles.emptyCurrentCard}>
      <Ionicons name="wifi-outline" size={40} color={COLORS.textMuted} />
      <Text style={styles.emptyCurrentTitle}>No network provisioned yet</Text>
      <Text style={styles.emptyCurrentSub}>
        Use the "Connect to New Network" button below to get started.
      </Text>
    </View>
  );
}

function EmptyHistoryCard() {
  return (
    <View style={styles.emptyHistoryCard}>
      <Ionicons name="time-outline" size={28} color={COLORS.textMuted} />
      <Text style={styles.emptyHistoryText}>No other networks in history</Text>
    </View>
  );
}

function SavedNetworkCard({
  network,
  onReconnect,
  onDelete,
}: {
  network: SavedNetwork;
  onReconnect: (n: SavedNetwork) => void;
  onDelete: (n: SavedNetwork) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const expandAnim = useRef(new Animated.Value(0)).current;

  const toggleExpand = () => {
    const toValue = expanded ? 0 : 1;
    Animated.spring(expandAnim, {
      toValue, friction: 8, tension: 100, useNativeDriver: false,
    }).start();
    setExpanded((prev) => !prev);
  };

  const expandedHeight = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 70],
  });

  return (
    <View style={styles.savedCard}>
      {/* Main row — always visible */}
      <Pressable style={styles.savedCardRow} onPress={toggleExpand}>
        <View style={styles.savedWifiIcon}>
          <Ionicons name="wifi" size={20} color={COLORS.textSecondary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.savedSsid} numberOfLines={1}>{network.ssid}</Text>
          <Text style={styles.savedMeta}>{timeSince(network.connectedAt)}</Text>
        </View>
        <View style={styles.savedCardActions}>
          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={() => onDelete(network)}
            hitSlop={6}
          >
            <Ionicons name="trash-outline" size={16} color={COLORS.disconnected} />
          </TouchableOpacity>
          <Ionicons
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={16}
            color={COLORS.textMuted}
          />
        </View>
      </Pressable>

      {/* Expandable reconnect row */}
      <Animated.View style={{ height: expandedHeight, overflow: 'hidden' }}>
        <View style={styles.expandedContent}>
          <Text style={styles.expandedDate}>
            Last connected: {formatDate(network.connectedAt)}
          </Text>
          <TouchableOpacity
            style={styles.reconnectBtnSecondary}
            onPress={() => onReconnect(network)}
            activeOpacity={0.8}
          >
            <Ionicons name="bluetooth" size={15} color={COLORS.accent} />
            <Text style={styles.reconnectBtnSecondaryText}>Reconnect via BLE</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },

  // Header
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: HORIZONTAL_PADDING, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: COLORS.border + '55',
  },
  backBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: COLORS.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '700', color: COLORS.textPrimary },
  headerSubtitle: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },

  // Scroll
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingTop: 24,
    paddingBottom: 40,
    gap: 12,
  },

  // Section labels
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 4,
    marginTop: 4,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionCount: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.accent,
    backgroundColor: COLORS.accent + '22',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },

  // ── Current network card ───────────────────────────────────────────────────
  currentCard: {
    borderRadius: 20,
    padding: 20,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: COLORS.accent + '30',
  },
  currentCardOffline: {
    borderColor: COLORS.disconnected + '55',
  },
  currentCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  liveIndicator: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  liveDotRing: {
    position: 'absolute',
    width: 16, height: 16, borderRadius: 8,
    // backgroundColor set inline based on esp32Status
  },
  liveDot: {
    width: 8, height: 8, borderRadius: 4,
    // backgroundColor set inline based on esp32Status
  },
  liveLabel: { fontSize: 12, fontWeight: '600', color: COLORS.connected },
  currentCardBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginBottom: 20,
  },
  currentWifiIcon: {
    width: 60, height: 60, borderRadius: 18,
    backgroundColor: COLORS.accent + '18',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: COLORS.accent + '30',
  },
  currentSsid: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
  },
  currentMeta: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#7f1d1d55',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#ef444455',
  },
  offlineBannerText: {
    flex: 1, fontSize: 12, color: '#fca5a5', lineHeight: 18,
  },
  reconnectBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.accent,
    paddingVertical: 13,
    borderRadius: 13,
    shadowColor: COLORS.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  reconnectBtnOffline: {
    backgroundColor: COLORS.disconnected,
    shadowColor: COLORS.disconnected,
  },
  reconnectBtnPrimaryText: {
    color: '#fff', fontSize: 15, fontWeight: '700',
  },

  // ── Empty states ───────────────────────────────────────────────────────────
  emptyCurrentCard: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 32,
    borderWidth: 1,
    borderColor: COLORS.border + '44',
    borderStyle: 'dashed',
    gap: 8,
    marginBottom: 4,
  },
  emptyCurrentTitle: {
    fontSize: 15, fontWeight: '700', color: COLORS.textSecondary,
  },
  emptyCurrentSub: {
    fontSize: 13, color: COLORS.textMuted, textAlign: 'center', lineHeight: 20,
  },
  emptyHistoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border + '44',
  },
  emptyHistoryText: {
    fontSize: 13, color: COLORS.textMuted,
  },

  // ── Saved network card ────────────────────────────────────────────────────
  savedCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border + '55',
    overflow: 'hidden',
  },
  savedCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 12,
  },
  savedWifiIcon: {
    width: 42, height: 42, borderRadius: 12,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center', justifyContent: 'center',
  },
  savedSsid: {
    fontSize: 15, fontWeight: '700', color: COLORS.textPrimary,
  },
  savedMeta: {
    fontSize: 12, color: COLORS.textMuted, marginTop: 2,
  },
  savedCardActions: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  deleteBtn: {
    width: 32, height: 32, borderRadius: 8,
    backgroundColor: COLORS.disconnected + '18',
    alignItems: 'center', justifyContent: 'center',
  },
  expandedContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    paddingTop: 2,
    borderTopWidth: 1,
    borderTopColor: COLORS.border + '33',
  },
  expandedDate: {
    fontSize: 12, color: COLORS.textMuted, flex: 1,
  },
  reconnectBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.accent + '18',
    borderWidth: 1,
    borderColor: COLORS.accent + '44',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  reconnectBtnSecondaryText: {
    color: COLORS.accent, fontSize: 13, fontWeight: '700',
  },

  // ── Add new button ─────────────────────────────────────────────────────────
  addNewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border + '55',
    marginTop: 4,
  },
  addNewIcon: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: COLORS.accent + '18',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: COLORS.accent + '30',
  },
  addNewTitle: {
    fontSize: 15, fontWeight: '700', color: COLORS.textPrimary,
  },
  addNewSub: {
    fontSize: 12, color: COLORS.textMuted, marginTop: 2,
  },

  // ── Info banner ────────────────────────────────────────────────────────────
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border + '33',
    marginTop: 4,
  },
  infoText: {
    flex: 1, fontSize: 12, color: COLORS.textMuted, lineHeight: 18,
  },

  // ── Never-connected hero ───────────────────────────────────────────────────
  heroContainer: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 8,
  },
  heroIconWrap: {
    marginBottom: 24,
  },
  heroIconGradient: {
    width: 120, height: 120, borderRadius: 36,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: COLORS.accent + '30',
  },
  heroTitle: {
    fontSize: 22, fontWeight: '800', color: COLORS.textPrimary,
    textAlign: 'center', marginBottom: 12, letterSpacing: -0.3,
  },
  heroBody: {
    fontSize: 14, color: COLORS.textSecondary, textAlign: 'center',
    lineHeight: 22, paddingHorizontal: 8, marginBottom: 28,
  },
  heroCta: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 10,
    backgroundColor: COLORS.accent,
    paddingVertical: 16, paddingHorizontal: 32,
    borderRadius: 16, marginBottom: 32, width: '100%',
    shadowColor: COLORS.accent, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
  },
  heroCtaText: {
    color: '#fff', fontSize: 17, fontWeight: '800',
  },
  heroSteps: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderRadius: 16, padding: 20,
    borderWidth: 1, borderColor: COLORS.border + '44',
    gap: 14,
  },
  heroStep: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
  },
  heroStepIcon: {
    width: 34, height: 34, borderRadius: 10,
    backgroundColor: COLORS.accent + '18',
    alignItems: 'center', justifyContent: 'center',
  },
  heroStepText: {
    flex: 1, fontSize: 14, color: COLORS.textSecondary, lineHeight: 20,
  },
});
