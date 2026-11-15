import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { REVIEW_DAY_MS, scheduleReviewCard } from "./review-scheduling";

const card = { interval: 1, dueAt: 0, attempts: 2, hits: 1 };

describe("spaced review scheduling", () => {
  it("schedules a correct answer at twice the interval", () => {
    const result = scheduleReviewCard(card, true, 1000);
    assert.equal(result.interval, 2);
    assert.equal(result.dueAt, 1000 + 2 * REVIEW_DAY_MS);
    assert.equal(result.attempts, 3);
    assert.equal(result.hits, 2);
    assert.equal(result.retire, false);
  });

  it("brings a missed answer back after one day", () => {
    const result = scheduleReviewCard(card, false, 1000);
    assert.equal(result.interval, 1);
    assert.equal(result.dueAt, 1000 + REVIEW_DAY_MS);
    assert.equal(result.hits, 1);
  });

  it("caps successful intervals at 30 days and retires mature cards", () => {
    const result = scheduleReviewCard({ ...card, interval: 30 }, true, 1000);
    assert.equal(result.interval, 30);
    assert.equal(result.retire, true);
  });
});