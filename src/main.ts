import '@fontsource/marcellus/latin-400.css';
import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { SKILLS, SKILL_LABEL, createBot, type Skill } from './engine/bot';
import { personalityLabel, type Personality } from './engine/personalities';
import {
  START_POINTS,
  advanceMatch,
  newMatch,
  playHand,
  type Agent,
  type HandResult,
  type HandState,
  type MatchState,
} from './engine/game';
import { basePoints, LIMIT_TAI } from './engine/scoring';
import { EAST, JOKER, sortTiles } from './engine/tiles';
import { Sound } from './ui/audio';
import { TableView } from './ui/table';
import { miniTile, solitaireMiniTile } from './ui/tileArt';
import { SolitaireGame, type SavedGame } from './solitaire/engine';
import { DIFFICULTY_LABEL, LAYOUTS, layoutById, levelOf, type Layout } from './solitaire/layouts';
import { SolitaireView, formatTime } from './solitaire/view';
import { closePanel, esc, initPanel, on, openPanel } from './ui/panel';
import { SaveStore, memoryStorage, type KeyValue, type SyncState } from './save/store';
import { combineBest, combineSettings } from './save/merge';
import { createAccount, rememberedUser, type AccountUser } from './save/account';
import { CAREER, VENUES, type TournamentDef, type Venue } from './career/config';
import { HOME_ID, using } from './career/shop';
import { CLUB_ID } from './career/endgame';
import type { WinStyle } from './ui/audio';
import { careerKey, formatMoney, opponentsOf, pointMoney, recordHand, settleGame, startGame, type Career } from './career/career';
import type { RosterPlayer } from './career/roster';
import { makeTableSim } from './career/simulate';
import { enterTournament, finishTable, playsAs, recordTournamentHand, stageName, startTable, tableOpponents, tierOf, tournamentById } from './career/tournament';
import { createCareerScreens } from './career/screens';

interface Settings {
  skills: [Skill, Skill];
  minTai: number;
  rounds: number;
  speed: number;
  volume: number;
  muted: boolean;
  voice: boolean;
  hints: boolean;
  manualDraw: boolean;
  /** When true, bonus tiles go out by themselves. When false, the player taps them. */
  autoBonus: boolean;
  /** Show, after a win, which tiles earned each tai. */
  showScoring: boolean;
  /** Currency sign shown in front of every amount. */
  currency: string;
  /** Money one scoring point is worth. A 1-tai hand pays one point per share. */
  stake: number;
  /** Solitaire: the layout played last. */
  solLayout: string;
  /** Solitaire: shade the tiles that cannot be picked. */
  solShade: boolean;
  /** Solitaire: how many levels have been cleared in order. The next level after these is open. */
  solCleared: number;
}

type GameMode = 'three' | 'solitaire';
interface Best {
  timeMs: number;
  moves: number;
}

const DEFAULTS: Settings = { skills: ['skilled', 'skilled'], minTai: 3, rounds: 1, speed: 1, volume: 0.8, muted: false, voice: true, hints: false, manualDraw: true, autoBonus: false, showScoring: true, currency: 'RM', stake: 0.1, solLayout: 'stones', solShade: true, solCleared: 0 };
const SETTINGS_KEY = 'settings';
const MATCH_KEY = 'match';
const SOL_GAME_KEY = 'solitaire.game';
const SOL_BEST_KEY = 'solitaire.best';
/** Progress made without an account. It is carried into the account at sign-in. */
const GUEST_KEYS = [SETTINGS_KEY, MATCH_KEY, SOL_GAME_KEY, SOL_BEST_KEY];
const QUICK_NAMES = ['You', 'Auntie Mei', 'Uncle Wong'];
/** The names at the table now. A career game puts the venue's regulars here. */
const NAMES = [...QUICK_NAMES];

/** The browser's storage, or a store in memory when the browser blocks it. */
const deviceStorage: KeyValue = (() => {
  try {
    localStorage.getItem(SETTINGS_KEY);
    return localStorage;
  } catch {
    return memoryStorage();
  }
})();
const store = new SaveStore(deviceStorage, { [SETTINGS_KEY]: combineSettings, [SOL_BEST_KEY]: combineBest });
const account = createAccount(deviceStorage);
/** The signed-in player, or null when playing without an account. */
let user: AccountUser | null = account.kind === 'none' ? null : rememberedUser(deviceStorage);
if (user) store.useAccount(user.id, account.cloud(user), GUEST_KEYS);

const load = <T>(key: string, fallback: T): T => store.get(key, fallback);
const save = (key: string, value: unknown): void => store.set(key, value);

/** A career game on the table. Null for a quick match. */
interface CareerRun {
  slot: number;
  career: Career;
  /** Set for a casual game. */
  venue: Venue | null;
  /** Set for a tournament table. */
  event: TournamentDef | null;
  /** The two computer players: first the seat on the right, then the seat on the left. */
  opponents: RosterPlayer[];
  /** How each of them plays at this table. */
  plays: Personality[];
}
let careerRun: CareerRun | null = null;

const settings: Settings = { ...structuredClone(DEFAULTS), ...load(SETTINGS_KEY, DEFAULTS) };


