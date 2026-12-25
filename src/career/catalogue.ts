/**
 * Everything the career shop sells or awards, with its price and its look.
 * Every item is cosmetic. None of them changes the rules or the odds.
 * To add an item, add one entry here. The rules that read this file are in shop.ts.
 */

/** What an item is used as. A career uses one item for each of these, except `decor`: every decoration owned is shown in the room. */
export type Slot = 'tiles' | 'table' | 'chairs' | 'dealer' | 'nameplate' | 'victory' | 'avatar' | 'frame' | 'title' | 'backdrop' | 'winSound' | 'music' | 'ambience' | 'room' | 'decor';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'championship';

export const RARITY_LABEL: Record<Rarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
  championship: 'Championship exclusive',
};

/** An item that is earned, not bought. One of the three is set. */
export interface Unlock {
  /** Tournament id: the item is awarded for winning it. */
  trophy?: string;
  /** Achievement id. */
  achievement?: string;
  /** Career rank level. */
  rank?: number;
  /** The item is handed over by somebody, for example a sponsor. The text says by whom and for what. */
  gift?: string;
}

export interface Item {
  id: string;
  slot: Slot;
  name: string;
  text: string;
  rarity: Rarity;
  /** 0 with no `earned` means every career has it from the start. */
  price: number;
  earned?: Unlock;

  // ---- tile sets
  /** Tile backs: light and deep. */
  back?: [string, string];
  /** Tile faces, from the lit corner to the shaded corner. */
  face?: [string, string, string];
  /** The side of the tile under the face: light and deep. */
  edge?: [string, string];
  /** A thin line around the face. */
  trim?: string;
  /** A soft light around every tile. */
  glow?: string;
  /** How high the tiles sound when struck. 1 is the usual sound. */
  pitch?: number;

  // ---- tables
  /** The cloth: light and deep. */
  felt?: [string, string];
  /** The rim of the table. */
  rim?: string;

  // ---- colours of small things: chairs, dealer marker, nameplate, profile background
  /** Two colours, top to bottom. */
  colours?: [string, string];
  /** Text or line colour on top of `colours`. */
  ink?: string;

  /** A name the screen and sound code know: victory effect, profile frame, win sound, music, ambience, room scene or decoration. */
  key?: string;
  /** Avatar: the tile face shown. */
  avatar?: number;

  // ---- rooms
  /** Stake of a game hosted in this room. */
  stake?: number;
  /** The venue whose regulars come to a game hosted here. */
  guests?: string;
  wall?: string;
  floor?: string;
}

/** The order of the shop pages, and the slots on each page. */
export const SHOP_PAGES: { id: string; name: string; slots: Slot[] }[] = [
  { id: 'tiles', name: 'Tile sets', slots: ['tiles'] },
  { id: 'tables', name: 'Tables', slots: ['table'] },
  { id: 'extras', name: 'Table extras', slots: ['chairs', 'dealer', 'nameplate', 'victory'] },
  { id: 'player', name: 'Player', slots: ['avatar', 'frame', 'title', 'backdrop'] },
  { id: 'sound', name: 'Sound', slots: ['winSound', 'music', 'ambience'] },
  { id: 'room', name: 'Room', slots: ['room', 'decor'] },
];

export const SLOT_LABEL: Record<Slot, string> = {
  tiles: 'Tile set',
  table: 'Table',
  chairs: 'Chairs',
  dealer: 'Dealer marker',
  nameplate: 'Nameplate',
  victory: 'Victory effect',
  avatar: 'Avatar',
  frame: 'Profile frame',
  title: 'Player title',
  backdrop: 'Profile background',
  winSound: 'Winning hand sound',
  music: 'Background music',
  ambience: 'Room sounds',
  room: 'Mahjong room',
  decor: 'Room decorations',
};

