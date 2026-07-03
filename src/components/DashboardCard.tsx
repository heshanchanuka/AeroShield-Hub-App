import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { CARD_GAP, COLORS } from '../constants/theme';

interface DashboardCardProps {
  children: ReactNode;
  style?: object;
}

export function DashboardCard({ children, style }: DashboardCardProps) {
  return <View style={[styles.card, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border + '44',
    marginBottom: CARD_GAP,
  },
});
