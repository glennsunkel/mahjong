import { describe, expect, it } from 'vitest';
import { seededRng } from '../src/engine/tiles';
import { FULL_SET, SolitaireGame, buildTopology, choosePairs, findRemovalOrder, isFree, matchKey } from '../src/solitaire/engine';
import { DIFFICULTIES, LAYOUTS, layoutById, layoutsFor, levelOf, type Layout } from '../src/solitaire/layouts';

const custom = (slots: [number, number, number][]): Layout => ({ id: 'test', name: 'Test', difficulty: 'easy', blurb: '', slots: slots.map(([x, y, z]) => ({ x, y, z })) });

describe('solitaire layouts', () => {
  it('offers at least two layouts for every difficulty', () => {
    for (const d of DIFFICULTIES) expect(layoutsFor(d).length).toBeGreaterThanOrEqual(2);
  });
  it('orders the levels from easy to expert', () => {
    const tiers = LAYOUTS.map((l) => DIFFICULTIES.indexOf(l.difficulty));
    expect(tiers[0]).toBe(0);
    expect(tiers[tiers.length - 1]).toBe(DIFFICULTIES.length - 1);
    for (let i = 1; i < tiers.length; i++) expect(tiers[i]).toBeGreaterThanOrEqual(tiers[i - 1]);
    expect(levelOf(LAYOUTS[0])).toBe(1);
    expect(LAYOUTS[0].slots.length).toBe(Math.min(...LAYOUTS.map((l) => l.slots.length)));
  });
  it('makes later levels harder to clear by careless play', () => {
    // Share of boards cleared when every move is picked at random.
    const cleared = (layout: Layout) => {
      let wins = 0;
      for (let seed = 1; seed <= 120; seed++) {
        const rng = seededRng(seed * 7919);
        const game = SolitaireGame.deal(layout, rng);
        for (let p = game.pairs(); p.length > 0; p = game.pairs()) game.remove(...p[Math.floor(rng() * p.length)]);
        if (game.solved) wins++;
      }
      return wins / 120;
    };
    const tier = (d: (typeof DIFFICULTIES)[number]) => {
      const rates = layoutsFor(d).map(cleared);
      return rates.reduce((a, b) => a + b, 0) / rates.length;
    };
    const [easy, medium, hard, expert] = DIFFICULTIES.map(tier);
    expect(easy).toBeGreaterThan(medium);
    expect(medium).toBeGreaterThan(hard);
    expect(hard).toBeGreaterThan(expert);
  });
  it('has the classic Turtle with 144 tiles on five layers', () => {
    const turtle = layoutById('turtle')!;
    expect(turtle.slots).toHaveLength(144);
    expect(Math.max(...turtle.slots.map((s) => s.z))).toBe(4);
  });
  it('uses all 144 tiles on hard and expert, and fewer on easy and medium', () => {
    for (const l of LAYOUTS) {
      if (l.difficulty === 'hard' || l.difficulty === 'expert') expect(l.slots.length, l.id).toBe(FULL_SET);
      else expect(l.slots.length, l.id).toBeLessThan(FULL_SET);
    }
    const size = (d: (typeof DIFFICULTIES)[number]) => Math.max(...layoutsFor(d).map((l) => l.slots.length));
    expect(size('easy')).toBeLessThan(Math.min(...layoutsFor('medium').map((l) => l.slots.length)));
  });
  it.each(LAYOUTS.map((l) => [l.id, l] as const))('%s is well formed', (_id, layout) => {
    expect(layout.slots.length % 2).toBe(0);
    const seen = new Set<string>();
    for (const s of layout.slots) {
      // No two tiles on one layer may overlap.
      for (const o of layout.slots) if (o !== s && o.z === s.z) expect(Math.abs(o.x - s.x) >= 2 || Math.abs(o.y - s.y) >= 2).toBe(true);
      seen.add(`${s.x},${s.y},${s.z}`);
      // Every tile above the table rests on at least one tile.
      if (s.z > 0) expect(layout.slots.some((o) => o.z === s.z - 1 && Math.abs(o.x - s.x) < 2 && Math.abs(o.y - s.y) < 2)).toBe(true);
    }
    expect(seen.size).toBe(layout.slots.length);
  });
});