/** Shows scoring points as money at the chosen stake. */
function money(points: number, signed = false): string {
  if (careerRun) {
    // The free game has no money on the table, so it is shown in points.
    // Tournament tables play for a score, not for money.
    if (!careerRun.venue || careerRun.venue.stake === 0) return `${points < 0 ? '\u2212' : signed && points > 0 ? '+' : ''}${Math.abs(points).toLocaleString()} pts`;
    return formatMoney(points * pointMoney(careerRun.venue), signed);
  }
  const value = points * settings.stake;
  const amount = Math.abs(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sign = value < 0 ? '\u2212' : signed && value > 0 ? '+' : '';
  return `${sign}${settings.currency}${settings.currency.length > 1 && !settings.currency.endsWith('$') ? ' ' : ''}${amount}`;
}
const sound = new Sound();
const table = new TableView(document.getElementById('table')!, sound);
// Only on the local development server: lets the browser check scripts set up a table. Left out of the built site.
if (import.meta.env.DEV) (window as unknown as { __table: TableView }).__table = table;
const solitaire = new SolitaireView(document.getElementById('solitaire')!, sound);
if (import.meta.env.DEV) (window as unknown as { __solitaire: SolitaireView }).__solitaire = solitaire;
const overlay = document.getElementById('overlay')!;
initPanel(overlay, sound);
const soundBtn = document.getElementById('btn-sound')!;
const menuBtn = document.getElementById('btn-menu')!;

/** The game on screen. Null until the player has chosen one. */
let mode: GameMode | null = null;
let match: MatchState | null = null;
/** Changes whenever a match is abandoned, so a hand still running in the background stops. */
let runId = 0;
let installPrompt: (Event & { prompt: () => Promise<void> }) | null = null;

class Abandoned extends Error {}

const ICON_SOUND_ON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/></svg>`;
const ICON_SOUND_OFF = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>`;
const ICON_MENU = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 7h14M5 12h14M5 17h14"/></svg>`;

/** How well the two computer players at the table play. A career venue decides this for its regulars. */
const tablePlayers = (): Personality[] => (careerRun ? careerRun.plays : settings.skills.map((skill) => ({ skill, style: 'balanced' as const })));

/** Reads the settings again, after signing in or out or after another device changed them. */
function reloadSettings(): void {
  Object.assign(settings, structuredClone(DEFAULTS), load(SETTINGS_KEY, DEFAULTS));
  applySettings();
}

function applySettings(): void {
  sound.volume = settings.volume;
  sound.muted = settings.muted;
  sound.voiceOn = settings.voice;
  sound.applyVolume();
  table.speed = settings.speed;
  table.manualDraw = settings.manualDraw;
  table.formatMoney = (points) => money(points);
  document.documentElement.style.setProperty('--speed', String(settings.speed));
  if (table.hints !== settings.hints) {
    table.hints = settings.hints;
    table.refreshFaces();
  }
  const players = tablePlayers();
  table.players = [
    { name: NAMES[0], detail: 'You' },
    { name: NAMES[1], detail: personalityLabel(players[0]) },
    { name: NAMES[2], detail: personalityLabel(players[1]) },
  ];
  if (solitaire.hints !== settings.hints || solitaire.shade !== settings.solShade) {
    solitaire.hints = settings.hints;
    solitaire.shade = settings.solShade;
    solitaire.redraw();
  }
  soundBtn.innerHTML = settings.muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
  save(SETTINGS_KEY, settings);
}

// ------------------------------------------------------------------ overlay helpers

const savedMatch = (): MatchState | null => {
  const m = load<MatchState | null>(MATCH_KEY, null);
  return m && Array.isArray(m.scores) && !m.finished ? m : null;
};

// ------------------------------------------------------------------ screens

/** The first screen: which game to play. */
function showHome(): void {
  const panel = openPanel(
    `
    <div class="logo">
      <h1>Mahjong</h1>
      <p class="sub">Choose a game</p>
    </div>
    <div class="game-cards">
      <button class="game-card" data-game="three">
        <div class="logo-tiles">${miniTile(EAST, false)}${miniTile(13, false)}${miniTile(JOKER, false)}</div>
        <b>Three-Player Mahjong</b>
        <span>Malaysian rules. You against two computer players.</span>
      </button>
      <button class="game-card" data-game="solitaire">
        <div class="logo-tiles">${solitaireMiniTile(9, false)}${solitaireMiniTile(22, false)}${solitaireMiniTile(9, false)}</div>
        <b>Mahjong Solitaire</b>
        <span>A calm puzzle for one. Match pairs to clear the board.</span>
      </button>
    </div>
    ${accountLine()}
  `,
    true,
  );
  panel.dataset.screen = 'home';
  on(panel, '[data-game]', (el) => {
    setMode(el.dataset.game as GameMode);
    showMenu();
  });
  on(panel, '[data-act="account"]', () => (user ? showAccount() : showSignIn()));
}

function setMode(next: GameMode): void {
  if (mode === next) return;
  if (next === 'solitaire' && match && !match.finished) {
    // The match is saved at the start of each hand. It can be continued from there later.
    leaveTable();
  }
  if (next === 'three' && solitaire.game) saveSolitaire(solitaire.game);
  mode = next;
  document.body.dataset.game = next;
  document.title = next === 'solitaire' ? 'Mahjong Solitaire' : 'Three-Player Mahjong';
}

function showMenu(): void {
  if (mode === null) return showHome();
  if (mode === 'solitaire') return showSolitaireMenu();
  if (careerRun) return showCareerGameMenu(careerRun);
  const inGame = match !== null && !match.finished;
  const resumable = !inGame && savedMatch() !== null;
  const panel = openPanel(`
    <div class="logo">
      <div class="logo-tiles">${miniTile(EAST, false)}${miniTile(13, false)}${miniTile(JOKER, false)}</div>
      <h1>Three-Player Mahjong</h1>
      <p class="sub">Malaysian rules · you against two computer players</p>
    </div>
    <div class="btn-col">
      ${inGame ? `<button class="btn green" data-act="resume">Back to the table</button>` : ''}
      ${resumable ? `<button class="btn green" data-act="continue">Continue match</button>` : ''}
      <button class="btn${inGame ? ' plain' : ''}" data-act="new">${inGame ? 'Leave this match and start a new one' : 'New match'}</button>
      <button class="btn${inGame ? ' plain' : ' gold'}" data-act="career">Career mode</button>
      <button class="btn plain" data-act="settings">Settings</button>
      <button class="btn plain" data-act="rules">Rules and scoring</button>
      ${installPrompt ? `<button class="btn plain" data-act="install">Install as an app</button>` : ''}
      <button class="btn plain" data-act="home">Change game</button>
    </div>
  `);
  on(panel, '[data-act]', (el) => {
    switch (el.dataset.act) {
      case 'home':
        showHome();
        break;
      case 'career':
        openCareer();
        break;
      case 'resume':
        closePanel();
        break;
      case 'continue':
        closePanel();
        void runMatch(savedMatch()!);
        break;
      case 'new':
        closePanel();
        void runMatch(newMatch(settings.rounds, Math.floor(Math.random() * 3)));
        break;
      case 'settings':
        showSettings();
        break;
      case 'rules':
        showRules();
        break;
      case 'install':
        void installPrompt?.prompt();
        installPrompt = null;
        showMenu();
        break;
    }
  });
}

function seg(name: string, options: [string, string][], current: string): string {
  return `<span class="seg" data-seg="${name}">${options
    .map(([value, label]) => `<button data-value="${value}" class="${value === current ? 'on' : ''}">${label}</button>`)
    .join('')}</span>`;
}

function showSettings(): void {
  const skillOptions = SKILLS.map((s) => [s, SKILL_LABEL[s]] as [string, string]);
  const panel = openPanel(`
    <h2>Settings</h2>
    <h3>Opponents</h3>
    <div class="field"><label>${NAMES[1]}<small>Sits on your right and plays after you</small></label>${seg('skill0', skillOptions, settings.skills[0])}</div>
    <div class="field"><label>${NAMES[2]}<small>Sits on your left and plays before you</small></label>${seg('skill1', skillOptions, settings.skills[1])}</div>
    <h3>Match</h3>
    <div class="field"><label>Minimum tai to win<small>Used from the next hand</small></label>${seg('minTai', [['1', '1'], ['3', '3'], ['5', '5']], String(settings.minTai))}</div>
    <div class="field"><label>Match length<small>Used from the next new match</small></label>${seg('rounds', [['1', 'East round'], ['3', 'Three rounds']], String(settings.rounds))}</div>
    <div class="field"><label>Currency</label>${seg('currency', [['RM', 'RM'], ['S$', 'S$'], ['$', '$']], settings.currency)}</div>
    <div class="field"><label>Stake<small>What a 1-tai hand pays per share. It doubles with every tai. Everyone starts with ${START_POINTS} times the stake.</small></label>${seg('stake', [['0.1', '0.10'], ['0.2', '0.20'], ['0.5', '0.50'], ['1', '1.00']], String(settings.stake))}</div>
    <h3>Table</h3>
    <div class="field"><label>Game speed</label>${seg('speed', [['1.5', 'Relaxed'], ['1', 'Normal'], ['0.6', 'Fast']], String(settings.speed))}</div>
    <div class="field"><label>Tile helper marks<small>Small numbers and letters in the tile corner</small></label>${seg('hints', [['off', 'Off'], ['on', 'On']], settings.hints ? 'on' : 'off')}</div>
    <div class="field"><label>Taking a tile<small>Tap the wall to take your tile, or have it come to you by itself</small></label>${seg('manualDraw', [['on', 'I tap the wall'], ['off', 'Automatic']], settings.manualDraw ? 'on' : 'off')}</div>
    <div class="field"><label>Bonus tiles<small>Tap your bonus tiles to put them out, or have them go out by themselves</small></label>${seg('autoBonus', [['off', 'I tap them'], ['on', 'Automatic']], settings.autoBonus ? 'on' : 'off')}</div>
    <div class="field"><label>Scoring breakdown<small>After a win, show the sets in the hand and which tiles earned each tai</small></label>${seg('showScoring', [['on', 'On'], ['off', 'Off']], settings.showScoring ? 'on' : 'off')}</div>
    <h3>Sound</h3>
    <div class="field"><label>Volume</label><input type="range" min="0" max="1" step="0.05" value="${settings.volume}" data-range="volume" /></div>
    <div class="field"><label>Spoken calls<small>${sound.hasVoice() ? 'Calls are spoken in Chinese' : 'Needs a Chinese voice on this device; none found yet'}</small></label>${seg('voice', [['off', 'Off'], ['on', 'On']], settings.voice ? 'on' : 'off')}</div>
    <div class="btn-row"><button class="btn" data-act="done">Done</button></div>
  `);
  on(panel, '.seg button', (el) => {
    const name = el.parentElement!.dataset.seg!;
    const value = el.dataset.value!;
    el.parentElement!.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el));
    if (name === 'skill0') settings.skills[0] = value as Skill;
    if (name === 'skill1') settings.skills[1] = value as Skill;
    if (name === 'minTai') settings.minTai = Number(value);
    if (name === 'rounds') settings.rounds = Number(value);
    if (name === 'speed') settings.speed = Number(value);
    if (name === 'currency') settings.currency = value;
    if (name === 'stake') settings.stake = Number(value);
    if (name === 'hints') settings.hints = value === 'on';
    if (name === 'manualDraw') settings.manualDraw = value === 'on';
    if (name === 'autoBonus') settings.autoBonus = value === 'on';
    if (name === 'showScoring') settings.showScoring = value === 'on';
    if (name === 'voice') settings.voice = value === 'on';
    applySettings();
    table.render(true);
  });
  const range = panel.querySelector<HTMLInputElement>('[data-range="volume"]')!;
  range.addEventListener('input', () => {
    settings.volume = Number(range.value);
    settings.muted = false;
    applySettings();
  });
  range.addEventListener('change', () => {
    sound.unlock();
    sound.discard();
  });
  on(panel, '[data-act="done"]', () => showMenu());
}

