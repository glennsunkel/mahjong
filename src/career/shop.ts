/**
 * Shop rules: what a career owns, what it may buy, and what it is using.
 * The items and their prices are in catalogue.ts.
 */
import { ACHIEVEMENTS, RANKS, VENUES, type Venue } from './config';
import { eventName } from './depth';
import { CATALOGUE, DEFAULT_ITEM, type Item, type Slot } from './catalogue';
import { formatMoney, rankOf, spend, type Access, type Career } from './career';

/** The id of the game the player hosts in their own room. */
export const HOME_ID = 'home';

const BY_ID = new Map(CATALOGUE.map((i) => [i.id, i]));

export const itemById = (id: string): Item | undefined => BY_ID.get(id);
export const itemsOf = (slot: Slot): Item[] => CATALOGUE.filter((i) => i.slot === slot);

function earnedNow(career: Career, item: Item): boolean {
  const e = item.earned;
  if (!e) return false;
  if (e.trophy) return !!career.trophies[e.trophy];
  if (e.achievement) return !!career.achievements[e.achievement];
  if (e.rank) return rankOf(career.reputation).level >= e.rank;
  if (e.gift) return !!career.owned[item.id];
  return false;
}

/** How an earned item is earned, in words. */
export function earnedText(item: Item): string {
  const e = item.earned;
  if (e?.gift) return e.gift;
  if (e?.trophy) return `Awarded for winning the ${eventName(e.trophy)}.`;
  if (e?.achievement) return `Awarded for the achievement ${ACHIEVEMENTS.find((a) => a.id === e.achievement)?.name ?? ''}.`;
  if (e?.rank) return `Awarded at the rank ${RANKS[e.rank - 1].name}.`;
  return '';
}

/** Bought, earned, or free from the start. */
export function owns(career: Career, item: Item): boolean {
  if (item.earned) return earnedNow(career, item);
  return item.price === 0 || !!career.owned[item.id];
}

/** How many items the career has paid for. */
export const boughtCount = (career: Career): number => Object.keys(career.owned ?? {}).filter((id) => (BY_ID.get(id)?.price ?? 0) > 0).length;

export function canBuy(career: Career, item: Item): Access {
  if (owns(career, item)) return { open: false, reason: 'You own this.' };
  if (item.earned) return { open: false, reason: earnedText(item) };
  if (career.wallet < item.price) return { open: false, reason: `You need ${formatMoney(item.price - career.wallet)} more.` };
  return { open: true };
}

/** Takes the price and adds the item. Anything except a room decoration is put to use at once. */
export function buy(career: Career, item: Item, now: number): boolean {
  if (!canBuy(career, item).open) return false;
  spend(career, item.price, `Shop: ${item.name}`, now);
  career.owned[item.id] = now;
  if (item.slot !== 'decor') use(career, item);
  return true;
}

/** Puts an owned item to use. */
export function use(career: Career, item: Item): boolean {
  if (item.slot === 'decor' || !owns(career, item)) return false;
  if (item.slot === 'tiles') career.tiles = item.id;
  else if (item.slot === 'table') career.table = item.id;
  else if (item.slot === 'avatar') career.avatar = item.avatar ?? career.avatar;
  else career.using[item.slot] = item.id;
  return true;
}

/** The item the career is using for a slot. An item that is no longer owned or no longer sold falls back to the starting one. */
export function using(career: Career, slot: Exclude<Slot, 'decor'>): Item {
  const id = slot === 'tiles' ? career.tiles : slot === 'table' ? career.table : slot === 'avatar' ? `avatar-${career.avatar}` : career.using?.[slot];
  const item = id ? BY_ID.get(id) : undefined;
  if (item && item.slot === slot && owns(career, item)) return item;
  return BY_ID.get(DEFAULT_ITEM[slot])!;
}

/** The decorations in the room. */
export const decorOf = (career: Career): Item[] => itemsOf('decor').filter((i) => owns(career, i));

/**
 * The game the player hosts in their own room, on their own table.
 * A better room brings stronger guests and a higher stake. A home game earns half the reputation of the guests' own venue.
 */
export function homeVenue(career: Career): Venue {
  const room = using(career, 'room');
  const guests = VENUES.find((v) => v.id === room.guests) ?? VENUES[0];
  return {
    id: HOME_ID,
    name: `Home game · ${room.name}`,
    blurb: 'You host, on your own table. Two regulars come over.',
    difficulty: guests.difficulty,
    stake: room.stake ?? 1,
    rank: 1,
    reputation: guests.reputation / 2,
    opponents: guests.opponents,
    felt: using(career, 'table').felt ?? guests.felt,
  };
}
