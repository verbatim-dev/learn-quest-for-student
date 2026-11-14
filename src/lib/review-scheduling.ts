export const REVIEW_DAY_MS = 24 * 60 * 60 * 1000;

export type ReviewSchedule = {
  interval: number;
  dueAt: number;
  attempts: number;
  hits: number;
};

/** Move a reviewed card forward on success and bring a missed card back tomorrow. */
export function scheduleReviewCard<T extends ReviewSchedule>(
  item: T,
  correct: boolean,
  now: number,
): T & { retire: boolean } {
  const interval = correct ? Math.min(30, Math.max(1, item.interval * 2)) : 1;
  return {
    ...item,
    interval,
    dueAt: now + interval * REVIEW_DAY_MS,
    attempts: item.attempts + 1,
    hits: item.hits + (correct ? 1 : 0),
    retire: correct && item.interval >= 21,
  };
}