// ------------------------------------------------------------------ Mahjong Solitaire screens

const bestResults = (): Record<string, Best> => load<Record<string, Best>>(SOL_BEST_KEY, {});

function saveSolitaire(game: SolitaireGame): void {
  if (game.solved) {
    store.remove(SOL_GAME_KEY);
  } else save(SOL_GAME_KEY, JSON.parse(JSON.stringify(game)));
}

function savedSolitaire(): SolitaireGame | null {
  const saved = load<SavedGame | null>(SOL_GAME_KEY, null);
  const layout = saved && layoutById(saved.layoutId);
  const game = layout ? SolitaireGame.restore(layout, saved!) : null;
  return game && !game.solved ? game : null;
}

function startSolitaire(layout: Layout): void {
  settings.solLayout = layout.id;
  save(SETTINGS_KEY, settings);
  closePanel();
  const game = SolitaireGame.deal(layout, Math.random);
  solitaire.show(game);
  saveSolitaire(game);
}

/** A small drawing of a layout, darker at the bottom and lighter towards the top. */
function layoutPreview(layout: Layout): string {
  const maxX = Math.max(...layout.slots.map((s) => s.x));
  const maxY = Math.max(...layout.slots.map((s) => s.y));
  const maxZ = Math.max(...layout.slots.map((s) => s.z));
  const rects = layout.slots
    .map((s) => {
      const light = 62 + Math.round((s.z / Math.max(1, maxZ)) * 34);
      return `<rect x="${s.x * 3 + (maxZ - s.z) * 1.2}" y="${s.y * 4 + (maxZ - s.z) * 1.2}" width="6" height="8" rx="1" fill="hsl(44 60% ${light}%)" stroke="#6b5338" stroke-width=".5"/>`;
    })
    .join('');
  return `<svg viewBox="-1 -1 ${(maxX + 2) * 3 + maxZ * 1.2 + 2} ${(maxY + 2) * 4 + maxZ * 1.2 + 2}" aria-hidden="true">${rects}</svg>`;
}

/** The highest level the player may start: one past the levels cleared. */
const openLevel = (): number => Math.min(LAYOUTS.length, Math.max(0, Math.floor(settings.solCleared) || 0) + 1);

function showSolitaireMenu(): void {
  const game = solitaire.game;
  const inGame = game !== null && !game.solved;
  const resumable = !inGame && savedSolitaire() !== null;
  const panel = openPanel(`
    <div class="logo">
      <div class="logo-tiles">${solitaireMiniTile(9, false)}${solitaireMiniTile(22, false)}${solitaireMiniTile(9, false)}</div>
      <h1>Mahjong Solitaire</h1>
      <p class="sub">Match pairs of open tiles until the board is empty · ${LAYOUTS.length} levels, from easy to expert</p>
    </div>
    <div class="btn-col">
      ${inGame ? `<button class="btn green" data-act="resume">Back to the board</button>` : ''}
      ${resumable ? `<button class="btn green" data-act="continue">Continue game</button>` : ''}
      <button class="btn${inGame || resumable ? ' plain' : ''}" data-act="play">Play level ${openLevel()} · ${LAYOUTS[openLevel() - 1].name}</button>
      <button class="btn plain" data-act="new">All levels</button>
      ${inGame ? `<button class="btn plain" data-act="restart">Restart this board</button>` : ''}
      <button class="btn plain" data-act="settings">Settings</button>
      <button class="btn plain" data-act="rules">How to play</button>
      <button class="btn plain" data-act="home">Change game</button>
    </div>
  `);
  on(panel, '[data-act]', (el) => {
    switch (el.dataset.act) {
      case 'resume':
        closePanel();
        break;
      case 'continue':
        closePanel();
        solitaire.show(savedSolitaire()!, false);
        break;
      case 'play':
        startSolitaire(LAYOUTS[openLevel() - 1]);
        break;
      case 'new':
        showLevels();
        break;
      case 'restart':
        confirmRestart();
        break;
      case 'settings':
        showSolitaireSettings();
        break;
      case 'rules':
        showSolitaireRules();
        break;
      case 'home':
        showHome();
        break;
    }
  });
}

function showLevels(): void {
  const best = bestResults();
  const open = openLevel();
  const playing = solitaire.game !== null && !solitaire.game.solved ? solitaire.game : null;
  const panel = openPanel(
    `
    <h2>Levels</h2>
    <p class="sub">Clear a level to open the next one. Each level is harder than the one before. ${playing && playing.moves > 0 ? 'Starting a level ends the game on the board.' : 'Every board that is dealt can be solved.'}</p>
    <div class="layout-cards levels">
      ${LAYOUTS.map((l, i) => {
        const level = i + 1;
        const locked = level > open;
        const layers = Math.max(...l.slots.map((s) => s.z)) + 1;
        const b = best[l.id];
        const state = locked ? `<span class="lock">Clear level ${level - 1} first</span>` : b ? `<span class="best">Best ${formatTime(b.timeMs)} · ${b.moves} moves</span>` : level === open ? `<span class="best">Next to play</span>` : '';
        return `<button class="layout-card${level === open ? ' current' : ''}${locked ? ' locked' : ''}" data-layout="${l.id}" ${locked ? 'disabled' : ''}>
            <em class="level-no">Level ${level} · ${DIFFICULTY_LABEL[l.difficulty]}</em>
            ${layoutPreview(l)}
            <b>${l.name}</b>
            <span>${l.slots.length} tiles · ${layers} layers</span>
            ${state}
          </button>`;
      }).join('')}
    </div>
    <div class="btn-row"><button class="btn plain" data-act="back">Back</button></div>
  `,
    true,
  );
  on(panel, '[data-layout]:not([disabled])', (el) => startSolitaire(layoutById(el.dataset.layout!)!));
  on(panel, '[data-act="back"]', () => showMenu());
  panel.querySelector('.layout-card.current')?.scrollIntoView({ block: 'center' });
}

