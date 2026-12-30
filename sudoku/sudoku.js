import { complete, digits, levels, matchesSelected, move, peer, start } from './game.js?v=8';
import { createPlayClock } from './clock.js';
import { ACTIVE_VERSION, versionOf, scoreUrl, scoreFromGame, bestTimes, recordBest } from './score-version.js?v=8';
import { nativeSwitches, playAudio, preloadAudio, stopAudio } from './audio.js?v=3';

const storageKey = 'sudoku1';
const themes = {
  orbit: { name: 'Orbit', dark: '#53152e', light: '#fff2e6' },
  poolside: { name: 'Espresso', dark: '#211a16', light: '#fff2e6' },
  'sea-glass': { name: 'Poolside', dark: '#812d21', light: '#bbdceb' },
  juniper: { name: 'Juniper', dark: '#254638', light: '#d6e6d5' },
  marigold: { name: 'Marigold', dark: '#19304d', light: '#ffc928' },
  custom: { name: 'Custom', dark: '#53152e', light: '#fff2e6' },
};
const defaultCustomColors = { dark: '#53152e', light: '#fff2e6', error: '#ad102f' };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
const titles = { menu: 'Menu', themes: 'Theme', settings: 'Settings', stats: 'Statistics', scores: 'Scoreboard', solved: 'Game result', 'new-game': 'New game', 'install-help': 'Add to Home Screen' };
const preferences = [
  ['sound', 'Sound effects'], ['errors', 'Show mistakes'],
  ['guides', 'Highlight row, column and box'], ['highlightNotes', 'Highlight matching notes'], ['touch', 'Haptics'],
];
const tools = [['Undo', 'Undo2'], ['Erase', 'Eraser'], ['Notes', 'Pencil']];

const main = document.querySelector('main');
const isThemePreview = main.hasAttribute('data-theme-preview');
const board = document.querySelector('#board');
const keypad = document.querySelector('#digits');
const toolBar = document.querySelector('#tools');
const difficulty = document.querySelector('#difficulty');
const difficultyLabel = document.querySelector('#difficulty-label');
const dialog = document.querySelector('.panel');
const title = document.querySelector('#panel-title');
const panelBody = document.querySelector('#panel-body');

let state = load();
let deferredInstallPrompt;
const installedMode = window.matchMedia('(display-mode: standalone)');
const isInstalled = () => installedMode.matches || navigator.standalone === true;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  deferredInstallPrompt = event;
});
window.addEventListener('appinstalled', () => { deferredInstallPrompt = null; });
state.customColors = { ...defaultCustomColors, ...(state.customColors || {}) };
for (const key of Object.keys(defaultCustomColors)) {
  if (!/^#[0-9a-f]{6}$/i.test(state.customColors[key])) state.customColors[key] = defaultCustomColors[key];
}
state.pendingScores = Array.isArray(state.pendingScores) ? state.pendingScores.filter(score => score && typeof score.id === 'string' && typeof score.name === 'string' && Number.isInteger(score.level) && Number.isSafeInteger(score.ms)) : [];
state.pendingScoreMessage = typeof state.pendingScoreMessage === 'string' ? state.pendingScoreMessage : '';
applyTheme(state.theme);
let panel = '';
let rank = 0;
let scoreRequest;
let returnFocus;
let switchNumber = 0;
let lastSave = Date.now();
const clock = createPlayClock(elapsed => {
  state.game.ms += elapsed;
  state.total += elapsed;
});

function load() {
  const defaults = { played: 0, total: 0, wins: 0, best: [], sound: false, touch: true, errors: true, guides: false, highlightNotes: true, theme: main.dataset.theme, mode: 'dark', customColors: { ...defaultCustomColors }, pendingScores: [] };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.game?.values?.length === 81 && saved.game.clues?.length === 81 &&
        saved.game.answer?.length === 81 && saved.game.notes?.length === 81 &&
        Array.isArray(saved.game.history) && levels[saved.game.level]) {
      return { ...defaults, ...saved };
    }
  } catch {
    // The game can still be played when browser storage is unavailable.
  }
  return { ...defaults, game: start(0) };
}

