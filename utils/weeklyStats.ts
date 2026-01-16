/**
 * Utility funkce pro práci s týdenními statistikami (frontend)
 */

/**
 * Vypočítá začátek týdne (pondělí 00:00)
 */
export const getWeekStart = (date: Date = new Date()): Date => {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Pondělí
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
};

/**
 * Vytvoří ID pro WeeklyStats dokument
 */
export const getWeeklyStatsId = (userId: string, weekStart: Date): string => {
  const weekStr = weekStart.toISOString().split('T')[0]; // YYYY-MM-DD
  return `${userId}_${weekStr}`;
};
