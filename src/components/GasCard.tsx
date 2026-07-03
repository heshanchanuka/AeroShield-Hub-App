import { StyleSheet, Text, View } from 'react-native';
import { GRID_ITEM_WIDTH, COLORS } from '../constants/theme';
import { DashboardCard } from './DashboardCard';

interface GasCardProps {
  name: string;
  formula: string;
  value: number;
  unit: string;
  severityColor: string;
}

export function GasCard({ name, formula, value, unit, severityColor }: GasCardProps) {
  return (
    <DashboardCard style={styles.gasCard}>
      <View style={styles.gasHeader}>
        <View>
          <Text style={styles.gasName}>{name}</Text>
          <Text style={styles.gasFormula}>{formula}</Text>
        </View>
        <View style={[styles.severityDot, { backgroundColor: severityColor }]} />
      </View>
      <Text style={[styles.gasValue, { color: severityColor }]}>
        {value.toFixed(1)}
        <Text style={styles.gasUnit}> {unit}</Text>
      </Text>
    </DashboardCard>
  );
}

const styles = StyleSheet.create({
  gasCard: {
    width: GRID_ITEM_WIDTH,
    minHeight: 110,
    marginBottom: 0,
  },
  gasHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  gasName: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  gasFormula: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  severityDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 4,
  },
  gasValue: {
    fontSize: 26,
    fontWeight: '800',
  },
  gasUnit: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textMuted,
  },
});