function applyTheme(key, mode = state.mode) {
  const theme = Object.hasOwn(themes, key) ? key : 'orbit';
  const appearance = mode === 'light' ? 'light' : 'dark';
  state.theme = theme;
  state.mode = appearance;
  main.dataset.theme = theme;
  main.dataset.mode = appearance;
  if (theme === 'custom') {
    const { dark, light, error } = state.customColors;
    main.style.setProperty('--tone-dark', dark);
    main.style.setProperty('--tone-light', light);
    main.style.setProperty('--error', error);
    main.style.setProperty('--error-text', contrastText(error));
  } else {
    main.style.removeProperty('--tone-dark');
    main.style.removeProperty('--tone-light');
    main.style.removeProperty('--error');
    main.style.removeProperty('--error-text');
  }
  const pageSurface = theme === 'custom' ? state.customColors[appearance] : themes[theme][appearance];
  document.documentElement.style.setProperty('--page-surface', pageSurface);
  document.querySelector('meta[name=theme-color]').content = pageSurface;
}

function luminance(hex) {
  const rgb = [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const linear = rgb.map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2];
}

function contrastRatio(first, second) {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + .05) / (values[1] + .05);
}

function contrastText(color) {
  return contrastRatio(color, '#ffffff') >= contrastRatio(color, '#000000') ? '#ffffff' : '#000000';
}

function updateCustomSwatch(swatch) {
  swatch.style.setProperty('--swatch-surface', state.customColors.dark);
  swatch.style.setProperty('--swatch-text', state.customColors.light);
  swatch.style.setProperty('--swatch-error', state.customColors.error);
}

function updateCustomContrast(note) {
  const textRatio = contrastRatio(state.customColors.dark, state.customColors.light);
  const errorRatio = Math.min(
    contrastRatio(state.customColors.error, state.customColors.dark),
    contrastRatio(state.customColors.error, state.customColors.light),
  );
  const warnings = [];
  if (textRatio < 4.5) warnings.push(`Text contrast is ${textRatio.toFixed(1)}:1; choose darker and lighter colours with more contrast.`);
  if (errorRatio < 3) warnings.push('The error colour may blend into one of the surfaces.');
  note.textContent = warnings.join(' ') || `Text contrast: ${textRatio.toFixed(1)}:1. The error colour is distinct from both surfaces.`;
  note.classList.toggle('low-contrast', warnings.length > 0);
}

function save() {
  lastSave = Date.now();
  try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
}

function formatTime(ms) {
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const fields = [Math.floor(seconds / 60) % 60, seconds % 60];
  if (hours) fields.unshift(hours);
  return fields.map(value => String(value).padStart(2, '0')).join(':');
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', './icons.svg#' + name);
  svg.append(use);
  return svg;
}
function button(label, action, className = '', symbol) {
  const element = node('button', className);
  element.type = 'button';
  element.dataset.action = action;
  if (symbol) element.append(icon(symbol));
  element.append(label);
  return element;
}
function pressed(element, active) {
  element.setAttribute('aria-pressed', String(active));
}
function feedbackTarget(control, className = '') {
  const container = node('div', 'feedback-target ' + className);
  container.append(control);
  if (nativeSwitches) {
    const id = 'feedback-' + ++switchNumber;
    const input = node('input', 'feedback-switch');
    input.type = 'checkbox';
    input.id = id;
    input.tabIndex = -1;
    input.setAttribute('switch', '');
    input.setAttribute('aria-hidden', 'true');
    const label = node('label', 'feedback-surface');
    label.htmlFor = id;
    label.setAttribute('aria-hidden', 'true');
    container.append(input, label);
  }
  return container;
}
function updateFeedback(control, enabled) {
  const label = control.parentElement.querySelector('.feedback-surface');
  if (label) label.hidden = !(enabled && state.touch && !control.disabled);
}

const cells = Array.from({length: 81}, (_, index) => {
  const control = button('', 'cell');
  control.dataset.value = index;
  board.append(feedbackTarget(control, 'cell'));
  return { control, contents: '', label: '' };
});
const numberButtons = digits.map(digit => {
  const control = button(String(digit), 'digit');
  control.dataset.value = digit;
  keypad.append(feedbackTarget(control));
  return control;
});
const toolButtons = tools.map(([name, symbol]) => {
  const control = button(name, 'tool', '', symbol);
  control.dataset.value = name;
  toolBar.append(feedbackTarget(control));
  return control;
});