const IVORY: [string, string, string] = ['#fffdf5', '#f7f0dc', '#ebe0c2'];
const IVORY_EDGE: [string, string] = ['#d8cca8', '#b9ab82'];

const TILE_SETS: Item[] = [
  { id: 'jade', slot: 'tiles', name: 'Basic tiles, green backs', text: 'The set every parlour starts with.', rarity: 'common', price: 0, back: ['#1e7a4f', '#0f4a30'], face: IVORY, edge: IVORY_EDGE, pitch: 1 },
  { id: 'indigo', slot: 'tiles', name: 'Basic tiles, blue backs', text: 'The same plain set in blue.', rarity: 'common', price: 0, back: ['#2a5aa0', '#163766'], face: IVORY, edge: IVORY_EDGE, pitch: 1 },
  { id: 'amber', slot: 'tiles', name: 'Basic tiles, amber backs', text: 'The same plain set in amber.', rarity: 'common', price: 0, back: ['#b8791f', '#7a4c0c'], face: IVORY, edge: IVORY_EDGE, pitch: 1 },
  { id: 'classic-ivory', slot: 'tiles', name: 'Classic ivory tiles', text: 'Warm ivory faces on dark wooden backs.', rarity: 'common', price: 400, back: ['#6b4a2a', '#3d2814'], face: ['#fffaf0', '#f5e9cf', '#e6d4ab'], edge: ['#d2c096', '#a8946a'], pitch: 0.97 },
  { id: 'bamboo', slot: 'tiles', name: 'Traditional bamboo-backed tiles', text: 'Bone faces joined to split bamboo. They sound soft and low.', rarity: 'uncommon', price: 1500, back: ['#c9a25a', '#8f6a2c'], face: ['#fffcf2', '#f3ead4', '#e2d3b0'], edge: ['#d6c59a', '#ad9866'], pitch: 0.9 },
  { id: 'porcelain', slot: 'tiles', name: 'Porcelain tiles', text: 'White glazed faces with blue backs. They ring when they land.', rarity: 'uncommon', price: 4000, back: ['#2f5fa8', '#16356b'], face: ['#ffffff', '#f4f7fb', '#dfe6f0'], edge: ['#cdd6e4', '#9eabc2'], pitch: 1.12 },
  { id: 'jade-stone', slot: 'tiles', name: 'Jade tiles', text: 'Pale green faces on polished jade.', rarity: 'rare', price: 12000, back: ['#2fa37a', '#0d5b3f'], face: ['#f6fff8', '#e3f5e8', '#c4e3cf'], edge: ['#a9d2b9', '#6fa98a'], pitch: 1.05 },
  { id: 'obsidian', slot: 'tiles', name: 'Black obsidian tiles', text: 'Cool white faces on black volcanic glass.', rarity: 'rare', price: 20000, back: ['#2a2a30', '#0c0c10'], face: ['#fafafa', '#ececee', '#d2d2d8'], edge: ['#55555e', '#2a2a30'], pitch: 0.93 },
  { id: 'cherry', slot: 'tiles', name: 'Cherry blossom tiles', text: 'Soft pink, made for the spring festival.', rarity: 'epic', price: 45000, back: ['#e58aa6', '#b04f72'], face: ['#fffafb', '#ffeef2', '#f6d3dd'], edge: ['#eab7c6', '#c9879d'], pitch: 1.04 },
  { id: 'gold-trim', slot: 'tiles', name: 'Gold-trimmed tiles', text: 'Deep red backs with a gold line around every face.', rarity: 'epic', price: 80000, back: ['#7a1717', '#430a0a'], face: IVORY, edge: IVORY_EDGE, trim: '#d9b45a', pitch: 1 },
  { id: 'crystal', slot: 'tiles', name: 'Crystal tiles', text: 'Clear blue crystal that catches the lamp light.', rarity: 'epic', price: 150000, back: ['#9fd3e6', '#4c8fae'], face: ['#ffffff', '#eefaff', '#cfeaf5'], edge: ['#b9dcea', '#84b6cb'], glow: 'rgba(160, 220, 255, 0.4)', pitch: 1.2 },
  { id: 'dragon', slot: 'tiles', name: 'Imperial dragon tiles', text: 'Imperial red and gold. Made for an emperor, the seller says.', rarity: 'legendary', price: 400000, back: ['#b3161b', '#5c070a'], face: ['#fffaf0', '#f7ecd2', '#ecd9a8'], edge: ['#dcc27a', '#b0913c'], trim: '#f1c85a', pitch: 0.96 },
  { id: 'neon', slot: 'tiles', name: 'Futuristic neon tiles', text: 'Dark backs with a line of light around every tile.', rarity: 'legendary', price: 600000, back: ['#1b1040', '#0a0620'], face: ['#ffffff', '#f2f6ff', '#dde4fb'], edge: ['#3a2b7a', '#1b1040'], trim: '#3df2ff', glow: 'rgba(61, 242, 255, 0.55)', pitch: 1.15 },
  { id: 'sponsor-bamboo', slot: 'tiles', name: 'Golden Bamboo tiles', text: 'The house set of the Golden Bamboo Tile Company, with their gold line.', rarity: 'rare', price: 0, earned: { gift: 'Given by the Golden Bamboo Tile Company when you sign with them.' }, back: ['#d9a82a', '#8f6a12'], face: ['#fffdf2', '#f6eed2', '#e6d7a6'], edge: ['#d6c59a', '#ad9866'], trim: '#c9952a', pitch: 0.92 },
  { id: 'moon', slot: 'tiles', name: 'Moonlight tiles', text: 'Silver-white tiles, made for the Mid-Autumn Masters.', rarity: 'championship', price: 0, earned: { trophy: 'mid-autumn-masters' }, back: ['#39456b', '#141b33'], face: ['#ffffff', '#f3f5fb', '#dfe3f0'], edge: ['#c3c9dc', '#8e96b3'], trim: '#c9d2f0', glow: 'rgba(200, 212, 255, 0.4)', pitch: 1.1 },
  { id: 'nine-dragons', slot: 'tiles', name: 'Tiles of the Nine Dragons', text: 'The set the Old Master plays with. There is one other in the world.', rarity: 'championship', price: 0, earned: { achievement: 'hall-of-fame' }, back: ['#0f3b4a', '#041820'], face: ['#fffdf5', '#f3ecd6', '#dfd2a8'], edge: ['#d9b45a', '#7a5a14'], trim: '#d9b45a', glow: 'rgba(120, 220, 230, 0.4)', pitch: 0.95 },
  { id: 'championship', slot: 'tiles', name: 'Limited-edition championship tiles', text: 'Black and gold. Given only to the winner of a national title.', rarity: 'championship', price: 0, earned: { trophy: 'national-open' }, back: ['#1a1a20', '#000000'], face: IVORY, edge: ['#d9b45a', '#8a6a22'], trim: '#f1dc9c', glow: 'rgba(241, 220, 156, 0.4)', pitch: 1 },
];

