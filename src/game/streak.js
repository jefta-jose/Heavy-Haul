// The daily reward: the first time the garage opens on a new day the player gets the next step of STREAK_COINS (day 1 to 7).
// It is a one-time calendar, not a loop: seven rewarded days in total (9,400 coins), then it never pays again (user,
// 2026-12-10). Missing a day does not reset it; the next day the player logs in pays the next step, and a day already paid
// pays nothing more that day.
// Saved on this device and in the cloud save (hh_streak: { last: 'YYYY-MM-DD', day: rewarded days so far, 0 to 7 }).
import { STREAK_COINS } from '../game-config.js';

const KEY = 'hh_streak';
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const clampDay = n => Math.max(0, Math.min(STREAK_COINS.length, Math.floor(Number(n)) || 0));

export function createStreak(store = typeof localStorage === 'undefined' ? null : localStorage, today = () => dayKey()) {
  let state = { last: null, day: 0 };
  try { const s = JSON.parse(store?.getItem(KEY)); if (s) state = { last: s.last ?? null, day: clampDay(s.day) }; } catch (e) {}
  return {
    // the next reward if today's has not been taken and the calendar is not finished:
    // { day (1 to 7), coins, days: STREAK_COINS } or null
    due() {
      const now = today(); if (state.last === now || state.day >= STREAK_COINS.length) return null;
      const day = state.day + 1;
      return { day, coins: STREAK_COINS[day - 1], days: STREAK_COINS };
    },
    // takes today's reward; returns the coins to add (0 if there was nothing to take)
    claim() {
      const d = this.due(); if (!d) return 0;
      state = { last: today(), day: d.day };
      try { store?.setItem(KEY, JSON.stringify(state)); } catch (e) {}
      return d.coins;
    },
  };
}
