// Gráficos em SVG, sem biblioteca. Cada um traz dica ao passar o mouse ou focar e uma tabela equivalente.
import { esc } from './util.js';

const H = 220, TOP = 22, BOTTOM = 26, LEFT = 44;

function niceMax(v) {
  const p = 10 ** Math.floor(Math.log10(v || 1));
  return [1, 2, 4, 5, 10].map((k) => k * p).find((x) => x >= v);
}

function mount(el, svg, rows, { head, note }) {
  const tips = rows.map((r) => r.tip);
  el.innerHTML = `<div class="chart">${svg}<div class="tip" hidden></div></div>
    ${note ? `<p class="muted small chart-note">${esc(note)}</p>` : ''}
    <details class="data"><summary>Ver tabela</summary><table><thead><tr>${head.map((h, i) => `<th class="${i ? 'r' : ''}">${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.cells.map((c, i) => `<td class="${i ? 'r' : ''} ${i === 1 ? r.tone ?? '' : ''}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></details>`;
  const box = el.querySelector('.chart'), tip = el.querySelector('.tip');
  const show = (e) => {
    const h = e.target.closest?.('[data-k]');
    if (!h) { tip.hidden = true; return; }
    const m = (h.parentNode.querySelector('.mark') ?? h).getBoundingClientRect(), b = box.getBoundingClientRect();
    tip.textContent = tips[h.dataset.k];
    tip.hidden = false;
    const half = tip.offsetWidth / 2, x = m.left + m.width / 2 - b.left;
    tip.style.left = `${Math.min(Math.max(x, half), b.width - half)}px`;
    tip.style.top = `${m.top - b.top}px`;
  };
  box.addEventListener('mousemove', show);
  box.addEventListener('focusin', show);
  box.addEventListener('mouseleave', () => { tip.hidden = true; });
  box.addEventListener('focusout', () => { tip.hidden = true; });
}

const empty = (el, msg) => { el.innerHTML = `<p class="nodata">${esc(msg)}</p>`; };
const hit = (r, k, x, y, w, h) => `<rect class="hit" data-k="${k}" tabindex="0" role="img" aria-label="${esc(r.tip.replace(/\n/g, ', '))}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;

function frame(el, max, tick) {
  const W = Math.max(280, el.clientWidth || 480), y = (v) => H - BOTTOM - (v / max) * (H - TOP - BOTTOM);
  const grid = [0, 0.5, 1].map((k) => `<line class="gl" x1="${LEFT}" x2="${W}" y1="${y(k * max)}" y2="${y(k * max)}"/><text x="${LEFT - 8}" y="${y(k * max) + 4}" text-anchor="end">${esc(tick(k * max))}</text>`).join('');
  return { W, y, grid, open: `<svg viewBox="0 0 ${W} ${H}">` };
}

/** rows: [{ label, value|null, small?, color? (barra), tone? (classe do número), tip, cells }] */
export function columns(el, rows, { max, tick, head, note, msg = 'Ainda não há dados suficientes.' }) {
  if (!rows.some((r) => r.value != null)) return empty(el, msg);
  max ??= niceMax(Math.max(...rows.map((r) => r.value ?? 0)));
  const { W, y, grid, open } = frame(el, max, tick);
  const step = (W - LEFT) / rows.length, bw = Math.min(24, step - 6), base = y(0);
  const skip = Math.ceil(46 / step), best = Math.max(...rows.map((r) => (r.small ? 0 : r.value ?? 0)));
  const hasSmall = rows.some((r) => r.small && r.value != null);
  let labeled = false;
  const body = rows.map((r, k) => {
    const cx = LEFT + step * (k + 0.5), x = cx - bw / 2;
    let s = '';
    if (r.value) {
      const top = y(r.value), rad = Math.min(4, base - top);
      s += `<path class="mark up" fill="${r.color ?? 'var(--bar)'}" ${r.small ? 'opacity=".4"' : ''} d="M${x} ${base}V${top + rad}q0 ${-rad} ${rad} ${-rad}h${bw - 2 * rad}q${rad} 0 ${rad} ${rad}V${base}z"/>`;
    }
    // Com espaço, todos os valores. Sem espaço, só o maior e o último.
    const isBest = !labeled && !r.small && r.value === best;
    if (isBest) labeled = true;
    if (r.value != null && (step >= 32 || isBest || k === rows.length - 1)) s += `<text class="val ${r.tone ?? ''}" x="${cx}" y="${y(r.value) - 7}" text-anchor="middle">${esc(r.short ?? tick(r.value))}</text>`;
    if (k % skip === 0) s += `<text x="${cx}" y="${H - 7}" text-anchor="middle">${esc(r.label)}</text>`;
    return `<g>${s}${hit(r, k, cx - step / 2, TOP, step, H - TOP - BOTTOM)}</g>`;
  }).join('');
  mount(el, `${open}${grid}${body}</svg>`, rows, { head, note: [note, hasSmall && 'Colunas apagadas: menos de 10 questões, interprete com cautela.'].filter(Boolean).join(' ') });
}

export function line(el, rows, { max, tick, head, msg = 'Ainda não há dados suficientes.' }) {
  if (rows.length < 2) return empty(el, msg);
  const { W, y, grid, open } = frame(el, max, tick);
  const step = (W - LEFT - 40) / (rows.length - 1), x = (k) => LEFT + 12 + step * k, end = rows.length - 1;
  const skip = Math.ceil(54 / step);
  const path = `<path d="${rows.map((r, k) => `${k ? 'L' : 'M'}${x(k)} ${y(r.value)}`).join('')}" fill="none" stroke="var(--primary-text)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  const body = rows.map((r, k) => `<g class="${r.tone ?? ''}">${step >= 14 || k === end ? `<circle class="mark" cx="${x(k)}" cy="${y(r.value)}" r="4" fill="${r.tone ? 'var(--c)' : 'var(--primary-text)'}" stroke="var(--surface)" stroke-width="2"/>` : `<circle class="mark" cx="${x(k)}" cy="${y(r.value)}" r="1" fill="${r.tone ? 'var(--c)' : 'var(--primary-text)'}"/>`}
    ${k === end ? `<text class="val ${r.tone ?? ''}" x="${x(k)}" y="${y(r.value) - 11}" text-anchor="middle">${esc(tick(r.value))}</text>` : ''}
    ${(end - k) % skip === 0 ? `<text x="${x(k)}" y="${H - 7}" text-anchor="middle">${esc(r.label)}</text>` : ''}
    ${hit(r, k, x(k) - step / 2, TOP, step, H - TOP - BOTTOM)}</g>`).join('');
  mount(el, `${open}${grid}${path}${body}</svg>`, rows, { head });
}

/** Barras horizontais com nome. */
export function bars(el, rows, { max, tick, head, msg = 'Ainda não há dados suficientes.' }) {
  if (!rows.length) return empty(el, msg);
  max ??= Math.max(...rows.map((r) => r.value)) || 1;
  const W = Math.max(280, el.clientWidth || 480), R = 44, room = W - 84;
  const cut = (s) => { const n = Math.floor(W / 8); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
  const body = rows.map((r, k) => {
    const y = k * R, w = Math.max(4, (r.value / max) * room);
    return `<g><text x="0" y="${y + 13}">${esc(cut(r.label))}</text>
      <path class="mark side" fill="var(--bar)" d="M0 ${y + 20}h${w - 4}q4 0 4 4v6q0 4 -4 4h${4 - w}z"/>
      <text class="val" x="${w + 8}" y="${y + 31}">${esc(tick(r.value))}</text>${hit(r, k, 0, y, W, R)}</g>`;
  }).join('');
  mount(el, `<svg viewBox="0 0 ${W} ${rows.length * R}">${body}</svg>`, rows, { head });
}
