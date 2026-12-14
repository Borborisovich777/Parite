import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_BOARD_SIZE,
  MAX_PLAYERS,
  MIN_BOARD_SIZE,
  MIN_PLAYERS,
  OPENING_DOTS,
  SPLIT_AT,
  canPlay,
  countSquares,
  createGame,
  neighbours,
  playMove,
  settle,
  type GameState,
  type Square,
} from './evenSplit';

const at = (size: number, row: number, column: number) => row * size + column;
const totalDots = (squares: readonly Square[]) => squares.reduce((sum, square) => sum + square.dots, 0);

/** A board mid-game: every player has started, and `pieces` maps square index to [owner, dots]. */
function boardWith(
  size: number,
  playerCount: number,
  pieces: Record<number, [owner: number, dots: number]>,
  overrides: Partial<GameState> = {},
): GameState {
  const game = createGame(size, playerCount);
  return {
    ...game,
    squares: game.squares.map((square, index) => (
      pieces[index] ? { owner: pieces[index][0], dots: pieces[index][1] } : square
    )),
    hasStarted: Array<boolean>(playerCount).fill(true),
    ...overrides,
  };
}

/** Small seeded generator so the random games are the same on every run. */
function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

test('a new game checks the board size and the number of players', () => {
  const game = createGame(7, 3);
  assert.equal(game.squares.length, 49);
  assert.ok(game.squares.every(square => square.owner === null && square.dots === 0));
  assert.equal(game.currentPlayer, 0);
  assert.deepEqual(game.hasStarted, [false, false, false]);
  assert.deepEqual(game.isOut, [false, false, false]);

  for (const [size, players] of [[3, 2], [13, 2], [6.5, 2], [7, 1], [7, 5], [7, 2.5]]) {
    assert.throws(() => createGame(size, players), RangeError, `${size} × ${size}, ${players} players`);
  }
});

test('the first move claims any empty square with three dots; later moves need your own square', () => {
  const size = 5;
  let game = createGame(size, 2);
  assert.ok(canPlay(game, 0));
  game = playMove(game, at(size, 1, 1)).state;
  assert.deepEqual(game.squares[at(size, 1, 1)], { owner: 0, dots: OPENING_DOTS });
  assert.equal(game.currentPlayer, 1);

  // Player 1 must start on an empty square.
  assert.equal(canPlay(game, at(size, 1, 1)), false);
  assert.throws(() => playMove(game, at(size, 1, 1)));
  game = playMove(game, at(size, 3, 3)).state;
  assert.equal(game.currentPlayer, 0);

  // Player 0 has started, so only their own square is playable now.
  assert.equal(canPlay(game, at(size, 0, 0)), false);
  assert.equal(canPlay(game, at(size, 3, 3)), false);
  assert.ok(canPlay(game, at(size, 1, 1)));
  assert.equal(canPlay(game, -1), false);
  assert.equal(canPlay(game, size * size), false);
});

test('a square that reaches four dots gives one to each side and empties', () => {
  const size = 5;
  const center = at(size, 2, 2);
  const game = boardWith(size, 2, { [center]: [0, 3], [at(size, 4, 4)]: [1, 1] });
  const { state, placed, waves } = playMove(game, center);

  assert.deepEqual(placed[center], { owner: 0, dots: 4 });
  assert.equal(waves.length, 1);
  assert.deepEqual(waves[0].split, [center]);
  assert.deepEqual(waves[0].reached, [at(size, 1, 2), at(size, 2, 1), at(size, 2, 3), at(size, 3, 2)]);
  assert.deepEqual(state.squares[center], { owner: null, dots: 0 });
  for (const index of waves[0].reached) {
    assert.deepEqual(state.squares[index], { owner: 0, dots: 1 });
  }
  assert.equal(state.currentPlayer, 1);
  assert.equal(state.moveCount, 1);
});

test('below four dots a tap only adds a dot', () => {
  const size = 4;
  const game = boardWith(size, 2, { 5: [0, 1], 10: [1, 2] });
  const { state, waves } = playMove(game, 5);
  assert.equal(waves.length, 0);
  assert.deepEqual(state.squares[5], { owner: 0, dots: 2 });
  assert.equal(state.currentPlayer, 1);
});

test('dots that would leave the board are lost', () => {
  const size = 4;
  const corner = playMove(boardWith(size, 2, { 0: [0, 3], 15: [1, 1] }), 0).state;
  assert.deepEqual(corner.squares[0], { owner: null, dots: 0 });
  assert.deepEqual(corner.squares[1], { owner: 0, dots: 1 });
  assert.deepEqual(corner.squares[4], { owner: 0, dots: 1 });
  assert.equal(totalDots(corner.squares), 2 + 1);

  const edge = playMove(boardWith(size, 2, { 1: [0, 3], 15: [1, 1] }), 1).state;
  assert.equal(totalDots(edge.squares), 3 + 1);
});

