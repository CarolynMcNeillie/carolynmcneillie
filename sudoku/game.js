import { banks } from './puzzle-bank.js';
export const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const levels = ['Easy', 'Medium', 'Hard', 'Expert'];
const clueTargets = [44, 36, 30, 25];
const indices = Array.from({ length: 81 }, (_, i) => i);
const row = index => Math.floor(index / 9);
const column = index => index % 9;
const box = index => Math.floor(row(index) / 3) * 3 + Math.floor(column(index) / 3);
export function peer(first, second) {
  return row(first) === row(second) || column(first) === column(second) || box(first) === box(second);
}
const peers = indices.map(index => indices.filter(other => other !== index && peer(index, other)));

function shuffle(values) {
  const shuffled = [...values];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

// Count up to two solutions. In fill mode, keep the first randomized solution.
export function solve(grid, fill = false) {
  let cell = -1;
  let minCandidates = 10;
  let candidates = 0;
  for (const index of indices) {
    if (grid[index]) continue;
    let mask = 0b1111111110;
    for (const other of peers[index]) mask &= ~(1 << grid[other]);
    if (!mask) return 0;
    let count = 0;
    for (let bits = mask; bits; bits &= bits - 1) count++;
    if (count >= minCandidates) continue;
    cell = index;
    candidates = mask;
    minCandidates = count;
    if (count === 1) break;
  }
  if (cell === -1) return 1;

  let solutions = 0;
  for (const digit of fill ? shuffle(digits) : digits) {
    if (!(candidates & (1 << digit))) continue;
    grid[cell] = digit;
    solutions += solve(grid, fill);
    if (fill && solutions) return solutions;
    grid[cell] = 0;
    if (solutions >= 2) break;
  }
  return solutions;
}

export function start(level, previousPuzzleId) {
  const bank = banks[level];
  if (!bank?.length) throw new Error('Invalid puzzle level');
  let entry = bank[Math.floor(Math.random() * bank.length)];
  if (entry[0] === previousPuzzleId && bank.length > 1) {
    entry = bank[(bank.indexOf(entry) + 1) % bank.length];
  }
  const [puzzleId, puzzle, solution] = entry;
  const clues = Array.from(puzzle, Number);
  const answer = Array.from(solution, Number);
  const digit = digits.find(value => answer.some((cell, index) => cell === value && !clues[index]));
  return {
    level, answer, clues, values: [...clues], notes: Array(81).fill(0),
    digit, mode: '', history: [], ms: 0, id: crypto.randomUUID(),
    graderVersion: 'graded-v1', puzzleId,
  };
}

export function matchesSelected(value, mask, digit, mode, highlightNotes) {
  return mode !== 'Erase' && (value === digit ||
    (highlightNotes && !value && Boolean(mask & (1 << digit))));
}

export function complete(game, digit) {
  return game.answer.every((value, index) => value !== digit || game.values[index] === digit);
}

export function move(game, index) {
  const { values, notes, digit } = game;
  let { mode } = game;
  game.focus = index;
  if (values[index] && mode !== 'Erase') {
    if (game.clues[index] || values[index] !== digit) {
      game.digit = values[index];
      return;
    }
    mode = 'Erase';
  }
  if (game.clues[index] ||
      (mode === 'Erase' && !values[index] && !notes[index]) ||
      (!mode && complete(game, digit))) return;

  game.history.push([[...values], [...notes], digit]);
  if (mode === 'Erase') {
    values[index] = 0;
    notes[index] = 0;
    return 'erase';
  }
  if (mode === 'Notes') {
    notes[index] ^= 1 << digit;
    return 'note';
  }
  notes[index] = 0;
  values[index] = digit;
  for (const other of peers[index]) notes[other] &= ~(1 << digit);
  if (values.every((value, cell) => value === game.answer[cell])) return 'win';
  if (complete(game, digit)) {
    do { game.digit = game.digit % 9 + 1; } while (complete(game, game.digit));
    game.focus = null;
    return 'next';
  }
  return game.answer[index] === digit ? 'place' : 'wrong';
}
