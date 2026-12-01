import assert from "node:assert/strict";
import test from "node:test";
import { animateScrollTo } from "../src/lib/scroll.js";

function browserStub({ start = 0, reducedMotion = false } = {}) {
  let nextId = 0;
  const frames = new Map();
  const browser = {
    scrollY: start,
    innerHeight: 500,
    document: { documentElement: { scrollHeight: 2500 } },
    performance: { now: () => 0 },
    matchMedia: () => ({ matches: reducedMotion }),
    scrollTo: ({ top }) => { browser.scrollY = top; },
    requestAnimationFrame: (callback) => {
      const id = ++nextId;
      frames.set(id, callback);
      return id;
    },
    cancelAnimationFrame: (id) => frames.delete(id),
  };
  const tick = (time) => {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach((callback) => callback(time));
  };
  return { browser, tick, frames };
}

test("scroll animation updates progress while moving down and back up", () => {
  const { browser, tick } = browserStub();
  const updates = [];
  animateScrollTo(1500, () => updates.push(browser.scrollY), browser);
  tick(200);
  tick(400);
  tick(800);
  assert.ok(updates[0] > 0 && updates[0] < updates[1]);
  assert.equal(updates[2], 1500);

  animateScrollTo(0, () => updates.push(browser.scrollY), browser);
  tick(400);
  assert.ok(browser.scrollY > 0 && browser.scrollY < 1500);
  tick(800);
  assert.equal(browser.scrollY, 0);
});

test("scroll animation clamps destinations and supports cancellation", () => {
  const { browser, tick, frames } = browserStub();
  const cancel = animateScrollTo(9000, () => {}, browser);
  tick(400);
  assert.ok(browser.scrollY > 0 && browser.scrollY < 2000);
  cancel();
  assert.equal(frames.size, 0);
  const position = browser.scrollY;
  tick(800);
  assert.equal(browser.scrollY, position);
  animateScrollTo(9000, () => {}, browser);
  tick(800);
  assert.equal(browser.scrollY, 2000);
});

test("reduced motion moves immediately and updates the indicator", () => {
  const { browser, frames } = browserStub({ reducedMotion: true });
  let updated = false;
  animateScrollTo(800, () => { updated = true; }, browser);
  assert.equal(browser.scrollY, 800);
  assert.equal(updated, true);
  assert.equal(frames.size, 0);
});