const TABLES: Item[] = [
  { id: 'wood-green', slot: 'table', name: 'Wooden table, green cloth', text: 'A plain wooden table.', rarity: 'common', price: 0, felt: ['#17593c', '#0c3323'], rim: '#2a150c' },
  { id: 'wood-blue', slot: 'table', name: 'Wooden table, blue cloth', text: 'A plain wooden table.', rarity: 'common', price: 0, felt: ['#1d4a6b', '#0d2a40'], rim: '#2a150c' },
  { id: 'wood-red', slot: 'table', name: 'Wooden table, red cloth', text: 'A plain wooden table.', rarity: 'common', price: 0, felt: ['#6a2424', '#3a1010'], rim: '#2a150c' },
  { id: 'felt-green', slot: 'table', name: 'Traditional green felt table', text: 'Thick felt that quiets the tiles.', rarity: 'common', price: 600, felt: ['#1c6b47', '#0d3a27'], rim: '#3a2416' },
  { id: 'antique', slot: 'table', name: 'Antique Chinese table', text: 'Carved rosewood, a hundred years old.', rarity: 'uncommon', price: 3000, felt: ['#7a2a22', '#431410'], rim: '#4a1a12' },
  { id: 'minimalist', slot: 'table', name: 'Japanese minimalist table', text: 'Pale wood and a calm grey-green cloth.', rarity: 'uncommon', price: 6000, felt: ['#6b6a55', '#3d3c2f'], rim: '#c9b68a' },
  { id: 'leather', slot: 'table', name: 'Luxury leather table', text: 'A playing surface of soft brown leather.', rarity: 'rare', price: 15000, felt: ['#5a3a26', '#2c1b10'], rim: '#1c120c' },
  { id: 'marble', slot: 'table', name: 'Marble table', text: 'Grey stone with a white marble rim.', rarity: 'epic', price: 50000, felt: ['#5f6b73', '#30383e'], rim: '#e8e6e0' },
  { id: 'jade-table', slot: 'table', name: 'Jade table', text: 'A rim cut from one piece of jade.', rarity: 'epic', price: 120000, felt: ['#1f7a63', '#0b4034'], rim: '#8fd9b0' },
  { id: 'automatic', slot: 'table', name: 'Automatic Mahjong table', text: 'The newest machine table, in steel and teal.', rarity: 'legendary', price: 300000, felt: ['#124a5c', '#06242e'], rim: '#59636f' },
  { id: 'sponsor-table', slot: 'table', name: 'Jade Mountain signature table', text: 'Built for you by Jade Mountain Tables.', rarity: 'epic', price: 0, earned: { gift: 'Given by Jade Mountain Tables when you meet their goal.' }, felt: ['#22624f', '#0d332a'], rim: '#b9a16a' },
  { id: 'emperor-table', slot: 'table', name: "The Emperor's table", text: 'Imperial yellow silk on black lacquer.', rarity: 'championship', price: 0, earned: { trophy: 'emperors-table' }, felt: ['#b8912f', '#6b4f12'], rim: '#16110a' },
  { id: 'grandmaster-table', slot: 'table', name: 'Grandmaster championship table', text: 'The final table of the Grandmasters Championship. The winner takes it home.', rarity: 'championship', price: 0, earned: { trophy: 'grandmasters-championship' }, felt: ['#3a0e16', '#17040a'], rim: '#d9b45a' },
];

