/**
 * Even Split, the game in the menu: 2 to 4 people take turns on one screen.
 * The rules live in evenSplit.ts; this file draws the setup, the board and the splits.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { DoodleSparkle } from '../../components/NaiveDoodles';
import {
  DEFAULT_BOARD_SIZE,
  MAX_BOARD_SIZE,
  MAX_PLAYERS,
  MIN_BOARD_SIZE,
  MIN_PLAYERS,
  OPENING_DOTS,
  canPlay,
  countSquares,
  createGame,
  isOpeningTurn,
  playMove,
  type GameState,
  type MoveResult,
  type SplitWave,
  type Square,
} from './evenSplit';
import './evenSplit.css';

type Mark = 'circle' | 'square' | 'triangle' | 'diamond';

interface PlayerLook {
  name: string;
  /** Fill of the player's squares. */
  color: string;
  /** Tint behind the player's turn and score. */
  soft: string;
  /** Dot colour: cream on the dark fills, forest on the light one. */
  pip: string;
  /** Dot shape, so players can tell each other apart without relying on colour. */
  mark: Mark;
}

const FOREST = '#182e21';
const CREAM = '#fffbf3';

const PLAYERS: readonly PlayerLook[] = [
  { name: 'Violet', color: '#7d50f2', soft: '#ece3ff', pip: CREAM, mark: 'circle' },
  { name: 'Fern', color: '#2f6b3f', soft: '#dfe9d3', pip: CREAM, mark: 'square' },
  { name: 'Clay', color: '#c8643b', soft: '#f6ded3', pip: CREAM, mark: 'triangle' },
  { name: 'Ochre', color: '#cfa552', soft: '#f5ead0', pip: FOREST, mark: 'diamond' },
];

/** Dice-style dot positions in a 100 × 100 square. 4 to 7 dots only show for a moment, mid-chain. */
const SPOTS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[50, 50]],
  2: [[29, 29], [71, 71]],
  3: [[25, 25], [50, 50], [75, 75]],
  4: [[29, 29], [71, 29], [29, 71], [71, 71]],
  5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
  6: [[30, 24], [70, 24], [30, 50], [70, 50], [30, 76], [70, 76]],
  7: [[30, 24], [70, 24], [26, 50], [50, 50], [74, 50], [30, 76], [70, 76]],
};

/** Up, right, down, left: where the four dots of a split go. */
const DIRECTIONS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

const RULES = [
  ['Start anywhere.', 'Your first tap claims an empty square with 3 dots.'],
  ['Add a dot.', 'After that, tap one of your squares on each turn.'],
  ['Split at 4.', 'A full square sends a dot to each side, and every square it reaches becomes yours. Splits can chain, and dots pushed off the edge are lost.'],
  ['Last one standing wins.', 'Lose all your squares and you are out.'],
] as const;

/** The picture under "How it works": Violet taps a 3, and the split takes Clay's square. */
type DemoSquare = readonly [player: number, dots: number] | null;
const DEMO_BEFORE: readonly DemoSquare[] = [null, null, null, null, [0, 3], [2, 1], null, null, null];
const DEMO_AFTER: readonly DemoSquare[] = [null, [0, 1], null, [0, 1], null, [0, 2], null, [0, 1], null];

const SETTINGS_KEY = 'parite:even-split:v1';
const HINT_MS = 2600;
/** How long the tapped square shows its fourth dot before it splits. */
const TAP_MS = 220;
/** Each wave of a chain gets a little quicker, so long chains don't drag. */
const waveMs = (wave: number) => Math.max(70, Math.round(260 * 0.86 ** wave));
/** Longer chains skip some waves on screen; the board still ends in the right place. */
const MAX_SHOWN_WAVES = 36;
const NO_SQUARES: ReadonlySet<number> = new Set();

interface Settings {
  size: number;
  players: number;
}

/** What the board shows: the settled game, or one step of a chain of splits. */
interface BoardFrame {
  id: number;
  squares: readonly Square[];
  split: ReadonlySet<number>;
  reached: ReadonlySet<number>;
  /** How long the frame stays up; its animations run as long. */
  ms: number;
}

