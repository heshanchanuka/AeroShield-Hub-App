import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/theme';
import { ConnectionStatus } from '../types/sensor';

interface ConnectionIndicatorProps {
  status: ConnectionStatus;
}

export function ConnectionIndicator({ status }: ConnectionIndicatorProps) {
  const config = useMemo(() => {
    switch (status) {
      case 'connected':
        return { label: 'Connected', color: COLORS.connected, icon: 'wifi' as const };
      case 'connecting':
        return { label: 'Connecting', color: COLORS.connecting, icon: 'sync' as const };
      case 'disconnected':
        return { label: 'Disconnected', color: COLORS.disconnected, icon: 'cloud-offline' as const };
    }
  }, [status]);

  return (
    <View style={[styles.connectionBadge, { borderColor: `${config.color}55` }]}>
      <Ionicons name={config.icon} size={14} color={config.color} />
      <Text style={[styles.connectionText, { color: config.color }]}>{config.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  connectionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    backgroundColor: COLORS.surface,
  },
  connectionText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