describe('solitaire free rule', () => {
  it('blocks a tile with neighbours on both sides', () => {
    const topo = buildTopology(custom([[0, 0, 0], [2, 0, 0], [4, 0, 0]]).slots);
    const alive = [true, true, true];
    expect(isFree(topo, alive, 0)).toBe(true);
    expect(isFree(topo, alive, 1)).toBe(false);
    expect(isFree(topo, alive, 2)).toBe(true);
    alive[0] = false;
    expect(isFree(topo, alive, 1)).toBe(true);
  });
  it('counts a neighbour that is half a tile up or down', () => {
    const topo = buildTopology(custom([[0, 1, 0], [2, 0, 0], [4, 1, 0]]).slots);
    expect(isFree(topo, [true, true, true], 1)).toBe(false);
  });
  it('blocks a tile that is covered even partly', () => {
    const topo = buildTopology(custom([[0, 0, 0], [1, 1, 1]]).slots);
    expect(isFree(topo, [true, true], 0)).toBe(false);
    expect(isFree(topo, [true, true], 1)).toBe(true);
    expect(isFree(topo, [true, false], 0)).toBe(true);
  });
  it('ignores tiles on other layers at the sides', () => {
    const topo = buildTopology(custom([[0, 0, 0], [2, 0, 0], [4, 0, 0], [6, 0, 1]]).slots);
    expect(isFree(topo, [true, true, true, true], 2)).toBe(true);
  });
});

describe('solitaire tiles', () => {
  it('matches only tiles with the same picture', () => {
    for (const layout of LAYOUTS) {
      const game = SolitaireGame.deal(layout, seededRng(5));
      for (const [a, b] of game.solution) expect(game.faces[a]).toBe(game.faces[b]);
      for (let a = 0; a < game.faces.length; a++) for (let b = a + 1; b < game.faces.length; b++) expect(game.matches(a, b)).toBe(game.faces[a] === game.faces[b]);
    }
    expect(matchKey(0)).not.toBe(matchKey(9));
    expect(matchKey(34)).not.toBe(matchKey(38));
  });
  it('gives a saved game with the older flower and season pictures one picture each', () => {
    const layout = layoutById('stones')!;
    const saved = JSON.parse(JSON.stringify(SolitaireGame.deal(layout, seededRng(2))));
    saved.faces[0] = saved.initialFaces[0] = 36;
    saved.faces[1] = saved.initialFaces[1] = 41;
    const game = SolitaireGame.restore(layout, saved)!;
    expect([game.faces[0], game.faces[1], game.initialFaces[0], game.initialFaces[1]]).toEqual([34, 38, 34, 38]);
  });
  it('uses the whole 144-tile set on a full board', () => {
    const faces = choosePairs(144, seededRng(1)).flat();
    const counts = new Map<number, number>();
    faces.forEach((f) => counts.set(f, (counts.get(f) ?? 0) + 1));
    for (let f = 0; f < 34; f++) expect(counts.get(f)).toBe(4);
    // Four flowers with one picture, and four seasons with one picture.
    expect(counts.get(34)).toBe(4);
    expect(counts.get(38)).toBe(4);
    expect(counts.size).toBe(36);
  });
  it('gives every tile on a small board a partner', () => {
    for (const n of [40, 52, 106]) {
      const pairs = choosePairs(n, seededRng(n));
      expect(pairs).toHaveLength(n / 2);
      for (const [a, b] of pairs) expect(a).toBe(b);
    }
  });
});

