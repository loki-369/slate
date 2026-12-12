const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidTime(value: string): boolean {
  return TIME_PATTERN.test(value);
}

/** "07:30" -> 450. Invalid times sort last instead of breaking the sort. */
export function toMinutes(value: string): number {
  const match = TIME_PATTERN.exec(value);
  if (!match) return Number.POSITIVE_INFINITY;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** "07:30" -> "07:30 AM". Zero-padded so times line up in a column. */
export function formatTime(value: string): string {
  const match = TIME_PATTERN.exec(value);
  if (!match) return '--:--';
  const hours = Number(match[1]);
  const period = hours < 12 ? 'AM' : 'PM';
  const hours12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${String(hours12).padStart(2, '0')}:${match[2]} ${period}`;
}

/** Parses YYYY-MM-DD as a local calendar date (avoids the UTC off-by-one). */
export function parseDate(value: string): Date | null {
  const match = DATE_PATTERN.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  const isReal =
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return isReal ? date : null;
}

export function isValidDate(value: string): boolean {
  return parseDate(value) !== null;
}

/** "2027-03-14" -> "Sunday, 14 March 2027" */
export function formatDate(value: string, style: 'long' | 'short' = 'long'): string {
  const date = parseDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat('en-GB', {
    weekday: style === 'long' ? 'long' : 'short',
    day: 'numeric',
    month: style === 'long' ? 'long' : 'short',
    year: 'numeric',
  }).format(date);
}

/** Local date as YYYY-MM-DD, used to decide if the shoot is today. */
export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
