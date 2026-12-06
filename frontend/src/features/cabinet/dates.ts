export function weekStart(date = new Date()) {
  const result = new Date(date);

  result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
  result.setHours(0, 0, 0, 0);

  return result;
}

export function addDays(date: Date, days: number) {
  const result = new Date(date);

  result.setDate(result.getDate() + days);

  return result;
}

export function dayKey(date: Date | string) {
  const d = new Date(date);

  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function dashboardRange(week: Date) {
  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth(), 1);

  return {
    weekFrom: week.toISOString(),
    weekTo: addDays(week, 7).toISOString(),
    monthFrom: month.toISOString(),
    monthTo: new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString(),
  };
}