const EXTRAS: Item[] = [
  { id: 'chairs-folding', slot: 'chairs', name: 'Folding chairs', text: 'They came with the flat.', rarity: 'common', price: 0, colours: ['#8a8f98', '#5b6068'] },
  { id: 'chairs-wooden', slot: 'chairs', name: 'Traditional wooden chairs', text: 'Straight backs, made of elm.', rarity: 'common', price: 800, colours: ['#8a5a32', '#55341a'] },
  { id: 'chairs-leather', slot: 'chairs', name: 'Luxury leather chairs', text: 'Deep red leather with brass studs.', rarity: 'rare', price: 12000, colours: ['#8c2f2a', '#4a1512'] },

  { id: 'dealer-classic', slot: 'dealer', name: 'Brass dealer marker', text: 'The usual marker.', rarity: 'common', price: 0, colours: ['#ffe08a', '#e0a93a'], ink: '#3a2605' },
  { id: 'dealer-jade', slot: 'dealer', name: 'Jade dealer marker', text: 'A green stone disc.', rarity: 'uncommon', price: 2000, colours: ['#b8f0d2', '#3aa776'], ink: '#0c3323' },
  { id: 'dealer-dragon', slot: 'dealer', name: 'Dragon dealer marker', text: 'Red lacquer with a gold edge.', rarity: 'rare', price: 25000, colours: ['#e0483c', '#8c1610'], ink: '#ffe9b0' },

  { id: 'plate-plain', slot: 'nameplate', name: 'Plain nameplate', text: 'The usual nameplate.', rarity: 'common', price: 0 },
  { id: 'plate-brass', slot: 'nameplate', name: 'Brass nameplate', text: 'Your name on polished brass.', rarity: 'uncommon', price: 3000, colours: ['#7a5a1c', '#4a3410'], ink: '#f1dc9c' },
  { id: 'plate-lacquer', slot: 'nameplate', name: 'Red lacquer nameplate', text: 'Your name on red lacquer.', rarity: 'rare', price: 18000, colours: ['#8c1610', '#4d0a07'], ink: '#f1c85a' },
  { id: 'plate-gold', slot: 'nameplate', name: 'Personalised gold nameplate', text: 'Your name engraved on gold.', rarity: 'epic', price: 90000, colours: ['#f1dc9c', '#b8912f'], ink: '#3a2605' },

  { id: 'plate-lotus', slot: 'nameplate', name: 'Lotus Club nameplate', text: 'Your name in the colours of the Lotus Mahjong Club.', rarity: 'epic', price: 0, earned: { gift: 'Given by the Lotus Mahjong Club when you meet their goal.' }, colours: ['#b0527a', '#5e2340'], ink: '#ffe3ee' },

  { id: 'victory-classic', slot: 'victory', name: 'Gold light', text: 'The usual light when you win a hand.', rarity: 'common', price: 0, key: 'classic' },
  { id: 'victory-jade', slot: 'victory', name: 'Jade light', text: 'A green light when you win a hand.', rarity: 'uncommon', price: 5000, key: 'jade' },
  { id: 'victory-fireworks', slot: 'victory', name: 'Fireworks', text: 'Rings of sparks when you win a hand.', rarity: 'epic', price: 60000, key: 'fireworks' },
  { id: 'victory-dragon', slot: 'victory', name: 'Dragon fire', text: 'A burst of red and gold when you win a hand.', rarity: 'legendary', price: 250000, key: 'dragon' },
];