function confirmRestart(): void {
  const game = solitaire.game;
  if (!game) return;
  if (game.history.length === 0) {
    closePanel();
    solitaire.restart();
    return;
  }
  const panel = openPanel(`
    <h2>Restart this board?</h2>
    <p class="sub">All tiles go back where they were dealt. The clock and the move count start again.</p>
    <div class="btn-row">
      <button class="btn plain" data-act="no">Keep playing</button>
      <button class="btn" data-act="yes">Restart</button>
    </div>
  `);
  on(panel, '[data-act="no"]', () => closePanel());
  on(panel, '[data-act="yes"]', () => {
    closePanel();
    solitaire.restart();
  });
}

function showSolitaireSettings(): void {
  const panel = openPanel(`
    <h2>Settings</h2>
    <h3>Board</h3>
    <div class="field"><label>Shade blocked tiles<small>Tiles that cannot be picked yet are shown a little darker</small></label>${seg('solShade', [['on', 'On'], ['off', 'Off']], settings.solShade ? 'on' : 'off')}</div>
    <div class="field"><label>Tile helper marks<small>Small numbers and letters in the tile corner</small></label>${seg('hints', [['off', 'Off'], ['on', 'On']], settings.hints ? 'on' : 'off')}</div>
    <h3>Sound</h3>
    <div class="field"><label>Volume</label><input type="range" min="0" max="1" step="0.05" value="${settings.volume}" data-range="volume" /></div>
    <div class="btn-row"><button class="btn" data-act="done">Done</button></div>
  `);
  on(panel, '.seg button', (el) => {
    const name = el.parentElement!.dataset.seg!;
    el.parentElement!.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el));
    if (name === 'solShade') settings.solShade = el.dataset.value === 'on';
    if (name === 'hints') settings.hints = el.dataset.value === 'on';
    applySettings();
  });
  const range = panel.querySelector<HTMLInputElement>('[data-range="volume"]')!;
  range.addEventListener('input', () => {
    settings.volume = Number(range.value);
    settings.muted = false;
    applySettings();
  });
  range.addEventListener('change', () => {
    sound.unlock();
    sound.discard();
  });
  on(panel, '[data-act="done"]', () => showMenu());
}

function showSolitaireRules(): void {
  const gallery = (faces: number[]) => `<div class="gallery">${faces.map((f) => solitaireMiniTile(f, false)).join('')}</div>`;
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const panel = openPanel(
    `
    <div class="rules">
    <h2>How to play</h2>
    <p class="sub">Clear the board by taking away matching pairs of tiles.</p>
    <h3>Open tiles</h3>
    <ul>
      <li>You can pick a tile only when it is open.</li>
      <li>A tile is open when no tile lies on it, even partly, and its left side or its right side is clear.</li>
      <li>Tap one open tile, then a second one that matches. Both leave the board.</li>
      <li>Taking tiles away opens the tiles under and beside them.</li>
    </ul>
    <h3>The 144 tiles</h3>
    <p>Dots, bamboo and characters, 1 to 9. There are four of each tile.</p>${gallery(range(0, 8))}${gallery(range(9, 17))}${gallery(range(18, 26))}
    <p>Winds and dragons, four of each.</p>${gallery(range(27, 33))}
    <p>The flower and the season, four of each.</p>${gallery([34, 38])}
    <p>Two tiles match when they show the same picture. Smaller boards use fewer kinds of tile.</p>
    <h3>Levels</h3>
    <ul>
      <li>There are ${LAYOUTS.length} levels. Level 1 is small and open. Later levels have more tiles, more layers and fewer open tiles.</li>
      <li>Clearing a level opens the next one. You can play any open level again.</li>
    </ul>
    <h3>Winning and getting stuck</h3>
    <ul>
      <li>You win when the board is empty.</li>
      <li>Every board that is dealt can be solved, but the order matters. A wrong choice can leave tiles that no longer match.</li>
      <li>When no pair is left, Shuffle mixes the tiles on the board so that play can go on. You can also undo moves or restart the board.</li>
      <li>Hint shows one open pair. Press it again to see another.</li>
    </ul>
    <h3>Keys</h3>
    <p>H shows a hint. U or Ctrl+Z takes back a move.</p>
    </div>
    <div class="btn-row"><button class="btn" data-act="done">Back</button></div>
  `,
    true,
  );
  on(panel, '[data-act="done"]', () => showMenu());
}

function showSolitaireWin(game: SolitaireGame): void {
  const best = bestResults();
  const old = best[game.layout.id];
  const time = Math.round(game.elapsedMs);
  const record = !old || time < old.timeMs;
  if (record) {
    best[game.layout.id] = { timeMs: time, moves: game.moves };
    save(SOL_BEST_KEY, best);
  }
  const level = levelOf(game.layout);
  const opened = level > settings.solCleared;
  if (opened) {
    settings.solCleared = level;
    save(SETTINGS_KEY, settings);
  }
  saveSolitaire(game);
  sound.coins();
  const next = LAYOUTS[level] as Layout | undefined;
  const helped = [game.hints > 0 ? `${game.hints} ${game.hints === 1 ? 'hint' : 'hints'}` : '', game.shuffles > 0 ? `${game.shuffles} ${game.shuffles === 1 ? 'shuffle' : 'shuffles'}` : ''].filter(Boolean).join(' and ');
  const progress = !next ? 'That was the last level. You have cleared them all.' : opened ? `Level ${level + 1} is now open: ${next.name}, ${DIFFICULTY_LABEL[next.difficulty].toLowerCase()}, ${next.slots.length} tiles.` : '';
  const panel = openPanel(`
    <div class="logo">
      <h1>Level ${level} cleared</h1>
      <p class="sub">${game.layout.name} · ${DIFFICULTY_LABEL[game.layout.difficulty]}${helped ? ` · with ${helped}` : ''}</p>
    </div>
    <div class="win-stats">
      <div><small>Time</small><b>${formatTime(time)}</b></div>
      <div><small>Moves</small><b>${game.moves}</b></div>
      <div><small>Tiles</small><b>${game.slots.length}</b></div>
    </div>
    <p class="sub win-best${record ? ' record' : ''}">${record ? (old ? `New best time. The old one was ${formatTime(old.timeMs)}.` : 'Your first win on this level.') : `Best time on this level: ${formatTime(old.timeMs)}`}</p>
    ${progress ? `<p class="sub win-best">${progress}</p>` : ''}
    <div class="btn-row">
      ${next ? `<button class="btn" data-act="next">Next level</button>` : ''}
      <button class="btn plain" data-act="again">Play again</button>
      <button class="btn plain" data-act="pick">All levels</button>
    </div>
  `);
  on(panel, '[data-act="next"]', () => startSolitaire(next!));
  on(panel, '[data-act="again"]', () => startSolitaire(game.layout));
  on(panel, '[data-act="pick"]', () => showLevels());
}

solitaire.onChange = saveSolitaire;
solitaire.onWin = showSolitaireWin;
solitaire.onRestart = confirmRestart;
solitaire.onNew = () => showLevels();

