import type { PlayerColor } from '../engine/types';

export interface ColorTheme {
  label: string;
  main: string;
  soft: string;
  dark: string;
  textOnMain: string;
  ring: string;
}

export const PLAYER_THEME: Record<PlayerColor, ColorTheme> = {
  red: {
    label: 'Red',
    main: '#E63946',
    soft: '#FDE8EA',
    dark: '#A61B26',
    textOnMain: '#FFFDF8',
    ring: 'rgba(230, 57, 70, 0.55)',
  },
  green: {
    label: 'Green',
    main: '#1F9D55',
    soft: '#E3F7EB',
    dark: '#146638',
    textOnMain: '#FFFDF8',
    ring: 'rgba(31, 157, 85, 0.55)',
  },
  yellow: {
    label: 'Yellow',
    main: '#F4B400',
    soft: '#FFF6D6',
    dark: '#9C7000',
    textOnMain: '#1F1712',
    ring: 'rgba(244, 180, 0, 0.6)',
  },
  blue: {
    label: 'Blue',
    main: '#2563EB',
    soft: '#E6EEFE',
    dark: '#183F9A',
    textOnMain: '#FFFDF8',
    ring: 'rgba(37, 99, 235, 0.55)',
  },
};
