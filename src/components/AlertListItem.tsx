import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/theme';
import { PurifierAlert } from '../types/alert';

interface AlertListItemProps {
  alert: PurifierAlert;
}

function getSeverityStyles(severity: PurifierAlert['severity']) {
  switch (severity) {
    case 'Danger':
      return {
        borderColor: COLORS.danger,
        backgroundColor: '#7f1d1d33',
        accent: COLORS.danger,
        icon: 'skull' as const,
      };
    case 'Caution':
      return {
        borderColor: COLORS.caution,
        backgroundColor: '#9a341233',
        accent: COLORS.caution,
        icon: 'warning' as const,
      };
    default:
      return {
        borderColor: COLORS.accent,
        backgroundColor: '#0c4a6e33',
        accent: COLORS.accent,
        icon: 'information-circle' as const,
      };
  }
}

function formatAlertTimestamp(isoString: string): string {
  try {
    return new Date(isoString).toLocaleString();
  } catch {
    return isoString;
  }
}

export function AlertListItem({ alert }: AlertListItemProps) {
  const stylesForSeverity = getSeverityStyles(alert.severity);

  return (
    <View
      style={[
        styles.container,
        {
          borderColor: stylesForSeverity.borderColor + '88',
          backgroundColor: stylesForSeverity.backgroundColor,
        },
      ]}
    >
      <View style={styles.header}>
        <View style={[styles.iconWrap, { backgroundColor: stylesForSeverity.accent + '22' }]}>
          <Ionicons name={stylesForSeverity.icon} size={20} color={stylesForSeverity.accent} />
        </View>
        <View style={styles.headerText}>
          <Text style={[styles.gasType, { color: stylesForSeverity.accent }]}>
            {alert.gasType} · {alert.severity}
          </Text>
          <Text style={styles.timestamp}>
            {formatAlertTimestamp(alert.timestamp)}
          </Text>
        </View>
      </View>
      <Text style={styles.message}>{alert.message}</Text>
    </View>
  );
}


const styles = StyleSheet.create({
  container: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  gasType: {
    fontSize: 13,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  timestamp: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  message: {
    fontSize: 14,
    color: COLORS.textPrimary,
    lineHeight: 20,
  },
});
