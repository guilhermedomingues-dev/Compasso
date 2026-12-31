// Gráficos em SVG, sem biblioteca. Cada um traz dica ao passar o mouse ou focar e uma tabela equivalente.
//
// Linhas de dados: { label, value, tip, cells, small?, color?, tone?, short? }
//   small: amostra pequena, desenhada apagada     color: cor da coluna
//   tone: classes de cor do acerto                short: valor abreviado sobre a coluna
import { esc } from './format.js';
import { SMALL_SAMPLE } from './stats.js';

const HEIGHT = 220;
const TOP = 22;
const BOTTOM = 26;
const LEFT = 44;
const MIN_WIDTH = 280;
const BAR_ROW = 44;
const NO_DATA = 'Ainda não há dados suficientes.';

const widthOf = (el) => Math.max(MIN_WIDTH, el.clientWidth);

/** Menor valor redondo que comporta `value`. */
function niceMax(value) {
  const power = 10 ** Math.floor(Math.log10(value || 1));
  return [1, 2, 4, 5, 10].map((k) => k * power).find((candidate) => candidate >= value);
}

function drawEmpty(el, message) {
  el.innerHTML = `<p class="nodata">${esc(message)}</p>`;
}

function dataTable(head, rows) {
  const align = (i) => (i ? 'right' : '');
  const headCells = head.map((text, i) => `<th class="${align(i)}">${esc(text)}</th>`).join('');
  const bodyRows = rows.map(({ cells, tone = '' }) => {
    const tds = cells.map(
      (cell, i) => `<td class="${align(i)} ${i === 1 ? tone : ''}">${esc(cell)}</td>`,
    );
    return `<tr>${tds.join('')}</tr>`;
  });
  return `
    <details class="data">
      <summary>Ver tabela</summary>
      <table>
        <thead><tr>${headCells}</tr></thead>
        <tbody>${bodyRows.join('')}</tbody>
      </table>
    </details>`;
}

function mount(el, svg, rows, { head, note }) {
  el.innerHTML = `
    <div class="chart">${svg}<div class="tip" hidden></div></div>
    ${note ? `<p class="muted small chart-note">${esc(note)}</p>` : ''}
    ${dataTable(head, rows)}`;

  const chart = el.querySelector('.chart');
  const tip = el.querySelector('.tip');
  const hide = () => {
    tip.hidden = true;
  };
  const show = ({ target }) => {
    const hit = target.closest('[data-row]');
    if (!hit) {
      hide();
      return;
    }
    const mark = hit.parentNode.querySelector('.mark') ?? hit;
    const markBox = mark.getBoundingClientRect();
    const chartBox = chart.getBoundingClientRect();
    tip.textContent = rows[hit.dataset.row].tip;
    tip.hidden = false;
    const half = tip.offsetWidth / 2;
    const center = markBox.left + markBox.width / 2 - chartBox.left;
    tip.style.left = `${Math.min(Math.max(center, half), chartBox.width - half)}px`;
    tip.style.top = `${markBox.top - chartBox.top}px`;
  };
  chart.addEventListener('mousemove', show);
  chart.addEventListener('focusin', show);
  chart.addEventListener('mouseleave', hide);
  chart.addEventListener('focusout', hide);
}

/** Área invisível, maior que a marca, que recebe o ponteiro e o foco. */
function hitArea(row, index, { x, y, width, height }) {
  const label = esc(row.tip.replaceAll('\n', ', '));
  return `<rect class="hit" data-row="${index}" tabindex="0" role="img" aria-label="${label}"
    x="${x}" y="${y}" width="${width}" height="${height}"/>`;
}

const columnHitArea = (row, index, center, step) =>
  hitArea(row, index, { x: center - step / 2, y: TOP, width: step, height: HEIGHT - TOP - BOTTOM });

const centeredText = (x, y, text, className = '') =>
  `<text class="${className}" x="${x}" y="${y}" text-anchor="middle">${esc(text)}</text>`;

const axisLabel = (x, text) => centeredText(x, HEIGHT - 7, text);

/** Eixo vertical com três linhas de referência. */
function frame(el, max, tick) {
  const width = widthOf(el);
  const y = (value) => HEIGHT - BOTTOM - (value / max) * (HEIGHT - TOP - BOTTOM);
  const grid = [0, max / 2, max].map(
    (value) => `
      <line class="grid-line" x1="${LEFT}" x2="${width}" y1="${y(value)}" y2="${y(value)}"/>
      <text x="${LEFT - 8}" y="${y(value) + 4}" text-anchor="end">${esc(tick(value))}</text>`,
  );
  const svg = (content) => `<svg viewBox="0 0 ${width} ${HEIGHT}">${grid.join('')}${content}</svg>`;
  return { width, y, svg };
}

