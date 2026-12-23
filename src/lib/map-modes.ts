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

export const MODE_OPTIONS: readonly ModeOption[] = [
  {
    value: 'explore',
    label: 'Explore',
    description: 'Find species and records on the map',
    icon: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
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
  {
    value: 'areas',
    label: 'Areas',
    description: 'Draw areas and compare their records',
    icon: 'M6 6.5l11-1.5 2 9-7 5-7-4zM4.5 6.5a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0M15.5 5a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0M10.5 19a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0',
  },
];