const PLAYER: Item[] = [
  ...[9, 10, 11, 12, 13, 14, 15, 16].map((k): Item => ({ id: `avatar-${k}`, slot: 'avatar', name: ['East', 'South', 'West', 'North', 'Red Dragon', 'Green Dragon', 'White Dragon', 'Fei'][k - 9], text: 'A starting avatar.', rarity: 'common', price: 0, avatar: k })),
  { id: 'avatar-17', slot: 'avatar', name: 'Plum blossom', text: 'The first flower tile.', rarity: 'uncommon', price: 2500, avatar: 17 },
  { id: 'avatar-21', slot: 'avatar', name: 'Spring', text: 'The first season tile.', rarity: 'uncommon', price: 2500, avatar: 21 },
  { id: 'avatar-25', slot: 'avatar', name: 'Cat', text: 'The cat tile.', rarity: 'uncommon', price: 2500, avatar: 25 },
  { id: 'avatar-27', slot: 'avatar', name: 'Rooster', text: 'The rooster tile.', rarity: 'uncommon', price: 2500, avatar: 27 },
  { id: 'avatar-29', slot: 'avatar', name: 'Zither', text: 'The first of the four arts.', rarity: 'uncommon', price: 2500, avatar: 29 },

  { id: 'frame-plain', slot: 'frame', name: 'No frame', text: 'Your avatar with no frame.', rarity: 'common', price: 0, key: 'plain' },
  { id: 'frame-bronze', slot: 'frame', name: 'Bronze frame', text: 'A bronze line around your avatar.', rarity: 'common', price: 1000, key: 'bronze' },
  { id: 'frame-jade', slot: 'frame', name: 'Jade frame', text: 'A jade line around your avatar.', rarity: 'rare', price: 10000, key: 'jade' },
  { id: 'frame-gold', slot: 'frame', name: 'Gold frame', text: 'A gold line around your avatar.', rarity: 'epic', price: 70000, key: 'gold' },
  { id: 'frame-champion', slot: 'frame', name: 'Champion frame', text: 'Gold with a red inner line, for tournament winners.', rarity: 'championship', price: 0, earned: { achievement: 'on-the-board' }, key: 'champion' },

  { id: 'frame-dragon', slot: 'frame', name: 'Dragon boat frame', text: 'Red and green, for the winner of the Dragon Boat Invitational.', rarity: 'championship', price: 0, earned: { trophy: 'dragon-boat-invitational' }, key: 'dragon' },
  { id: 'frame-silk', slot: 'frame', name: 'Silk Road frame', text: 'A frame of woven silver.', rarity: 'legendary', price: 0, earned: { gift: 'Given by Silk Road Apparel when you meet their goal.' }, key: 'silk' },

  { id: 'frame-hall', slot: 'frame', name: 'Hall of Fame frame', text: 'Laurel gold, for members of the Hall of Fame.', rarity: 'championship', price: 0, earned: { achievement: 'hall-of-fame' }, key: 'hall' },
  { id: 'title-hall', slot: 'title', name: 'Hall of Famer', text: 'For entering the Hall of Fame.', rarity: 'championship', price: 0, earned: { achievement: 'hall-of-fame' } },

  { id: 'title-newcomer', slot: 'title', name: 'Newcomer', text: 'Where everybody starts.', rarity: 'common', price: 0 },
  { id: 'title-regular', slot: 'title', name: 'Club Regular', text: 'For players who reach the rank Club Player.', rarity: 'uncommon', price: 0, earned: { rank: 3 } },
  { id: 'title-roller', slot: 'title', name: 'High Roller', text: 'A title for players with money to spend.', rarity: 'rare', price: 30000 },
  { id: 'title-professional', slot: 'title', name: 'The Professional', text: 'For players who reach the rank Professional.', rarity: 'rare', price: 0, earned: { rank: 6 } },
  { id: 'title-slayer', slot: 'title', name: 'Giant Slayer', text: 'For winning a game against a Master.', rarity: 'epic', price: 0, earned: { achievement: 'giant-slayer' } },
  { id: 'title-collector', slot: 'title', name: 'The Collector', text: 'For a large collection.', rarity: 'epic', price: 0, earned: { achievement: 'collector' } },
  { id: 'title-world', slot: 'title', name: 'World Champion', text: 'For winning the World Mahjong Championship.', rarity: 'championship', price: 0, earned: { trophy: 'world-championship' } },
  { id: 'title-legend', slot: 'title', name: 'Living Legend', text: 'For winning every major championship.', rarity: 'championship', price: 0, earned: { achievement: 'living-legend' } },

  { id: 'title-festival', slot: 'title', name: 'Festival Favourite', text: 'For winning the Lantern Festival Invitational.', rarity: 'rare', price: 0, earned: { trophy: 'lantern-invitational' } },
  ...([['sg', 'Pride of the Lion City'], ['kl', 'King of Kuala Lumpur'], ['bk', 'Lotus of Bangkok'], ['tp', 'Night Market Hero'], ['hk', 'Harbour Master'], ['se', 'Lantern of Seoul'], ['mo', 'High Roller of Macau'], ['sh', 'Lord of the Bund'], ['tk', 'Imperial Cup Holder'], ['lv', 'Desert Champion']] as const).map(([code, name]): Item => ({ id: `title-city-${code}`, slot: 'title', name, text: 'A title only the winner of the city event may carry.', rarity: 'championship', price: 0, earned: { trophy: `city-${code}` } })),

  { id: 'backdrop-plain', slot: 'backdrop', name: 'Plain paper', text: 'No background.', rarity: 'common', price: 0 },
  { id: 'backdrop-teahouse', slot: 'backdrop', name: 'Tea house', text: 'Warm amber.', rarity: 'common', price: 2000, colours: ['#f6e3ae', '#e2b866'], ink: '#5c120d' },
  { id: 'backdrop-jade', slot: 'backdrop', name: 'Jade garden', text: 'Cool green.', rarity: 'uncommon', price: 8000, colours: ['#cdeedd', '#7fc7a3'], ink: '#0c3323' },
  { id: 'backdrop-night', slot: 'backdrop', name: 'City at night', text: 'Deep blue with gold lettering.', rarity: 'rare', price: 30000, colours: ['#23406b', '#11213a'], ink: '#f1dc9c' },
  { id: 'backdrop-imperial', slot: 'backdrop', name: 'Imperial red', text: 'Red with gold lettering.', rarity: 'epic', price: 100000, colours: ['#8c1610', '#4d0a07'], ink: '#f1dc9c' },
  { id: 'backdrop-pearl', slot: 'backdrop', name: 'Grand Pearl', text: 'Pearl white with gold lettering.', rarity: 'epic', price: 0, earned: { gift: 'Given by Grand Pearl Hotels when you meet their goal.' }, colours: ['#fbf7ee', '#d9cfb8'], ink: '#7a5a1c' },
];

