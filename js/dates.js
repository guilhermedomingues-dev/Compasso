export const MINUTE = 60 * 1000;
export const DAY = 24 * 60 * MINUTE;

const two = (n) => String(n).padStart(2, '0');

/** Dia no fuso local, no formato AAAA-MM-DD. */
export function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** Meio-dia da data: somar dias a partir daqui não é afetado pelo horário de verão. */
export function noonOf(key) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

/** Posição na semana que começa na segunda-feira: segunda é 0, domingo é 6. */
export const weekdayIndex = (date) => (date.getDay() + 6) % 7;

export function startOfDay(ts) {
  return new Date(ts).setHours(0, 0, 0, 0);
}

export function startOfWeek(ts) {
  const d = new Date(startOfDay(ts));
  return d.setDate(d.getDate() - weekdayIndex(d));
}
