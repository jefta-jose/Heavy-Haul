// The daily reward: a one-time 7-day calendar (user, 2026-12-10). Each new day the garage opens pays the next
// step of STREAK_COINS; after seven rewarded days it never pays again. A missed day does not reset it, and a day
// already paid pays nothing more that day. Saved as hh_streak: { last: 'YYYY-MM-DD', day: rewarded days, 0 to 7 }.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStreak, dayKey } from '../src/game/streak.js';
import { STREAK_COINS } from '../src/game-config.js';

// a tiny in-memory localStorage stand-in
function memStore() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}
// a controllable "today": day 0 is 1 Jan 2026, then one day per step
const dayAt = n => dayKey(new Date(2026, 0, 1 + n));

test('the seven steps are paid once each, then the calendar is finished for good', () => {
  const store = memStore();
  let n = 0;
  const streak = createStreak(store, () => dayAt(n));
  const paid = [];
  for (; n < STREAK_COINS.length; n++) {
    const d = streak.due();
    assert.equal(d.day, n + 1, `day ${n + 1} is due in order`);
    assert.equal(d.coins, STREAK_COINS[n]);
    paid.push(streak.claim());
  }
  assert.deepEqual(paid, STREAK_COINS);
  // every later day has nothing, however long the player keeps coming back
  for (; n < 30; n++) {
    assert.equal(streak.due(), null, `day ${n + 1} must not pay again`);
    assert.equal(streak.claim(), 0);
  }
});

test('the calendar is worth 9,400 coins in total', () => {
  assert.equal(STREAK_COINS.reduce((a, b) => a + b, 0), 9400);
});

test('a day already paid pays nothing more that day', () => {
  const store = memStore();
  const streak = createStreak(store, () => dayAt(0));
  assert.equal(streak.claim(), STREAK_COINS[0]);
  assert.equal(streak.claim(), 0, 'a second claim the same day gives nothing');
  assert.equal(streak.due(), null, 'and nothing is on offer until tomorrow');
});

test('missing days does not reset the count: the next login pays the next step', () => {
  const store = memStore();
  let n = 0;
  const streak = createStreak(store, () => dayAt(n));
  assert.equal(streak.claim(), STREAK_COINS[0]);
  n = 5;   // a five-day gap
  assert.equal(streak.due()?.day, 2, 'it carries on at day 2, not back at day 1');
  assert.equal(streak.claim(), STREAK_COINS[1]);
  n = 40;
  assert.equal(streak.due()?.day, 3);
});

test('a save already at day 7 is finished and cannot be farmed', () => {
  const store = memStore();
  store.setItem('hh_streak', JSON.stringify({ last: dayAt(0), day: 7 }));
  const streak = createStreak(store, () => dayAt(1));
  assert.equal(streak.due(), null);
  assert.equal(streak.claim(), 0);
});

test('a corrupt or out-of-range saved count is clamped, never negative or past seven', () => {
  for (const saved of [{ day: 99 }, { day: -4 }, { day: 'x' }, { day: 3.9 }]) {
    const store = memStore();
    store.setItem('hh_streak', JSON.stringify({ last: null, ...saved }));
    const due = createStreak(store, () => dayAt(0)).due();
    if (saved.day === 3.9) assert.equal(due?.day, 4, 'a fractional count floors to 3, so the next is 4');
    else if (saved.day === 'x' || saved.day === -4) assert.equal(due?.day, 1);
    else assert.equal(due, null, 'a count at or past seven is finished');
  }
});

test('the saved state survives a reload', () => {
  const store = memStore();
  let n = 0;
  createStreak(store, () => dayAt(n)).claim();
  n = 1;
  assert.equal(createStreak(store, () => dayAt(n)).due()?.day, 2);
});
