import { useMemo } from 'react';
import {
  BASE_POSITION,
  BASE_SLOT_COORDS,
  BOARD_SIZE,
  HOME_COLUMN_COORDS,
  HOME_FINISH_POSITION,
  MAIN_TRACK_COORDS,
  STAR_SAFE_INDICES,
  START_TRACK_INDEX,
  getTokenBoardCoord,
} from '../../engine/board';
import type { GameState, PlayerColor, Token } from '../../engine/types';
import { PLAYER_THEME } from '../../lib/theme';
import { LudoToken } from './LudoToken';

interface LudoBoardProps {
  gameState: GameState;
  /** Optional transient position overrides used during step-by-step hop animations. */
  displayPositions?: Record<string, number>;
  /** Transient hop state to trigger a vertical jump arc on each square step. */
  hopState?: { tokenId: string; tick: number } | null;
  /** Disables token interaction while a move animation is running. */
  interactionLocked?: boolean;
  onSelectToken: (tokenId: string) => void;
}

const STAR_PATH =
  'M 0 -0.34 L 0.088 -0.11 L 0.33 -0.105 L 0.14 0.048 L 0.205 0.285 L 0 0.145 L -0.205 0.285 L -0.14 0.048 L -0.33 -0.105 L -0.088 -0.11 Z';

interface PositionedToken {
  token: Token;
  leftPercent: number;
  topPercent: number;
  scale: number;
  zIndex: number;
  isSelectable: boolean;
  wouldCapture: boolean;
  isFinished: boolean;
  hopTick: number;
}

