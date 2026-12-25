import '@fontsource/marcellus/latin-400.css';
import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { SKILLS, SKILL_LABEL, createBot, type Skill } from './engine/bot';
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
import { miniTile } from './ui/tileArt';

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
}

const DEFAULTS: Settings = { skills: ['skilled', 'skilled'], minTai: 3, rounds: 1, speed: 1, volume: 0.8, muted: false, voice: true, hints: false, manualDraw: true, autoBonus: false, showScoring: true, currency: 'RM', stake: 0.1 };
const SETTINGS_KEY = 'mahjong3.settings';
const MATCH_KEY = 'mahjong3.match';
const NAMES = ['You', 'Auntie Mei', 'Uncle Wong'];

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be full or blocked; the game still works without saving.
  }
}

const settings: Settings = load(SETTINGS_KEY, DEFAULTS);

/** Shows scoring points as money at the chosen stake. */
function money(points: number, signed = false): string {
  const value = points * settings.stake;
  const amount = Math.abs(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sign = value < 0 ? '\u2212' : signed && value > 0 ? '+' : '';
  return `${sign}${settings.currency}${settings.currency.length > 1 && !settings.currency.endsWith('$') ? ' ' : ''}${amount}`;
}
const sound = new Sound();
const table = new TableView(document.getElementById('table')!, sound);
// Only on the local development server: lets the browser check scripts set up a table. Left out of the built site.
if (import.meta.env.DEV) (window as unknown as { __table: TableView }).__table = table;
const overlay = document.getElementById('overlay')!;
const soundBtn = document.getElementById('btn-sound')!;
const menuBtn = document.getElementById('btn-menu')!;

let match: MatchState | null = null;
/** Changes whenever a match is abandoned, so a hand still running in the background stops. */
let runId = 0;
let installPrompt: (Event & { prompt: () => Promise<void> }) | null = null;

class Abandoned extends Error {}

const ICON_SOUND_ON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/></svg>`;
const ICON_SOUND_OFF = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>`;
const ICON_MENU = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 7h14M5 12h14M5 17h14"/></svg>`;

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
  table.players = [
    { name: NAMES[0], detail: 'You' },
    { name: NAMES[1], detail: SKILL_LABEL[settings.skills[0]] },
    { name: NAMES[2], detail: SKILL_LABEL[settings.skills[1]] },
  ];
  soundBtn.innerHTML = settings.muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
  save(SETTINGS_KEY, settings);
}

// ------------------------------------------------------------------ overlay helpers

function openPanel(html: string, wide = false): HTMLElement {
  overlay.innerHTML = `<div class="panel${wide ? ' wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  overlay.classList.remove('peek');
  overlay.classList.add('open');
  return overlay.firstElementChild as HTMLElement;
}

function closePanel(): void {
  overlay.classList.remove('open', 'peek');
  overlay.innerHTML = '';
}

function on(panel: HTMLElement, selector: string, handler: (el: HTMLElement) => void): void {
  panel.querySelectorAll<HTMLElement>(selector).forEach((el) =>
    el.addEventListener('click', () => {
      sound.unlock();
      sound.select();
      handler(el);
    }),
  );
}

const savedMatch = (): MatchState | null => {
  const m = load<MatchState | null>(MATCH_KEY, null);
  return m && Array.isArray(m.scores) && !m.finished ? m : null;
};

// ------------------------------------------------------------------ screens

function showMenu(): void {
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
      <button class="btn plain" data-act="settings">Settings</button>
      <button class="btn plain" data-act="rules">Rules and scoring</button>
      ${installPrompt ? `<button class="btn plain" data-act="install">Install as an app</button>` : ''}
    </div>
  `);
  on(panel, '[data-act]', (el) => {
    switch (el.dataset.act) {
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
  const bots = settings.skills.map((skill) => {
    const bot = createBot(skill, Math.random);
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

async function runMatch(m: MatchState): Promise<void> {
  const id = ++runId;
  match = m;
  table.match = m;
  save(MATCH_KEY, m);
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
      save(MATCH_KEY, m);
      table.render();
      await showHandResult(state, result, m);
      if (id !== runId) return;
    }
    showMatchResult(m);
  } catch (err) {
    if (!(err instanceof Abandoned)) throw err;
  }
}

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
  if (e.key === 'Escape' && match && !match.finished && overlay.classList.contains('open') && overlay.querySelector('[data-act="resume"]')) closePanel();
});

registerSW({ immediate: true });
showMenu();
