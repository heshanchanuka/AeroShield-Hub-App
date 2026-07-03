import { AirQualityLevel } from '../types/sensor';

const FAN_PWM_MIN = 150;
const FAN_PWM_MAX = 255;

export function mapFanPwmToPercent(pwm: number): number {
  const clamped = Math.min(FAN_PWM_MAX, Math.max(FAN_PWM_MIN, pwm));
  return Math.round(((clamped - FAN_PWM_MIN) / (FAN_PWM_MAX - FAN_PWM_MIN)) * 100);
}

export function getDustAirQualityLevel(dustUgM3: number): AirQualityLevel {
  if (dustUgM3 < 35) return 'Good';
  if (dustUgM3 < 75) return 'Moderate';
  if (dustUgM3 < 150) return 'Poor';
  return 'Hazardous';
}

export function getAirQualityColor(level: AirQualityLevel): string {
  switch (level) {
    case 'Good':
      return '#22c55e';
    case 'Moderate':
      return '#eab308';
    case 'Poor':
      return '#f97316';
    case 'Hazardous':
      return '#ef4444';
  }
}

export type GasSeverity = 'safe' | 'caution' | 'danger';

export function getCo2Severity(ppm: number): GasSeverity {
  if (ppm < 800) return 'safe';
  if (ppm < 1500) return 'caution';
  return 'danger';
}

export function getCoSeverity(ppm: number): GasSeverity {
  if (ppm < 9) return 'safe';
  if (ppm < 35) return 'caution';
  return 'danger';
}

export function getNh3Severity(ppm: number): GasSeverity {
  if (ppm < 25) return 'safe';
  if (ppm < 50) return 'caution';
  return 'danger';
}

export function getH2Severity(ppm: number): GasSeverity {
  if (ppm < 100) return 'safe';
  if (ppm < 500) return 'caution';
  return 'danger';
}

export function getGasSeverityColor(severity: GasSeverity): string {
  switch (severity) {
    case 'safe':
      return '#22c55e';
    case 'caution':
      return '#eab308';
    case 'danger':
      return '#ef4444';
  }
}
