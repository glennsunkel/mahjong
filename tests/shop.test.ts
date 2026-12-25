import { describe, expect, it } from 'vitest';
import { withoutChallenges } from './helpers';
import { newMatch } from '../src/engine/game';
import { ACHIEVEMENTS, CAREER, RANKS, TOURNAMENTS, VENUES } from '../src/career/config';
import { CATALOGUE, COLLECTOR_ITEMS, DEFAULT_ITEM, RARITY_LABEL, SHOP_PAGES, type Slot } from '../src/career/catalogue';
import { awardAchievements, buyIn, newCareer, settleGame, startGame, upgradeCareer, venueAccess, venueById, type Career } from '../src/career/career';
import { HOME_ID, boughtCount, buy, canBuy, decorOf, homeVenue, itemById, itemsOf, owns, use, using } from '../src/career/shop';
import { rosterByName } from '../src/career/roster';
import { SPECIAL_EVENTS } from '../src/career/world';

const fresh = (): Career => withoutChallenges(newCareer('Glenn', 13, 'indigo', 'wood-red', 1000));
const item = (id: string) => itemById(id)!;

describe('the catalogue', () => {
  it('has no two items with the same id', () => {
    expect(new Set(CATALOGUE.map((i) => i.id)).size).toBe(CATALOGUE.length);
  });

  it('gives every item a known rarity, a name and a price that is not negative', () => {
    for (const i of CATALOGUE) {
      expect(RARITY_LABEL[i.rarity], i.id).toBeTruthy();
      expect(i.name.length, i.id).toBeGreaterThan(0);
      expect(i.price, i.id).toBeGreaterThanOrEqual(0);
    }
  });

  it('shows every slot on one shop page', () => {
    const shown = SHOP_PAGES.flatMap((p) => p.slots);
    expect(new Set(shown).size).toBe(shown.length);
    for (const i of CATALOGUE) expect(shown, i.id).toContain(i.slot);
  });

  it('has a free starting item for every slot', () => {
    for (const [slot, id] of Object.entries(DEFAULT_ITEM)) {
      const i = item(id);
      expect(i, id).toBeTruthy();
      expect(i.slot).toBe(slot);
      expect(i.price).toBe(0);
      expect(i.earned).toBeUndefined();
    }
  });

  it('never asks money for an item that is earned', () => {
    for (const i of CATALOGUE.filter((x) => x.earned)) expect(i.price, i.id).toBe(0);
  });

  it('names a real tournament, achievement or rank for every earned item', () => {
    for (const i of CATALOGUE.filter((x) => x.earned)) {
      const e = i.earned!;
      if (e.trophy) expect(TOURNAMENTS.some((t) => t.id === e.trophy) || SPECIAL_EVENTS.some((t) => t.id === e.trophy), i.id).toBe(true);
      if (e.achievement) expect(ACHIEVEMENTS.some((a) => a.id === e.achievement), i.id).toBe(true);
      if (e.rank) expect(e.rank, i.id).toBeLessThanOrEqual(RANKS.length);
      expect(!!e.trophy || !!e.achievement || !!e.rank || !!e.gift, i.id).toBe(true);
    }
  });

  it('gives every tile set and table the colours the table needs', () => {
    for (const i of itemsOf('tiles')) expect(i.back && i.face && i.edge && i.pitch, i.id).toBeTruthy();
    for (const i of itemsOf('table')) expect(i.felt && i.rim, i.id).toBeTruthy();
  });

  it('gives every room a stake and guests from a real venue, each room dearer than the last', () => {
    const rooms = itemsOf('room');
    rooms.forEach((r, n) => {
      expect(VENUES.some((v) => v.id === r.guests), r.id).toBe(true);
      expect(r.stake, r.id).toBeGreaterThan(0);
      if (n > 0) {
        expect(r.price).toBeGreaterThan(rooms[n - 1].price);
        expect(r.stake!).toBeGreaterThan(rooms[n - 1].stake!);
      }
    });
  });
});

