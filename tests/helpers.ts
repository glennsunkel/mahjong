import type { Career } from '../src/career/career';
import { DAILY_CHALLENGES, WEEKLY_CHALLENGES } from '../src/career/world';

/**
 * Marks every challenge of the career's first day and week as already paid.
 * Tests that check exact amounts of money and reputation use it, so challenge rewards do not get in the way.
 */
export function withoutChallenges(c: Career): Career {
  for (const d of [...DAILY_CHALLENGES, ...WEEKLY_CHALLENGES]) c.challenges.paid.push(`${c.challenges.day}:${d.id}`, `${c.challenges.week}:${d.id}`);
  return c;
}
