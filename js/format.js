import { DAY, MINUTE, startOfDay } from './dates.js';

const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (text) => String(text ?? '').replace(/[&<>"']/g, (char) => HTML_ENTITIES[char]);

const two = (n) => String(n).padStart(2, '0');

/** Cronômetro: 3725000 -> "1:02:05" */
export function clock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor(total / 60) % 60;
  const s = total % 60;
  return h ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}

/** Tempo por questão: 95000 -> "1min 35s" */
export function perQuestion(ms) {
  if (ms == null) return '–';
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m ? `${m}min ${two(s)}s` : `${s}s`;
}

/** Tempo total: 5400000 -> "1h 30min" */
export function hours(ms) {
  const total = Math.round(ms / MINUTE);
  const h = Math.floor(total / 60);
  return h ? `${h}h ${two(total % 60)}min` : `${total}min`;
}

/** Metas, em minutos: 90 -> "1h 30min", 300 -> "5h" */
export function duration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m}min`;
  return m ? `${h}h ${two(m)}min` : `${h}h`;
}

export const integer = (n) => Math.round(n).toLocaleString('pt-BR');
export const pct = (rate) => (rate == null ? '–' : `${Math.round(rate * 100)}%`);

export const plural = (n, one, many) => `${integer(n)} ${n === 1 ? one : many}`;
export const questionCount = (n) => plural(n, 'questão', 'questões');

const shortDate = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });
const fullDate = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
export const dateShort = (ts) => shortDate.format(ts);
export const dateFull = (ts) => fullDate.format(ts).replace(',', ' às');

export function ago(ts, now = Date.now()) {
  const days = Math.round((startOfDay(now) - startOfDay(ts)) / DAY);
  if (days <= 0) return 'hoje';
  if (days === 1) return 'ontem';
  return days < 30 ? `há ${days} dias` : dateShort(ts);
}