describe('a new career', () => {
  it('uses the tile set, table and avatar the player chose, and the starting item for everything else', () => {
    const c = fresh();
    expect(using(c, 'tiles').id).toBe('indigo');
    expect(using(c, 'table').id).toBe('wood-red');
    expect(using(c, 'avatar').avatar).toBe(13);
    expect(using(c, 'room').id).toBe('room-apartment');
    expect(using(c, 'music').key).toBe('off');
    expect(decorOf(c)).toEqual([]);
    expect(boughtCount(c)).toBe(0);
  });

  it('owns the free items and nothing else', () => {
    const c = fresh();
    for (const i of CATALOGUE) expect(owns(c, i), i.id).toBe(i.price === 0 && !i.earned);
  });
});

describe('buying', () => {
  it('takes the price, adds the item, writes the ledger and puts the item to use', () => {
    const c = fresh();
    expect(buy(c, item('classic-ivory'), 5000)).toBe(true);
    expect(c.wallet).toBe(CAREER.startingMoney - 400);
    expect(owns(c, item('classic-ivory'))).toBe(true);
    expect(using(c, 'tiles').id).toBe('classic-ivory');
    expect(c.ledger[0]).toMatchObject({ label: 'Shop: Classic ivory tiles', amount: -400, balance: CAREER.startingMoney - 400 });
  });

  it('counts the money as spent, not as lost at the table', () => {
    const c = fresh();
    buy(c, item('classic-ivory'), 5000);
    expect(c.stats.spent).toBe(400);
    expect(c.stats.lost).toBe(0);
  });

  it('refuses an item the career cannot pay for, and takes nothing', () => {
    const c = fresh();
    const access = canBuy(c, item('dragon'));
    expect(access.open).toBe(false);
    expect(!access.open && access.reason).toContain('$395,000');
    expect(buy(c, item('dragon'), 5000)).toBe(false);
    expect(c.wallet).toBe(CAREER.startingMoney);
    expect(c.ledger).toHaveLength(1);
  });

  it('refuses to sell the same item twice', () => {
    const c = fresh();
    buy(c, item('decor-plant'), 5000);
    expect(buy(c, item('decor-plant'), 5001)).toBe(false);
    expect(c.wallet).toBe(CAREER.startingMoney - 500);
  });

  it('refuses to sell an item that must be earned', () => {
    const c = fresh();
    c.wallet = 10_000_000;
    expect(canBuy(c, item('championship')).open).toBe(false);
    expect(buy(c, item('championship'), 5000)).toBe(false);
  });

  it('lets the player spend their last dollar and no more', () => {
    const c = fresh();
    c.wallet = 500;
    expect(buy(c, item('decor-plant'), 5000)).toBe(true);
    expect(c.wallet).toBe(0);
    expect(buy(c, item('decor-dice'), 5001)).toBe(false);
  });

  it('puts a decoration in the room without changing what is in use', () => {
    const c = fresh();
    buy(c, item('decor-plant'), 5000);
    buy(c, item('decor-rug'), 5001);
    expect(decorOf(c).map((d) => d.key)).toEqual(['plant', 'rug']);
    expect(c.using).toEqual({});
  });

  it('keeps what was bought when the money is gone', () => {
    const c = fresh();
    buy(c, item('classic-ivory'), 5000);
    c.wallet = 0;
    expect(owns(c, item('classic-ivory'))).toBe(true);
    expect(using(c, 'tiles').id).toBe('classic-ivory');
  });
});

describe('using', () => {
  it('goes back to an item owned earlier', () => {
    const c = fresh();
    buy(c, item('classic-ivory'), 5000);
    expect(use(c, item('indigo'))).toBe(true);
    expect(using(c, 'tiles').id).toBe('indigo');
  });

  it('refuses an item the career does not own', () => {
    const c = fresh();
    expect(use(c, item('neon'))).toBe(false);
    expect(using(c, 'tiles').id).toBe('indigo');
  });

  it('changes the avatar', () => {
    const c = fresh();
    c.wallet = 10_000;
    buy(c, item('avatar-25'), 5000);
    expect(c.avatar).toBe(25);
    use(c, item('avatar-9'));
    expect(c.avatar).toBe(9);
  });

  it('falls back to the starting item when a saved id is not sold any more', () => {
    const c = fresh();
    c.tiles = 'gone';
    c.using.music = 'gone-too';
    expect(using(c, 'tiles').id).toBe(DEFAULT_ITEM.tiles);
    expect(using(c, 'music').id).toBe(DEFAULT_ITEM.music);
  });
});

