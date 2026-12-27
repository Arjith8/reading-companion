export const lastVisitKey = "reading:lastVisit";
const day = 24 * 60 * 60 * 1000;

export function returnAfter(storage: Pick<Storage, "getItem" | "setItem">, now: number) {
  try {
    const previous = Number(storage.getItem(lastVisitKey));
    storage.setItem(lastVisitKey, String(now));
    if (!Number.isFinite(previous) || previous <= 0) return 0;
    const days = Math.floor((now - previous) / day);
    return days >= 10 ? days : 0;
  } catch {
    return 0;
  }
}

type VisitStore = Pick<Storage, "getItem" | "setItem">;
export const streakKey = "reading:streak";
export const pageSeconds = 30;

export function localDay(date: Date) {
  // Local calendar dates can be 23 or 25 hours apart.
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / day;
}

interface DailyResult {
  date: number;
  pages: number;
  goal: number;
  met: boolean;
}

interface ReadingPlan {
  date: number;
  goal: number;
  nextGoal?: number;
  count: number;
  shown: boolean;
  met: boolean;
  history: DailyResult[];
  time: Record<string, number>;
}

export function validGoal(n: number) {
  return Number.isInteger(n) && n >= 1 && n <= 999;
}

function load(storage: VisitStore, date: number): ReadingPlan {
  const fresh = { date, goal: 1, count: 0, shown: false, met: false, history: [], time: {} };
  let data;
  try {
    data = JSON.parse(storage.getItem(streakKey) ?? "null");
  } catch (error) {
    if (error instanceof SyntaxError) return fresh;
    throw error;
  }
  if (!data || !Number.isInteger(data.date) || !Number.isInteger(data.count) || data.count < 0) return fresh;

  // Preserve earned time-based streaks without inventing page history.
  const legacy = data.seconds === pageSeconds && !data.time;
  const saved: ReadingPlan = {
    date: data.date, goal: validGoal(data.goal) ? data.goal : 1,
    nextGoal: validGoal(data.nextGoal) ? data.nextGoal : undefined,
    count: data.count, shown: data.shown === true, met: data.met === true || legacy,
    time: data.time && typeof data.time === "object" ? data.time : {},
    history: Array.isArray(data.history) ? data.history : [],
  };
  if (date === saved.date) return saved;
  const history = saved.history.filter((d) => d && d.date < date && d.date >= date - 28);
  const pages = pagesRead(saved);
  if (pages && saved.date < date && saved.date >= date - 28) {
    history.push({ date: saved.date, pages, goal: saved.goal, met: saved.met });
  }
  const continues = saved.date === date - 1 && saved.met;
  return {
    ...fresh, goal: saved.nextGoal ?? saved.goal, history,
    count: continues ? saved.count : 0, shown: continues && saved.shown,
  };
}

function pagesRead(plan: ReadingPlan) {
  return Object.values(plan.time).filter((seconds) => seconds >= pageSeconds).length;
}

function save(storage: VisitStore, plan: ReadingPlan) {
  if (!plan.met && pagesRead(plan) >= plan.goal) {
    plan.count++;
    plan.met = true;
  }
  storage.setItem(streakKey, JSON.stringify(plan));
}

export function getPlan(storage: VisitStore, now: Date) {
  const plan = load(storage, localDay(now));
  return { ...plan, pages: pagesRead(plan) };
}

export function goalAdvice(history: DailyResult[], proposed: number) {
  const recent = history.filter((d) => Number.isInteger(d?.pages) && d.pages > 0).slice(-7).map((d) => d.pages).sort((a, b) => a - b);
  if (recent.length < 3 || !validGoal(proposed)) return;
  const middle = (recent.length - 1) / 2;
  const usual = Math.round((recent[Math.floor(middle)] + recent[Math.ceil(middle)]) / 2);
  if (proposed <= usual + 1) return;
  return { usual, suggested: usual + 1, days: recent.length };
}

export function setPageGoal(storage: VisitStore, now: Date, pages: number) {
  if (!validGoal(pages)) throw new RangeError("Choose 1 to 999 pages.");
  const plan = load(storage, localDay(now));
  // Lock earned days so changing tomorrow's target cannot undo a streak.
  if (!plan.met) plan.goal = pages;
  plan.nextGoal = pages === plan.goal ? undefined : pages;
  save(storage, plan);
  return plan.nextGoal !== undefined;
}

export function addReadingTime(storage: VisitStore, now: Date, seconds: number, page: string) {
  if (!Number.isFinite(seconds) || seconds <= 0) return false;
  const plan = load(storage, localDay(now));
  const previous = plan.time[page] ?? 0;
  if (previous >= pageSeconds) return false;
  plan.time[page] = Math.min(pageSeconds, previous + seconds);
  save(storage, plan);
  return plan.time[page] === pageSeconds;
}

export function takeCelebration(storage: VisitStore, now: Date) {
  try {
    const plan = load(storage, localDay(now));
    if (plan.shown || plan.count < 7) return 0;
    plan.shown = true;
    save(storage, plan);
    return plan.count;
  } catch {
    return 0;
  }
}