type LeaveTarget = 'close' | 'setup';

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

const prefersReducedMotion = () => (
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
);

function readSettings(): Settings {
  const fallback = { size: DEFAULT_BOARD_SIZE, players: MIN_PLAYERS };
  try {
    const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? 'null') as Partial<Settings> | null;
    const size = Number(saved?.size);
    const players = Number(saved?.players);
    return {
      size: Number.isInteger(size) && size >= MIN_BOARD_SIZE && size <= MAX_BOARD_SIZE ? size : fallback.size,
      players: Number.isInteger(players) && players >= MIN_PLAYERS && players <= MAX_PLAYERS ? players : fallback.players,
    };
  } catch {
    return fallback;
  }
}

function saveSettings(settings: Settings) {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be off (private browsing); the game just starts from the defaults next time.
  }
}

function shownWaves(waves: readonly SplitWave[]): readonly SplitWave[] {
  if (waves.length <= MAX_SHOWN_WAVES) return waves;
  const step = waves.length / MAX_SHOWN_WAVES;
  return Array.from({ length: MAX_SHOWN_WAVES }, (_, index) => waves[Math.round((index + 1) * step) - 1]);
}

function describeMove(result: MoveResult, mover: number): string {
  const parts: string[] = [];
  if (result.taken > 0) parts.push(`${PLAYERS[mover].name} took ${plural(result.taken, 'square')}.`);
  for (const player of result.knockedOut) parts.push(`${PLAYERS[player].name} is out.`);
  return parts.join(' ');
}

function describeSquare(square: Square, index: number, size: number): string {
  const where = `row ${Math.floor(index / size) + 1}, column ${(index % size) + 1}`;
  return square.owner === null
    ? `Empty, ${where}`
    : `${PLAYERS[square.owner].name}, ${plural(square.dots, 'dot')}, ${where}`;
}

const Pip: React.FC<{ mark: Mark; x: number; y: number; r: number; fill: string; outline?: boolean }> = ({
  mark,
  x,
  y,
  r,
  fill,
  outline = false,
}) => {
  const edge = outline ? { stroke: FOREST, strokeWidth: 1, vectorEffect: 'non-scaling-stroke' } : {};
  if (mark === 'circle') return <circle cx={x} cy={y} r={r} fill={fill} {...edge} />;
  if (mark === 'square') {
    const half = r * 0.89;
    return <rect x={x - half} y={y - half} width={half * 2} height={half * 2} rx={r * 0.18} fill={fill} {...edge} />;
  }
  if (mark === 'triangle') {
    const h = r * 1.25;
    return <polygon points={`${x},${y - h * 1.05} ${x + h * 1.1},${y + h * 0.85} ${x - h * 1.1},${y + h * 0.85}`} fill={fill} {...edge} />;
  }
  const h = r * 1.27;
  return <polygon points={`${x},${y - h} ${x + h},${y} ${x},${y + h} ${x - h},${y}`} fill={fill} {...edge} />;
};

/** A player's square: their colour, with its dots drawn in their shape. */
const Token: React.FC<{ player: number; dots: number; className?: string }> = ({ player, dots, className }) => {
  const look = PLAYERS[player];
  const count = Math.min(Math.max(dots, 0), 7);
  const radius = count <= 3 ? 11 : count <= 5 ? 9.5 : 8;
  return (
    <svg viewBox="0 0 100 100" className={className} overflow="visible" aria-hidden="true" focusable="false">
      <rect
        x="1"
        y="1"
        width="98"
        height="98"
        rx="7"
        fill={look.color}
        stroke={FOREST}
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
      {(SPOTS[count] ?? []).map(([x, y], index) => (
        <Pip key={index} mark={look.mark} x={x} y={y} r={radius} fill={look.pip} />
      ))}
    </svg>
  );
};

const MiniBoard: React.FC<{ squares: readonly DemoSquare[] }> = ({ squares }) => (
  <div className="even-split-mini">
    {squares.map((square, index) => (
      <span key={index}>
        {square && <Token player={square[0]} dots={square[1]} className="even-split-token" />}
      </span>
    ))}
  </div>
);

