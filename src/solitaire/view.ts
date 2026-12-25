import type { Sound } from '../ui/audio';
import { solitaireFaceSvg } from '../ui/tileArt';
import { faceName, type SolitaireGame } from './engine';
import { DIFFICULTY_LABEL, levelOf } from './layouts';

/** Tile size and grid, in board pixels before the board is scaled to fit. */
const TILE_W = 60;
const TILE_H = 80;
const STEP_X = TILE_W / 2;
const STEP_Y = TILE_H / 2;
/** How far each layer is shifted up and left. The same as the thickness of a tile's side. */
const DEPTH = 8;
const MAX_SCALE = 1.5;

const ICONS = {
  hint: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 17h6M10 20h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.3 1 2.2h5.2c0-.9.4-1.7 1-2.2A6 6 0 0 0 12 3z"/></svg>`,
  undo: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5L4 9l4 4"/><path d="M4 9h10a5.5 5.5 0 0 1 0 11H9"/></svg>`,
  shuffle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h3.5c5 0 6 10 11 10H21M3 17h3.5c1.6 0 2.8-1 3.8-2.4M21 7h-3.5c-1.6 0-2.8 1-3.8 2.4"/><path d="M18 4l3 3-3 3M18 14l3 3-3 3"/></svg>`,
  restart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v4.5h4.5"/></svg>`,
  fresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M12 8.5v7M8.5 12h7"/></svg>`,
};