describe('earned items', () => {
  const slots: Slot[] = ['tiles', 'table', 'frame', 'title'];

  it('are not owned at the start', () => {
    const c = fresh();
    for (const s of slots) for (const i of itemsOf(s).filter((x) => x.earned)) expect(owns(c, i), i.id).toBe(false);
  });

  it('are owned once the trophy, achievement or rank is there', () => {
    const c = fresh();
    c.trophies['national-open'] = { wins: 1, firstAt: 1 };
    c.achievements['giant-slayer'] = 1;
    c.reputation = RANKS[2].reputation;
    expect(owns(c, item('championship'))).toBe(true);
    expect(owns(c, item('title-slayer'))).toBe(true);
    expect(owns(c, item('title-regular'))).toBe(true);
    expect(owns(c, item('title-professional'))).toBe(false);
    expect(use(c, item('championship'))).toBe(true);
    expect(using(c, 'tiles').id).toBe('championship');
  });
});

describe('the Collector achievement', () => {
  it('is earned by buying enough items', () => {
    const c = fresh();
    c.wallet = 50_000_000;
    const forSale = CATALOGUE.filter((i) => i.price > 0);
    expect(forSale.length).toBeGreaterThanOrEqual(COLLECTOR_ITEMS);
    forSale.slice(0, COLLECTOR_ITEMS - 1).forEach((i, n) => buy(c, i, 5000 + n));
    expect(awardAchievements(c, 9000).map((a) => a.id)).not.toContain('collector');
    buy(c, forSale[COLLECTOR_ITEMS - 1], 8000);
    expect(awardAchievements(c, 9000).map((a) => a.id)).toContain('collector');
    expect(owns(c, item('title-collector'))).toBe(true);
  });
});

describe('a home game', () => {
  it('is played on the career table, at the stake of the room, against the regulars of the matching venue', () => {
    const c = fresh();
    const home = homeVenue(c);
    expect(home.id).toBe(HOME_ID);
    expect(home.felt).toEqual(item('wood-red').felt);
    expect(home.stake).toBe(1);
    expect(home.opponents).toEqual(VENUES[0].opponents);
    expect(home.opponents.map((n) => rosterByName(n).name)).toEqual(home.opponents);
    expect(venueAccess(c, home).open).toBe(true);
  });

  it('changes with the room', () => {
    const c = fresh();
    c.wallet = 60_000;
    buy(c, item('room-lounge'), 5000);
    const home = homeVenue(c);
    const lounge = VENUES.find((v) => v.id === 'lounge')!;
    expect(home.stake).toBe(lounge.stake);
    expect(home.opponents).toEqual(lounge.opponents);
    expect(home.reputation).toBe(lounge.reputation / 2);
    expect(venueAccess(c, home).open).toBe(c.wallet >= buyIn(home));
  });

  it('is settled like any other game and kept under its own record', () => {
    const c = fresh();
    const home = venueById(HOME_ID, c)!;
    const match = newMatch(CAREER.rounds);
    startGame(c, home, match);
    match.scores = [200, -80, -120];
    match.finished = true;
    const result = settleGame(c, 6000)!;
    expect(result.venueId).toBe(HOME_ID);
    expect(result.money).toBe(100);
    expect(c.wallet).toBe(CAREER.startingMoney + 100);
    expect(c.stats.venues[HOME_ID]).toMatchObject({ games: 1, wins: 1, net: 100 });
  });
});

describe('older saves', () => {
  it('opens a career saved before the shop existed', () => {
    const old = JSON.parse(JSON.stringify(fresh()));
    delete old.owned;
    delete old.using;
    delete old.stats.spent;
    const c = upgradeCareer(old);
    expect(c.owned).toEqual({});
    expect(c.stats.spent).toBe(0);
    expect(using(c, 'tiles').id).toBe('indigo');
    expect(buy(c, item('decor-plant'), 5000)).toBe(true);
  });
});