describe('solitaire game', () => {
  it.each(LAYOUTS.map((l) => [l.id, l] as const))('deals %s so that it can be solved', (_id, layout) => {
    for (let seed = 1; seed <= 25; seed++) {
      const game = SolitaireGame.deal(layout, seededRng(seed));
      expect(game.pairs().length).toBeGreaterThan(0);
      // Play the stored solution through the normal move check.
      for (const [a, b] of game.solution) expect(game.remove(a, b)).toBe(true);
      expect(game.solved).toBe(true);
      expect(game.moves).toBe(layout.slots.length / 2);
    }
  });

  it('refuses a blocked tile and a pair that does not match', () => {
    const game = SolitaireGame.deal(layoutById('turtle')!, seededRng(7));
    const blocked = game.slots.findIndex((_, i) => !game.isFree(i));
    const [a, b] = game.pairs()[0];
    expect(game.remove(a, blocked)).toBe(false);
    const other = game.slots.findIndex((_, i) => game.isFree(i) && !game.matches(a, i) && i !== a);
    expect(game.remove(a, other)).toBe(false);
    expect(game.remove(a, a)).toBe(false);
    expect(game.remaining).toBe(144);
    expect(game.remove(a, b)).toBe(true);
    expect(game.remaining).toBe(142);
  });

  it('undoes pairs in reverse order', () => {
    const game = SolitaireGame.deal(layoutById('diamond')!, seededRng(3));
    const [a, b] = game.solution[0];
    const [c, d] = game.solution[1];
    game.remove(a, b);
    game.remove(c, d);
    expect(game.undo()).toEqual({ type: 'pair', a: c, b: d });
    expect(game.alive[c] && game.alive[d]).toBe(true);
    expect(game.alive[a]).toBe(false);
    game.undo();
    expect(game.remaining).toBe(game.slots.length);
    expect(game.undo()).toBeNull();
  });

  /** Plays the first available pair until none is left. */
  const playGreedy = (game: SolitaireGame) => {
    for (let p = game.pairs(); p.length > 0; p = game.pairs()) game.remove(p[0][0], p[0][1]);
  };

  it('can get stuck through bad choices, and a shuffle then leaves a board that can be solved', () => {
    let shuffled = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const game = SolitaireGame.deal(layoutById('turtle')!, seededRng(seed));
      playGreedy(game);
      if (!game.stuck) continue;
      const before = game.faces.slice();
      const standing = game.remaining;
      const rng = seededRng(seed + 1000);
      if (!game.shuffle(rng)) continue;
      shuffled++;
      expect(game.remaining).toBe(standing);
      expect(game.pairs().length).toBeGreaterThan(0);
      // The same faces are on the board, only in other places.
      const sorted = (faces: number[]) => faces.filter((_, i) => game.alive[i]).sort((x, y) => x - y);
      expect(sorted(game.faces)).toEqual(sorted(before));
      // Undo puts the faces back.
      game.undo();
      expect(game.faces).toEqual(before);
    }
    expect(shuffled).toBeGreaterThan(0);
  });

  it('reports when the standing tiles cannot be cleared at all', () => {
    // Two tiles, one on the other: the lower one never becomes free while the upper one stands.
    const layout = custom([[0, 0, 0], [0, 0, 1]]);
    expect(findRemovalOrder(buildTopology(layout.slots), [true, true], seededRng(1))).toBeNull();
  });

  it('restarts with the board as it was dealt', () => {
    const game = SolitaireGame.deal(layoutById('gardens')!, seededRng(11));
    const dealt = game.faces.slice();
    playGreedy(game);
    if (game.stuck) game.shuffle(seededRng(5));
    game.restart();
    expect(game.faces).toEqual(dealt);
    expect(game.remaining).toBe(game.slots.length);
    expect(game.moves).toBe(0);
  });

  it('saves and restores a game in progress', () => {
    const layout = layoutById('pyramid')!;
    const game = SolitaireGame.deal(layout, seededRng(21));
    game.remove(...game.solution[0]);
    game.elapsedMs = 12345;
    const copy = SolitaireGame.restore(layout, JSON.parse(JSON.stringify(game)))!;
    expect(copy.faces).toEqual(game.faces);
    expect(copy.remaining).toBe(game.remaining);
    expect(copy.moves).toBe(1);
    expect(copy.elapsedMs).toBe(12345);
    expect(copy.undo()).not.toBeNull();
    expect(SolitaireGame.restore(layoutById('turtle')!, JSON.parse(JSON.stringify(game)))).toBeNull();
  });

  it('gives easier layouts more open pairs at the start', () => {
    const average = (id: string) => {
      let sum = 0;
      for (let seed = 1; seed <= 30; seed++) {
        const g = SolitaireGame.deal(layoutById(id)!, seededRng(seed));
        sum += g.pairs().length / g.slots.length;
      }
      return sum / 30;
    };
    expect(average('stones')).toBeGreaterThan(average('turtle'));
    expect(average('gardens')).toBeGreaterThan(average('turtle'));
    expect(average('turtle')).toBeGreaterThan(average('greatwall'));
  });
});