function renderBoard() {
  const game = state.game;
  const guide = state.guides && game.focus != null;
  const available = new Set(digits.filter(digit => !complete(game, digit)));

  cells.forEach(({control}, index) => {
    const value = game.values[index];
    const mask = game.notes[index];
    const wrong = Boolean(state.errors && value && value !== game.answer[index]);
    const focus = guide && index === game.focus;
    const matching = matchesSelected(value, mask, game.digit, game.mode, state.highlightNotes);
    control.classList.toggle('clue', Boolean(game.clues[index]));
    control.classList.toggle('bad', wrong);
    control.classList.toggle('focus', focus);
    control.classList.toggle('guide', guide && !focus && peer(index, game.focus));
    control.classList.toggle('match', matching);

    const cell = cells[index];
    const signature = value ? String(value) : mask ? mask + ':' + game.digit : '';
    if (signature !== cell.contents) {
      cell.contents = signature;
      if (value) control.textContent = value;
      else if (!mask) control.textContent = '';
      else {
        const notes = node('small', 'notes');
        for (const digit of digits) {
          notes.append(node('b', digit === game.digit ? 'lit' : '', mask & (1 << digit) ? digit : ''));
        }
        control.replaceChildren(notes);
      }
    }
    const content = value || (mask ? 'notes ' + digits.filter(digit => mask & (1 << digit)).join(' ') : 'blank');
    const label = `Row ${Math.floor(index / 9) + 1} column ${index % 9 + 1} ${content}${wrong ? ' incorrect' : ''}`;
    if (cell.label !== label) control.setAttribute('aria-label', cell.label = label);
    updateFeedback(control, !game.won);
  });

  for (const control of numberButtons) {
    const digit = Number(control.dataset.value);
    control.classList.toggle('done', !available.has(digit));
    pressed(control, digit === game.digit && game.mode !== 'Erase');
    updateFeedback(control, !game.won);
  }
  for (const control of toolButtons) {
    const name = control.dataset.value;
    control.disabled = name === 'Undo' && (!game.history.length || game.won);
    if (name !== 'Undo') pressed(control, name === game.mode);
    updateFeedback(control, !game.won);
  }
  difficultyLabel.textContent = levels[game.level];
  difficulty.setAttribute('aria-label', levels[game.level] + ' difficulty. Choose a new puzzle');
}

function suspend() {
  clock.stop();
  save();
}

function begin() {
  if (document.hidden || panel || state.game.won) return;
  if (!state.game.started) {
    state.game.started = true;
    state.played++;
  }
  clock.action();
}

// Focus and visibility events only suspend. A foreground game action resumes.
window.addEventListener('blur', suspend);
window.addEventListener('pagehide', suspend);
document.addEventListener('freeze', suspend);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend();
});
setInterval(() => {
  if (!clock.running) return;
  if (document.hidden || !document.hasFocus()) {
    suspend();
    return;
  }
  clock.sample();
  if (!clock.running || Date.now() - lastSave >= 5000) save();
}, 1000);

async function feedback(cue, nativeTap) {
  const messages = [];
  const playback = state.sound ? playAudio(cue).then(
    () => 'Chime playback started.',
    error => error.name === 'NotAllowedError' ? 'The browser blocked sound playback.' :
      error.name === 'AbortError' ? '' : 'The chime could not play.',
  ) : null;
  if (state.touch) {
    if (nativeTap) messages.push('Native switch tapped. Haptics depend on your device settings.');
    else if (navigator.vibrate?.(24)) messages.push('Haptic pulse requested.');
    else messages.push('Haptics are unavailable for this action on your device.');
  }
  if (playback) messages.unshift(await playback);
  return messages.filter(Boolean).join(' ') || 'Enable sound or haptics first.';
}

function gameAction(action, value, nativeTap) {
  const game = state.game;
  if (game.won) {
    openPanel('solved');
    return;
  }
  begin();
  let cue;
  if (action === 'cell') {
    cue = move(game, Number(value));
    if (cue === 'win') {
      suspend();
      game.won = true;
      state.wins++;
      recordBest(state, game);
      openPanel('solved');
    }
  } else if (action === 'digit') {
    game.digit = Number(value);
    if (game.mode === 'Erase') game.mode = '';
  } else if (value === 'Undo') {
    if (game.history.length) [game.values, game.notes, game.digit] = game.history.pop();
  } else {
    game.mode = game.mode === value ? '' : value;
  }
  feedback(cue === 'wrong' && !state.errors ? 'place' : cue, nativeTap);
  renderBoard();
  save();
}

function newGame(level) {
  suspend();
  state.game = start(level, state.game.puzzleId);
  closePanel(false);
  renderBoard();
  save();
}

