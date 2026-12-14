/**
 * Even Split: a pass-and-play game for 2 to 4 people on one screen.
 *
 * - On your first turn you claim any empty square. It starts with 3 dots.
 * - After that, each turn you add a dot to one of your own squares.
 * - A square that reaches 4 dots splits: it gives one dot to each square beside it
 *   (up, down, left and right) and every square it reaches becomes yours, whoever held it.
 *   A dot that would leave the board is lost. Splits can set off more splits.
 * - Once you have claimed a square, losing your last one puts you out.
 *   The last player left wins.
 *
 * Splitting is the abelian sandpile with the board's edge as the sink, so every chain of
 * splits comes to an end.
 */

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
export const MIN_BOARD_SIZE = 4;
export const MAX_BOARD_SIZE = 12;
export const DEFAULT_BOARD_SIZE = 7;
/** A square splits when it holds this many dots. */
export const SPLIT_AT = 4;
/** Dots on the square a player claims with their first move. */
export const OPENING_DOTS = 3;

// Far above the longest chain a real board can produce; it only stops a broken board from looping.
const MAX_WAVES = 10_000;

export interface Square {
  /** The player who holds the square, or null while it is empty. */
  owner: number | null;
  dots: number;
}

export interface GameState {
  size: number;
  playerCount: number;
  /** Row by row, starting top left. */
  squares: readonly Square[];
  currentPlayer: number;
  /** Whether each player has claimed their first square. */
  hasStarted: readonly boolean[];
  /** Whether each player is out. */
  isOut: readonly boolean[];
  winner: number | null;
  moveCount: number;
}

export interface SplitWave {
  /** The board after this wave. */
  squares: readonly Square[];
  /** Squares that split in this wave. */
  split: readonly number[];
  /** Squares that received a dot in this wave. */
  reached: readonly number[];
}

export interface MoveResult {
  state: GameState;
  /** The board right after the tap, before anything splits. */
  placed: readonly Square[];
  /** Each wave of splits, in order; empty when nothing split. */
  waves: readonly SplitWave[];
  /** Squares the mover took from other players. */
  taken: number;
  /** Players this move put out. */
  knockedOut: readonly number[];
}

function assertWholeNumberInRange(value: number, min: number, max: number, label: string) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${label} must be a whole number from ${min} to ${max}.`);
  }
}

export function createGame(size: number, playerCount: number): GameState {
  assertWholeNumberInRange(size, MIN_BOARD_SIZE, MAX_BOARD_SIZE, 'Board size');
  assertWholeNumberInRange(playerCount, MIN_PLAYERS, MAX_PLAYERS, 'Number of players');

  return {
    size,
    playerCount,
    squares: Array.from({ length: size * size }, () => ({ owner: null, dots: 0 })),
    currentPlayer: 0,
    hasStarted: Array<boolean>(playerCount).fill(false),
    isOut: Array<boolean>(playerCount).fill(false),
    winner: null,
    moveCount: 0,
  };
}

/** The squares above, right of, below and left of a square, where the board has them. */
export function neighbours(index: number, size: number): number[] {
  const row = Math.floor(index / size);
  const column = index % size;
  const result: number[] = [];
  if (row > 0) result.push(index - size);
  if (column < size - 1) result.push(index + 1);
  if (row < size - 1) result.push(index + size);
  if (column > 0) result.push(index - 1);
  return result;
}

/** Whether the current player has yet to claim their first square. */
export function isOpeningTurn(state: GameState): boolean {
  return !state.hasStarted[state.currentPlayer];
}

/** Whether the current player may tap this square. */
export function canPlay(state: GameState, index: number): boolean {
  if (state.winner !== null) return false;
  if (!Number.isInteger(index) || index < 0 || index >= state.squares.length) return false;

  const square = state.squares[index];
  return isOpeningTurn(state) ? square.owner === null : square.owner === state.currentPlayer;
}

export function countSquares(squares: readonly Square[], playerCount: number): number[] {
  const counts = Array<number>(playerCount).fill(0);
  for (const square of squares) {
    if (square.owner !== null) counts[square.owner] += 1;
  }
  return counts;
}

/**
 * Splits every square holding SPLIT_AT dots or more, all at once, and repeats with the
 * result until no square is full. Returns one entry per wave.
 */
export function settle(squares: readonly Square[], size: number, player: number): SplitWave[] {
  const waves: SplitWave[] = [];
  let board = squares;

  for (;;) {
    const split: number[] = [];
    board.forEach((square, index) => {
      if (square.dots >= SPLIT_AT) split.push(index);
    });
    if (split.length === 0) return waves;
    if (waves.length >= MAX_WAVES) throw new Error('The board did not settle.');

    const next = board.map(square => ({ ...square }));
    const reached = new Set<number>();
    for (const index of split) {
      next[index].dots -= SPLIT_AT;
      for (const neighbour of neighbours(index, size)) {
        next[neighbour].dots += 1;
        reached.add(neighbour);
      }
    }

    // Only the mover's squares fill up, so every square touched here is theirs unless it emptied.
    for (const index of [...split, ...reached]) {
      next[index].owner = next[index].dots > 0 ? player : null;
    }

    waves.push({ squares: next, split, reached: [...reached].sort((a, b) => a - b) });
    board = next;
  }
}

function nextPlayer(player: number, isOut: readonly boolean[]): number {
  for (let step = 1; step <= isOut.length; step += 1) {
    const candidate = (player + step) % isOut.length;
    if (!isOut[candidate]) return candidate;
  }
  return player;
}

export function playMove(state: GameState, index: number): MoveResult {
  if (!canPlay(state, index)) throw new Error('That square cannot be played now.');

  const player = state.currentPlayer;
  const placed = state.squares.map(square => ({ ...square }));
  placed[index] = isOpeningTurn(state)
    ? { owner: player, dots: OPENING_DOTS }
    : { owner: player, dots: placed[index].dots + 1 };

  const waves = settle(placed, state.size, player);
  const squares = waves.length > 0 ? waves[waves.length - 1].squares : placed;

  const hasStarted = state.hasStarted.map((started, other) => started || other === player);
  const counts = countSquares(squares, state.playerCount);
  const knockedOut = hasStarted.flatMap((started, other) => (
    started && !state.isOut[other] && counts[other] === 0 ? [other] : []
  ));
  const isOut = state.isOut.map((out, other) => out || knockedOut.includes(other));
  const remaining = isOut.flatMap((out, other) => (out ? [] : [other]));
  const winner = hasStarted.every(Boolean) && remaining.length === 1 ? remaining[0] : null;
  const taken = squares.filter((square, squareIndex) => {
    const before = state.squares[squareIndex].owner;
    return square.owner === player && before !== null && before !== player;
  }).length;

  return {
    state: {
      ...state,
      squares,
      currentPlayer: winner ?? nextPlayer(player, isOut),
      hasStarted,
      isOut,
      winner,
      moveCount: state.moveCount + 1,
    },
    placed,
    waves,
    taken,
    knockedOut,
  };
}