export function formatTime(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

export class SolitaireView {
  game: SolitaireGame | null = null;
  /** Small numbers and letters in the tile corner. */
  hints = false;
  /** Shade the tiles that cannot be picked. */
  shade = true;
  /** Called after every change worth saving. */
  onChange: (game: SolitaireGame) => void = () => {};
  onWin: (game: SolitaireGame) => void = () => {};
  onRestart: () => void = () => {};
  onNew: () => void = () => {};

  private readonly stage: HTMLElement;
  private readonly board: HTMLElement;
  private readonly note: HTMLElement;
  private readonly label: HTMLElement;
  private readonly stat: Record<'tiles' | 'pairs' | 'moves' | 'time', HTMLElement>;
  private readonly button: Record<'hint' | 'undo' | 'shuffle' | 'restart' | 'new', HTMLButtonElement>;
  private readonly tiles = new Map<number, HTMLElement>();
  private selected: number | null = null;
  private hintIndex = 0;
  private hintTimer = 0;
  /** The clock runs only after the first tap on a tile. */
  private started = false;
  private lastTick = performance.now();
  private noteText = '';
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(
    private readonly root: HTMLElement,
    private readonly sound: Sound,
  ) {
    root.innerHTML = `
      <div class="sol-stats" aria-live="off">
        <div class="sol-stat"><small>Tiles</small><b data-stat="tiles">0</b></div>
        <div class="sol-stat"><small>Pairs</small><b data-stat="pairs">0</b></div>
        <div class="sol-stat"><small>Moves</small><b data-stat="moves">0</b></div>
        <div class="sol-stat"><small>Time</small><b data-stat="time">0:00</b></div>
      </div>
      <div class="sol-stage"><div class="sol-board"></div></div>
      <div class="sol-note" role="status"></div>
      <div class="sol-bar">
        <button class="sol-btn" data-btn="hint" title="Show a pair (H)">${ICONS.hint}<span>Hint</span></button>
        <button class="sol-btn" data-btn="undo" title="Take back the last move (U)">${ICONS.undo}<span>Undo</span></button>
        <button class="sol-btn" data-btn="shuffle" title="Mix the tiles when no pair is left">${ICONS.shuffle}<span>Shuffle</span></button>
        <button class="sol-btn" data-btn="restart" title="Start this board again">${ICONS.restart}<span>Restart</span></button>
        <button class="sol-btn" data-btn="new" title="Choose a level">${ICONS.fresh}<span>Levels</span></button>
      </div>`;
    this.stage = root.querySelector('.sol-stage')!;
    this.board = root.querySelector('.sol-board')!;
    this.note = root.querySelector('.sol-note')!;
    this.label = document.querySelector('.sol-label')!;
    const stat = (name: string) => root.querySelector<HTMLElement>(`[data-stat="${name}"]`)!;
    this.stat = { tiles: stat('tiles'), pairs: stat('pairs'), moves: stat('moves'), time: stat('time') };
    const btn = (name: string) => root.querySelector<HTMLButtonElement>(`[data-btn="${name}"]`)!;
    this.button = { hint: btn('hint'), undo: btn('undo'), shuffle: btn('shuffle'), restart: btn('restart'), new: btn('new') };

    this.button.hint.addEventListener('click', () => this.hint());
    this.button.undo.addEventListener('click', () => this.undo());
    this.button.shuffle.addEventListener('click', () => this.shuffle());
    this.button.restart.addEventListener('click', () => this.onRestart());
    this.button.new.addEventListener('click', () => this.onNew());
    this.stage.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('.stile');
      if (el && !el.classList.contains('gone')) this.tap(Number(el.dataset.i));
      else this.select(null);
    });
    new ResizeObserver(() => this.fit()).observe(this.stage);
    window.setInterval(() => this.tick(), 250);
    document.addEventListener('visibilitychange', () => {
      this.lastTick = performance.now();
      if (document.hidden && this.game) this.onChange(this.game);
    });
  }

  /** True while the solitaire board is the thing on screen, with no menu over it. */
  private get active(): boolean {
    return document.body.dataset.game === 'solitaire' && !document.hidden && !document.querySelector('.overlay.open');
  }

  /** Puts a game on the board. `deal` plays the tiles in one after another. */
  show(game: SolitaireGame, deal = true): void {
    this.game = game;
    this.selected = null;
    this.hintIndex = 0;
    this.started = game.elapsedMs > 0 || game.moves > 0;
    this.noteText = '';
    this.label.innerHTML = `<b>Level ${levelOf(game.layout)}</b> · ${game.layout.name}<span class="wide-only"> · ${DIFFICULTY_LABEL[game.layout.difficulty]}</span>`;
    this.build(deal);
    this.fit();
    this.refresh();
  }

  /** Takes the game off the board, for example when another player signs in. */
  clear(): void {
    this.game = null;
    this.selected = null;
    this.board.replaceChildren();
    this.tiles.clear();
    this.label.innerHTML = '';
  }

  /** Draws the faces again, after a setting changed. */
  redraw(): void {
    if (!this.game) return;
    this.root.classList.toggle('shade', this.shade);
    for (const [i, el] of this.tiles) el.firstElementChild!.innerHTML = solitaireFaceSvg(this.game.faces[i], this.hints);
  }

  private build(deal: boolean): void {
    const game = this.game!;
    this.board.replaceChildren();
    this.tiles.clear();
    this.root.classList.toggle('shade', this.shade);
    const maxX = Math.max(...game.slots.map((s) => s.x));
    const maxY = Math.max(...game.slots.map((s) => s.y));
    const maxZ = Math.max(...game.slots.map((s) => s.z));
    this.board.style.width = `${(maxX + 2) * STEP_X + (maxZ + 1) * DEPTH}px`;
    this.board.style.height = `${(maxY + 2) * STEP_Y + (maxZ + 1) * DEPTH}px`;
    this.board.dataset.pad = String(maxZ * DEPTH);
    game.slots.forEach((_, i) => {
      if (!game.alive[i]) return;
      const el = this.makeTile(i);
      if (deal && !this.calm.matches) {
        const s = game.slots[i];
        el.animate(
          [
            { opacity: 0, transform: 'translateY(-26px) scale(1.06)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 360, delay: s.z * 150 + (s.x + s.y) * 9, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'backwards' },
        );
      }
    });
    if (deal) this.sound.buildWalls(0.7);
  }

  private makeTile(i: number): HTMLElement {
    const game = this.game!;
    const s = game.slots[i];
    const pad = Number(this.board.dataset.pad);
    const el = document.createElement('div');
    el.className = 'stile';
    el.dataset.i = String(i);
    el.style.left = `${s.x * STEP_X + pad - s.z * DEPTH}px`;
    el.style.top = `${s.y * STEP_Y + pad - s.z * DEPTH}px`;
    // Higher layers lie on top. Within a layer, tiles to the right and below hide their neighbour's side.
    el.style.zIndex = String(s.z * 200 + s.x + s.y);
    el.innerHTML = `<div class="stile-body">${solitaireFaceSvg(game.faces[i], this.hints)}</div>`;
    this.board.appendChild(el);
    this.tiles.set(i, el);
    return el;
  }

  private fit(): void {
    const w = this.board.offsetWidth;
    const h = this.board.offsetHeight;
    const availW = this.stage.clientWidth - 12;
    const availH = this.stage.clientHeight - 12;
    if (!w || !h || availW <= 0 || availH <= 0) return;
    const scale = Math.min(availW / w, availH / h, MAX_SCALE);
    this.board.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(4)})`;
  }

  /** Brings the counters, the buttons and the open and blocked marks up to date. */
  private refresh(): void {
    const game = this.game;
    if (!game) return;
    for (const [i, el] of this.tiles) {
      const free = game.isFree(i);
      el.classList.toggle('free', free);
      el.classList.toggle('blocked', !free);
      el.classList.toggle('selected', i === this.selected);
      el.title = faceName(game.faces[i]);
    }
    const pairs = game.pairs().length;
    const stuck = !game.solved && pairs === 0;
    this.stat.tiles.textContent = String(game.remaining);
    this.stat.pairs.textContent = String(pairs);
    this.stat.pairs.parentElement!.classList.toggle('warn', stuck);
    this.stat.moves.textContent = String(game.moves);
    this.stat.time.textContent = formatTime(game.elapsedMs);
    this.button.hint.disabled = pairs === 0;
    this.button.undo.disabled = game.history.length === 0;
    this.button.shuffle.disabled = !stuck;
    this.button.shuffle.classList.toggle('call', stuck);
    const text = this.noteText || (stuck ? 'No pair is left. Shuffle the tiles, undo a move, or restart.' : '');
    this.note.textContent = text;
    this.note.classList.toggle('show', text !== '');
  }

  private tick(): void {
    const now = performance.now();
    const game = this.game;
    if (game && this.started && !game.solved && this.active) {
      game.elapsedMs += Math.min(now - this.lastTick, 1000);
      this.stat.time.textContent = formatTime(game.elapsedMs);
    }
    this.lastTick = now;
  }

  private clearHint(): void {
    window.clearTimeout(this.hintTimer);
    this.board.querySelectorAll('.stile.hint').forEach((el) => el.classList.remove('hint'));
  }

  private select(i: number | null): void {
    if (this.selected === i) return;
    this.selected = i;
    for (const [k, el] of this.tiles) el.classList.toggle('selected', k === i);
  }

  private tap(i: number): void {
    const game = this.game;
    if (!game || game.solved) return;
    this.sound.unlock();
    this.started = true;
    if (!game.isFree(i)) {
      const el = this.tiles.get(i);
      if (el && !this.calm.matches) el.firstElementChild!.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], { duration: 220 });
      return;
    }
    if (this.selected === i) {
      this.select(null);
      return;
    }
    if (this.selected !== null && game.matches(this.selected, i)) {
      this.removePair(this.selected, i);
      return;
    }
    this.sound.select();
    this.select(i);
  }

  private removePair(a: number, b: number): void {
    const game = this.game!;
    if (!game.remove(a, b)) return;
    this.clearHint();
    this.noteText = '';
    this.selected = null;
    this.hintIndex = 0;
    this.sound.meld();
    const ea = this.tiles.get(a)!;
    const eb = this.tiles.get(b)!;
    this.tiles.delete(a);
    this.tiles.delete(b);
    // The two tiles lift, fly towards each other and fade.
    const dx = (eb.offsetLeft - ea.offsetLeft) / 2;
    const dy = (eb.offsetTop - ea.offsetTop) / 2;
    const fly = (el: HTMLElement, x: number, y: number) => {
      el.classList.add('gone');
      el.classList.remove('selected', 'hint');
      el.style.zIndex = '5000';
      if (this.calm.matches) {
        el.remove();
        return;
      }
      const reach = Math.min(1, 150 / Math.max(1, Math.hypot(x, y)));
      el.animate(
        [
          { transform: 'translate(0, 0) scale(1)', opacity: 1 },
          { transform: `translate(${x * reach * 0.25}px, ${y * reach * 0.25 - 10}px) scale(1.12)`, opacity: 1, offset: 0.3 },
          { transform: `translate(${x * reach}px, ${y * reach}px) scale(0.72)`, opacity: 0 },
        ],
        { duration: 460, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' },
      ).onfinish = () => el.remove();
    };
    fly(ea, dx, dy);
    fly(eb, -dx, -dy);
    this.refresh();
    this.onChange(game);
    if (game.solved) window.setTimeout(() => this.game === game && this.onWin(game), 520);
  }

  hint(): void {
    const game = this.game;
    if (!game || !this.active) return;
    const pairs = game.pairs();
    if (pairs.length === 0) return;
    this.clearHint();
    this.select(null);
    const [a, b] = pairs[this.hintIndex++ % pairs.length];
    game.hints++;
    this.started = true;
    this.sound.select();
    for (const i of [a, b]) this.tiles.get(i)?.classList.add('hint');
    this.hintTimer = window.setTimeout(() => this.clearHint(), 3200);
  }

  undo(): void {
    const game = this.game;
    if (!game || !this.active) return;
    const step = game.undo();
    if (!step) return;
    this.clearHint();
    this.noteText = '';
    this.selected = null;
    this.hintIndex = 0;
    this.sound.place();
    if (step.type === 'pair') {
      for (const i of [step.a, step.b]) {
        const el = this.makeTile(i);
        if (!this.calm.matches) el.animate([{ opacity: 0, transform: 'scale(0.7)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,1.2,.4,1)' });
      }
    } else {
      this.redraw();
    }
    this.refresh();
    this.onChange(game);
  }

  shuffle(): void {
    const game = this.game;
    if (!game || !this.active || !game.stuck) return;
    this.clearHint();
    this.select(null);
    if (!game.shuffle(Math.random)) {
      this.noteText = 'These tiles cannot be cleared in any order. Undo a move or restart.';
      this.refresh();
      return;
    }
    this.noteText = '';
    this.hintIndex = 0;
    this.sound.shuffle(0.7);
    let n = 0;
    for (const [i, el] of this.tiles) {
      const body = el.firstElementChild as HTMLElement;
      const face = solitaireFaceSvg(game.faces[i], this.hints);
      if (this.calm.matches) {
        body.innerHTML = face;
        continue;
      }
      // Each tile turns on its edge, and shows its new face as it turns back.
      const delay = (n++ % 12) * 22;
      body.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0.04)' }, { transform: 'scaleX(1)' }], { duration: 420, delay, easing: 'ease-in-out' });
      window.setTimeout(() => (body.innerHTML = face), delay + 210);
    }
    this.refresh();
    this.onChange(game);
  }

  /** Restarts the board that is on screen. */
  restart(): void {
    const game = this.game;
    if (!game) return;
    game.restart();
    this.show(game);
    this.onChange(game);
  }
}