function closePanel(advance = true) {
  if (panel === 'solved' && advance) {
    newGame(state.game.level);
    return;
  }
  scoreRequest?.abort();
  panel = '';
  dialog.close();
  // Hidden time never resumes merely because a dialog closed.
  if (returnFocus instanceof HTMLElement && returnFocus.isConnected) {
    returnFocus.focus({ preventScroll: true });
  }
}

function openPanel(name) {
  suspend();
  scoreRequest?.abort();
  if (!dialog.open) returnFocus = document.activeElement;
  panel = name;
  if (name === 'scores') rank = state.game.level;
  renderPanel();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  title.focus({ preventScroll: true });
}

function panelButton(label, action, symbol, value) {
  const control = button(label, action, 'panel-row', symbol);
  if (value !== undefined) control.dataset.value = value;
  return control;
}

function renderPanel() {
  const game = state.game;
  panelBody.replaceChildren();
  title.textContent = titles[panel];
  dialog.classList.toggle('result-panel', panel === 'solved');
  if (panel === 'menu') {
    const menu = node('nav', 'game-menu');
    menu.setAttribute('aria-label', 'Game menu');
    menu.append(panelButton('Statistics', 'panel', 'ChartColumn', 'stats'),
      panelButton('Scoreboard', 'panel', 'Trophy', 'scores'),
      panelButton('Settings', 'panel', 'Settings2', 'settings'));
    const theme = panelButton('Theme', 'panel', 'Palette', 'themes');
    theme.append(node('span', 'theme-current', themes[state.theme].name));
    menu.append(theme,
      panelButton(state.sound ? 'Mute sound' : 'Enable sound', 'preference', state.sound ? 'Volume2' : 'VolumeX', 'sound'));
    const install = panelButton(isInstalled() ? 'Already on Home Screen' : 'Add to Home Screen', 'install', isInstalled() ? 'Check' : 'Plus');
    install.disabled = isInstalled();
    menu.append(install);
    if (state.pendingScores.length) {
      const count = state.pendingScores.length;
      menu.append(node('p', 'pending-scores', `${count} ${count === 1 ? 'time is' : 'times are'} saved on this device and will be checked when you’re online.`));
    }
    if (state.pendingScoreMessage) menu.append(node('p', 'pending-scores', state.pendingScoreMessage));
    if (game.won) menu.append(panelButton('View result', 'panel', 'Check', 'solved'));
    panelBody.append(menu);
  } else if (panel === 'install-help') {
    const help = node('section', 'install-help');
    help.append(node('p', '', 'Your browser needs you to confirm before Sudoku is added.'));
    const steps = node('ol');
    if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
      steps.append(node('li', '', 'Tap your browser’s Share button.'));
      steps.append(node('li', '', 'Choose “Add to Home Screen.”'));
      steps.append(node('li', '', 'Tap “Add.” In Safari, you can turn on “Open as Web App” first.'));
    } else {
      steps.append(node('li', '', 'Open your browser’s menu.'));
      steps.append(node('li', '', 'Choose “Install app” or “Add to Home Screen.”'));
      steps.append(node('li', '', 'Confirm the installation.'));
    }
    help.append(steps);
    panelBody.append(help);
  } else if (panel === 'themes') {
    const modeToggle = panelButton('Dark mode', 'theme-mode');
    modeToggle.setAttribute('role', 'switch');
    modeToggle.setAttribute('aria-checked', state.mode === 'dark');
    modeToggle.append(node('span', 'switch-shape'));
    panelBody.append(modeToggle);
    for (const [key, theme] of Object.entries(themes)) {
      const control = panelButton(theme.name, 'theme', null, key);
      control.classList.add('theme-row');
      const swatch = node('span', 'theme-swatch');
      swatch.setAttribute('aria-hidden', 'true');
      if (key === 'custom') {
        swatch.classList.add('custom-swatch');
        updateCustomSwatch(swatch);
      } else {
        swatch.style.setProperty('--swatch-surface', theme[state.mode]);
        swatch.style.setProperty('--swatch-text', theme[state.mode === 'dark' ? 'light' : 'dark']);
      }
      control.append(swatch);
      pressed(control, state.theme === key);
      panelBody.append(control);
    }
    const customColors = node('section', 'custom-colors');
    customColors.append(node('h3', '', 'Make your own colors'));
    customColors.append(node('p', '', 'Dark and light colors switch roles in light mode.'));
    for (const [key, labelText] of [
      ['dark', 'Dark color'], ['light', 'Light color'], ['error', 'Error color'],
    ]) {
      const label = node('label', 'custom-color-control');
      label.append(node('span', 'custom-color-label', labelText));
      const input = node('input', 'custom-color-input');
      input.type = 'color';
      input.value = state.customColors[key];
      input.setAttribute('aria-label', labelText);
      input.addEventListener('input', () => {
        state.customColors[key] = input.value.toLowerCase();
        applyTheme('custom');
        panelBody.querySelectorAll('[data-action=theme]').forEach(choice => pressed(choice, choice.dataset.value === 'custom'));
        const swatch = panelBody.querySelector('.custom-swatch');
        if (swatch) updateCustomSwatch(swatch);
        updateCustomContrast(contrastNote);
        save();
      });
      label.append(input);
      customColors.append(label);
    }
    const contrastNote = node('p', 'custom-color-note');
    contrastNote.setAttribute('role', 'status');
    contrastNote.setAttribute('aria-live', 'polite');
    customColors.append(contrastNote);
    updateCustomContrast(contrastNote);
    panelBody.append(customColors);
  } else if (panel === 'new-game') {
    if (game.started && !game.won) panelBody.append(node('p', '', 'Choosing a level replaces this puzzle.'));
    levels.forEach((level, index) => panelBody.append(panelButton(level, 'new-game', 'Plus', index)));
  } else if (panel === 'settings') {
    for (const [key, label] of preferences) {
      const control = panelButton(label, 'preference', null, key);
      control.setAttribute('role', 'switch');
      control.setAttribute('aria-checked', state[key]);
      control.append(node('span', 'switch-shape'));
      panelBody.append(control);
    }
    const test = button('Test feedback', 'test', 'action primary');
    panelBody.append(feedbackTarget(test));
    updateFeedback(test, true);
    panelBody.append(node('p', '', 'Choose a digit and tap an empty square. Tap a filled square to select its digit. Tap your own selected entry again to erase it.'));
  } else if (panel === 'stats') {
    const stats = [
      ['Games played', state.played], ['Wins', state.wins],
      ['Win rate', Math.round(100 * state.wins / (state.played || 1)) + '%'], ['Time played', formatTime(state.total)],
      ...levels.map((label, index) => [label + ' best', bestTimes(state, ACTIVE_VERSION)[index] == null ? '—' : formatTime(bestTimes(state, ACTIVE_VERSION)[index])]),
    ];
    for (const [label, value] of stats) {
      const row = node('div', 'panel-row');
      row.append(label, node('b', '', value));
      panelBody.append(row);
    }
    panelBody.append(node('p', '', 'Stats on this device'));
  } else if (panel === 'solved') {
    const result = node('div', 'result-time');
    result.append(node('span', '', levels[game.level]), node('strong', '', formatTime(game.ms)));
    panelBody.append(result);
    if (bestTimes(state, versionOf(game))[game.level] === game.ms) panelBody.append(node('p', 'personal-best', 'Personal best'));
    const next = button('New game', 'new-game', 'action');
    next.dataset.value = String(game.level);
    if (isThemePreview || !versionOf(game)) {
      panelBody.append(node('p', 'record-note', isThemePreview ? 'Scores stay out of the live scoreboard in this preview.' : 'This puzzle is not eligible for the scoreboard.'), next);
    } else {
      const notice = node('p', 'record-note', 'Checking the top ten…');
      notice.setAttribute('role', 'status');
      panelBody.append(notice, next);
      checkTopTen(game, notice, next);
    }
  } else if (panel === 'scores') {
    const tabs = node('nav', 'score-levels');
    tabs.setAttribute('aria-label', 'Scoreboard difficulty');
    levels.forEach((name, index) => {
      const control = button(name, 'score-level');
      control.dataset.value = index;
      pressed(control, rank === index);
      tabs.append(control);
    });
    const records = node('div');
    records.id = 'score-rows';
    records.setAttribute('aria-live', 'polite');
    panelBody.append(tabs);
    if (state.pendingScores.length) {
      const count = state.pendingScores.length;
      panelBody.append(node('p', 'pending-scores', `${count} ${count === 1 ? 'time is' : 'times are'} saved on this device and will be checked when you’re online.`));
    }
    panelBody.append(records);
    loadScores(records);
  }
  const status = node('p', 'status');
  status.id = 'panel-status';
  status.setAttribute('role', 'status');
  panelBody.append(status);
}

