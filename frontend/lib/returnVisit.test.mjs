import test from "node:test";
import assert from "node:assert/strict";
import { confirmPaperPages, tryOnePageToday, mergePlans, addReadingTime, getPlan, goalAdvice, returnAfter, setPageGoal, streakKey, takeCelebration } from "./returnVisit.ts";

const day = 86400000;

test("a return requires ten complete days and is recorded only once", () => {
  const storage = new Map();
  const browser = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  };
  assert.equal(returnAfter(browser, day), 0);
  assert.equal(returnAfter(browser, 11 * day - 1), 0);
  assert.equal(returnAfter(browser, 21 * day - 1), 10);
  assert.equal(returnAfter(browser, 21 * day - 1), 0);
  assert.equal(returnAfter(browser, 43 * day - 1), 22);
});

test("bad timestamps and blocked storage do not interrupt reading", () => {
  for (const value of ["bad", "", "-1", "Infinity", String(20 * day)]) {
    assert.equal(returnAfter({ getItem: () => value, setItem() {} }, 15 * day), 0);
  }
  assert.equal(returnAfter({ getItem() { throw Error(); } }, day), 0);
});

function history() {
  const saved = new Map();
  return {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  };
}

const date = (d) => new Date(2026, 11, d, 12);

test("active time adds across sessions and rewards only once per streak", () => {
  const store = history();
  for (let d = 1; d <= 6; d++) {
    addReadingTime(store, date(d), 30, "ch1:1");
    addReadingTime(store, date(d), 30, "ch1:1");
    assert.equal(takeCelebration(store, date(d)), 0);
  }
  addReadingTime(store, date(7), 29, "ch1:1");
  assert.equal(takeCelebration(store, date(7)), 0);
  addReadingTime(store, date(7), 1, "ch1:1");
  assert.equal(takeCelebration(store, date(7)), 7);
  assert.equal(takeCelebration(store, date(7)), 0);
  addReadingTime(store, date(8), 30, "ch1:1");
  assert.equal(takeCelebration(store, date(8)), 0);
  for (let d = 10; d <= 16; d++) addReadingTime(store, date(d), 30, "ch1:1");
  assert.equal(takeCelebration(store, date(17)), 7);
});

test("incomplete days and long absences break the streak", () => {
  const store = history();
  for (let d = 1; d <= 7; d++) addReadingTime(store, date(d), d === 4 ? 2 : 30, "ch1:1");
  assert.equal(takeCelebration(store, date(7)), 0);
  for (let d = 8; d <= 11; d++) addReadingTime(store, date(d), 30, "ch1:1");
  assert.equal(takeCelebration(store, date(21)), 0);
});

test("a week with no credited pages offers one page today without changing the regular goal", () => {
  const store = history();
  setPageGoal(store, date(1), 10);
  for (let d = 1; d <= 7; d++) {
    for (let p = 1; p <= 10; p++) addReadingTime(store, date(d), 30, "sample:1:" + p);
  }
  for (let d = 8; d <= 14; d++) {
    addReadingTime(store, date(d), 5, "sample:1:1");
    assert.equal(getPlan(store, date(d)).returning, false);
  }
  const comeback = getPlan(store, date(15));
  assert.equal(comeback.returning, true);
  assert.equal(comeback.goal, 10);
  assert.equal(tryOnePageToday(store, date(15)), true);
  assert.equal(getPlan(store, date(15)).goal, 1);
  assert.equal(getPlan(store, date(15)).nextGoal, 10);
  addReadingTime(store, date(15), 30, "sample:1:1");
  assert.equal(getPlan(store, date(15)).count, 1);
  assert.equal(getPlan(store, date(15)).returning, false);
  assert.equal(getPlan(store, date(16)).goal, 10);
});

test("a new reader or a page read during the break does not trigger a restart", () => {
  const store = history();
  assert.equal(getPlan(store, date(1)).returning, false);
  addReadingTime(store, date(1), 30, "sample:1:1");
  assert.equal(getPlan(store, date(9)).returning, true);
  addReadingTime(store, date(6), 30, "sample:1:2");
  assert.equal(getPlan(store, date(9)).returning, false);
});

test("ten proposed pages suggests three for a two-page reader without changing the goal", () => {
  const store = history();
  for (let i = 1; i <= 4; i++) {
    addReadingTime(store, date(i), 30, "sample:1:1");
    addReadingTime(store, date(i), 30, "sample:2:1");
    if (i === 2) for (let j = 2; j <= 12; j++) addReadingTime(store, date(i), 30, "sample:2:" + j);
  }
  const prior = getPlan(store, date(5));
  assert.equal(goalAdvice(prior.history.slice(0, 2), 10), undefined);
  assert.deepEqual(goalAdvice(prior.history, 10), { usual: 2, suggested: 3, days: 4 });
  assert.equal(goalAdvice(prior.history, 3), undefined);
  setPageGoal(store, date(5), 10);
  assert.equal(getPlan(store, date(5)).goal, 10);
  assert.throws(() => setPageGoal(store, date(5), 1.5));
});

