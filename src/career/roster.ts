/**
 * The named computer players of career mode. The same people turn up at venues and in tournaments,
 * and each career keeps its own record against them.
 *
 * Each line is: name, home, skill level, style. The ids are made from the list order within a home,
 * so add new players at the end of a home's list and never reorder the lists.
 */
import { skillRank, type Personality, type Skill, type Style } from '../engine/personalities';
import { LEGENDS } from './endgameData';

export interface RosterPlayer extends Personality {
  id: string;
  name: string;
  home: string;
  /** The tile face used as this player's avatar. */
  avatar: number;
}

type Line = [name: string, skill: Skill, style: Style];

const BY_HOME: Record<string, { code: string; players: Line[] }> = {
  Singapore: {
    code: 'sg',
    players: [
      ['Auntie Mei', 'novice', 'balanced'],
      ['Uncle Wong', 'novice', 'opportunist'],
      ['Ah Seng', 'novice', 'aggressor'],
      ['Madam Lim', 'casual', 'traditionalist'],
      ['Mr Tan', 'casual', 'defender'],
      ['Siew Ling', 'skilled', 'opportunist'],
      ['Vincent Koh', 'skilled', 'aggressor'],
      ['Grace Chua', 'expert', 'strategist'],
      ['Desmond Ong', 'casual', 'riskTaker'],
      ['Jasmine Teo', 'skilled', 'defender'],
    ],
  },
  'Kuala Lumpur': {
    code: 'kl',
    players: [
      ['Datin Rose', 'skilled', 'traditionalist'],
      ['Faizal Rahman', 'novice', 'balanced'],
      ['Mei Yee', 'casual', 'aggressor'],
      ['Uncle Raju', 'casual', 'opportunist'],
      ['Tan Sri Lau', 'expert', 'riskTaker'],
      ['Nurul Aina', 'skilled', 'strategist'],
      ['Chong Wei Han', 'expert', 'defender'],
      ['Puan Zainab', 'novice', 'traditionalist'],
      ['Jason Yap', 'skilled', 'aggressor'],
    ],
  },
  'Hong Kong': {
    code: 'hk',
    players: [
      ['Lady Cheung', 'expert', 'traditionalist'],
      ['Raymond Ho', 'expert', 'aggressor'],
      ['Master Fong', 'master', 'grandmaster'],
      ['Kitty Lam', 'skilled', 'opportunist'],
      ['Brother Kwan', 'casual', 'aggressor'],
      ['Winnie Tsang', 'skilled', 'defender'],
      ['Sir Leung', 'master', 'strategist'],
      ['Ah Fai', 'novice', 'riskTaker'],
      ['Carmen Yiu', 'expert', 'opportunist'],
    ],
  },
  Taipei: {
    code: 'tp',
    players: [
      ['Chen Yu-ting', 'skilled', 'strategist'],
      ['Lin Mei-hua', 'expert', 'defender'],
      ['Old Hsu', 'casual', 'traditionalist'],
      ['Wu Chia-hao', 'skilled', 'aggressor'],
      ['Teacher Tsai', 'master', 'defender'],
      ['Huang Shu-fen', 'casual', 'opportunist'],
      ['Liu Kuan-yu', 'expert', 'riskTaker'],
      ['Ah Bao', 'novice', 'aggressor'],
    ],
  },
  Tokyo: {
    code: 'tk',
    players: [
      ['Kenji Mori', 'skilled', 'defender'],
      ['Aiko Tanaka', 'expert', 'strategist'],
      ['Hiroshi Sato', 'master', 'defender'],
      ['Yuki Nakamura', 'skilled', 'riskTaker'],
      ['Old Man Ito', 'casual', 'traditionalist'],
      ['Rin Kobayashi', 'expert', 'aggressor'],
      ['Daichi Yamamoto', 'casual', 'aggressor'],
      ['Sensei Watanabe', 'master', 'grandmaster'],
    ],
  },
  Macau: {
    code: 'mo',
    players: [
      ['Madame Wu', 'master', 'riskTaker'],
      ['The Professor', 'master', 'strategist'],
      ['Lucky Chan', 'skilled', 'riskTaker'],
      ['Sofia Pereira', 'expert', 'opportunist'],
      ['Big Brother Lok', 'expert', 'aggressor'],
      ['Miguel Sou', 'casual', 'riskTaker'],
      ['Golden Lily', 'master', 'opportunist'],
      ['Ah Keong', 'novice', 'opportunist'],
    ],
  },
  Bangkok: {
    code: 'bk',
    players: [
      ['Khun Somchai', 'skilled', 'traditionalist'],
      ['Ploy Srisai', 'expert', 'strategist'],
      ['Uncle Prasert', 'casual', 'defender'],
      ['Nong Fah', 'novice', 'balanced'],
      ['Anan Chaiyo', 'skilled', 'opportunist'],
      ['Madam Suda', 'expert', 'defender'],
      ['Tawan K.', 'casual', 'aggressor'],
      ['Ajarn Wichai', 'master', 'traditionalist'],
    ],
  },
  Seoul: {
    code: 'se',
    players: [
      ['Park Ji-ho', 'skilled', 'aggressor'],
      ['Kim Soo-ah', 'expert', 'defender'],
      ['Grandma Choi', 'casual', 'traditionalist'],
      ['Lee Min-jae', 'expert', 'strategist'],
      ['Han Seo-yeon', 'skilled', 'strategist'],
      ['Mr Jung', 'novice', 'defender'],
      ['Yoon Tae-yang', 'master', 'aggressor'],
      ['Song Ha-eun', 'casual', 'opportunist'],
    ],
  },
  Shanghai: {
    code: 'sh',
    players: [
      ['Old Dragon Lee', 'master', 'grandmaster'],
      ['Zhang Wei', 'expert', 'aggressor'],
      ['Madam Xu', 'master', 'traditionalist'],
      ['Little Phoenix', 'skilled', 'riskTaker'],
      ['Wang Fang', 'expert', 'opportunist'],
      ['Uncle Zhou', 'casual', 'defender'],
      ['Sun Lei', 'skilled', 'defender'],
      ['Granny Qian', 'master', 'defender'],
      ['Xiao Ming', 'novice', 'aggressor'],
    ],
  },
  'Las Vegas': {
    code: 'lv',
    players: [
      ['Frankie Lo', 'skilled', 'riskTaker'],
      ['Diamond Dee', 'expert', 'riskTaker'],
      ['Tony Marino', 'casual', 'aggressor'],
      ['Ms Nakashima', 'master', 'strategist'],
      ['Cowboy Chen', 'skilled', 'aggressor'],
      ['Ruth Goldberg', 'expert', 'defender'],
      ['Eddie Park', 'casual', 'opportunist'],
      ['The Count', 'master', 'opportunist'],
    ],
  },
};