function addScoreEntry(game, notice, next, message) {
  notice.textContent = message;
  if (message.startsWith('New record!')) notice.classList.add('record-eligible');
  const form = node('form');
  const label = node('label', '', 'Nickname for the public scoreboard');
  label.htmlFor = 'nickname';
  const nickname = node('input');
  nickname.id = nickname.name = 'nickname';
  nickname.required = true;
  nickname.maxLength = 18;
  nickname.autocomplete = 'nickname';
  nickname.value = state.name || '';
  const post = button('Post time', '', 'action primary');
  post.type = 'submit';
  form.append(label, nickname, post);
  form.addEventListener('submit', submitScore);
  panelBody.insertBefore(form, next);
}

async function checkTopTen(game, notice, next) {
  scoreRequest?.abort();
  const request = new AbortController();
  scoreRequest = request;
  try {
    const response = await fetch(scoreUrl(versionOf(game), game.level), { signal: request.signal });
    if (!response.ok) throw new Error('Scoreboard unavailable');
    const scores = await response.json();
    if (request.signal.aborted || panel !== 'solved' || state.game !== game) return;
    const eligible = scores.length < 10 || Math.round(game.ms) < scores[9]?.ms;
    if (!eligible) {
      notice.textContent = 'This time didn’t make the top ten.';
      return;
    }
    addScoreEntry(game, notice, next, 'New record! Add your name to the top ten.');
  } catch (error) {
    if (request.signal.aborted) return;
    if (!navigator.onLine || error instanceof TypeError) {
      addScoreEntry(game, notice, next, 'Offline. Add your name and we’ll check this time when you reconnect.');
    } else {
      notice.textContent = 'The scoreboard couldn’t be checked right now.';
    }
  }
}