test("only distinct finished pages meet a goal, even across sessions and chapter changes", () => {
  const store = history();
  setPageGoal(store, date(1), 2);
  addReadingTime(store, date(1), 15, "a:1");
  addReadingTime(store, date(1), 15, "a:1");
  addReadingTime(store, date(1), 30, "a:1");
  assert.equal(getPlan(store, date(1)).pages, 1);
  assert.equal(getPlan(store, date(1)).count, 0);
  addReadingTime(store, date(1), 30, "b:1");
  assert.equal(getPlan(store, date(1)).count, 1);
  assert.equal(setPageGoal(store, date(1), 5), true);
  assert.equal(getPlan(store, date(1)).goal, 2);
  assert.equal(getPlan(store, date(2)).goal, 5);
  assert.equal(getPlan(store, date(2)).pages, 0);
  assert.equal(getPlan(store, date(2)).count, 1);
  assert.equal(getPlan(store, date(3)).count, 0);
});

test("changing an unmet goal can complete today without changing the past", () => {
  const store = history();
  setPageGoal(store, date(1), 5);
  addReadingTime(store, date(1), 30, "a:1");
  assert.equal(getPlan(store, date(1)).met, false);
  setPageGoal(store, date(1), 1);
  assert.equal(getPlan(store, date(1)).count, 1);
  setPageGoal(store, date(1), 1);
  assert.equal(getPlan(store, date(1)).count, 1);
});

test("the proud cat waits for seven full page goals and resets after a miss", () => {
  const store = history();
  setPageGoal(store, date(1), 2);
  for (let i = 1; i <= 7; i++) {
    addReadingTime(store, date(i), 60, "a:1");
    assert.equal(takeCelebration(store, date(i)), 0);
    addReadingTime(store, date(i), 30, "a:2");
  }
  assert.equal(takeCelebration(store, date(7)), 7);
  assert.equal(takeCelebration(store, date(8)), 0);
  addReadingTime(store, date(8), 30, "a:1");
  assert.equal(getPlan(store, date(9)).count, 0);
});

test("old streaks survive the upgrade without adding fictitious pages", () => {
  const store = history();
  const today = getPlan(store, date(1)).date;
  store.setItem(streakKey, JSON.stringify({ date: today, count: 4, seconds: 30, shown: false }));
  const saved = getPlan(store, date(1));
  assert.equal(saved.count, 4);
  assert.equal(saved.pages, 0);
  addReadingTime(store, date(2), 30, "a:1");
  assert.equal(getPlan(store, date(2)).count, 5);
  assert.equal(getPlan(store, date(2)).history.length, 0);
});

test("sign-in merges reading days without double counting pages or dropping the account goal", () => {
  const guest = history();
  const account = history();
  addReadingTime(guest, date(1), 30, "a");
  addReadingTime(guest, date(2), 30, "a");
  setPageGoal(account, date(2), 2);
  addReadingTime(account, date(2), 30, "a");
  addReadingTime(account, date(2), 20, "b");
  addReadingTime(guest, date(2), 30, "b");
  const merged = mergePlans(getPlan(guest, date(2)), getPlan(account, date(2)));
  assert.equal(merged.count, 2);
  assert.equal(merged.goal, 2);
  assert.deepEqual(merged.time, { a: 30, b: 30 });
  assert.deepEqual(mergePlans(getPlan(guest, date(2)), merged), merged);
});

test("paper confirmations share goals with the reader without inventing active time", () => {
  const store = history();
  const id = "a".repeat(32);
  const second = "b".repeat(32);
  setPageGoal(store, date(1), 5);
  confirmPaperPages(store, date(1), id, 2);
  confirmPaperPages(store, date(1), id, 2);
  confirmPaperPages(store, date(1), id, 1);
  const earlier = getPlan(store, date(1));
  assert.equal(earlier.pages, 2);
  assert.deepEqual(earlier.time, {});
  confirmPaperPages(store, date(1), id, 3);
  confirmPaperPages(store, date(1), second, 1);
  assert.equal(getPlan(store, date(1)).met, false);
  addReadingTime(store, date(1), 30, "sample:1:1");
  const today = getPlan(store, date(1));
  assert.equal(today.pages, 5);
  assert.equal(today.count, 1);
  assert.equal(getPlan(store, date(2)).pages, 0);
  assert.equal(getPlan(store, date(2)).history[0].pages, 5);
  assert.throws(() => confirmPaperPages(store, date(2), id, -1));
  assert.throws(() => confirmPaperPages(store, date(2), id, 1.5));
  const merged = mergePlans(earlier, today);
  assert.equal(merged.paper[id], 3);
  assert.equal(merged.paper[second], 1);
  assert.equal(merged.count, 1);
});
