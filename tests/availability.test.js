import assert from "node:assert/strict";
import test from "node:test";
import { isArrivalUnavailable, isDepartureUnavailable } from "../src/lib/availability.js";

const availability = {
  bookings: [{ check_in: "2026-07-10", check_out: "2026-07-15" }],
  blockedDates: [{ start_date: "2026-07-20", end_date: "2026-07-23" }],
};

test("arrival dates inside booked and blocked ranges are unavailable", () => {
  assert.equal(isArrivalUnavailable("2026-07-12", availability), true);
  assert.equal(isArrivalUnavailable("2026-07-21", availability), true);
});

test("same-day guest turnover is allowed at a reservation checkout", () => {
  assert.equal(isArrivalUnavailable("2026-07-15", availability), false);
  assert.equal(isDepartureUnavailable("2026-07-09", "2026-07-10", availability), false);
});

test("departure dates cannot span booked or blocked nights", () => {
  assert.equal(isDepartureUnavailable("2026-07-09", "2026-07-11", availability), true);
  assert.equal(isDepartureUnavailable("2026-07-19", "2026-07-22", availability), true);
  assert.equal(isDepartureUnavailable("2026-07-16", "2026-07-18", availability), false);
});