const AVATAR_KINDS = [9, 10, 11, 12, 13, 14, 15, 16];

export const ROSTER: RosterPlayer[] = Object.entries(BY_HOME).flatMap(([home, { code, players }]) =>
  players.map(([name, skill, style], i) => ({ id: `${code}${i + 1}`, name, home, skill, style, avatar: AVATAR_KINDS[(i + code.charCodeAt(1)) % AVATAR_KINDS.length] })),
);

/** The legends are not in the roster: they play no tournaments and have no world ranking. They can still be looked up by id. */
export const LEGEND_PLAYERS: RosterPlayer[] = LEGENDS.map((l) => ({ id: l.id, name: l.name, home: l.home, skill: 'master', style: l.style, avatar: l.avatar }));

const BY_ID = new Map([...ROSTER, ...LEGEND_PLAYERS].map((p) => [p.id, p]));
const BY_NAME = new Map(ROSTER.map((p) => [p.name, p]));

export const rosterPlayer = (id: string): RosterPlayer | undefined => BY_ID.get(id);

/** Looks a player up by name. Throws for a name that is not in the roster, so a typing mistake in the settings is found by the tests. */
export function rosterByName(name: string): RosterPlayer {
  const p = BY_NAME.get(name);
  if (!p) throw new Error(`No roster player is called ${name}`);
  return p;
}

/** The roster from the weakest level to the strongest. Players of one level keep their list order. */
export const rosterBySkill = (): RosterPlayer[] => [...ROSTER].sort((a, b) => skillRank(a.skill) - skillRank(b.skill));