function showRules(): void {
  const gallery = (kinds: number[]) => `<div class="gallery">${kinds.map((k) => miniTile(k, false)).join('')}</div>`;
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const panel = openPanel(
    `
    <div class="rules">
    <h2>Rules and scoring</h2>
    <p class="sub">Three-player rules differ from table to table. These are the rules this game uses.</p>
    <h3>The 84 tiles</h3>
    <p>Dots 1 to 9, four of each.</p>${gallery(range(0, 8))}
    <p>Winds East, South, West, North and dragons Red, Green, White, four of each.</p>${gallery(range(9, 15))}
    <p>Four jokers (Fei). A joker stands for any tile, in your hand and in a set you claim.</p>${gallery([JOKER])}
    <p>Sixteen bonus tiles: Flowers, Seasons, Animals and Arts.</p>${gallery(range(17, 32))}
    <h3>Play</h3>
    <ul>
      <li>Play order is you, then the player on your right, then the player on your left.</li>
      <li>Bonus tiles are put out, and each one is replaced with a new tile from the wall. At the start, all your bonus tiles go out before you take the new tiles.</li>
      <li>Pong and kong can be claimed from any player's discard.</li>
      <li>Chow can be claimed only from the player before you. Chows exist only in dots.</li>
      <li>A winning hand is four sets and one pair, worth at least the minimum tai.</li>
      <li>A joker can fill a missing tile when you claim a pong or a chow. You need at least one real matching tile in your hand. A kong cannot hold a joker.</li>
      <li>If you later hold the tile your joker on the table stands for, you can swap them on your turn and take the joker back into your hand.</li>
      <li>A joker shown in a set on the table still costs the “No joker” tai.</li>
      <li>A discarded joker cannot be claimed.</li>
      <li>If two players want to pong the same discard, the player who holds two real matching tiles has it. A pong that needs a joker comes second, whatever the turn order.</li>
      <li>If two players can win on the same discard, the player next in turn order wins.</li>
      <li>The hand is a draw when the wall is empty.</li>
      <li>The dealer stays dealer after a dealer win or a draw, for at most three hands in a row.</li>
    </ul>
    <h3>Tai</h3>
    <table>
      <tr><td>Each bonus tile</td><td>1</td></tr>
      <tr><td>A complete group of four bonus tiles</td><td>+1</td></tr>
      <tr><td>Pong or kong of dragons</td><td>1 each</td></tr>
      <tr><td>Pong or kong of your seat wind</td><td>1</td></tr>
      <tr><td>Pong or kong of the round wind</td><td>1</td></tr>
      <tr><td>Pong or kong of North</td><td>1</td></tr>
      <tr><td>Exposed kong</td><td>1</td></tr>
      <tr><td>Concealed kong</td><td>2</td></tr>
      <tr><td>Self-drawn win</td><td>1</td></tr>
      <tr><td>Concealed hand (no claimed sets)</td><td>1</td></tr>
      <tr><td>No joker in the hand</td><td>1</td></tr>
      <tr><td>Win on a replacement tile</td><td>1</td></tr>
      <tr><td>All chows</td><td>1</td></tr>
      <tr><td>All pongs</td><td>2</td></tr>
      <tr><td>Small three dragons</td><td>3</td></tr>
      <tr><td>All dots (no honours)</td><td>4</td></tr>
      <tr><td>Big three dragons, all honours, four jokers</td><td>limit (${LIMIT_TAI})</td></tr>
    </table>
    <h3>Money</h3>
    <ul>
      <li>The game is played for money. A 1-tai hand pays one share of the stake, now ${money(1)}. You can change the stake and the currency in Settings.</li>
      <li>The share doubles with every tai: 2 tai is ${money(2)}, 3 tai is ${money(4)}, 5 tai is ${money(16)}, up to ${money(basePoints(LIMIT_TAI))} at the limit.</li>
      <li>Win by discard: the discarder pays two shares, the other player pays one share.</li>
      <li>Win by self-draw: both players pay two shares.</li>
      <li>Every player starts a match with ${money(START_POINTS)}. A player who runs out keeps playing and owes the difference.</li>
    </ul>
    </div>
    <div class="btn-row"><button class="btn" data-act="done">Back</button></div>
  `,
    true,
  );
  on(panel, '[data-act="done"]', () => showMenu());
}

function handMarkup(state: HandState, result: HandResult): string {
  const p = state.players[result.winner!];
  const groups = p.melds.map(
    (m) => `<span class="group">${m.tiles.map((t, i) => (m.concealed && (i === 0 || i === 3) ? miniTile(t.kind, settings.hints, 'back') : miniTile(t.kind, settings.hints))).join('')}</span>`,
  );
  const concealed = sortTiles(p.hand.filter((t) => t.id !== result.winningTileId));
  const winning = p.hand.find((t) => t.id === result.winningTileId);
  groups.push(`<span class="group">${concealed.map((t) => miniTile(t.kind, settings.hints)).join('')}</span>`);
  if (winning) groups.push(`<span class="group">${miniTile(winning.kind, settings.hints, 'win')}</span>`);
  if (p.bonus.length > 0) groups.push(`<span class="group bonus">${p.bonus.map((t) => miniTile(t.kind, settings.hints)).join('')}</span>`);
  return `<div class="result-hand">${groups.join('')}</div>`;
}

/** The winning hand set by set, then one row per tai item with the tiles that earned it. */
function scoringMarkup(state: HandState, result: HandResult): string {
  const p = state.players[result.winner!];
  const score = result.score!;
  const winning = p.hand.find((t) => t.id === result.winningTileId);
  // Mark the winning tile once, in a concealed set that holds it.
  let marked = false;
  const sets = score.sets.map((set, index) => {
    const fromHand = index >= p.melds.length;
    const tiles = set.tiles.map((k) => {
      const win = fromHand && !marked && winning !== undefined && k === winning.kind;
      if (win) marked = true;
      return miniTile(k, settings.hints, win ? 'win' : '');
    });
    const label = set.type === 'pair' ? 'Pair' : set.type === 'chow' ? 'Chow' : set.type === 'kong' ? 'Kong' : 'Pong';
    return `<span class="set"><span class="group">${tiles.join('')}</span><small>${label}${fromHand ? '' : ' · on table'}</small></span>`;
  });
  const rows = score.items.map(
    (it) =>
      `<li><span class="tai-tiles">${it.tiles ? it.tiles.map((k) => miniTile(k, settings.hints)).join('') : '<em>Whole hand</em>'}</span><span>${it.name}</span><span>${it.tai} tai</span></li>`,
  );
  const limited = score.rawTai > score.tai;
  const sum = score.items.map((it) => it.tai).join(' + ');
  return `
    <div class="result-hand sets">${sets.join('')}</div>
    <ul class="tai-list detailed">
      ${rows.join('')}
      <li class="total"><span>${score.items.length > 1 && !limited ? `<span class="tai-sum">${sum} = </span>` : ''}${score.tai} tai${limited ? ' (limit)' : ''}</span><span>${money(basePoints(score.tai))} per share</span></li>
    </ul>
    <p class="sub tai-note">One tai pays ${money(1)} per share. Each extra tai doubles it.</p>`;
}

function paymentsMarkup(result: HandResult, scoresAfter: number[]): string {
  return `<div class="pay">${NAMES.map((name, s) => {
    const d = result.payments[s];
    const cls = d > 0 ? 'up' : d < 0 ? 'down' : '';
    return `<span>${name}</span><span class="delta ${cls}">${d === 0 ? '\u2014' : money(d, true)}</span><span class="total">${money(scoresAfter[s])}</span>`;
  }).join('')}</div>`;
}

