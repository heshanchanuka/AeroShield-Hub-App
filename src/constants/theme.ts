import { Dimensions } from 'react-native';

export const { width: SCREEN_WIDTH } = Dimensions.get('window');

export const HORIZONTAL_PADDING = SCREEN_WIDTH < 360 ? 16 : 20;
export const CARD_GAP = 12;
export const GRID_ITEM_WIDTH = (SCREEN_WIDTH - HORIZONTAL_PADDING * 2 - CARD_GAP) / 2;

export const COLORS = {
  background: '#0f172a',
  surface: '#1e293b',
  surfaceElevated: '#334155',
  border: '#475569',
  textPrimary: '#f8fafc',
  textSecondary: '#94a3b8',
  textMuted: '#64748b',
  accent: '#38bdf8',
  connected: '#22c55e',
  connecting: '#eab308',
  disconnected: '#ef4444',
  caution: '#f97316',
  danger: '#ef4444',
  chartDust: '#a78bfa',
  chartTemp: '#f97316',
  chartHumidity: '#38bdf8',
  tabBar: '#1e293b',
  tabBarBorder: '#334155',
};

export const FILTER_MAX_WEAR = 500_000;
