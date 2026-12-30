export const LEGACY_VERSION = 'legacy-v1';
export const GRADED_VERSION = 'graded-v1';
// Flip only when the certified bank and its backend catalog ship together.
export const ACTIVE_VERSION = LEGACY_VERSION;
const endpoint = 'https://sudoku-folio.carolynmcneillie.chatgpt.site/scores';

export function versionOf(gameOrScore) {
  const v = gameOrScore?.graderVersion;
  if (v == null || v === LEGACY_VERSION) return LEGACY_VERSION;
  if (v === GRADED_VERSION && typeof gameOrScore.puzzleId === 'string' && gameOrScore.puzzleId.length) return GRADED_VERSION;
  return null;
}

export function scoreUrl(version, level) {
  const base = version === LEGACY_VERSION ? endpoint :
    version === GRADED_VERSION ? endpoint + '/graded-v1' : null;
  if (!base) throw new Error('Unsupported leaderboard version');
  if (level === undefined) return base;
  if (!Number.isInteger(level) || level < 0 || level > 3) throw new Error('Invalid level');
  return base + '?level=' + level;
}

export function scoreFromGame(game, name) {
  const version = versionOf(game);
  if (!version) throw new Error('Unsupported puzzle version');
  const score = {name, id: game.id, level: game.level, ms: Math.round(game.ms)};
  if (version === GRADED_VERSION) Object.assign(score, {graderVersion: version, puzzleId: game.puzzleId});
  return score;
}

// Legacy bests retain their existing location and remain intact.
export function bestTimes(state, version) {
  if (version === LEGACY_VERSION) return Array.isArray(state.best) ? state.best : [];
  if (version !== GRADED_VERSION) return [];
  return Array.isArray(state.bestByVersion?.[version]) ? state.bestByVersion[version] : [];
}
export function recordBest(state, game) {
  const version = versionOf(game);
  if (!version) return;
  const best = [...bestTimes(state, version)];
  best[game.level] = Math.min(best[game.level] ?? Infinity, game.ms);
  if (version === LEGACY_VERSION) state.best = best;
  else state.bestByVersion = {...state.bestByVersion, [version]: best};
}
