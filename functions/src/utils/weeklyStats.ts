/**
 * Utility funkce pro práci s týdenními statistikami
 */

export interface WeeklyStats {
  id: string;                    // `${userId}_${weekStart}`
  userId: string;
  branchId: string | null;
  weekStart: Date;                // Pondělí 00:00
  weekEnd: Date;                  // Neděle 23:59
  callCount: number;
  totalMinutes: number;
  totalCost: number;
  limitReached: boolean;
  limitReachedAt?: Date;
}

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
 * Vypočítá konec týdne (neděle 23:59:59.999)
 */
export const getWeekEnd = (weekStart: Date): Date => {
  const end = new Date(weekStart);
  end.setDate(end.getDate() + 6); // Neděle
  end.setHours(23, 59, 59, 999);
  return end;
};

/**
 * Vytvoří ID pro WeeklyStats dokument
 */
export const getWeeklyStatsId = (userId: string, weekStart: Date): string => {
  const weekStr = weekStart.toISOString().split('T')[0]; // YYYY-MM-DD
  return `${userId}_${weekStr}`;
};
