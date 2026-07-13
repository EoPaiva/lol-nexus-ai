/**
 * Format KDA (Kills/Deaths/Assists) as a string
 * @example formatKda(5, 2, 9) // "5/2/9"
 */
export function formatKda(
  kills: number,
  deaths: number,
  assists: number
): string {
  return `${kills}/${deaths}/${assists}`;
}

/**
 * Format seconds to MM:SS format
 * @example formatDuration(1927) // "32:07"
 * @example formatDuration(3661) // "61:01"
 */
export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

/**
 * Format ISO date string to relative or absolute format
 * @example formatRelativeDate("2024-07-12T10:00:00Z", new Date("2024-07-12T20:00:00Z")) // "hoje"
 * @example formatRelativeDate("2024-07-11T10:00:00Z", new Date("2024-07-12T20:00:00Z")) // "ontem"
 * @example formatRelativeDate("2024-07-09T10:00:00Z", new Date("2024-07-12T20:00:00Z")) // "há 3 dias"
 * @example formatRelativeDate("2024-06-12T10:00:00Z", new Date("2024-07-12T20:00:00Z")) // "12/06/2024"
 */
export function formatRelativeDate(iso: string, now?: Date): string {
  const date = new Date(iso);
  const today = now ? new Date(now) : new Date();

  // Normalize to start of day (UTC) for comparison, so the day-bucket
  // boundary is anchored to UTC midnight rather than the process's
  // local timezone.
  const dateStart = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const todayStart = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());

  const diffTime = todayStart - dateStart;
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return "hoje";
  }

  if (diffDays === 1) {
    return "ontem";
  }

  if (diffDays > 0 && diffDays < 30) {
    return `há ${diffDays} dias`;
  }

  // Format as dd/mm/yyyy for dates outside the range
  const day = date.getUTCDate().toString().padStart(2, "0");
  const month = (date.getUTCMonth() + 1).toString().padStart(2, "0");
  const year = date.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Format percentage value
 * @example formatPct(57.345) // "57%"
 * @example formatPct(0) // "0%"
 * @example formatPct(100) // "100%"
 */
export function formatPct(value: number): string {
  return `${Math.floor(value)}%`;
}