async function loadScores(records) {
  if (isThemePreview) {
    records.textContent = 'The live scoreboard is separate from this theme preview.';
    return;
  }
  scoreRequest?.abort();
  const request = new AbortController();
  scoreRequest = request;
  records.textContent = 'Loading…';
  try {
    const response = await fetch(scoreUrl(ACTIVE_VERSION, rank), { signal: request.signal });
    if (!response.ok) throw new Error('Scoreboard unavailable');
    const scores = await response.json();
    if (request.signal.aborted) return;
    records.textContent = scores.length ? '' : 'No times yet. Solve a puzzle to post the first one.';
    scores.forEach(({name, ms}, index) => {
      const row = node('div', 'panel-row');
      row.append(node('span', '', `${index + 1}. ${name}`), node('b', '', formatTime(ms)));
      records.append(row);
    });
  } catch {
    if (!request.signal.aborted) records.textContent = 'Scores are unavailable right now.';
  }
}

async function submitScore(event) {
  event.preventDefault();
  const game = state.game;
  const level = game.level;
  const name = new FormData(event.currentTarget).get('nickname').trim();
  const submit = event.currentTarget.querySelector('[type=submit]');
  if (!name || submit.disabled || game.posted) return;
  submit.disabled = true;
  const version = versionOf(game);
  if (!version) { submit.disabled = false; return; }
  const score = scoreFromGame(game, name);
  try {
    if (!navigator.onLine) {
      queueScore(score);
    } else {
      const response = await fetch(scoreUrl(version), {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(score),
      });
      if (!response.ok) {
        if (response.status >= 500) queueScore(score);
        else throw new Error('Could not save score');
      } else {
        game.posted = true;
        state.name = name;
        save();
      }
    }
  } catch (error) {
    if (!navigator.onLine || error instanceof TypeError) queueScore(score);
  } finally {
    if (panel === 'solved' && state.game === game) newGame(level);
  }
}

function queueScore(score) {
  if (!state.pendingScores.some(item => item.id === score.id)) state.pendingScores.push(score);
  state.name = score.name;
  state.pendingScoreMessage = '';
  save();
}