function showHandResult(state: HandState, result: HandResult, m: MatchState): Promise<void> {
  return new Promise((resolve) => {
    let body: string;
    if (result.winner === null || !result.score) {
      body = `<h2>Drawn hand</h2><p class="sub">The wall is empty and nobody has won. No money changes hands.</p>`;
    } else {
      const who = result.winner === 0 ? 'You win' : `${NAMES[result.winner]} wins`;
      const how =
        result.discarder === null
          ? 'Self-drawn. Both other players pay double.'
          : `Won on ${result.discarder === 0 ? 'your' : `${NAMES[result.discarder]}'s`} discard. The discarder pays double.`;
      const limited = result.score.rawTai > result.score.tai;
      body = `
        <h2>${who}</h2>
        <p class="sub">${how}</p>
        ${
          settings.showScoring
            ? scoringMarkup(state, result)
            : `${handMarkup(state, result)}
        <ul class="tai-list">
          <li class="total"><span>${result.score.tai} tai${limited ? ' (limit)' : ''}</span><span>${money(basePoints(result.score.tai))} per share</span></li>
        </ul>`
        }`;
      if (result.winner === 0) sound.coins();
    }
    const panel = openPanel(`
      ${body}
      ${paymentsMarkup(result, m.scores)}
      <div class="btn-row">
        <button class="btn plain" data-act="peek">Look at the table</button>
        <button class="btn" data-act="next">${m.finished ? 'See final result' : 'Next hand'}</button>
      </div>
    `);
    on(panel, '[data-act="peek"]', () => {
      overlay.classList.add('peek');
      // Wait for this click to finish before listening, or the same click would close the view again.
      setTimeout(() => overlay.addEventListener('click', () => overlay.classList.remove('peek'), { once: true }), 0);
    });
    on(panel, '[data-act="next"]', () => {
      closePanel();
      resolve();
    });
  });
}

function showMatchResult(m: MatchState): void {
  const order = [0, 1, 2].sort((a, b) => m.scores[b] - m.scores[a]);
  const youWon = order[0] === 0;
  const panel = openPanel(`
    <div class="logo">
      <h1>${youWon ? 'You win the match' : `${NAMES[order[0]]} wins the match`}</h1>
      <p class="sub">${m.handNumber - 1} hands played</p>
    </div>
    <div class="rank">
      ${order.map((s, i) => `<span class="place">${i + 1}</span><span>${NAMES[s]}</span><span class="pts">${money(m.scores[s])} <small class="${m.scores[s] >= START_POINTS ? 'up' : 'down'}">${money(m.scores[s] - START_POINTS, true)}</small></span>`).join('')}
    </div>
    <div class="btn-row">
      <button class="btn" data-act="new">New match</button>
      <button class="btn plain" data-act="menu">Menu</button>
    </div>
  `);
  if (youWon) sound.call('win');
  on(panel, '[data-act="new"]', () => {
    closePanel();
    void runMatch(newMatch(settings.rounds, Math.floor(Math.random() * 3)));
  });
  on(panel, '[data-act="menu"]', () => showMenu());
}

// ------------------------------------------------------------------ the match loop

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function makeAgents(id: number): Agent[] {
  const guard = () => {
    if (id !== runId) throw new Abandoned();
  };
  const human: Agent = {
    // The computer players answer a discard first, so a claim shown here is never taken away afterwards.
    decidesLast: true,
    async chooseTurn(state, _seat, options) {
      guard();
      const action = await table.promptTurn(state, options);
      guard();
      return action;
    },
    async chooseBonus(state, _seat, tiles) {
      guard();
      if (settings.autoBonus) return tiles[0].id;
      const id = await table.promptBonus(state, tiles);
      guard();
      return id;
    },
    async chooseClaim(state, _seat, options) {
      guard();
      const action = await table.promptClaim(state, options);
      guard();
      return action;
    },
  };
  const bots = tablePlayers().map((p) => {
    const bot = createBot(p.skill, Math.random, p.style);
    const wrapped: Agent = {
      async chooseTurn(state, seat, options) {
        // A short, slightly uneven pause so the computer players do not feel mechanical.
        await pause((380 + Math.random() * 520) * settings.speed);
        guard();
        return bot.chooseTurn(state, seat, options);
      },
      chooseClaim: (state, seat, options) => bot.chooseClaim(state, seat, options),
    };
    return wrapped;
  });
  return [human, ...bots];
}

/** Stops the game on the table without ending it. A quick match and a career game are both saved after every hand. */
function leaveTable(): void {
  runId++;
  match = null;
  if (careerRun) {
    careerRun = null;
    NAMES.splice(0, NAMES.length, ...QUICK_NAMES);
    applyLook(null);
    applySettings();
  }
}

/**
 * Dresses the table for a career game: the player's tile set, nameplate, dealer marker, victory effect and sounds,
 * on the cloth of the place the game is played. The player's own table is used for a game at home.
 * Null puts everything back to the usual look and stops the music.
 */
function applyLook(look: { career: Career; venue: Venue } | null): void {
  const root = document.documentElement;
  const put = (name: string, value: string | undefined) => (value ? root.style.setProperty(name, value) : root.style.removeProperty(name));
  const mark = (name: string, value: string | undefined) => (value ? root.setAttribute(name, value) : root.removeAttribute(name));
  if (!look) {
    for (const name of ['--felt', '--felt-deep', '--rim', '--back', '--back-deep', '--face-1', '--face-2', '--face-3', '--edge', '--edge-deep', '--trim', '--tile-glow', '--dealer-a', '--dealer-b', '--dealer-ink', '--plate-a', '--plate-b', '--plate-ink']) put(name, undefined);
    mark('data-plate', undefined);
    mark('data-victory', undefined);
    sound.tilePitch = 1;
    sound.winStyle = 'gong';
    sound.stopScene();
    return;
  }
  const { career, venue } = look;
  const tiles = using(career, 'tiles');
  const dealer = using(career, 'dealer');
  const plate = using(career, 'nameplate');
  const victory = using(career, 'victory');
  put('--felt', venue.felt[0]);
  put('--felt-deep', venue.felt[1]);
  // The player's own table stands at home and at their club.
  put('--rim', venue.id === HOME_ID || venue.id === CLUB_ID ? using(career, 'table').rim : undefined);
  put('--back', tiles.back?.[0]);
  put('--back-deep', tiles.back?.[1]);
  put('--face-1', tiles.face?.[0]);
  put('--face-2', tiles.face?.[1]);
  put('--face-3', tiles.face?.[2]);
  put('--edge', tiles.edge?.[0]);
  put('--edge-deep', tiles.edge?.[1]);
  put('--trim', tiles.trim);
  put('--tile-glow', tiles.glow);
  put('--dealer-a', dealer.colours?.[0]);
  put('--dealer-b', dealer.colours?.[1]);
  put('--dealer-ink', dealer.ink);
  put('--plate-a', plate.colours?.[0]);
  put('--plate-b', plate.colours?.[1]);
  put('--plate-ink', plate.ink);
  mark('data-plate', plate.colours ? plate.id : undefined);
  mark('data-victory', victory.key === 'classic' ? undefined : victory.key);
  sound.tilePitch = tiles.pitch ?? 1;
  sound.winStyle = (using(career, 'winSound').key ?? 'gong') as WinStyle;
  sound.setScene(using(career, 'music').key ?? 'off', using(career, 'ambience').key ?? 'off');
}

