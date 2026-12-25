/**
 * The kinds of computer player.
 *
 * A computer player is a skill level plus a playing style, for example an Expert Defender.
 * - The skill level says how well it plays: how often it slips, and how much of the table it reads.
 * - The style says what it likes to do: claim tiles quickly, stay safe, wait for a big hand, and so on.
 *
 * Every number the computer players use is in this file. To add a level or a style, add an entry to
 * SKILL_PROFILES or STYLE_PROFILES and its name to the list above it. Nothing else needs to change.
 *
 * No level and no style ever sees hidden tiles or changes the draw. They differ only in their decisions.
 */

// ------------------------------------------------------------------ skill levels

export type Skill = 'novice' | 'casual' | 'skilled' | 'expert' | 'master';

/** From weakest to strongest. */
export const SKILLS: Skill[] = ['novice', 'casual', 'skilled', 'expert', 'master'];

export interface SkillProfile {
  label: string;
  blurb: string;
  /** Chance of throwing a tile picked at random. */
  blunder: number;
  /** Chance of settling for the second-best discard. */
  secondBest: number;
  /** Random amount added to the worth of each discard, so close choices are mixed up. */
  noise: number;
  /** Looks at which tiles would improve the hand, not only at how far the hand is from winning. */
  efficiency: boolean;
  /** Counts the discards and sets on the table when working out which tiles are still live. */
  countsTable: boolean;
  /** How much weight the danger of a discard gets. 0 ignores it, 1 is full weight. */
  safety: number;
  /** Checks that a claim really helps and that the hand can still reach the minimum tai. */
  carefulClaims: boolean;
}

export const SKILL_PROFILES: Record<Skill, SkillProfile> = {
  novice: {
    label: 'Novice',
    blurb: 'Knows the rules. Often throws the wrong tile and claims almost anything.',
    blunder: 0.22,
    secondBest: 0,
    noise: 30,
    efficiency: false,
    countsTable: false,
    safety: 0,
    carefulClaims: false,
  },
  casual: {
    label: 'Casual',
    blurb: 'Builds a sensible hand, but slips now and then.',
    blunder: 0.1,
    secondBest: 0.3,
    noise: 0,
    efficiency: true,
    countsTable: false,
    safety: 0,
    carefulClaims: true,
  },
  skilled: {
    label: 'Skilled',
    blurb: 'Plays the hand well. Does not follow what the others are doing.',
    blunder: 0.03,
    secondBest: 0.2,
    noise: 0,
    efficiency: true,
    countsTable: false,
    safety: 0,
    carefulClaims: true,
  },
  expert: {
    label: 'Expert',
    blurb: 'Counts the tiles on the table and rarely makes a mistake.',
    blunder: 0,
    secondBest: 0.08,
    noise: 0,
    efficiency: true,
    countsTable: true,
    safety: 0,
    carefulClaims: true,
  },
  master: {
    label: 'Master',
    blurb: 'Counts every tile, makes no slips, and avoids feeding a player who is close to winning.',
    blunder: 0,
    secondBest: 0,
    noise: 0,
    efficiency: true,
    countsTable: true,
    safety: 1,
    carefulClaims: true,
  },
};

export const SKILL_LABEL: Record<Skill, string> = Object.fromEntries(SKILLS.map((s) => [s, SKILL_PROFILES[s].label])) as Record<Skill, string>;

// ------------------------------------------------------------------ playing styles

export type Style = 'balanced' | 'aggressor' | 'defender' | 'traditionalist' | 'strategist' | 'riskTaker' | 'opportunist' | 'grandmaster';

export const STYLES: Style[] = ['balanced', 'aggressor', 'defender', 'traditionalist', 'strategist', 'riskTaker', 'opportunist', 'grandmaster'];