const SOUND: Item[] = [
  { id: 'win-gong', slot: 'winSound', name: 'Gong', text: 'The usual gong.', rarity: 'common', price: 0, key: 'gong' },
  { id: 'win-bells', slot: 'winSound', name: 'Temple bells', text: 'Three rising bells.', rarity: 'uncommon', price: 4000, key: 'bells' },
  { id: 'win-drums', slot: 'winSound', name: 'Festival drums', text: 'A drum roll and a last hard beat.', rarity: 'rare', price: 9000, key: 'drums' },

  { id: 'music-off', slot: 'music', name: 'No music', text: 'Only the tiles.', rarity: 'common', price: 0, key: 'off' },
  { id: 'music-garden', slot: 'music', name: 'Garden strings', text: 'Slow plucked strings, played quietly while you play.', rarity: 'uncommon', price: 6000, key: 'garden' },
  { id: 'music-night', slot: 'music', name: 'Night market', text: 'A quicker tune in a lower key.', rarity: 'rare', price: 14000, key: 'night' },

  { id: 'ambience-off', slot: 'ambience', name: 'A quiet room', text: 'No room sounds.', rarity: 'common', price: 0, key: 'off' },
  { id: 'ambience-rain', slot: 'ambience', name: 'Rain on the window', text: 'Steady rain outside while you play.', rarity: 'uncommon', price: 3000, key: 'rain' },
  { id: 'ambience-crickets', slot: 'ambience', name: 'Summer night', text: 'Crickets in the garden.', rarity: 'uncommon', price: 3000, key: 'crickets' },
];

