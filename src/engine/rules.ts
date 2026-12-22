import type { RulesConfig } from './types';

export const DEFAULT_RULES: RulesConfig = {
  rollToExitBase: 6,
  extraTurnOnSix: true,
  extraTurnOnCapture: true,
  extraTurnOnHome: true,
  maxConsecutiveSixes: 3,
  exactRollToFinish: true,
  safeCellsEnabled: true,
  endOnFirstWinner: true,
  fairStartMaxMisses: 6,
};
