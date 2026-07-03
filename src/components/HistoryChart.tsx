import { StyleSheet, Text, View } from 'react-native';
import { LineChart } from 'react-native-gifted-charts';
import { SCREEN_WIDTH, COLORS } from '../constants/theme';
import { ChartPoint } from '../types/history';
import { DashboardCard } from './DashboardCard';

interface HistoryChartProps {
  title: string;
  unit: string;
  color: string;
  data: ChartPoint[];
}

export function HistoryChart({ title, unit, color, data }: HistoryChartProps) {
  const chartWidth = SCREEN_WIDTH - 80;
  const values = data.map((point) => point.value);
  const maxValue = values.length > 0 ? Math.max(...values) * 1.15 : 10;
  const minValue = values.length > 0 ? Math.min(...values) * 0.85 : 0;

  return (
    <DashboardCard style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <Text style={[styles.unit, { color }]}>{unit}</Text>
      </View>

      {data.length === 0 ? (
        <Text style={styles.emptyText}>No readings for the selected period.</Text>
      ) : (
        <LineChart
          data={data}
          width={chartWidth}
          height={180}
          color={color}
          thickness={2}
          hideRules={false}
          rulesColor={COLORS.border + '66'}
          rulesType="solid"
          yAxisColor={COLORS.border}
          xAxisColor={COLORS.border}
          yAxisTextStyle={styles.axisText}
          xAxisLabelTextStyle={styles.axisText}
          backgroundColor={COLORS.surface}
          areaChart
          startFillColor={color + '55'}
          endFillColor={color + '10'}
          startOpacity={0.35}
          endOpacity={0.05}
          spacing={Math.max(18, chartWidth / Math.max(data.length, 1))}
          initialSpacing={12}
          endSpacing={12}
          maxValue={maxValue}
          yAxisOffset={minValue > 0 ? minValue * 0.9 : 0}
          curved
          isAnimated
          animationDuration={600}
          pointerConfig={{
            pointerStripColor: color,
            pointerColor: color,
            radius: 5,
            pointerLabelWidth: 120,
            pointerLabelHeight: 40,
            activatePointersOnLongPress: true,
            pointerLabelComponent: (items: { value: number }[]) => (
              <View style={styles.tooltip}>
                <Text style={styles.tooltipText}>
                  {items[0]?.value?.toFixed(1)} {unit}
                </Text>
              </View>
            ),
          }}
        />
      )}
    </DashboardCard>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  unit: {
    fontSize: 12,
    fontWeight: '600',
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 13,
    paddingVertical: 40,
    textAlign: 'center',
  },
  axisText: {
    color: COLORS.textMuted,
    fontSize: 10,
  },
  tooltip: {
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tooltipText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '600',
  },
});