export function LudoBoard({
  gameState,
  displayPositions,
  hopState,
  interactionLocked = false,
  onSelectToken,
}: LudoBoardProps) {
  const validMoveMap = useMemo(() => {
    const map = new Map<string, { wouldCapture: boolean }>();
    if (interactionLocked || gameState.turnPhase !== 'awaiting_move') return map;
    for (const move of gameState.validMoves) {
      map.set(move.tokenId, { wouldCapture: move.wouldCaptureTokenIds.length > 0 });
    }
    return map;
  }, [interactionLocked, gameState.turnPhase, gameState.validMoves]);

  // Group tokens occupying identical visual spots so stacked pawns fan out nicely.
  const positionedTokens = useMemo<PositionedToken[]>(() => {
    const allTokens: Array<{
      token: Token;
      effectivePosition: number;
      row: number;
      col: number;
      groupKey: string;
    }> = [];

    for (const player of gameState.players) {
      for (const token of player.tokens) {
        const effectivePosition = displayPositions?.[token.id] ?? token.position;
        const coord = getTokenBoardCoord(token.ownerColor, token.index, effectivePosition);
        const groupKey =
          effectivePosition === BASE_POSITION || effectivePosition === HOME_FINISH_POSITION
            ? token.id
            : `${coord.row.toFixed(2)},${coord.col.toFixed(2)}`;
        allTokens.push({ token, effectivePosition, row: coord.row, col: coord.col, groupKey });
      }
    }

    const groups = new Map<string, typeof allTokens>();
    for (const entry of allTokens) {
      const list = groups.get(entry.groupKey) ?? [];
      list.push(entry);
      groups.set(entry.groupKey, list);
    }

    const result: PositionedToken[] = [];
    for (const list of groups.values()) {
      const count = list.length;
      list.forEach((entry, idx) => {
        let offsetRow = 0;
        let offsetCol = 0;
        let scale = 1;

        if (count > 1) {
          scale = count === 2 ? 0.82 : count === 3 ? 0.74 : 0.68;
          const angle = (idx / count) * Math.PI * 2 - Math.PI / 4;
          const radius = count === 2 ? 0.16 : 0.21;
          offsetCol = Math.cos(angle) * radius;
          offsetRow = Math.sin(angle) * radius;
        }

        const moveInfo = validMoveMap.get(entry.token.id);
        const isCurrentPlayerToken = entry.token.ownerColor === gameState.currentTurn;
        const hopTick = hopState && hopState.tokenId === entry.token.id ? hopState.tick : 0;

        result.push({
          token: entry.token,
          leftPercent: ((entry.col + 0.5 + offsetCol) / BOARD_SIZE) * 100,
          topPercent: ((entry.row + 0.5 + offsetRow) / BOARD_SIZE) * 100,
          scale,
          zIndex: isCurrentPlayerToken ? 24 + idx : 12 + idx,
          isSelectable: Boolean(moveInfo),
          wouldCapture: Boolean(moveInfo?.wouldCapture),
          isFinished: entry.effectivePosition === HOME_FINISH_POSITION,
          hopTick,
        });
      });
    }

    return result;
  }, [gameState.players, gameState.currentTurn, validMoveMap, displayPositions, hopState]);

  const activeColors = useMemo(
    () => new Set<PlayerColor>(gameState.players.map((p) => p.color)),
    [gameState.players]
  );

  const quadrants: Array<{
    color: PlayerColor;
    x: number;
    y: number;
    arrow: { row: number; col: number; rotate: number };
  }> = [
    { color: 'red', x: 0, y: 0, arrow: { row: 7, col: 0, rotate: 0 } },
    { color: 'green', x: 9, y: 0, arrow: { row: 0, col: 7, rotate: 90 } },
    { color: 'yellow', x: 9, y: 9, arrow: { row: 7, col: 14, rotate: 180 } },
    { color: 'blue', x: 0, y: 9, arrow: { row: 14, col: 7, rotate: 270 } },
  ];

  const startCells = Object.entries(START_TRACK_INDEX) as Array<[PlayerColor, number]>;

  return (
    <div className="board-frame relative aspect-square w-full max-w-[min(100%,580px,62dvh)] lg:max-w-[580px] rounded-xl sm:rounded-2xl overflow-hidden select-none touch-manipulation">
      {/* Exact 15x15 SVG tabletop board */}
      <svg
        viewBox={`0 0 ${BOARD_SIZE} ${BOARD_SIZE}`}
        className="w-full h-full block"
        role="img"
        aria-label="Classic 4-color Ludo board"
      >
        <rect x="0" y="0" width="15" height="15" fill="#FFFDF7" />

        {/* Subtle warm tint on outer track cells */}
        {MAIN_TRACK_COORDS.map((coord, idx) => (
          <rect
            key={`track-${idx}`}
            x={coord.col}
            y={coord.row}
            width={1}
            height={1}
            fill="#FFFDF7"
            stroke="#231914"
            strokeWidth="0.045"
          />
        ))}

        {/* Colored home columns (5 cells each) */}
        {(Object.keys(HOME_COLUMN_COORDS) as PlayerColor[]).map((color) =>
          HOME_COLUMN_COORDS[color].map((coord, idx) => (
            <rect
              key={`hc-${color}-${idx}`}
              x={coord.col}
              y={coord.row}
              width={1}
              height={1}
              fill={PLAYER_THEME[color].main}
              stroke="#231914"
              strokeWidth="0.045"
            />
          ))
        )}

        {/* Colored start squares */}
        {startCells.map(([color, idx]) => {
          const coord = MAIN_TRACK_COORDS[idx];
          return (
            <g key={`start-${color}`}>
              <rect
                x={coord.col}
                y={coord.row}
                width={1}
                height={1}
                fill={PLAYER_THEME[color].main}
                stroke="#231914"
                strokeWidth="0.045"
              />
              <g transform={`translate(${coord.col + 0.5}, ${coord.row + 0.5})`}>
                <path d={STAR_PATH} fill="#FFFDF8" stroke="#1F1712" strokeWidth="0.04" />
              </g>
            </g>
          );
        })}

        {/* Star safe cells on the outer track */}
        {STAR_SAFE_INDICES.map((idx) => {
          const coord = MAIN_TRACK_COORDS[idx];
          return (
            <g
              key={`star-${idx}`}
              transform={`translate(${coord.col + 0.5}, ${coord.row + 0.5})`}
            >
              <circle r="0.39" fill="#FFF1C9" stroke="#231914" strokeWidth="0.03" />
              <path d={STAR_PATH} fill="#F4B400" stroke="#1F1712" strokeWidth="0.04" />
            </g>
          );
        })}

        {/* Home-column entry arrows */}
        {quadrants.map(({ color, arrow }) => (
          <g
            key={`arrow-${color}`}
            transform={`translate(${arrow.col + 0.5}, ${arrow.row + 0.5}) rotate(${arrow.rotate})`}
          >
            <polygon
              points="-0.22,-0.22 0.25,0 -0.22,0.22 -0.09,0"
              fill={PLAYER_THEME[color].main}
              stroke="#1F1712"
              strokeWidth="0.035"
              strokeLinejoin="round"
            />
          </g>
        ))}

        {/* Four 6x6 Base Yards */}
        {quadrants.map(({ color, x, y }) => {
          const theme = PLAYER_THEME[color];
          const isTurn = gameState.currentTurn === color && gameState.status === 'playing';
          const isPlayingColor = activeColors.has(color);

          return (
            <g key={`yard-${color}`}>
              <rect
                x={x}
                y={y}
                width={6}
                height={6}
                fill={theme.main}
                fillOpacity={isPlayingColor ? 1 : 0.35}
                stroke="#231914"
                strokeWidth="0.08"
              />

              {/* Highlight active turn border glow */}
              {isTurn && (
                <rect
                  x={x + 0.14}
                  y={y + 0.14}
                  width={5.72}
                  height={5.72}
                  rx={0.28}
                  fill="none"
                  stroke="#FFFDF8"
                  strokeWidth="0.14"
                />
              )}

              {/* Cream inner yard card */}
              <rect
                x={x + 0.9}
                y={y + 0.9}
                width={4.2}
                height={4.2}
                rx={0.45}
                fill="#FFFDF8"
                stroke="#1F1712"
                strokeWidth="0.08"
              />

              {/* 4 base pawn pedestals */}
              {BASE_SLOT_COORDS[color].map((slot, slotIdx) => (
                <g key={`ped-${color}-${slotIdx}`}>
                  <circle
                    cx={slot.col + 0.5}
                    cy={slot.row + 0.5}
                    r={0.56}
                    fill={theme.soft}
                    stroke={theme.dark}
                    strokeWidth="0.06"
                  />
                  <circle
                    cx={slot.col + 0.5}
                    cy={slot.row + 0.5}
                    r={0.34}
                    fill={theme.main}
                    fillOpacity="0.22"
                  />
                </g>
              ))}
            </g>
          );
        })}

        {/* Center 3x3 Home Diamond */}
        <g>
          <rect x="6" y="6" width="3" height="3" fill="#FFFDF8" stroke="#1F1712" strokeWidth="0.07" />
          {/* Red triangle (left) */}
          <polygon
            points="6,6 7.5,7.5 6,9"
            fill={PLAYER_THEME.red.main}
            stroke="#1F1712"
            strokeWidth="0.055"
            strokeLinejoin="round"
          />
          {/* Green triangle (top) */}
          <polygon
            points="6,6 9,6 7.5,7.5"
            fill={PLAYER_THEME.green.main}
            stroke="#1F1712"
            strokeWidth="0.055"
            strokeLinejoin="round"
          />
          {/* Yellow triangle (right) */}
          <polygon
            points="9,6 9,9 7.5,7.5"
            fill={PLAYER_THEME.yellow.main}
            stroke="#1F1712"
            strokeWidth="0.055"
            strokeLinejoin="round"
          />
          {/* Blue triangle (bottom) */}
          <polygon
            points="6,9 9,9 7.5,7.5"
            fill={PLAYER_THEME.blue.main}
            stroke="#1F1712"
            strokeWidth="0.055"
            strokeLinejoin="round"
          />
          {/* Center brass medallion */}
          <circle cx="7.5" cy="7.5" r="0.34" fill="#FFFDF8" stroke="#1F1712" strokeWidth="0.06" />
          <circle cx="7.5" cy="7.5" r="0.16" fill="#FF6B2C" />
        </g>

        {/* Outer board border reinforcement */}
        <rect x="0" y="0" width="15" height="15" fill="none" stroke="#1F1712" strokeWidth="0.08" />
      </svg>

      {/* Interactive animated pawn layer */}
      <div className="absolute inset-0">
        {positionedTokens.map((item) => (
          <LudoToken
            key={item.token.id}
            tokenId={item.token.id}
            color={item.token.ownerColor}
            label={`${item.token.index + 1}`}
            leftPercent={item.leftPercent}
            topPercent={item.topPercent}
            scale={item.scale}
            zIndex={item.zIndex}
            isSelectable={item.isSelectable}
            wouldCapture={item.wouldCapture}
            isFinished={item.isFinished}
            hopTick={item.hopTick}
            onClick={() => onSelectToken(item.token.id)}
          />
        ))}
      </div>
    </div>
  );
}