const ROOMS: Item[] = [
  { id: 'room-apartment', slot: 'room', name: 'Small apartment', text: 'One room, one window, one table.', rarity: 'common', price: 0, key: 'street', wall: '#d9cdb4', floor: '#9a7b57', stake: 1, guests: 'community' },
  { id: 'room-traditional', slot: 'room', name: 'Traditional Mahjong room', text: 'Wooden panels and a window on the garden.', rarity: 'uncommon', price: 10000, key: 'garden', wall: '#c8a877', floor: '#6e4526', stake: 5, guests: 'local-club' },
  { id: 'room-lounge', slot: 'room', name: 'Private Mahjong lounge', text: 'Dark walls, soft lights and a view of the city.', rarity: 'rare', price: 50000, key: 'city', wall: '#5a2330', floor: '#3a2416', stake: 10, guests: 'lounge' },
  { id: 'room-penthouse', slot: 'room', name: 'Luxury penthouse', text: 'The top floor, above the lights.', rarity: 'epic', price: 250000, key: 'skyline', wall: '#e6e2da', floor: '#8c8f96', stake: 50, guests: 'hotel' },
  { id: 'room-mansion', slot: 'room', name: 'Private mansion', text: 'A games room that looks out over the hills.', rarity: 'legendary', price: 1000000, key: 'hills', wall: '#2f4a3c', floor: '#5a3a26', stake: 100, guests: 'members' },
  { id: 'room-club', slot: 'room', name: 'Grandmaster Mahjong club', text: 'A hall of red and gold where legends come to play.', rarity: 'legendary', price: 4000000, key: 'hall', wall: '#6b1d1d', floor: '#2a150c', stake: 250, guests: 'grandmaster' },
];