function columnPath(row, { x, top, base, width }) {
  const radius = Math.min(4, base - top);
  const fill = row.color ?? (row.tone ? 'var(--c)' : 'var(--bar)');
  const shape = `M${x} ${base}V${top + radius}q0 ${-radius} ${radius} ${-radius}
    h${width - 2 * radius}q${radius} 0 ${radius} ${radius}V${base}z`;
  return `<path class="mark up" fill="${fill}" ${row.small ? 'opacity=".4"' : ''} d="${shape}"/>`;
}

export function columns(el, rows, { max, tick, head, note = '', emptyMessage = NO_DATA }) {
  if (!rows.some((row) => row.value != null)) {
    drawEmpty(el, emptyMessage);
    return;
  }
  const values = rows.map((row) => row.value ?? 0);
  const { width, y, svg } = frame(el, max ?? niceMax(Math.max(...values)), tick);
  const step = (width - LEFT) / rows.length;
  const columnWidth = Math.min(24, step - 6);
  const labelEvery = Math.ceil(46 / step);

  // Com espaço, todos os valores aparecem. Sem espaço, só o maior e o último.
  const reliable = rows.filter((row) => !row.small && row.value != null);
  const best = reliable.toSorted((a, b) => b.value - a.value)[0];
  const showsValue = (row, i) =>
    row.value != null && (step >= 32 || row === best || i === rows.length - 1);

  const content = rows.map((row, i) => {
    const center = LEFT + step * (i + 0.5);
    const box = { x: center - columnWidth / 2, base: y(0), width: columnWidth };
    return `<g class="${row.tone ?? ''}">
      ${row.value ? columnPath(row, { ...box, top: y(row.value) }) : ''}
      ${showsValue(row, i) ? centeredText(center, y(row.value) - 7, row.short ?? tick(row.value), 'value') : ''}
      ${i % labelEvery === 0 ? axisLabel(center, row.label) : ''}
      ${columnHitArea(row, i, center, step)}
    </g>`;
  });

  const hasSmall = rows.some((row) => row.small && row.value != null);
  const smallNote = `Colunas apagadas: menos de ${SMALL_SAMPLE} questões, interprete com cautela.`;
  mount(el, svg(content.join('')), rows, {
    head,
    note: hasSmall ? `${note} ${smallNote}`.trim() : note,
  });
}

export function line(el, rows, { max, tick, head, emptyMessage = NO_DATA }) {
  if (rows.length < 2) {
    drawEmpty(el, emptyMessage);
    return;
  }
  const { width, y, svg } = frame(el, max, tick);
  const last = rows.length - 1;
  const step = (width - LEFT - 40) / last;
  const x = (i) => LEFT + 12 + step * i;
  const labelEvery = Math.ceil(54 / step);

  const points = rows.map((row, i) => `${x(i)},${y(row.value)}`).join(' ');
  const content = rows.map((row, i) => {
    const emphasized = step >= 14 || i === last; // com muitos pontos, só o último fica destacado
    return `<g class="${row.tone}">
      <circle class="mark ${emphasized ? 'point' : ''}" cx="${x(i)}" cy="${y(row.value)}" r="${emphasized ? 4 : 1}" fill="var(--c)"/>
      ${i === last ? centeredText(x(i), y(row.value) - 11, tick(row.value), 'value') : ''}
      ${(last - i) % labelEvery === 0 ? axisLabel(x(i), row.label) : ''}
      ${columnHitArea(row, i, x(i), step)}
    </g>`;
  });
  mount(el, svg(`<polyline class="line" points="${points}"/>${content.join('')}`), rows, { head });
}

/** Barras horizontais com nome. */
export function bars(el, rows, { tick, head }) {
  const width = widthOf(el);
  const max = Math.max(...rows.map((row) => row.value));
  const maxLabel = Math.floor(width / 8);
  const shorten = (text) => (text.length > maxLabel ? `${text.slice(0, maxLabel - 1)}…` : text);

  const content = rows.map((row, i) => {
    const y = i * BAR_ROW;
    const length = Math.max(4, (row.value / max) * (width - 84));
    const shape = `M0 ${y + 20}h${length - 4}q4 0 4 4v6q0 4 -4 4h${4 - length}z`;
    return `<g>
      <text x="0" y="${y + 13}">${esc(shorten(row.label))}</text>
      <path class="mark side" fill="var(--bar)" d="${shape}"/>
      <text class="value" x="${length + 8}" y="${y + 31}">${esc(tick(row.value))}</text>
      ${hitArea(row, i, { x: 0, y, width, height: BAR_ROW })}
    </g>`;
  });
  const svg = `<svg viewBox="0 0 ${width} ${rows.length * BAR_ROW}">${content.join('')}</svg>`;
  mount(el, svg, rows, { head });
}
