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
  paper?: Record<string, number>;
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
    paper: data.paper,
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
  const digital = Object.values(plan.time).filter((seconds) => seconds >= pageSeconds).length;
  return digital + Object.values(plan.paper ?? {}).reduce((total, pages) => total + pages, 0);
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
  const pages = pagesRead(plan);
  // Count seven complete local days with no credited pages, even if the app was opened.
  const lastRead = plan.history.findLast(d => d.pages > 0);
  const returning = !!lastRead && plan.date - lastRead.date > 7 && pages === 0 && !plan.met;
  return { ...plan, pages, returning };
}

export function goalAdvice(history: DailyResult[], proposed: number) {
  const recent = history.filter((d) => Number.isInteger(d?.pages) && d.pages > 0).slice(-7).map((d) => d.pages).sort((a, b) => a - b);
  if (recent.length < 3 || !validGoal(proposed)) return;
  const middle = (recent.length - 1) / 2;
  const usual = Math.round((recent[Math.floor(middle)] + recent[Math.ceil(middle)]) / 2);
  if (proposed <= usual + 1) return;
  return { usual, suggested: usual + 1, days: recent.length };
}

export function tryOnePageToday(storage: VisitStore, now: Date) {
  const plan = load(storage, localDay(now));
  if (plan.met || pagesRead(plan) || plan.goal === 1) return false;
  plan.nextGoal = plan.nextGoal ?? plan.goal;
  plan.goal = 1;
  save(storage, plan);
  return true;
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

// Use the reader’s confirmed daily total. Moving a bookmark never earns pages.
export function confirmPaperPages(storage: VisitStore, now: Date, id: string, total: number) {
  if (!/^[a-f0-9]{32}$/.test(id) || !validGoal(total)) throw new RangeError("Enter 1 to 999 pages.");
  const plan = load(storage, localDay(now));
  if ((plan.paper?.[id] ?? 0) >= total) return;
  plan.paper = { ...plan.paper, [id]: total };
  save(storage, plan);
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


// A guest can earn a goal on a day the account missed, and vice versa.
export function mergePlans(guest: ReadingPlan, account: ReadingPlan): ReadingPlan {
  const newer = guest.date > account.date ? guest : account;
  const older = newer === guest ? account : guest;
  const history = new Map<number, DailyResult>();
  const time = { ...newer.time };
  const paper = { ...newer.paper };
  if (older.date === newer.date) {
    for (const [book, pages] of Object.entries(older.paper ?? {})) {
      paper[book] = Math.max(paper[book] ?? 0, pages);
    }
    for (const [key, seconds] of Object.entries(older.time)) {
      time[key] = Math.max(time[key] ?? 0, seconds);
    }
  }
  for (const record of [...older.history, ...newer.history, { ...older, pages: pagesRead(older) }]) {
    if (record.date >= newer.date || record.date < newer.date - 28) continue;
    const previous = history.get(record.date);
    history.set(record.date, {
      date: record.date, goal: previous?.goal ?? record.goal,
      met: record.met || !!previous?.met, pages: Math.max(record.pages, previous?.pages ?? 0),
    });
  }
  const merged = { ...newer, time, paper, history: Array.from(history.values()).sort((a, b) => a.date - b.date) };
  merged.met ||= (older.date === newer.date && older.met) || pagesRead(merged) >= merged.goal;
  let count = merged.met ? 1 : 0;
  for (let date = merged.date - 1; history.get(date)?.met; date--) count++;
  merged.count = Math.max(count, newer.count, older.date === newer.date ? older.count : 0);
  merged.shown ||= older.date === newer.date && older.shown;
  return merged;
}
