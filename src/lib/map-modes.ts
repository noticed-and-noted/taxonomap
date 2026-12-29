/** The map page's modes as the switches show them: label, description and icon, in the order they appear. */
import type { MapMode } from '~/stores/mode';

export interface ModeOption {
  value: MapMode;
  label: string;
  /** One line on what the mode shows, under its name in the desktop switcher. */
  description: string;
  /** 24×24 stroke path. */
  icon: string;
}

const DOT_CENTRES = [
  [6, 8],
  [13, 5],
  [18, 11],
  [10, 13],
  [16, 18],
  [6, 18],
];
const DOTS_ICON = DOT_CENTRES.map(([across, down]) => `M${across! - 1} ${down}a1 1 0 1 0 2 0 1 1 0 1 0-2 0`).join('');

export const MODE_OPTIONS: readonly ModeOption[] = [
  {
    value: 'explore',
    label: 'Explore',
    description: 'Find species and records on the map',
    icon: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  },
  {
    value: 'dots',
    label: 'Dots',
    description: 'Every recorded place, as a point of light',
    // Small circles, as the stroke alone draws pinpricks.
    icon: DOTS_ICON,
  },
  {
    value: 'near',
    label: 'Near me',
    description: 'All species and records in a radius',
    icon: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  },
  {
    value: 'analyse',
    label: 'Analyse',
    description: 'Statistics and time series analysis',
    icon: 'M4 4v16h16M8 15l3.5-4 3 2.5L20 7',
  },
];
