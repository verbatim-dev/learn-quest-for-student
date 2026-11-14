import { describe, expect, it } from "bun:test";
import { REVIEW_DAY_MS, scheduleReviewCard } from "./review-scheduling";

const card = { interval: 1, dueAt: 0, attempts: 2, hits: 1 };

describe("spaced review scheduling", () => {
  it("schedules a correct answer at twice the interval", () => {
    const result = scheduleReviewCard(card, true, 1000);
    expect(result.interval).toBe(2);
    expect(result.dueAt).toBe(1000 + 2 * REVIEW_DAY_MS);
    expect(result.attempts).toBe(3);
    expect(result.hits).toBe(2);
    expect(result.retire).toBe(false);
  });

  it("brings a missed answer back after one day", () => {
    const result = scheduleReviewCard(card, false, 1000);
    expect(result.interval).toBe(1);
    expect(result.dueAt).toBe(1000 + REVIEW_DAY_MS);
    expect(result.hits).toBe(1);
  });

  it("caps successful intervals at 30 days and retires mature cards", () => {
    const result = scheduleReviewCard({ ...card, interval: 30 }, true, 1000);
    expect(result.interval).toBe(30);
    expect(result.retire).toBe(true);
  });
});