async function runMatch(m: MatchState, run: CareerRun | null = null): Promise<void> {
  leaveTable();
  const id = runId;
  match = m;
  table.match = m;
  if (run) {
    careerRun = run;
    NAMES.splice(0, NAMES.length, run.career.name, run.opponents[0].name, run.opponents[1].name);
    // A tournament is held at a venue that fits its size.
    applyLook({ career: run.career, venue: run.venue ?? VENUES[Math.min(VENUES.length - 1, tierOf(run.event!))] });
    applySettings();
  }
  const persist = () => (run ? save(careerKey(run.slot), run.career) : save(MATCH_KEY, m));
  persist();
  try {
    while (!m.finished) {
      const { state, result } = await playHand({
        dealer: m.dealer,
        roundWind: EAST + m.round,
        minTai: settings.minTai,
        rng: Math.random,
        agents: makeAgents(id),
        onState: (s) => table.attach(s),
        emit: async (e, s) => {
          if (id !== runId) throw new Abandoned();
          await table.onEvent(e, s);
          if (id !== runId) throw new Abandoned();
        },
      });
      if (id !== runId) return;
      advanceMatch(m, result);
      if (run?.event) recordTournamentHand(run.career, result, m);
      else if (run) recordHand(run.career, result, m);
      persist();
      table.render();
      await showHandResult(state, result, m);
      if (id !== runId) return;
    }
    if (run?.event) void finishTournamentTable(run);
    else if (run) finishCareerGame(run);
    else showMatchResult(m);
  } catch (err) {
    if (!(err instanceof Abandoned)) throw err;
  }
}

// ------------------------------------------------------------------ career mode

const careerScreens = createCareerScreens({
  store,
  play(slot, career, venue, resume) {
    setMode('three');
    const opponents = opponentsOf(venue);
    const run: CareerRun = { slot, career, venue, event: null, opponents, plays: opponents };
    if (resume && career.active) return void runMatch(career.active.match, run);
    const m = newMatch(CAREER.rounds, Math.floor(Math.random() * 3));
    startGame(career, venue, m);
    void runMatch(m, run);
  },
  enter(slot, career, def) {
    enterTournament(career, def, Math.random, Date.now());
    save(careerKey(slot), career);
  },
  playTable(slot, career, resume) {
    const run = tournamentRun(slot, career);
    if (!run) return careerScreens.showDashboard(slot);
    setMode('three');
    if (resume && career.tournament?.match) return void runMatch(career.tournament.match, run);
    const m = newMatch(run.event!.stageRounds[career.tournament!.stage], Math.floor(Math.random() * 3));
    startTable(career, m);
    void runMatch(m, run);
  },
  withdraw(slot, career) {
    const run = tournamentRun(slot, career);
    if (run) void finishTournamentTable(run, true);
    else careerScreens.showDashboard(slot);
  },
  settle(slot, career) {
    const result = settleGame(career, Date.now());
    save(careerKey(slot), career);
    return result;
  },
  back: () => showMenu(),
  coins: () => sound.coins(),
  listen(item) {
    sound.unlock();
    if (item.slot === 'winSound') return sound.previewWin((item.key ?? 'gong') as WinStyle);
    // A short sample of the music or the room sounds.
    const sample = ++listenId;
    sound.setScene(item.slot === 'music' ? (item.key ?? 'off') : 'off', item.slot === 'ambience' ? (item.key ?? 'off') : 'off');
    setTimeout(() => sample === listenId && !careerRun && sound.stopScene(), 7000);
  },
});
let listenId = 0;

/** The player's table in the tournament they are in. */
function tournamentRun(slot: number, career: Career): CareerRun | null {
  const event = career.tournament && tournamentById(career.tournament.id);
  if (!event) return null;
  const opponents = tableOpponents(career);
  return { slot, career, venue: null, event, opponents, plays: opponents.map((o) => playsAs(event, o)) };
}

/** Ends the player's tournament table, lets the computer players finish theirs, and shows the stage. */
async function finishTournamentTable(run: CareerRun, withdrew = false): Promise<void> {
  leaveTable();
  careerScreens.showWaiting('The other tables are finishing their games.');
  // Hand the page a moment between hands, so it stays responsive while many tables are played.
  const sim = makeTableSim(Math.random, settings.minTai, () => pause(0));
  const [stage] = await Promise.all([finishTable(run.career, sim, Math.random, Date.now(), withdrew), pause(900)]);
  save(careerKey(run.slot), run.career);
  void store.flush();
  if (stage) careerScreens.showStage(run.slot, stage);
  else careerScreens.showDashboard(run.slot);
}

/** Pays or collects the money for the career game on the table, and shows the result. */
function finishCareerGame(run: CareerRun): void {
  const result = settleGame(run.career, Date.now());
  save(careerKey(run.slot), run.career);
  void store.flush();
  leaveTable();
  if (result) careerScreens.showSettlement(run.slot, result);
  else careerScreens.showDashboard(run.slot);
}

/** Career mode is kept in the player's account, so it asks for a sign-in first. */
function openCareer(): void {
  if (user) return careerScreens.showSlots();
  showSignIn(() => {
    setMode('three');
    careerScreens.showSlots();
  }, 'Career mode is saved in your account, so you can carry on from any device. Sign in to start.');
}

/** The menu while a career game or a tournament table is on the table. */
function showCareerGameMenu(run: CareerRun): void {
  const score = match?.scores[0] ?? 0;
  const event = run.event;
  const title = event ? `${event.name} · ${stageName(event, run.career.tournament?.stage ?? 0)}` : run.venue!.name;
  const panel = openPanel(`
    <div class="logo">
      <h1>${esc(title)}</h1>
      <p class="sub">${esc(run.career.name)} · you are ${money(score, true)} ${event ? 'at this table' : 'in this game'}</p>
    </div>
    <div class="btn-col">
      <button class="btn green" data-act="resume">Back to the table</button>
      ${event ? '' : `<button class="btn plain" data-act="settle">Leave the table and settle now</button>`}
      <button class="btn plain" data-act="later">Leave and come back later</button>
      ${event ? `<button class="btn plain" data-act="withdraw">Withdraw from the tournament</button>` : ''}
      <button class="btn plain" data-act="settings">Settings</button>
      <button class="btn plain" data-act="rules">Rules and scoring</button>
    </div>
    <p class="sub">${event ? 'Withdrawing puts you out at this stage. The entry fee is not paid back.' : 'Settling now ends the game at the scores as they stand. It does not count as a win.'}</p>
  `);
  on(panel, '[data-act]', (el) => {
    switch (el.dataset.act) {
      case 'resume':
        return closePanel();
      case 'settle':
        return finishCareerGame(run);
      case 'withdraw':
        return void finishTournamentTable(run, true);
      case 'later':
        leaveTable();
        return event ? careerScreens.showHub(run.slot) : careerScreens.showDashboard(run.slot);
      case 'settings':
        return showSettings();
      case 'rules':
        return showRules();
    }
  });
}

// ------------------------------------------------------------------ account

const SYNC_TEXT: Record<SyncState, string> = {
  device: 'Saved on this device only.',
  saved: 'Everything is saved to your account.',
  pending: 'Saving to your account\u2026',
  syncing: 'Saving to your account\u2026',
  offline: 'No connection. Your progress is safe on this device and will be sent when the connection is back.',
};

