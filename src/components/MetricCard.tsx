import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GRID_ITEM_WIDTH, COLORS } from '../constants/theme';
import { DashboardCard } from './DashboardCard';

interface MetricCardProps {
  icon: ReactNode;
  label: string;
  value: string;
  unit: string;
  accentColor?: string;
}

export function MetricCard({
  icon,
  label,
  value,
  unit,
  accentColor = COLORS.accent,
}: MetricCardProps) {
  return (
    <DashboardCard style={styles.metricCard}>
      <View style={[styles.metricIconWrap, { backgroundColor: `${accentColor}22` }]}>
        {icon}
      </View>
      <Text style={styles.metricLabel}>{label}</Text>
      <View style={styles.metricValueRow}>
        <Text style={[styles.metricValue, { color: accentColor }]}>{value}</Text>
        <Text style={styles.metricUnit}>{unit}</Text>
      </View>
    </DashboardCard>
  );
}

const styles = StyleSheet.create({
  metricCard: {
    width: GRID_ITEM_WIDTH,
    padding: 14,
    marginBottom: 0,
  },
  metricIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  metricLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  metricValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  metricValue: {
    fontSize: 24,
    fontWeight: '800',
  },
  metricUnit: {
    fontSize: 13,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
});