const DECOR: Item[] = [
  { id: 'decor-plant', slot: 'decor', name: 'Potted bamboo', text: 'A plant for the corner.', rarity: 'common', price: 500, key: 'plant' },
  { id: 'decor-dice', slot: 'decor', name: 'Custom dice', text: 'Red dice with gold pips, kept on the table.', rarity: 'common', price: 700, key: 'dice' },
  { id: 'decor-scroll', slot: 'decor', name: 'Calligraphy scroll', text: 'A hanging scroll with one character: luck.', rarity: 'common', price: 1200, key: 'scroll' },
  { id: 'decor-rack', slot: 'decor', name: 'Decorative tile racks', text: 'Carved racks, kept on the table.', rarity: 'uncommon', price: 1800, key: 'rack' },
  { id: 'decor-lantern', slot: 'decor', name: 'Paper lanterns', text: 'Two red lanterns for the ceiling.', rarity: 'uncommon', price: 2500, key: 'lantern' },
  { id: 'decor-rug', slot: 'decor', name: 'Woven rug', text: 'A red rug under the table.', rarity: 'uncommon', price: 4000, key: 'rug' },
  { id: 'decor-lamp', slot: 'decor', name: 'Standing lamp', text: 'Warm light beside the table.', rarity: 'uncommon', price: 6000, key: 'lamp' },
  { id: 'decor-painting', slot: 'decor', name: 'Mountain painting', text: 'Ink mountains in a dark frame.', rarity: 'rare', price: 9000, key: 'painting' },
  { id: 'decor-cabinet', slot: 'decor', name: 'Display cabinet', text: 'A glass cabinet. Your trophies move into it.', rarity: 'rare', price: 20000, key: 'cabinet' },
  { id: 'decor-aquarium', slot: 'decor', name: 'Aquarium', text: 'Goldfish, for good fortune.', rarity: 'epic', price: 35000, key: 'aquarium' },
  { id: 'decor-screen', slot: 'decor', name: 'Folding screen', text: 'A painted screen of four panels.', rarity: 'epic', price: 60000, key: 'screen' },
  { id: 'decor-lion', slot: 'decor', name: 'Jade lion', text: 'A guardian lion carved from jade.', rarity: 'legendary', price: 200000, key: 'lion' },
];

export const CATALOGUE: Item[] = [...TILE_SETS, ...TABLES, ...EXTRAS, ...PLAYER, ...SOUND, ...ROOMS, ...DECOR];

/** The item a new career uses for each slot. */
export const DEFAULT_ITEM: Record<Exclude<Slot, 'decor'>, string> = {
  tiles: 'jade',
  table: 'wood-green',
  chairs: 'chairs-folding',
  dealer: 'dealer-classic',
  nameplate: 'plate-plain',
  victory: 'victory-classic',
  avatar: 'avatar-9',
  frame: 'frame-plain',
  title: 'title-newcomer',
  backdrop: 'backdrop-plain',
  winSound: 'win-gong',
  music: 'music-off',
  ambience: 'ambience-off',
  room: 'room-apartment',
};

/** A career that has bought this many items earns the Collector achievement. */
export const COLLECTOR_ITEMS = 20;