export interface StyleProfile {
  label: string;
  blurb: string;
  /**
   * How readily the player claims a discard.
   * 1 = claims whenever it does not set the hand back. 0 = claims when it brings the hand closer.
   * -1 = claims only sets that score, and otherwise keeps the hand closed.
   */
  claims: -1 | 0 | 1;
  /** Whether the player claims chows at all. */
  chows: boolean;
  /** Extra tai the player is willing to hope for when opening the hand. Higher means it opens more freely. */
  taiHope: number;
  /** Multiplies the weight the skill level gives to the danger of a discard. */
  safety: number;
  /** The least weight danger gets, even at a skill level that would ignore it. */
  safetyFloor: number;
  /** Keeps playing safe when its own hand is one tile from ready or ready. */
  safeWhenClose: boolean;
  /** Multiplies how firmly the player holds on to honours that score. */
  honours: number;
  /** Declares every kong it can, for the extra tai. */
  kongHappy: boolean;
  /** Switches between two other styles with the state of the table. */
  adapts?: { whenThreatened: Style; otherwise: Style };
}

export const STYLE_PROFILES: Record<Style, StyleProfile> = {
  balanced: {
    label: 'All-rounder',
    blurb: 'No strong habits.',
    claims: 0,
    chows: true,
    taiHope: 2,
    safety: 1,
    safetyFloor: 0,
    safeWhenClose: false,
    honours: 1,
    kongHappy: false,
  },
  aggressor: {
    label: 'Aggressor',
    blurb: 'Wants a fast win. Claims early and does not worry about what is thrown.',
    claims: 1,
    chows: true,
    taiHope: 3,
    safety: 0,
    safetyFloor: 0,
    safeWhenClose: false,
    honours: 0.6,
    kongHappy: false,
  },
  defender: {
    label: 'Defender',
    blurb: 'Avoids dangerous discards, even when it costs a little speed.',
    claims: 0,
    chows: true,
    taiHope: 2,
    safety: 2.5,
    safetyFloor: 0.5,
    safeWhenClose: true,
    honours: 1,
    kongHappy: false,
  },
  traditionalist: {
    label: 'Traditionalist',
    blurb: 'Likes a closed hand. Takes a pong, almost never a chow.',
    claims: -1,
    chows: false,
    taiHope: 1,
    safety: 1,
    safetyFloor: 0,
    safeWhenClose: false,
    honours: 1.3,
    kongHappy: false,
  },
  strategist: {
    label: 'Strategist',
    blurb: 'Pushes while the table is quiet and turns careful when someone looks close.',
    claims: 0,
    chows: true,
    taiHope: 2,
    safety: 1,
    safetyFloor: 0,
    safeWhenClose: false,
    honours: 1,
    kongHappy: false,
    adapts: { whenThreatened: 'defender', otherwise: 'aggressor' },
  },
  riskTaker: {
    label: 'Risk Taker',
    blurb: 'Waits for the big hand: holds honours, declares kongs, keeps the hand closed.',
    claims: -1,
    chows: false,
    taiHope: 1,
    safety: 0.3,
    safetyFloor: 0,
    safeWhenClose: false,
    honours: 2,
    kongHappy: true,
  },
  opportunist: {
    label: 'Opportunist',
    blurb: 'Takes whatever the table offers, as long as it does not hurt the hand.',
    claims: 1,
    chows: true,
    taiHope: 2,
    safety: 1,
    safetyFloor: 0,
    safeWhenClose: false,
    honours: 1,
    kongHappy: true,
  },
  grandmaster: {
    label: 'Grandmaster',
    blurb: 'Attacks and defends in balance, and keeps defending when close to winning.',
    claims: 0,
    chows: true,
    taiHope: 2,
    safety: 1.3,
    safetyFloor: 0.5,
    safeWhenClose: true,
    honours: 1.1,
    kongHappy: false,
  },
};

export const STYLE_LABEL: Record<Style, string> = Object.fromEntries(STYLES.map((s) => [s, STYLE_PROFILES[s].label])) as Record<Style, string>;

// ------------------------------------------------------------------ personalities

/** One kind of computer player. */
export interface Personality {
  skill: Skill;
  style: Style;
}

/** For example "Expert Defender". A player with no strong habits is named by the skill alone. */
export const personalityLabel = (p: Personality): string => (p.style === 'balanced' ? SKILL_LABEL[p.skill] : `${SKILL_LABEL[p.skill]} ${STYLE_LABEL[p.style]}`);

/** A number from 1 for the weakest level upwards, for comparing players. */
export const skillRank = (skill: Skill): number => SKILLS.indexOf(skill) + 1;