/** The line on the first screen that shows who is signed in. */
function accountLine(): string {
  if (account.kind === 'none') return `<p class="account-line sub">Progress is saved on this device.</p>`;
  if (!user) return `<div class="account-line"><span class="sub">Progress is saved on this device only.</span><button class="btn small plain" data-act="account">Sign in to save your progress</button></div>`;
  return `<div class="account-line"><span class="sub">Signed in as ${esc(user.email)}. <span data-sync>${SYNC_TEXT[store.syncState]}</span></span><button class="btn small plain" data-act="account">Account</button></div>`;
}

/** Shows the screen again when it lists saved progress that has just changed. */
function refreshScreen(): void {
  const screen = (overlay.firstElementChild as HTMLElement | null)?.dataset.screen;
  if (!overlay.classList.contains('open')) return;
  if (screen === 'home') showHome();
  if (screen === 'account') showAccount();
  if (screen === 'career-slots' && user) careerScreens.showSlots();
}

/** Puts away both games before the saved progress changes to another player's. */
function putGamesAway(): void {
  leaveTable();
  if (solitaire.game) saveSolitaire(solitaire.game);
  solitaire.clear();
  mode = null;
  delete document.body.dataset.game;
}

function signedIn(next: AccountUser): void {
  putGamesAway();
  user = next;
  store.useAccount(next.id, account.cloud(next), GUEST_KEYS);
  reloadSettings();
  void store.sync();
}

async function signOut(): Promise<void> {
  putGamesAway();
  // Send what is still waiting, if there is a connection.
  await Promise.race([store.flush(), pause(3000)]);
  await account.signOut();
  user = null;
  store.useGuest();
  reloadSettings();
  showHome();
}

function showSignIn(after: () => void = showAccount, why = 'Sign in to keep your progress in both games and carry on from any device.'): void {
  if (account.kind === 'none') {
    const panel = openPanel(`<h2>Sign in</h2><p>Sign-in is not set up on this site yet. Your progress is saved on this device.</p><div class="btn-row"><button class="btn" data-act="back">Back</button></div>`);
    on(panel, '[data-act="back"]', () => showMenu());
    return;
  }
  const panel = openPanel(`
    <h2>Sign in</h2>
    <p class="sub">${why}</p>
    ${account.kind === 'test' ? `<p class="notice">Test mode on the development server: accounts are kept on this device, no email is sent, and any six digits work as the code.</p>` : ''}
    <form class="sign-in" novalidate>
      <div class="field stack"><label for="sign-email">Your email address<small>We send a code to it. There is no password. A new address gets a new account.</small></label>
        <input id="sign-email" class="text-input" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" /></div>
      <div class="field stack code-step" hidden><label for="sign-code">The code from the email</label>
        <input id="sign-code" class="text-input code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" /></div>
      <p class="form-error" role="alert"></p>
      <div class="btn-row">
        <button type="button" class="btn plain" data-act="back">Back</button>
        <button type="submit" class="btn" data-act="go">Send me a code</button>
      </div>
      <button type="button" class="link code-step" data-act="again" hidden>Send a new code</button>
    </form>
  `);
  const form = panel.querySelector('form')!;
  const email = panel.querySelector<HTMLInputElement>('#sign-email')!;
  const code = panel.querySelector<HTMLInputElement>('#sign-code')!;
  const error = panel.querySelector<HTMLElement>('.form-error')!;
  const go = panel.querySelector<HTMLButtonElement>('[data-act="go"]')!;
  let asked = false;
  let busy = false;

  const attempt = async (job: () => Promise<void>) => {
    if (busy) return;
    busy = true;
    go.disabled = true;
    error.textContent = '';
    try {
      await job();
    } catch (err) {
      error.textContent = err instanceof Error ? err.message : 'Signing in did not work. Try again.';
    }
    busy = false;
    go.disabled = false;
  };
  const request = () =>
    attempt(async () => {
      const address = email.value.trim();
      if (!/^\S+@\S+\.\S+$/.test(address)) throw new Error('Type your email address first.');
      await account.requestCode(address);
      asked = true;
      email.readOnly = true;
      panel.querySelectorAll<HTMLElement>('.code-step').forEach((el) => (el.hidden = false));
      go.textContent = 'Sign in';
      code.value = '';
      code.focus();
    });
  const confirm = () =>
    attempt(async () => {
      if (!/^\d{6,8}$/.test(code.value.trim())) throw new Error('Type all the digits of the code from the email.');
      signedIn(await account.confirmCode(code.value.trim()));
      after();
    });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    sound.unlock();
    void (asked ? confirm() : request());
  });
  on(panel, '[data-act="again"]', () => void request());
  on(panel, '[data-act="back"]', () => showMenu());
  email.focus();
}

function showAccount(): void {
  if (!user) return showSignIn();
  const panel = openPanel(`
    <h2>Your account</h2>
    <p>Signed in as <b>${esc(user.email)}</b>.</p>
    <p class="sub" data-sync>${SYNC_TEXT[store.syncState]}</p>
    <p class="sub">Saved in your account: settings, solitaire levels and best times, a game in progress, and your careers.</p>
    <div class="btn-col">
      <button class="btn plain" data-act="sync">Save and check for changes now</button>
      <button class="btn plain" data-act="out">Sign out</button>
      <button class="btn" data-act="back">Back</button>
    </div>
  `);
  panel.dataset.screen = 'account';
  on(panel, '[data-act="sync"]', () => void store.sync());
  on(panel, '[data-act="out"]', () => void signOut());
  on(panel, '[data-act="back"]', () => showMenu());
}

store.onState = (state) => {
  overlay.querySelectorAll<HTMLElement>('[data-sync]').forEach((el) => (el.textContent = SYNC_TEXT[state]));
  // A failed save with a working connection can mean the sign-in was ended somewhere else.
  if (state === 'offline' && navigator.onLine && user) {
    void account.stillSignedIn().then((ok) => {
      if (!ok && user) void signOut();
    });
  }
};
store.onChange = (keys) => {
  if (keys.includes(SETTINGS_KEY)) reloadSettings();
  refreshScreen();
};

// ------------------------------------------------------------------ start up

applySettings();
menuBtn.innerHTML = ICON_MENU;
menuBtn.addEventListener('click', () => {
  sound.unlock();
  showMenu();
});
soundBtn.addEventListener('click', () => {
  sound.unlock();
  settings.muted = !settings.muted;
  applySettings();
});
window.addEventListener('pointerdown', () => sound.unlock(), { once: true });
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e as typeof installPrompt;
});
document.addEventListener('keydown', (e) => {
  if (mode === 'solitaire' && !overlay.classList.contains('open') && !e.altKey && !e.metaKey) {
    const key = e.key.toLowerCase();
    if (key === 'h' && !e.ctrlKey) solitaire.hint();
    if ((key === 'u' && !e.ctrlKey) || (key === 'z' && e.ctrlKey)) solitaire.undo();
  }
  const playing = mode === 'solitaire' ? solitaire.game !== null && !solitaire.game.solved : match !== null && !match.finished;
  if (e.key === 'Escape' && playing && overlay.classList.contains('open') && overlay.querySelector('[data-act="resume"]')) closePanel();
});

window.addEventListener('pagehide', () => {
  if (solitaire.game) saveSolitaire(solitaire.game);
  void store.flush();
});
window.addEventListener('online', () => void store.sync());
document.addEventListener('visibilitychange', () => {
  // Music and room sounds stop while the game is not on screen.
  sound.hush(document.visibilityState !== 'visible');
  if (document.visibilityState === 'visible') void store.sync();
  else void store.flush();
});
void store.sync();

registerSW({ immediate: true });
showHome();