test('splits set off further splits, wave by wave', () => {
  const size = 5;
  const left = at(size, 2, 1);
  const right = at(size, 2, 2);
  const game = boardWith(size, 2, { [left]: [0, 3], [right]: [0, 3], [at(size, 0, 4)]: [1, 1] });
  const { state, waves } = playMove(game, left);

  assert.deepEqual(waves.map(wave => wave.split), [[left], [right]]);
  // The second split sends a dot back to the square that started the chain.
  assert.deepEqual(state.squares[left], { owner: 0, dots: 1 });
  assert.deepEqual(state.squares[right], { owner: null, dots: 0 });
  for (const index of [at(size, 1, 1), at(size, 2, 0), at(size, 3, 1), at(size, 1, 2), at(size, 2, 3), at(size, 3, 2)]) {
    assert.deepEqual(state.squares[index], { owner: 0, dots: 1 });
  }
});

test('a split takes over the squares it reaches and puts out a player left with none', () => {
  const size = 5;
  const center = at(size, 2, 2);
  const right = at(size, 2, 3);
  const result = playMove(boardWith(size, 2, { [center]: [0, 3], [right]: [1, 2] }), center);

  assert.deepEqual(result.state.squares[right], { owner: 0, dots: 3 });
  assert.equal(result.taken, 1);
  assert.deepEqual(result.knockedOut, [1]);
  assert.deepEqual(result.state.isOut, [false, true]);
  assert.equal(result.state.winner, 0);
  assert.ok(result.state.squares.every((_, index) => !canPlay(result.state, index)), 'no moves after a win');
});

test('turns skip players who are out', () => {
  const size = 5;
  const center = at(size, 2, 2);
  const game = boardWith(size, 3, { [center]: [0, 3], [at(size, 2, 3)]: [1, 1], [at(size, 4, 4)]: [2, 1] });
  const { state, knockedOut } = playMove(game, center);

  assert.deepEqual(knockedOut, [1]);
  assert.equal(state.winner, null);
  assert.equal(state.currentPlayer, 2);
  assert.equal(playMove(state, at(size, 4, 4)).state.currentPlayer, 0);
});

test('nobody is out until they have claimed a square', () => {
  let game = createGame(4, 3);
  game = playMove(game, 0).state;
  assert.deepEqual(game.isOut, [false, false, false]);
  assert.equal(game.winner, null);
  game = playMove(game, 15).state;
  game = playMove(game, 5).state;
  assert.deepEqual(game.hasStarted, [true, true, true]);
  assert.deepEqual(countSquares(game.squares, 3), [1, 1, 1]);
  assert.equal(game.currentPlayer, 0);
});

test('a board full to the brim still settles', () => {
  const size = MAX_BOARD_SIZE;
  const squares = Array.from({ length: size * size }, () => ({ owner: 0, dots: SPLIT_AT - 1 }));
  squares[at(size, size / 2, size / 2)].dots = SPLIT_AT;
  const waves = settle(squares, size, 0);

  assert.ok(waves.length > 0);
  assert.ok(waves[waves.length - 1].squares.every(square => square.dots < SPLIT_AT));
});

test('random games keep the board consistent on every size and player count', () => {
  const random = seededRandom(2026);
  let finished = 0;

  for (let size = MIN_BOARD_SIZE; size <= MAX_BOARD_SIZE; size += 1) {
    for (let players = MIN_PLAYERS; players <= MAX_PLAYERS; players += 1) {
      let game = createGame(size, players);

      for (let move = 0; move < 800 && game.winner === null; move += 1) {
        const playable = game.squares.flatMap((_, index) => (canPlay(game, index) ? [index] : []));
        assert.ok(playable.length > 0, 'the current player always has a move');

        const before = game;
        const result = playMove(before, playable[Math.floor(random() * playable.length)]);
        game = result.state;

        for (const square of game.squares) {
          assert.ok(square.dots >= 0 && square.dots < SPLIT_AT, 'a settled board has no full square');
          assert.equal(square.owner === null, square.dots === 0, 'only empty squares have no owner');
        }

        // Dots are only added by the tap and only lost over the edge.
        const added = before.hasStarted[before.currentPlayer] ? 1 : OPENING_DOTS;
        const lost = result.waves.reduce((sum, wave) => sum + wave.split.reduce(
          (waveSum, index) => waveSum + SPLIT_AT - neighbours(index, size).length,
          0,
        ), 0);
        assert.equal(totalDots(game.squares), totalDots(before.squares) + added - lost);

        const counts = countSquares(game.squares, players);
        assert.ok(counts[before.currentPlayer] > 0, 'the mover always keeps a square');
        game.isOut.forEach((out, player) => {
          if (out) assert.equal(counts[player], 0);
        });
        if (game.winner === null) assert.equal(game.isOut[game.currentPlayer], false);
        else assert.equal(game.isOut.filter(out => !out).length, 1);
      }

      if (game.winner !== null) finished += 1;
    }
  }

  assert.ok(finished > 0, 'some random games reach a winner');
});
