import type { GridCoord, PlayerColor } from './types';

export const BOARD_SIZE = 15;
export const MAIN_TRACK_LENGTH = 52;
export const BASE_POSITION = -1;
export const TRACK_START_POSITION = 0;
export const TRACK_LAST_POSITION = 50;
export const HOME_COLUMN_START_POSITION = 51;
export const HOME_COLUMN_END_POSITION = 55;
export const HOME_FINISH_POSITION = 56;
export const TOKENS_PER_PLAYER = 4;

/** Clockwise turn order around the board */
export const CLOCKWISE_COLORS: readonly PlayerColor[] = ['red', 'green', 'yellow', 'blue'];

/**
 * Exact 52-cell clockwise outer track on a 15x15 grid (0-indexed row, col).
 * Every player walks 51 cells (relative 0..50) starting from their startIndex,
 * then turns into their private 5-cell home column (51..55), ending at home (56).
 */
export const MAIN_TRACK_COORDS: readonly GridCoord[] = [
  // Red arm -> up left side of Green arm
  { row: 6, col: 1 },  // 0  - Red Start (Safe)
  { row: 6, col: 2 },  // 1
  { row: 6, col: 3 },  // 2
  { row: 6, col: 4 },  // 3
  { row: 6, col: 5 },  // 4
  { row: 5, col: 6 },  // 5
  { row: 4, col: 6 },  // 6
  { row: 3, col: 6 },  // 7
  { row: 2, col: 6 },  // 8  - Star Safe
  { row: 1, col: 6 },  // 9
  { row: 0, col: 6 },  // 10
  { row: 0, col: 7 },  // 11 - Green home-column entry turn
  { row: 0, col: 8 },  // 12
  // Green arm -> right side of Yellow arm
  { row: 1, col: 8 },  // 13 - Green Start (Safe)
  { row: 2, col: 8 },  // 14
  { row: 3, col: 8 },  // 15
  { row: 4, col: 8 },  // 16
  { row: 5, col: 8 },  // 17
  { row: 6, col: 9 },  // 18
  { row: 6, col: 10 }, // 19
  { row: 6, col: 11 }, // 20
  { row: 6, col: 12 }, // 21 - Star Safe
  { row: 6, col: 13 }, // 22
  { row: 6, col: 14 }, // 23
  { row: 7, col: 14 }, // 24 - Yellow home-column entry turn
  { row: 8, col: 14 }, // 25
  // Yellow arm -> down left side of Blue arm
  { row: 8, col: 13 }, // 26 - Yellow Start (Safe)
  { row: 8, col: 12 }, // 27
  { row: 8, col: 11 }, // 28
  { row: 8, col: 10 }, // 29
  { row: 8, col: 9 },  // 30
  { row: 9, col: 8 },  // 31
  { row: 10, col: 8 }, // 32
  { row: 11, col: 8 }, // 33
  { row: 12, col: 8 }, // 34 - Star Safe
  { row: 13, col: 8 }, // 35
  { row: 14, col: 8 }, // 36
  { row: 14, col: 7 }, // 37 - Blue home-column entry turn
  { row: 14, col: 6 }, // 38
  // Blue arm -> left back to Red
  { row: 13, col: 6 }, // 39 - Blue Start (Safe)
  { row: 12, col: 6 }, // 40
  { row: 11, col: 6 }, // 41
  { row: 10, col: 6 }, // 42
  { row: 9, col: 6 },  // 43
  { row: 8, col: 5 },  // 44
  { row: 8, col: 4 },  // 45
  { row: 8, col: 3 },  // 46
  { row: 8, col: 2 },  // 47 - Star Safe
  { row: 8, col: 1 },  // 48
  { row: 8, col: 0 },  // 49
  { row: 7, col: 0 },  // 50 - Red home-column entry turn
  { row: 6, col: 0 },  // 51
];

export const START_TRACK_INDEX: Record<PlayerColor, number> = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

export const STAR_SAFE_INDICES: readonly number[] = [8, 21, 34, 47];

export const SAFE_TRACK_INDICES: ReadonlySet<number> = new Set([
  START_TRACK_INDEX.red,
  START_TRACK_INDEX.green,
  START_TRACK_INDEX.yellow,
  START_TRACK_INDEX.blue,
  ...STAR_SAFE_INDICES,
]);

export const HOME_COLUMN_COORDS: Record<PlayerColor, readonly GridCoord[]> = {
  red: [
    { row: 7, col: 1 },
    { row: 7, col: 2 },
    { row: 7, col: 3 },
    { row: 7, col: 4 },
    { row: 7, col: 5 },
  ],
  green: [
    { row: 1, col: 7 },
    { row: 2, col: 7 },
    { row: 3, col: 7 },
    { row: 4, col: 7 },
    { row: 5, col: 7 },
  ],
  yellow: [
    { row: 7, col: 13 },
    { row: 7, col: 12 },
    { row: 7, col: 11 },
    { row: 7, col: 10 },
    { row: 7, col: 9 },
  ],
  blue: [
    { row: 13, col: 7 },
    { row: 12, col: 7 },
    { row: 11, col: 7 },
    { row: 10, col: 7 },
    { row: 9, col: 7 },
  ],
};