const eyebrowClass = 'text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--color-positive)]';
const outlineButtonClass = 'flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm font-bold text-[var(--color-text)] hover:border-[var(--color-outline)]';
const mainButtonClass = 'flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--color-action)] px-4 text-sm font-bold text-[var(--color-on-action)]';

export function EvenSplitGame({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const startButtonRef = useRef<HTMLButtonElement>(null);
  const playAgainRef = useRef<HTMLButtonElement>(null);
  const keepPlayingRef = useRef<HTMLButtonElement>(null);
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const timers = useRef<number[]>([]);
  const frameIds = useRef(0);
  const focusAfterRender = useRef<'board' | 'setup' | 'again' | 'back' | null>(null);
  const focusBeforeLeave = useRef<HTMLElement | null>(null);

  const [settings, setSettings] = useState<Settings>(readSettings);
  const [game, setGame] = useState<GameState | null>(null);
  const [frame, setFrame] = useState<BoardFrame | null>(null);
  const [isSplitting, setIsSplitting] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [hint, setHint] = useState<{ id: number; text: string } | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [focusIndex, setFocusIndex] = useState(0);
  const [pendingLeave, setPendingLeave] = useState<LeaveTarget | null>(null);

  // A native modal dialog keeps the app behind it out of reach, for the mouse and for screen readers.
  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  const clearTimers = () => {
    timers.current.forEach(id => window.clearTimeout(id));
    timers.current = [];
  };

  const later = (action: () => void, ms: number) => {
    timers.current.push(window.setTimeout(action, ms));
  };

  useEffect(() => clearTimers, []);

  useEffect(() => {
    const target = focusAfterRender.current;
    if (!target) return;
    focusAfterRender.current = null;
    if (target === 'board') cellRefs.current[focusIndex]?.focus();
    if (target === 'setup') startButtonRef.current?.focus();
    if (target === 'again') playAgainRef.current?.focus();
    if (target === 'back') {
      const previous = focusBeforeLeave.current;
      (previous?.isConnected ? previous : cellRefs.current[focusIndex])?.focus();
    }
  });

  useEffect(() => {
    if (pendingLeave) keepPlayingRef.current?.focus();
  }, [pendingLeave]);

  const isMidGame = game !== null && game.winner === null && game.moveCount > 0;

  const leave = (target: LeaveTarget) => {
    setPendingLeave(null);
    clearTimers();
    if (target === 'close') {
      onClose();
      return;
    }
    setGame(null);
    setFrame(null);
    setIsSplitting(false);
    setNote(null);
    setHint(null);
    focusAfterRender.current = 'setup';
  };

  // Focus has to stay inside the dialog: an Escape pressed with focus outside it goes to the
  // browser, which may close the dialog without asking.
  const keepPlaying = () => {
    setPendingLeave(null);
    focusAfterRender.current = 'back';
  };

  const requestLeave = (target: LeaveTarget) => {
    if (pendingLeave) {
      keepPlaying();
    } else if (isMidGame) {
      focusBeforeLeave.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setPendingLeave(target);
    } else {
      leave(target);
    }
  };

  const startGame = () => {
    clearTimers();
    saveSettings(settings);
    const next = createGame(settings.size, settings.players);
    const middle = Math.floor(settings.size / 2);
    frameIds.current += 1;
    setGame(next);
    setFrame({ id: frameIds.current, squares: next.squares, split: NO_SQUARES, reached: NO_SQUARES, ms: 0 });
    setIsSplitting(false);
    setNote(null);
    setHint(null);
    setPendingLeave(null);
    setFocusIndex(middle * settings.size + middle);
    setAnnouncement(`New game on a ${settings.size} by ${settings.size} board. ${PLAYERS[0].name} starts: pick any empty square.`);
    focusAfterRender.current = 'board';
  };

  const finishMove = (result: MoveResult, mover: number) => {
    const { state } = result;
    const summary = describeMove(result, mover);
    setGame(state);
    // The last wave has played out: take its bursts off the board (same frame id, so no token re-stamps).
    setFrame(current => (current && current.split.size > 0 ? { ...current, split: NO_SQUARES } : current));
    setIsSplitting(false);
    setNote(summary || null);
    if (state.winner !== null) {
      setAnnouncement(`${summary} ${PLAYERS[state.winner].name} wins!`.trim());
      focusAfterRender.current = 'again';
    } else {
      setAnnouncement(`${summary} ${PLAYERS[state.currentPlayer].name}'s turn.`.trim());
    }
  };

  const showHint = (state: GameState, index: number) => {
    const owner = state.squares[index].owner;
    const mover = PLAYERS[state.currentPlayer].name;
    const text = isOpeningTurn(state)
      ? 'That square is taken. Start on an empty one.'
      : owner === null
        ? `Empty squares are only for first moves. Tap a ${mover} square.`
        : `That one is ${PLAYERS[owner].name}'s. Tap a ${mover} square.`;
    const id = Date.now();
    setHint({ id, text });
    setAnnouncement(text);
    later(() => setHint(current => (current?.id === id ? null : current)), HINT_MS);
  };

  const playSquare = (index: number) => {
    if (!game || game.winner !== null || isSplitting || pendingLeave) return;
    setFocusIndex(index);
    if (!canPlay(game, index)) {
      showHint(game, index);
      return;
    }

    const mover = game.currentPlayer;
    const result = playMove(game, index);
    setHint(null);

    frameIds.current += 1;
    const tapFrame: BoardFrame = {
      id: frameIds.current,
      squares: result.placed,
      split: NO_SQUARES,
      reached: new Set([index]),
      ms: TAP_MS,
    };

    if (result.waves.length === 0) {
      setFrame(tapFrame);
      finishMove(result, mover);
      return;
    }

    if (prefersReducedMotion()) {
      setFrame({ ...tapFrame, squares: result.state.squares, reached: NO_SQUARES, ms: 0 });
      finishMove(result, mover);
      return;
    }

    const frames = [tapFrame, ...shownWaves(result.waves).map((wave, waveIndex): BoardFrame => {
      frameIds.current += 1;
      return {
        id: frameIds.current,
        squares: wave.squares,
        split: new Set(wave.split),
        reached: new Set(wave.reached),
        ms: waveMs(waveIndex),
      };
    })];

    setIsSplitting(true);
    setFrame(frames[0]);
    let elapsed = frames[0].ms;
    for (const next of frames.slice(1)) {
      later(() => setFrame(next), elapsed);
      elapsed += next.ms;
    }
    later(() => finishMove(result, mover), elapsed);
  };

  const moveFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!game) return;
    const { size } = game;
    const row = Math.floor(focusIndex / size);
    const column = focusIndex % size;
    const targets: Record<string, number> = {
      ArrowUp: row > 0 ? focusIndex - size : focusIndex,
      ArrowDown: row < size - 1 ? focusIndex + size : focusIndex,
      ArrowLeft: column > 0 ? focusIndex - 1 : focusIndex,
      ArrowRight: column < size - 1 ? focusIndex + 1 : focusIndex,
      Home: row * size,
      End: row * size + size - 1,
    };
    if (!(event.key in targets)) return;
    event.preventDefault();
    setFocusIndex(targets[event.key]);
    cellRefs.current[targets[event.key]]?.focus();
  };

  const renderSetup = () => (
    <>
      <p className="text-sm leading-relaxed text-[var(--color-muted)]">
        A game for 2 to 4 people on one phone. Pass it along after each turn.
      </p>

      <section aria-labelledby="even-split-how" className="parite-card p-4">
        <h2 id="even-split-how" className={eyebrowClass}>How it works</h2>
        <div className="mt-3 flex items-center justify-center gap-3" aria-hidden="true">
          <MiniBoard squares={DEMO_BEFORE} />
          <ArrowRight className="h-5 w-5 shrink-0 text-[var(--color-muted)]" />
          <MiniBoard squares={DEMO_AFTER} />
        </div>
        <ol className="mt-4 space-y-2.5 text-sm leading-snug">
          {RULES.map(([title, text], index) => (
            <li key={title} className="flex gap-2.5">
              <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[var(--color-border)] bg-[var(--color-surface-soft)] font-mono text-[10px] font-bold">
                {index + 1}
              </span>
              <span>
                <strong className="font-bold text-[var(--color-text)]">{title}</strong>{' '}
                <span className="text-[var(--color-muted)]">{text}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="even-split-players" className="parite-card p-4">
        <h2 id="even-split-players" className={eyebrowClass}>Players</h2>
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          {Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, index) => MIN_PLAYERS + index).map(count => {
            const isChosen = settings.players === count;
            return (
              <button
                key={count}
                type="button"
                aria-pressed={isChosen}
                onClick={() => setSettings(current => ({ ...current, players: count }))}
                className={`min-h-11 cursor-pointer rounded-xl border text-sm font-bold ${
                  isChosen
                    ? 'border-[var(--color-forest)] bg-[var(--color-forest)] text-[var(--color-on-action)]'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-[var(--color-outline)]'
                }`}
              >
                {count} players
              </button>
            );
          })}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2" aria-label="Playing">
          {PLAYERS.slice(0, settings.players).map((look, player) => (
            <li key={look.name} className="flex items-center gap-1.5 text-xs font-bold">
              <Token player={player} dots={1} className="h-5 w-5" />
              {look.name}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="even-split-board" className="parite-card p-4">
        <h2 id="even-split-board" className={eyebrowClass}>Board</h2>
        <div className="mt-3 flex items-center gap-3">
          <span
            className="even-split-size-preview"
            style={{ '--board-size': settings.size } as React.CSSProperties}
            aria-hidden="true"
          />
          <div className="flex flex-1 items-center justify-between gap-2">
            <button
              type="button"
              aria-label="Smaller board"
              disabled={settings.size <= MIN_BOARD_SIZE}
              onClick={() => setSettings(current => ({ ...current, size: Math.max(MIN_BOARD_SIZE, current.size - 1) }))}
              className={`${outlineButtonClass} w-11 px-0 disabled:cursor-not-allowed`}
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
            <output className="font-display text-2xl font-bold tabular-nums" aria-label="Board size">
              {settings.size} × {settings.size}
            </output>
            <button
              type="button"
              aria-label="Bigger board"
              disabled={settings.size >= MAX_BOARD_SIZE}
              onClick={() => setSettings(current => ({ ...current, size: Math.min(MAX_BOARD_SIZE, current.size + 1) }))}
              className={`${outlineButtonClass} w-11 px-0 disabled:cursor-not-allowed`}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-[var(--color-muted)]">
          {settings.size * settings.size} squares. Boards go from {MIN_BOARD_SIZE} × {MIN_BOARD_SIZE} to {MAX_BOARD_SIZE} × {MAX_BOARD_SIZE}.
        </p>
      </section>

      <button ref={startButtonRef} type="button" onClick={startGame} className={mainButtonClass}>
        Start game
      </button>
    </>
  );

  const renderGame = (state: GameState) => {
    const shown = frame ?? { id: 0, squares: state.squares, split: NO_SQUARES, reached: NO_SQUARES, ms: 0 };
    const current = PLAYERS[state.currentPlayer];
    const winner = state.winner === null ? null : PLAYERS[state.winner];
    const opening = isOpeningTurn(state);
    const counts = countSquares(shown.squares, state.playerCount);
    const helper = hint?.text ?? (
      isSplitting
        ? 'Splitting…'
        : opening
          ? `Pick any empty square. It starts with ${OPENING_DOTS} dots.`
          : 'Tap one of your squares to add a dot.'
    );

    return (
      <>
        {winner && state.winner !== null ? (
          <>
            <section
              className="flex min-h-[5.5rem] items-center gap-3 rounded-2xl border px-3.5 py-3"
              style={{ backgroundColor: winner.soft, borderColor: winner.color }}
            >
              <Token player={state.winner} dots={OPENING_DOTS} className="h-11 w-11 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--color-muted)]">Game over</p>
                <h2 className="font-display text-xl font-bold leading-tight">{winner.name} wins!</h2>
                <p className="mt-0.5 text-xs leading-snug">Last one standing after {plural(state.moveCount, 'move')}.</p>
              </div>
              <DoodleSparkle color={winner.color} className="doodle-float h-9 w-9 shrink-0" />
            </section>
            <div className="grid grid-cols-2 gap-2">
              <button ref={playAgainRef} type="button" onClick={startGame} className={mainButtonClass}>
                Play again
              </button>
              <button type="button" onClick={() => leave('setup')} className={outlineButtonClass}>
                Change setup
              </button>
            </div>
          </>
        ) : (
          <section
            key={hint?.id ?? 'turn'}
            className={`flex min-h-[5.5rem] items-center gap-3 rounded-2xl border px-3.5 py-3 ${hint ? 'even-split-nudge' : ''}`}
            style={{ backgroundColor: current.soft, borderColor: current.color }}
          >
            <Token player={state.currentPlayer} dots={opening ? OPENING_DOTS : 1} className="h-10 w-10 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--color-muted)]">
                {opening ? 'First move' : `Move ${state.moveCount + 1}`}
              </p>
              <h2 className="font-display text-lg font-bold leading-tight">{current.name}’s turn</h2>
              <p className={`mt-0.5 text-xs leading-snug ${hint ? 'font-bold' : ''}`}>{helper}</p>
            </div>
          </section>
        )}

        <ol
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${state.playerCount}, minmax(0, 1fr))` }}
          aria-label="Squares held"
        >
          {Array.from({ length: state.playerCount }, (_, player) => {
            const look = PLAYERS[player];
            const isTurn = state.winner === null && player === state.currentPlayer;
            const isOut = state.isOut[player];
            return (
              <li
                key={look.name}
                aria-current={isTurn ? 'true' : undefined}
                className={`flex min-h-10 min-w-0 items-center gap-1.5 rounded-xl border px-2 ${isOut ? 'opacity-55' : ''}`}
                style={{
                  borderColor: isTurn ? look.color : 'var(--color-border)',
                  backgroundColor: isTurn ? look.soft : 'var(--color-surface)',
                }}
              >
                <Token player={player} dots={1} className="h-4 w-4 shrink-0" />
                <span className={`min-w-0 truncate text-xs font-bold ${state.playerCount > 3 ? 'sr-only sm:not-sr-only' : ''}`}>
                  {look.name}
                </span>
                <span className="ml-auto shrink-0 font-mono text-xs font-bold tabular-nums">
                  {isOut ? 'out' : state.hasStarted[player] ? counts[player] : '–'}
                  {!isOut && state.hasStarted[player] && <span className="sr-only"> {counts[player] === 1 ? 'square' : 'squares'}</span>}
                </span>
              </li>
            );
          })}
        </ol>

        <div className="mx-auto w-full" style={{ maxWidth: 'max(15rem, calc(100dvh - 19rem))' }}>
          <div
            role="grid"
            aria-label={`Board, ${state.size} by ${state.size}`}
            className="even-split-board"
            onKeyDown={moveFocus}
            style={{
              '--board-size': state.size,
              '--board-frame': winner?.color ?? current.color,
              '--turn-soft': current.soft,
              '--split-ms': `${shown.ms || TAP_MS}ms`,
            } as React.CSSProperties}
          >
            {Array.from({ length: state.size }, (_, row) => (
              <div key={row} role="row" className="even-split-row">
                {Array.from({ length: state.size }, (_, column) => {
                  const index = row * state.size + column;
                  const square = shown.squares[index];
                  const playable = !isSplitting && canPlay(state, index);
                  const isReached = shown.reached.has(index);
                  return (
                    <div key={column} role="gridcell" className="even-split-gridcell">
                      <button
                        ref={element => {
                          cellRefs.current[index] = element;
                        }}
                        type="button"
                        className="even-split-cell"
                        data-playable={playable ? '' : undefined}
                        tabIndex={index === focusIndex ? 0 : -1}
                        aria-label={describeSquare(square, index, state.size)}
                        aria-disabled={playable ? undefined : true}
                        onClick={() => playSquare(index)}
                        onFocus={() => setFocusIndex(index)}
                      >
                        {square.owner !== null && (
                          <Token
                            key={isReached ? `stamp-${shown.id}` : 'token'}
                            player={square.owner}
                            dots={square.dots}
                            className={`even-split-token${isReached ? ' is-stamped' : ''}`}
                          />
                        )}
                        {square.owner === null && playable && opening && (
                          <Token player={state.currentPlayer} dots={OPENING_DOTS} className="even-split-token even-split-ghost" />
                        )}
                        {shown.split.has(index) && (
                          <>
                            <span
                              key={`burst-${shown.id}`}
                              className="even-split-burst"
                              style={{ borderColor: current.color }}
                              aria-hidden="true"
                            />
                            {DIRECTIONS.map(([dx, dy]) => (
                              <span
                                key={`fly-${shown.id}-${dx}-${dy}`}
                                className="even-split-flyer"
                                style={{ '--dx': dx, '--dy': dy } as React.CSSProperties}
                                aria-hidden="true"
                              >
                                <svg viewBox="0 0 24 24" focusable="false">
                                  <Pip mark={current.mark} x={12} y={12} r={9} fill={current.color} outline />
                                </svg>
                              </span>
                            ))}
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
          <p className="font-semibold" aria-hidden="true">{note}</p>
          <p className="text-[var(--color-muted)]">
            {state.size} × {state.size} board · {plural(state.moveCount, 'move')}
          </p>
        </div>
      </>
    );
  };

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-labelledby="even-split-title"
      className="even-split-dialog parite-shell font-sans"
      onKeyDown={event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        requestLeave('close');
      }}
      onCancel={event => {
        // Escape pressed while nothing inside the dialog had focus.
        event.preventDefault();
        requestLeave('close');
      }}
      onClose={() => {
        // A browser can close the dialog itself (a second Escape, for example); keep the app in step.
        if (!dialogRef.current?.open) onClose();
      }}
    >
      <div className="flex h-full flex-col" inert={pendingLeave !== null}>
        <header className="app-header-safe flex shrink-0 items-center gap-3 border-b border-[var(--color-border)] bg-[var(--color-app-background)] px-4 pb-3">
          <button
            type="button"
            onClick={() => requestLeave('close')}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-[var(--color-outline)]"
            aria-label="Close game"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <p className={`${eyebrowClass} leading-none`}>Just for fun</p>
            <h1 id="even-split-title" className="mt-1 truncate font-display text-[17px] font-bold leading-tight">
              Even Split
            </h1>
          </div>
          {game && (
            <button type="button" onClick={() => requestLeave('setup')} className={outlineButtonClass}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              New game
            </button>
          )}
        </header>

        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
            {game ? renderGame(game) : renderSetup()}
          </div>
        </div>
      </div>

      {pendingLeave && (
        <div
          className="absolute inset-0 z-30 flex items-end justify-center bg-[var(--color-text)]/45 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center"
          onClick={event => {
            if (event.target === event.currentTarget) keepPlaying();
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="even-split-leave-title"
            aria-describedby="even-split-leave-text"
            className="parite-sheet animate-slide-up w-full max-w-sm p-5"
          >
            <h2 id="even-split-leave-title" className="font-display text-lg font-bold">End this game?</h2>
            <p id="even-split-leave-text" className="mt-1 text-sm leading-relaxed text-[var(--color-muted)]">
              The board will be cleared.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button ref={keepPlayingRef} type="button" onClick={keepPlaying} className={outlineButtonClass}>
                Keep playing
              </button>
              <button
                type="button"
                onClick={() => leave(pendingLeave)}
                className="min-h-11 cursor-pointer rounded-xl bg-[var(--color-negative)] px-3 text-sm font-bold text-[var(--color-on-action)]"
              >
                End game
              </button>
            </div>
          </section>
        </div>
      )}

      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</p>
    </dialog>,
    document.body,
  );
}
