import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SCREEN_WIDTH, COLORS } from '../constants/theme';
import { getAirQualityColor, getDustAirQualityLevel } from '../utils/airQuality';
import { DashboardCard } from './DashboardCard';

interface DustHeroProps {
  dustIntensity: number;
}

export function DustHero({ dustIntensity }: DustHeroProps) {
  const qualityLevel = getDustAirQualityLevel(dustIntensity);
  const qualityColor = getAirQualityColor(qualityLevel);
  const ringSize = Math.min(SCREEN_WIDTH * 0.52, 220);
  const progress = Math.min(dustIntensity / 150, 1);

  return (
    <DashboardCard style={styles.heroCard}>
      <Text style={styles.sectionTitle}>Air Quality Overview</Text>
      <View style={styles.heroContent}>
        <View
          style={[
            styles.heroRing,
            {
              width: ringSize,
              height: ringSize,
              borderRadius: ringSize / 2,
              borderColor: `${qualityColor}33`,
            },
          ]}
        >
          <View
            style={[
              styles.heroRingInner,
              {
                width: ringSize - 24,
                height: ringSize - 24,
                borderRadius: (ringSize - 24) / 2,
                borderColor: qualityColor,
                borderWidth: 6,
                opacity: 0.35 + progress * 0.65,
              },
            ]}
          />
          <View style={styles.heroRingCenter}>
            <MaterialCommunityIcons name="blur" size={28} color={qualityColor} />
            <Text style={[styles.heroValue, { color: qualityColor }]}>
              {dustIntensity.toFixed(1)}
            </Text>
            <Text style={styles.heroUnit}>µg/m³</Text>
            <Text style={styles.heroLabel}>Dust Intensity</Text>
          </View>
        </View>
        <View style={[styles.qualityBadge, { backgroundColor: `${qualityColor}22` }]}>
          <View style={[styles.qualityDot, { backgroundColor: qualityColor }]} />
          <Text style={[styles.qualityText, { color: qualityColor }]}>{qualityLevel}</Text>
        </View>
      </View>
    </DashboardCard>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  heroContent: {
    alignItems: 'center',
    marginTop: 16,
    gap: 16,
  },
  heroRing: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    backgroundColor: COLORS.background,
  },
  heroRingInner: {
    position: 'absolute',
  },
  heroRingCenter: {
    alignItems: 'center',
    gap: 2,
  },
  heroValue: {
    fontSize: 36,
    fontWeight: '800',
    marginTop: 4,
  },
  heroUnit: {
    fontSize: 13,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  heroLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  qualityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  qualityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  qualityText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