/**
 * Center coordinates (in 15x15 grid units, fractional for exact visual centering
 * inside each quadrant's white inner card).
 */
export const BASE_SLOT_COORDS: Record<PlayerColor, readonly GridCoord[]> = {
  red: [
    { row: 1.5, col: 1.5 },
    { row: 1.5, col: 3.5 },
    { row: 3.5, col: 1.5 },
    { row: 3.5, col: 3.5 },
  ],
  green: [
    { row: 1.5, col: 10.5 },
    { row: 1.5, col: 12.5 },
    { row: 3.5, col: 10.5 },
    { row: 3.5, col: 12.5 },
  ],
  yellow: [
    { row: 10.5, col: 10.5 },
    { row: 10.5, col: 12.5 },
    { row: 12.5, col: 10.5 },
    { row: 12.5, col: 12.5 },
  ],
  blue: [
    { row: 10.5, col: 1.5 },
    { row: 10.5, col: 3.5 },
    { row: 12.5, col: 1.5 },
    { row: 12.5, col: 3.5 },
  ],
};

/**
 * Center coordinates (in 15x15 grid units, centered inside each color's triangle
 * inside the 3x3 home block rows 6..9, cols 6..9).
 */
export const HOME_SLOT_COORDS: Record<PlayerColor, readonly GridCoord[]> = {
  red: [
    { row: 6.72, col: 6.26 },
    { row: 7.28, col: 6.26 },
    { row: 6.9, col: 6.62 },
    { row: 7.1, col: 6.62 },
  ],
  green: [
    { row: 6.26, col: 6.72 },
    { row: 6.26, col: 7.28 },
    { row: 6.62, col: 6.9 },
    { row: 6.62, col: 7.1 },
  ],
  yellow: [
    { row: 6.72, col: 7.74 },
    { row: 7.28, col: 7.74 },
    { row: 6.9, col: 7.38 },
    { row: 7.1, col: 7.38 },
  ],
  blue: [
    { row: 7.74, col: 6.72 },
    { row: 7.74, col: 7.28 },
    { row: 7.38, col: 6.9 },
    { row: 7.38, col: 7.1 },
  ],
};

/**
 * Returns the global outer-track index (0..51) for a token on the shared track,
 * or null if the token is in base, home column, or finished home.
 */
export function getGlobalTrackIndex(color: PlayerColor, relativePosition: number): number | null {
  if (relativePosition < TRACK_START_POSITION || relativePosition > TRACK_LAST_POSITION) {
    return null;
  }
  return (START_TRACK_INDEX[color] + relativePosition) % MAIN_TRACK_LENGTH;
}

export function isSafeTrackIndex(trackIndex: number): boolean {
  return SAFE_TRACK_INDICES.has(trackIndex);
}

/**
 * Converts a token's logical state into exact fractional board cell coordinates
 * (row, col) suitable for rendering with CSS percentages: `(coord + 0.5) / 15 * 100%`.
 */
export function getTokenBoardCoord(
  color: PlayerColor,
  tokenIndex: number,
  relativePosition: number
): GridCoord {
  if (relativePosition === BASE_POSITION) {
    return BASE_SLOT_COORDS[color][tokenIndex] ?? BASE_SLOT_COORDS[color][0];
  }
  if (relativePosition === HOME_FINISH_POSITION) {
    return HOME_SLOT_COORDS[color][tokenIndex] ?? HOME_SLOT_COORDS[color][0];
  }
  if (relativePosition >= HOME_COLUMN_START_POSITION && relativePosition <= HOME_COLUMN_END_POSITION) {
    const colIdx = relativePosition - HOME_COLUMN_START_POSITION;
    return HOME_COLUMN_COORDS[color][colIdx];
  }
  const globalIdx = getGlobalTrackIndex(color, relativePosition);
  if (globalIdx === null) {
    return BASE_SLOT_COORDS[color][0];
  }
  return MAIN_TRACK_COORDS[globalIdx];
}

export function getOrderedColors(selectedColors: PlayerColor[]): PlayerColor[] {
  const unique = new Set(selectedColors);
  return CLOCKWISE_COLORS.filter((c) => unique.has(c));
}

export function getDefaultTurnOrderForCount(count: 2 | 3 | 4): PlayerColor[] {
  if (count === 2) return ['red', 'yellow']; // Opposite corners for fair 1v1!
  if (count === 3) return ['red', 'green', 'yellow'];
  return ['red', 'green', 'yellow', 'blue'];
}

export const COLOR_LABELS: Record<PlayerColor, string> = {
  red: 'Red',
  green: 'Green',
  yellow: 'Yellow',
  blue: 'Blue',
};
