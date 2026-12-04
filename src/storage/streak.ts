/** Local calendar day as YYYY-MM-DD. */
export function localDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function shiftDate(day: string, delta: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const next = new Date(year, month - 1, date);
  next.setDate(next.getDate() + delta);
  return localDateString(next);
}

export interface Streak {
  current: number;
  longest: number;
}

/**
 * A streak counts calendar days with at least one critique.
 * Several uploads on the same day count once.
 * The current run stays alive through today or yesterday.
 */
export function computeStreak(dates: string[], today = localDateString()): Streak {
  const unique = [...new Set(dates.filter(Boolean))].sort();
  if (unique.length === 0) return { current: 0, longest: 0 };

  let longest = 1;
  let run = 1;
  for (let index = 1; index < unique.length; index += 1) {
    const expected = shiftDate(unique[index - 1], 1);
    if (unique[index] === expected) {
      run += 1;
      longest = Math.max(longest, run);
    } else if (unique[index] !== unique[index - 1]) {
      run = 1;
    }
  }

  const yesterday = shiftDate(today, -1);
  const set = new Set(unique);
  let cursor: string | null = set.has(today) ? today : set.has(yesterday) ? yesterday : null;
  if (!cursor) return { current: 0, longest };

  let current = 0;
  while (cursor && set.has(cursor)) {
    current += 1;
    cursor = shiftDate(cursor, -1);
  }
  return { current, longest: Math.max(longest, current) };
}

/** A quiet line for the home card. Null when there is nothing recent to say. */
export function streakWords(dates: string[], today = localDateString()): string | null {
  const unique = [...new Set(dates.filter(Boolean))];
  if (unique.length === 0) return null;
  const { current } = computeStreak(unique, today);
  if (current >= 2) return `${current} days in a row`;
  if (current === 1) return unique.includes(today) ? "You looked at a photo today" : "You looked at a photo yesterday";
  const start = shiftDate(today, -6);
  const week = unique.filter((day) => day >= start && day <= today).length;
  if (week === 1) return "You looked at photos on 1 day this week";
  if (week > 1) return `You looked at photos on ${week} days this week`;
  return null;
}