let syncingPendingScores = false;
async function syncPendingScores() {
  if (isThemePreview || !navigator.onLine || syncingPendingScores || !state.pendingScores.length) return;
  syncingPendingScores = true;
  try {
    for (const score of [...state.pendingScores]) {
      const version = versionOf(score);
      if (!version) continue; // Keep unsupported future-version scores locally; never misroute.
      try {
        const rankingResponse = await fetch(scoreUrl(version, score.level));
        if (!rankingResponse.ok) break;
        const scores = await rankingResponse.json();
        if (scores.length >= 10 && !(score.ms < scores[9]?.ms)) {
          state.pendingScores = state.pendingScores.filter(item => item.id !== score.id);
          state.pendingScoreMessage = 'An offline time didn’t make the top ten.';
          save();
          continue;
        }
        const response = await fetch(scoreUrl(version), {
          method: 'POST', headers: {'Content-Type': 'application/json'},
          body: JSON.stringify(score),
        });
        if (response.ok) {
          state.pendingScores = state.pendingScores.filter(item => item.id !== score.id);
          state.name = score.name;
          state.pendingScoreMessage = 'An offline time was posted to the scoreboard.';
          save();
          continue;
        }
        if (response.status >= 500) break;
        state.pendingScores = state.pendingScores.filter(item => item.id !== score.id);
        state.pendingScoreMessage = 'An offline time could not be accepted and was removed.';
        save();
      } catch {
        break;
      }
    }
  } finally {
    syncingPendingScores = false;
    if (panel === 'menu' || panel === 'scores') renderPanel();
  }
}

function route(control, nativeTap = false) {
  if (control.disabled) return;
  if (control.dataset.panel) {
    openPanel(control.dataset.panel);
    return;
  }
  const { action, value } = control.dataset;
  if (['cell', 'digit', 'tool'].includes(action)) {
    if (!panel) gameAction(action, value, nativeTap);
  } else if (action === 'panel') openPanel(value);
  else if (action === 'theme' && Object.hasOwn(themes, value)) {
    applyTheme(value);
    panelBody.querySelectorAll('[data-action=theme]').forEach(choice => pressed(choice, choice.dataset.value === value));
    save();
  } else if (action === 'theme-mode') {
    applyTheme(state.theme, state.mode === 'dark' ? 'light' : 'dark');
    save();
    renderPanel();
    panelBody.querySelector('[data-action="theme-mode"]')?.focus({ preventScroll: true });
  }
  else if (action === 'view-scores') openPanel('scores');
  else if (action === 'install') {
    if (isInstalled()) return;
    if (!deferredInstallPrompt) {
      openPanel('install-help');
      return;
    }
    const installPrompt = deferredInstallPrompt;
    deferredInstallPrompt = null;
    installPrompt.prompt();
    installPrompt.userChoice.then(({ outcome }) => {
      if (outcome === 'accepted') closePanel();
    });
  }
  else if (action === 'new-game') newGame(Number(value));
  else if (action === 'score-level') {
    rank = Number(value);
    panelBody.querySelectorAll('[data-action="score-level"]').forEach(tab => pressed(tab, Number(tab.dataset.value) === rank));
    loadScores(document.querySelector('#score-rows'));
  } else if (action === 'test') {
    const status = document.querySelector('#panel-status');
    feedback('next', nativeTap).then(message => { status.textContent = message; });
  } else if (action === 'preference') {
    state[value] = !state[value];
    if (value === 'sound') {
      if (state.sound) playAudio('next').catch(() => {
        const status = document.querySelector('#panel-status');
        if (status) status.textContent = 'The browser could not play the sound preview.';
      });
      else stopAudio();
    }
    if (panel === 'settings') {
      control.setAttribute('aria-checked', state[value]);
      updateFeedback(panelBody.querySelector('[data-action=test]'), true);
    } else if (value === 'sound') {
      control.replaceChildren(icon(state.sound ? 'Volume2' : 'VolumeX'), state.sound ? 'Mute sound' : 'Enable sound');
    }
    renderBoard();
    save();
  }
}

main.addEventListener('click', event => {
  const control = event.target.closest('button');
  if (control) route(control);
});
main.addEventListener('change', event => {
  if (event.target.matches('.feedback-switch')) {
    route(event.target.parentElement.querySelector('button'), true);
  }
});
main.addEventListener('keydown', event => {
  if (!panel && digits.includes(Number(event.key)) && !event.metaKey && !event.ctrlKey && !event.altKey) {
    gameAction('digit', event.key, false);
  }
});
document.querySelector('#close-panel').addEventListener('click', () => closePanel());
dialog.addEventListener('cancel', event => { event.preventDefault(); closePanel(); });

if (state.sound) preloadAudio();
renderBoard();
window.addEventListener('online', syncPendingScores);
syncPendingScores();
